import express from "express";
import { ObjectId } from "mongodb";
import { users } from "../config/db.js";
import {
  verifyToken,
  requireRole,
} from "../middleware/auth.js";

const router = express.Router();

const ALLOWED_ROLES = ["seeker", "recruiter", "admin"];

// Get all users (Admin only)
router.get(
  "/",
  verifyToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const result = await users
        .find(
          {},
          {
            projection: {
              name: 1,
              email: 1,
              role: 1,
              premium: 1,
              createdAt: 1,
            },
          }
        )
        .sort({ createdAt: -1 })
        .toArray();

      const totalUsers = result.length;
      const totalRecruiters = result.filter(
        (user) => user.role === "recruiter"
      ).length;
      const totalSeekers = result.filter(
        (user) => user.role === "seeker"
      ).length;
      const totalAdmins = result.filter(
        (user) => user.role === "admin"
      ).length;

      res.send({
        success: true,
        stats: {
          totalUsers,
          totalRecruiters,
          totalSeekers,
          totalAdmins,
        },
        users: result,
      });
    } catch (error) {
      console.error("Get users error:", error);

      res.status(500).send({
        success: false,
        message: "Failed to fetch users.",
      });
    }
  }
);

// Update user role (Admin only)
router.patch(
  "/:id/role",
  verifyToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { role } = req.body;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({
          success: false,
          message: "Invalid user ID.",
        });
      }

      if (!ALLOWED_ROLES.includes(role)) {
        return res.status(400).send({
          success: false,
          message: "Invalid role.",
        });
      }

      // Prevent admin from changing their own role
      if (id === req.user.id) {
        return res.status(400).send({
          success: false,
          message: "You cannot change your own role.",
        });
      }

      const targetUser = await users.findOne({
        _id: new ObjectId(id),
      });

      if (!targetUser) {
        return res.status(404).send({
          success: false,
          message: "User not found.",
        });
      }

      if (targetUser.role === role) {
        return res.status(400).send({
          success: false,
          message: "User already has this role.",
        });
      }

      // Prevent removing the last admin
      if (targetUser.role === "admin" && role !== "admin") {
        const totalAdmins = await users.countDocuments({
          role: "admin",
        });

        if (totalAdmins <= 1) {
          return res.status(400).send({
            success: false,
            message: "Cannot remove the last admin.",
          });
        }
      }

      await users.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            role,
            updatedAt: new Date(),
          },
        }
      );

      res.send({
        success: true,
        message: `User role updated to ${role}.`,
      });
    } catch (error) {
      console.error("Update user role error:", error);

      res.status(500).send({
        success: false,
        message: "Failed to update user role.",
      });
    }
  }
);

export default router;