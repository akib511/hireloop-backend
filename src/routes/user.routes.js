import express from "express";
import { ObjectId } from "mongodb";
import { database, users } from "../config/db.js";

import {
  verifyToken,
  requireRole,
} from "../middleware/auth.js";

const router = express.Router();

const ALLOWED_ROLES = ["seeker", "recruiter", "admin"];

// Find user by MongoDB ID
const findUserById = async (id) => {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  return users.findOne({
    _id: new ObjectId(id),
  });
};

// Get users by role
router.get(
  "/",
  verifyToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const { role } = req.query;
      const filter = {};

      if (role) {
        if (!["seeker", "recruiter"].includes(role)) {
          return res.status(400).send({
            success: false,
            message: "Invalid user role.",
          });
        }

        filter.role = role;
      }

      const result = await users
        .find(filter, {
          projection: {
            name: 1,
            email: 1,
            role: 1,
            premium: 1,
            createdAt: 1,
          },
        })
        .sort({ createdAt: -1 })
        .toArray();

      res.send({
        success: true,
        totalUsers: result.length,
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

// Update user role
router.patch(
  "/:id/role",
  verifyToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { role } = req.body;

      if (!ALLOWED_ROLES.includes(role)) {
        return res.status(400).send({
          success: false,
          message: "Invalid role.",
        });
      }

      if (id === req.user.id) {
        return res.status(400).send({
          success: false,
          message: "You cannot change your own role.",
        });
      }

      const targetUser = await findUserById(id);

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
        { _id: targetUser._id },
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

// Delete user account
router.delete(
  "/:id",
  verifyToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const { id } = req.params;

      if (id === req.user.id) {
        return res.status(400).send({
          success: false,
          message: "You cannot delete your own account.",
        });
      }

      const targetUser = await findUserById(id);

      if (!targetUser) {
        return res.status(404).send({
          success: false,
          message: "User not found.",
        });
      }

      if (targetUser.role === "admin") {
        const totalAdmins = await users.countDocuments({
          role: "admin",
        });

        if (totalAdmins <= 1) {
          return res.status(400).send({
            success: false,
            message: "Cannot delete the last admin.",
          });
        }
      }

      // Delete Better Auth sessions and accounts
      const authUserIds = [id, targetUser._id];

      await database.collection("session").deleteMany({
        userId: { $in: authUserIds },
      });

      await database.collection("account").deleteMany({
        userId: { $in: authUserIds },
      });

      // Delete user
      await users.deleteOne({
        _id: targetUser._id,
      });

      res.send({
        success: true,
        message: "User account deleted successfully.",
      });
    } catch (error) {
      console.error("Delete user error:", error);

      res.status(500).send({
        success: false,
        message: "Failed to delete user account.",
      });
    }
  }
);

export default router;