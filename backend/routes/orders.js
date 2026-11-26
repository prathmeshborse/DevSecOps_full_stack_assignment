// routes/orders.js - view orders. Customers see only their own, staff can see all.
const express = require("express");
const Order = require("../models/Order");
const Refund = require("../models/Refund");
const { protect, validateId } = require("../middleware/auth");

const router = express.Router();
router.use(protect); // every route below needs a logged in user

// GET /api/orders - list of orders (newest first)
router.get("/", async (req, res) => {
  const filter = req.user.role === "staff" ? {} : { customer: req.user.id };
  const orders = await Order.find(filter).sort({ createdAt: -1 });
  res.json({ orders });
});

// GET /api/orders/:id - one order plus its refund (if any) so the page can show refund progress
router.get("/:id", validateId, async (req, res) => {
  const order = await Order.findById(req.params.id);

  // A customer asking for someone else's order gets the same "not found" as a missing order
  const isOwner = order && String(order.customer) === req.user.id;
  if (!order || (req.user.role !== "staff" && !isOwner)) return res.status(404).json({ error: "Order not found" });

  // latest refund for this order (rejected ones are included so the customer sees the outcome)
  const refund = await Refund.findOne({ order: order._id }).sort({ createdAt: -1 });
  res.json({ order, refund });
});

module.exports = router;
