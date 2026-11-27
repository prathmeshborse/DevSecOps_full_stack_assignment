// AuditLog model - a permanent record of important actions (who did what and when).
// Rows are only ever added, never edited or deleted by the app.
const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, index: true }, // e.g. "refund.requested", "refund.approved"
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // empty for the AI or system
    actorRole: { type: String, enum: ["customer", "staff", "ai", "system"], required: true },
    actorName: String, // used for "Support Assistant" / "System"
    entityType: { type: String, required: true }, // "refund", "escalation", "order"
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
    details: { type: mongoose.Schema.Types.Mixed, default: {} }, // small extra info (amount, order number...) - no secrets
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

module.exports = mongoose.model("AuditLog", auditLogSchema);
