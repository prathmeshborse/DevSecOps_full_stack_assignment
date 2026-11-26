// Refund model - one refund request for an order.
// status: processed = paid out (simulated), pending_review = waiting for staff, rejected = refused
const mongoose = require("mongoose");

const refundSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
    ticket: { type: mongoose.Schema.Types.ObjectId, ref: "Ticket" }, // optional
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    amount: { type: Number, required: true },
    reason: { type: String, required: true, trim: true },
    status: { type: String, enum: ["processed", "pending_review", "rejected"], required: true },
    // isActive = true while the refund is processed or pending. Rejected refunds become false.
    isActive: { type: Boolean, default: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewNote: String,
  },
  { timestamps: true }
);

// Database-level safety: only ONE active refund per order. Even if the same request is sent twice
// at the same moment, MongoDB will refuse the second one (this prevents duplicate refunds).
refundSchema.index({ order: 1 }, { unique: true, partialFilterExpression: { isActive: true } });

module.exports = mongoose.model("Refund", refundSchema);
