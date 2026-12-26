import express from "express";
import { ObjectId } from "mongodb";

import stripe from "../config/stripe.js";
import { payments, users } from "../config/db.js";

const router = express.Router();

// Verify Stripe Checkout Payment
router.post("/checkout-verify", async (req, res) => {
  try {
    const { sessionId } = req.body;

    if (!sessionId) {
      return res.status(400).send({
        success: false,
        message: "Session ID is required",
      });
    }

    // Retrieve Stripe Checkout Session
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (
      session.status !== "complete" ||
      session.payment_status !== "paid"
    ) {
      return res.status(400).send({
        success: false,
        message: "Payment is not completed",
      });
    }

    const userId = session.metadata?.userId;

    if (!userId || !ObjectId.isValid(userId)) {
      return res.status(400).send({
        success: false,
        message: "Invalid user ID",
      });
    }

    // Check user
    const user = await users.findOne({
      _id: new ObjectId(userId),
    });

    if (!user) {
      return res.status(404).send({
        success: false,
        message: "User not found",
      });
    }

    // Check existing payment
    const existingPayment = await payments.findOne({ sessionId });

    if (existingPayment) {
      return res.send({
        success: true,
        message: "Payment already verified",
        result: existingPayment,
      });
    }

    // Save complete payment information
    const paymentInfo = {
      sessionId,
      userId,
      userName: user.name || "Unknown",
      userEmail: user.email,

      amount: session.amount_total / 100,
      amountTotal: session.amount_total,
      currency: session.currency?.toUpperCase() || "USD",

      status: session.status,
      payment_status: session.payment_status,

      payment_intent:
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id || null,

      paymentMethod: "Stripe",

      createdAt: new Date(),
    };

    const result = await payments.insertOne(paymentInfo);

    // Activate premium membership
    const updateResult = await users.updateOne(
      { _id: new ObjectId(userId) },
      {
        $set: {
          premium: true,
        },
      }
    );

    res.send({
      success: true,
      message: "Payment verified and premium activated successfully",
      result: {
        ...paymentInfo,
        _id: result.insertedId,
      },
      updateResult,
    });
  } catch (error) {
    console.error("Payment verification error:", error);

    res.status(500).send({
      success: false,
      message: error.message,
    });
  }
});

export default router;