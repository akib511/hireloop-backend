
import express from "express";
import { ObjectId } from "mongodb";
import { jobs, notifications } from "../config/db.js";

const router = express.Router();

// GET: All approved jobs with filters
router.get("/", async (req, res) => {
  try {
    const query = {
      status: "approved",
    };

    if (req.query.type) {
      query.type = req.query.type;
    }

    if (req.query.isRemote) {
      query.isRemote = req.query.isRemote === "true";
    }

    if (req.query.category) {
      query.category = req.query.category;
    }

    if (req.query.company) {
      query.company = req.query.company;
    }

    if (req.query.location) {
      query.location = req.query.location;
    }

    if (req.query.search) {
      query.$or = [
        { title: { $regex: req.query.search, $options: "i" } },
        { type: { $regex: req.query.search, $options: "i" } },
        { category: { $regex: req.query.search, $options: "i" } },
        { company: { $regex: req.query.search, $options: "i" } },
        { location: { $regex: req.query.search, $options: "i" } },
      ];
    }

    const result = await jobs.find(query).toArray();

    res.send(result);
  } catch (error) {
    res.status(500).send({
      message: error.message,
    });
  }
});

// GET: Single job details
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(404).send({
        message: "Job not found",
      });
    }

    const result = await jobs.findOne({
      _id: new ObjectId(id),
    });

    if (!result) {
      return res.status(404).send({
        message: "Job not found",
      });
    }

    res.send(result);
  } catch (error) {
    res.status(500).send({
      message: error.message,
    });
  }
});

// POST: Create a new job
router.post("/", async (req, res) => {
  try {
    const job = req.body;

    const newJob = {
      ...job,
      status: "pending",
      reviewedBy: null,
      reviewedAt: null,
      rejectionReason: null,
      createdAt: new Date(),
    };

    const result = await jobs.insertOne(newJob);

    await notifications.insertOne({
      recipientRole: "admin",
      type: "new_job_pending",
      title: "New Job Submitted",
      message: `${job.title} is waiting for approval.`,
      relatedId: result.insertedId.toString(),
      relatedType: "job",
      isRead: false,
      createdAt: new Date(),
    });

    res.status(201).send({
      success: true,
      message: "Job submitted for admin approval",
      insertedId: result.insertedId,
    });
  } catch (error) {
    res.status(500).send({
      message: error.message,
    });
  }
});

// DELETE: Delete a job
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).send({
        message: "Invalid job ID",
      });
    }

    const result = await jobs.deleteOne({
      _id: new ObjectId(id),
    });

    if (result.deletedCount === 0) {
      return res.status(404).send({
        message: "Job not found",
      });
    }

    res.send(result);
  } catch (error) {
    res.status(500).send({
      message: error.message,
    });
  }
});

export default router;
