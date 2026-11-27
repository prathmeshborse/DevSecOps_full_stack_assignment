// routes/refunds.js - customers request refunds, staff review the big ones.
const express = require("express");
const Refund = require("../models/Refund");
const { protect, customerOnly, staffOnly, validateId } = require("../middleware/auth");
const { requestRefund, reviewRefund } = require("../services/refundService");

const router = express.Router();
router.use(protect); // every route below needs a logged in user

// POST /api/refunds  { orderId, ticketId?, amount, reason }  (customers only)
// All checking is done inside requestRefund() in services/refundService.js
router.post("/", customerOnly, async (req, res) => {
  const { orderId, ticketId, amount, reason } = req.body;
  const refund = await requestRefund({ userId: req.user.id, orderId, ticketId, amount, reason });
  res.status(201).json({ refund });
});

// GET /api/refunds?status=pending_review
// Customers get their own refunds, staff get all
router.get("/", async (req, res) => {
  const filter = req.user.role === "staff" ? {} : { requestedBy: req.user.id };
  if (req.query.status) filter.status = req.query.status;

  const refunds = await Refund.find(filter)
    .sort({ createdAt: -1 })
    .populate("order", "orderNumber totalAmount")
    .populate("requestedBy", "name email");
  res.json({ refunds });
});

// PATCH /api/refunds/:id/review  { decision: "approve" | "reject", note? }  (staff only)
// Same logic as approving from the Escalations screen (reviewRefund also closes the escalation and writes the audit log).
router.patch("/:id/review", validateId, staffOnly, async (req, res) => {
  const { decision, note } = req.body;
  if (!["approve", "reject"].includes(decision)) return res.status(400).json({ error: "Decision must be approve or reject" });

  const refund = await reviewRefund({ refundId: req.params.id, decision, note: (note || "").trim(), staff: req.user });
  res.json({ refund });
});

module.exports = router;
