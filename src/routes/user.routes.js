import express from "express";
import { users } from "../config/db.js";

const router = express.Router();

// Get all users
router.get("/", async (req, res) => {
  try {
    const result = await users.find({}).toArray();

    res.send(result);
  } catch (error) {
    console.error("Get users error:", error);

    res.status(500).send({
      success: false,
      message: error.message,
    });
  }
});

export default router;