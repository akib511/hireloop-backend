import express from "express";
import cors from "cors";
import "dotenv/config";

import userRoutes from "./routes/user.routes.js";
import jobRoutes from "./routes/job.routes.js";
import applicationRoutes from "./routes/application.routes.js";
import savedJobRoutes from "./routes/savedJob.routes.js";
import paymentRoutes from "./routes/payment.routes.js";

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Health Check
app.get("/", (req, res) => {
  res.send("Hello hireloop");
});

// API Routes
app.use("/users", userRoutes);
app.use("/jobs", jobRoutes);
app.use("/applications", applicationRoutes);
app.use("/saved-jobs", savedJobRoutes);
app.use("/payments", paymentRoutes);

export default app;