// routes/escalations.js - staff work on escalations: approve/reject a refund, ask the customer for more info, or resolve.
const express = require("express");
const Escalation = require("../models/Escalation");
const Refund = require("../models/Refund");
const Ticket = require("../models/Ticket");
const Message = require("../models/Message");
const { protect, staffOnly, validateId } = require("../middleware/auth");
const { reviewRefund } = require("../services/refundService");
const { logAudit } = require("../services/audit");

const router = express.Router();
router.use(protect, staffOnly); // everything here is for staff only

// Loads an escalation together with the ticket, customer and refund details the staff screen needs
const withDetails = (query) =>
  query
    .populate({ path: "ticket", select: "subject customer", populate: { path: "customer", select: "name" } })
    .populate({ path: "refund", select: "amount status reason order", populate: { path: "order", select: "orderNumber totalAmount" } })
    .populate("assignedTo", "name");

// GET /api/escalations?status=pending,more_info   (no status = all)
router.get("/", async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = { $in: String(req.query.status).split(",") };
  const escalations = await withDetails(Escalation.find(filter).sort({ createdAt: -1 }));
  res.json({ escalations });
});

// PATCH /api/escalations/:id  { action: "approve" | "reject" | "request_info" | "resolve", note }
router.patch("/:id", validateId, async (req, res) => {
  const { action, note } = req.body;
  const text = (note || "").trim();

  const esc = await Escalation.findById(req.params.id);
  if (!esc) return res.status(404).json({ error: "Escalation not found" });
  if (!["pending", "more_info"].includes(esc.status)) return res.status(409).json({ error: "This escalation is already closed" });

  if (action === "approve" || action === "reject") {
    if (!esc.refund) return res.status(400).json({ error: "This escalation has no refund to decide" });
    // reviewRefund checks the refund is pending, updates it, closes this escalation and writes the audit log
    await reviewRefund({ refundId: esc.refund, decision: action, note: text, staff: req.user });
  } else if (action === "request_info") {
    if (!text) return res.status(400).json({ error: "Please write what information you need from the customer" });
    if (!esc.ticket) return res.status(400).json({ error: "There is no ticket to ask the customer on" });

    // The question appears in the customer's ticket chat as a staff message
    await Message.create({ ticket: esc.ticket, senderType: "staff", senderName: req.user.name, content: "More information needed: " + text });
    await Ticket.updateOne({ _id: esc.ticket, status: "open" }, { status: "in_progress" }); // a human has taken over, so the AI stops replying

    esc.status = "more_info";
    esc.assignedTo = req.user.id;
    esc.internalNote = text;
    await esc.save();
    await logAudit({ action: "escalation.info_requested", actorId: req.user.id, actorRole: "staff", entityType: "escalation", entityId: esc._id, details: { question: text } });
  } else if (action === "resolve") {
    // A refund that is still waiting must be approved or rejected first
    const refund = esc.refund ? await Refund.findById(esc.refund) : null;
    if (refund && refund.status === "pending_review") return res.status(400).json({ error: "Approve or reject the refund first" });

    esc.status = "resolved";
    esc.internalNote = text;
    esc.assignedTo = req.user.id;
    esc.decidedBy = req.user.id;
    esc.decidedAt = new Date();
    await esc.save();
    await logAudit({ action: "escalation.resolved", actorId: req.user.id, actorRole: "staff", entityType: "escalation", entityId: esc._id, details: { note: text } });
  } else {
    return res.status(400).json({ error: "Action must be approve, reject, request_info or resolve" });
  }

  const escalation = await withDetails(Escalation.findById(esc._id));
  res.json({ escalation });
});

module.exports = router;
