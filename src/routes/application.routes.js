
import express from "express";
import { applications } from "../config/db.js";

const router = express.Router();

// GET: Application count for a user
router.get("/count", async (req, res) => {
  try {
    const userId = req.query.userId || req.query.applicantId;

    if (!userId) {
      return res.status(400).send({
        message: "userId is required",
      });
    }

    const count = await applications.countDocuments({ userId });

    res.send({ count });
  } catch (error) {
    res.status(500).send({
      message: error.message,
    });
  }
});

// GET: All applications with optional filters
router.get("/", async (req, res) => {
  try {
    const query = {};

    if (req.query.userId) {
      query.userId = req.query.userId;
    }

    if (req.query.jobId) {
      query.jobId = req.query.jobId;
    }

    const result = await applications
      .find(query)
      .sort({ appliedAt: -1 })
      .toArray();

    res.send(result);
  } catch (error) {
    res.status(500).send({
      message: error.message,
    });
  }
});

// POST: Submit a job application
router.post("/", async (req, res) => {
  try {
    const application = req.body;

    if (!application?.jobId || !application?.userId) {
      return res.status(400).send({
        message: "jobId and userId are required",
      });
    }

    // Prevent duplicate applications
    const existing = await applications.findOne({
      jobId: application.jobId,
      userId: application.userId,
    });

    if (existing) {
      return res.status(409).send({
        message: "You have already applied to this job",
      });
    }

    const doc = {
      ...application,
      status: application.status || "Applied",
      appliedAt: application.appliedAt || new Date().toISOString(),
    };

    const result = await applications.insertOne(doc);

    res.send(result);
  } catch (error) {
    res.status(500).send({
      message: error.message,
    });
  }
});

export default router;
