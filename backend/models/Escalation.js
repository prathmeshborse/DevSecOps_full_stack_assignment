// Escalation model - a case that needs a human. Created in two situations:
//   1. a refund above Rs. 5000 (source "refund_limit"), 2. the AI assistant passes a chat to staff (source "ai").
// status works as the decision: pending -> (more_info) -> approved / rejected / resolved
const mongoose = require("mongoose");

const escalationSchema = new mongoose.Schema(
  {
    ticket: { type: mongoose.Schema.Types.ObjectId, ref: "Ticket", index: true }, // optional (a refund can be asked from the order page)
    refund: { type: mongoose.Schema.Types.ObjectId, ref: "Refund" }, // set when the escalation is about a refund
    summary: { type: String, required: true },
    priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
    status: { type: String, enum: ["pending", "more_info", "approved", "rejected", "resolved"], default: "pending", index: true },
    source: { type: String, enum: ["ai", "refund_limit"], required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // the staff member who worked on it
    internalNote: String, // staff note about the decision
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    decidedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model("Escalation", escalationSchema);
