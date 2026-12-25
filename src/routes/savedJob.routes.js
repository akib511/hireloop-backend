
import express from "express";
import { ObjectId } from "mongodb";
import { savedJobs } from "../config/db.js";

const router = express.Router();

// GET: All saved jobs for a user
router.get("/", async (req, res) => {
  try {
    const { userId } = req.query;

    if (!userId) {
      return res.status(400).send({
        message: "userId is required",
      });
    }

    const result = await savedJobs
      .find({ userId })
      .sort({ savedAt: -1 })
      .toArray();

    res.send(result);
  } catch (error) {
    res.status(500).send({
      message: error.message,
    });
  }
});

// POST: Save a job
router.post("/", async (req, res) => {
  try {
    const { userId, jobId, job } = req.body;

    if (!userId || !jobId) {
      return res.status(400).send({
        message: "userId and jobId are required",
      });
    }

    // Check if job is already saved
    const existing = await savedJobs.findOne({
      userId,
      jobId,
    });

    if (existing) {
      return res.send({
        ...existing,
        alreadySaved: true,
      });
    }

    const doc = {
      userId,
      jobId,
      job: job || null,
      savedAt: new Date().toISOString(),
    };

    const result = await savedJobs.insertOne(doc);

    res.send({
      ...doc,
      _id: result.insertedId,
      alreadySaved: false,
    });
  } catch (error) {
    res.status(500).send({
      message: error.message,
    });
  }
});

// DELETE: Remove a saved job
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { userId } = req.query;

    if (!ObjectId.isValid(id)) {
      return res.status(400).send({
        message: "Invalid saved job id",
      });
    }

    if (!userId) {
      return res.status(400).send({
        message: "userId is required",
      });
    }

    const savedJob = await savedJobs.findOne({
      _id: new ObjectId(id),
    });

    if (!savedJob) {
      return res.status(404).send({
        message: "Saved job not found",
      });
    }

    // Check ownership
    if (savedJob.userId !== userId) {
      return res.status(403).send({
        message: "Not allowed to remove this job",
      });
    }

    const result = await savedJobs.deleteOne({
      _id: new ObjectId(id),
    });

    res.send(result);
  } catch (error) {
    res.status(500).send({
      message: error.message,
    });
  }
});

export default router;
