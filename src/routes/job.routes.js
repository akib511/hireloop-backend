import express from "express";
import { ObjectId } from "mongodb";

import {
  jobs,
  notifications,
  applications,
  users,
  payments,
} from "../config/db.js";

import {
  verifyToken,
  requireRole,
} from "../middleware/auth.js";

const router = express.Router();

// ==========================================
// GET: Recruiter Dashboard Statistics
// ==========================================

router.get(
  "/recruiter/dashboard",
  verifyToken,
  requireRole("recruiter"),
  async (req, res) => {
    try {
      const recruiterId = req.user.id;

      const recruiterJobs = await jobs
        .find({ recruiterId })
        .sort({ createdAt: -1 })
        .toArray();

      const jobIds = recruiterJobs.map((job) => job._id.toString());

      const recruiterApplications = jobIds.length
        ? await applications
            .find({ jobId: { $in: jobIds } })
            .sort({ appliedAt: -1 })
            .toArray()
        : [];

      const userIds = [
        ...new Set(
          recruiterApplications
            .map((application) => application.userId)
            .filter(Boolean)
        ),
      ];

      const objectIds = userIds
        .filter((id) => ObjectId.isValid(id))
        .map((id) => new ObjectId(id));

      const applicantUsers = userIds.length
        ? await users
            .find({
              $or: [
                { _id: { $in: objectIds } },
                { _id: { $in: userIds } },
                { id: { $in: userIds } },
              ],
            })
            .toArray()
        : [];

      const userMap = new Map(
        applicantUsers.map((user) => [
          user._id?.toString() || user.id,
          user,
        ])
      );

      const jobMap = new Map(
        recruiterJobs.map((job) => [job._id.toString(), job])
      );

      const recentApplications = recruiterApplications
        .slice(0, 5)
        .map((application) => {
          const applicant = userMap.get(application.userId);
          const job = jobMap.get(application.jobId);

          return {
            ...application,
            applicantName: applicant?.name || "Unknown Applicant",
            applicantEmail: applicant?.email || "",
            jobTitle: job?.title || "Unknown Job",
          };
        });

      res.send({
        success: true,
        stats: {
          totalJobs: recruiterJobs.length,
          activeJobs: recruiterJobs.filter(
            (job) => job.status === "approved"
          ).length,
          pendingJobs: recruiterJobs.filter(
            (job) => job.status === "pending"
          ).length,
          totalApplications: recruiterApplications.length,
          hiredCandidates: recruiterApplications.filter(
            (application) =>
              application.status?.toLowerCase() === "hired"
          ).length,
        },
        recentApplications,
        recentJobs: recruiterJobs.slice(0, 5).map((job) => ({
          ...job,
          applicationCount: recruiterApplications.filter(
            (application) => application.jobId === job._id.toString()
          ).length,
        })),
      });
    } catch (error) {
      res.status(500).send({
        success: false,
        message: error.message,
      });
    }
  }
);

// ==========================================
// GET: Admin Dashboard Statistics
// ==========================================

router.get(
  "/admin/dashboard",
  verifyToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const [
        totalJobs,
        pendingJobs,
        approvedJobs,
        rejectedJobs,
        totalUsers,
        totalRecruiters,
        totalSeekers,
        revenueByCurrency,
        recentTransactions,
        recentJobSubmissions,
      ] = await Promise.all([
        // Job Statistics
        jobs.countDocuments({}),
        jobs.countDocuments({ status: "pending" }),
        jobs.countDocuments({ status: "approved" }),
        jobs.countDocuments({ status: "rejected" }),

        // User Statistics
        users.countDocuments({}),
        users.countDocuments({ role: "recruiter" }),
        users.countDocuments({ role: "seeker" }),

        // Revenue Statistics
        payments
          .aggregate([
            {
              $match: {
                payment_status: "paid",
                amountTotal: { $exists: true },
              },
            },
            {
              $group: {
                _id: {
                  $ifNull: ["$currency", "UNKNOWN"],
                },
                totalAmount: {
                  $sum: "$amountTotal",
                },
                transactions: {
                  $sum: 1,
                },
              },
            },
            {
              $project: {
                _id: 0,
                currency: "$_id",
                totalAmount: 1,
                transactions: 1,
              },
            },
          ])
          .toArray(),

        // Recent Transactions
        payments
          .find({
            payment_status: "paid",
          })
          .sort({ createdAt: -1 })
          .limit(5)
          .toArray(),

        // Recent Job Submissions
        jobs
          .find({})
          .sort({ createdAt: -1 })
          .limit(5)
          .toArray(),
      ]);

      const totalTransactions = revenueByCurrency.reduce(
        (total, item) => total + item.transactions,
        0
      );

      res.send({
        success: true,

        stats: {
          totalJobs,
          pendingJobs,
          approvedJobs,
          rejectedJobs,

          totalUsers,
          totalRecruiters,
          totalSeekers,

          totalTransactions,

          revenueByCurrency: revenueByCurrency.map((item) => ({
            currency: item.currency,
            totalAmount: item.totalAmount / 100,
            transactions: item.transactions,
          })),
        },

        recentTransactions: recentTransactions.map((payment) => ({
          _id: payment._id,
          userName: payment.userName || "Unknown User",
          userEmail: payment.userEmail || "",
          amount: payment.amount,
          currency: payment.currency || "USD",
          paymentMethod: payment.paymentMethod || "Stripe",
          createdAt: payment.createdAt,
        })),

        recentJobSubmissions: recentJobSubmissions.map((job) => ({
          _id: job._id,
          title: job.title || "Untitled Job",
          company: job.company || "Unknown Company",
          location: job.location || "Not specified",
          status: job.status || "pending",
          createdAt: job.createdAt,
        })),
      });
    } catch (error) {
      console.error("Admin dashboard error:", error);

      res.status(500).send({
        success: false,
        message: error.message,
      });
    }
  }
);

// ==========================================
// GET: All Jobs for Admin
// ==========================================

router.get(
  "/admin/all",
  verifyToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const result = await jobs
        .find({})
        .sort({ createdAt: -1 })
        .toArray();

      res.send({
        success: true,
        jobs: result,
      });
    } catch (error) {
      res.status(500).send({
        success: false,
        message: error.message,
      });
    }
  }
);

// ==========================================
// PATCH: Admin Approve or Reject a Job
// ==========================================

router.patch(
  "/admin/:id/status",
  verifyToken,
  requireRole("admin"),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { status, rejectionReason } = req.body;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({
          success: false,
          message: "Invalid job ID",
        });
      }

      if (!["approved", "rejected"].includes(status)) {
        return res.status(400).send({
          success: false,
          message: "Status must be approved or rejected",
        });
      }

      const result = await jobs.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            status,
            reviewedBy: req.user.id,
            reviewedAt: new Date(),
            rejectionReason:
              status === "rejected" ? rejectionReason || "" : null,
          },
        }
      );

      if (result.matchedCount === 0) {
        return res.status(404).send({
          success: false,
          message: "Job not found",
        });
      }

      res.send({
        success: true,
        message: `Job ${status} successfully`,
      });
    } catch (error) {
      res.status(500).send({
        success: false,
        message: error.message,
      });
    }
  }
);

// ==========================================
// GET: All Approved Jobs with Filters
// ==========================================

router.get("/", async (req, res) => {
  try {
    const query = {
      status: "approved",
    };

    if (req.query.type) query.type = req.query.type;

    if (req.query.isRemote) {
      query.isRemote = req.query.isRemote === "true";
    }

    if (req.query.category) query.category = req.query.category;
    if (req.query.company) query.company = req.query.company;
    if (req.query.location) query.location = req.query.location;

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

// ==========================================
// GET: Single Job Details
// ==========================================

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

// ==========================================
// POST: Create a New Job (Recruiter Only)
// ==========================================

router.post(
  "/",
  verifyToken,
  requireRole("recruiter"),
  async (req, res) => {
    try {
      const job = req.body;

      const newJob = {
        ...job,
        recruiterId: req.user.id,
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
  }
);

// ==========================================
// DELETE: Delete Own Job (Recruiter Only)
// ==========================================

router.delete(
  "/:id",
  verifyToken,
  requireRole("recruiter"),
  async (req, res) => {
    try {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({
          message: "Invalid job ID",
        });
      }

      const result = await jobs.deleteOne({
        _id: new ObjectId(id),
        recruiterId: req.user.id,
      });

      if (result.deletedCount === 0) {
        return res.status(404).send({
          message: "Job not found or you do not own this job",
        });
      }

      res.send({
        success: true,
        message: "Job deleted successfully",
      });
    } catch (error) {
      res.status(500).send({
        message: error.message,
      });
    }
  }
);

export default router;