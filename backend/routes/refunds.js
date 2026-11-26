// routes/refunds.js - customers request refunds, staff review the big ones.
const express = require("express");
const Refund = require("../models/Refund");
const { protect, customerOnly, staffOnly, validateId } = require("../middleware/auth");
const { requestRefund, addSystemMessage } = require("../services/refundService");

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
// Customers get their own refunds, staff get all (staff use ?status=pending_review for the review list)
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
// Staff decision for refunds that were sent for review.
router.patch("/:id/review", validateId, staffOnly, async (req, res) => {
  const { decision, note } = req.body;
  if (!["approve", "reject"].includes(decision)) return res.status(400).json({ error: "Decision must be approve or reject" });

  const refund = await Refund.findById(req.params.id).populate("order", "orderNumber");
  if (!refund) return res.status(404).json({ error: "Refund not found" });
  if (refund.status !== "pending_review") return res.status(409).json({ error: "This refund is not waiting for review" });

  if (decision === "approve") {
    refund.status = "processed"; // payment is simulated, no real money moves
  } else {
    refund.status = "rejected";
    refund.isActive = false; // frees the order so another refund can be requested later
  }
  refund.reviewedBy = req.user.id;
  refund.reviewNote = note || "";
  await refund.save();

  await addSystemMessage(
    refund.ticket,
    `Your refund of Rs. ${refund.amount} for order ${refund.order.orderNumber} was ${decision === "approve" ? "approved" : "rejected"} by our support team.` +
      (note ? ` Note: ${note}` : "")
  );

  res.json({ refund });
});

module.exports = router;
