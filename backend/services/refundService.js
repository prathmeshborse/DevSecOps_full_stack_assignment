// services/refundService.js - ALL refund rules live here (not in React, and not in the route file).
// Later, the AI chatbot's "process_refund" tool can call requestRefund() too, so the rules stay the same.
const mongoose = require("mongoose");
const Order = require("../models/Order");
const Refund = require("../models/Refund");
const Ticket = require("../models/Ticket");
const Message = require("../models/Message");

const RETURN_WINDOW_DAYS = 30; // refunds allowed within 30 days of delivery
const ESCALATION_LIMIT = 5000; // refunds ABOVE this amount (in rupees) need a staff member's approval

// A normal Error with an HTTP status. server.js turns it into a JSON { error } response.
class RuleError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// Adds an automatic note into the ticket chat so the customer can see what happened.
async function addSystemMessage(ticketId, content) {
  if (!ticketId) return;
  await Message.create({ ticket: ticketId, senderType: "system", senderName: "System", content });
}

// Checks every rule and creates the refund. Throws RuleError if something is not allowed.
async function requestRefund({ userId, orderId, ticketId, amount, reason }) {
  // 1. Basic input checks
  amount = Number(amount);
  if (!mongoose.isValidObjectId(orderId)) throw new RuleError("Order not found", 404);
  if (!reason || !reason.trim()) throw new RuleError("Please write a reason for the refund");
  if (!Number.isFinite(amount) || amount <= 0) throw new RuleError("Refund amount must be more than 0");

  // 2. Ownership: we search by BOTH order id and customer id. If the order belongs to someone else
  //    we reply "not found" so nothing about another customer's order is revealed.
  const order = await Order.findOne({ _id: orderId, customer: userId });
  if (!order) throw new RuleError("Order not found", 404);

  // 3. If a ticket was given it must belong to this customer too
  if (ticketId) {
    const ticket = mongoose.isValidObjectId(ticketId) ? await Ticket.findOne({ _id: ticketId, customer: userId }) : null;
    if (!ticket) throw new RuleError("Ticket not found", 404);
  }

  // 4. Only delivered orders can be refunded
  if (order.status !== "delivered") throw new RuleError("Only delivered orders can be refunded");

  // 5. Return window check. If expired we refuse, but still write a note in the ticket.
  const daysSinceDelivery = (Date.now() - order.deliveryDate.getTime()) / (1000 * 60 * 60 * 24);
  if (daysSinceDelivery > RETURN_WINDOW_DAYS) {
    const msg = `Refund not possible: order ${order.orderNumber} was delivered more than ${RETURN_WINDOW_DAYS} days ago, so the return window has closed.`;
    await addSystemMessage(ticketId, msg);
    throw new RuleError(msg);
  }

  // 6. Amount cannot be more than what the customer paid
  if (amount > order.totalAmount) {
    throw new RuleError(`Refund cannot be more than the order total (Rs. ${order.totalAmount})`);
  }

  // 7. Duplicate check: one active refund per order
  const existing = await Refund.findOne({ order: order._id, isActive: true });
  if (existing) throw new RuleError("A refund for this order already exists", 409);

  // 8. Amount above the limit -> wait for a human. Otherwise the refund is processed (simulated).
  const status = amount > ESCALATION_LIMIT ? "pending_review" : "processed";

  let refund;
  try {
    refund = await Refund.create({
      order: order._id,
      ticket: ticketId || undefined,
      requestedBy: userId,
      amount,
      reason: reason.trim(),
      status,
    });
  } catch (err) {
    // 11000 = duplicate key. The unique index in Refund.js caught a double submit.
    if (err.code === 11000) throw new RuleError("A refund for this order already exists", 409);
    throw err;
  }

  await addSystemMessage(
    ticketId,
    status === "processed"
      ? `Refund of Rs. ${amount} for order ${order.orderNumber} has been processed.`
      : `Refund of Rs. ${amount} for order ${order.orderNumber} is above Rs. ${ESCALATION_LIMIT}, so it has been sent to our support team for review.`
  );

  return refund;
}

module.exports = { requestRefund, addSystemMessage, RuleError, RETURN_WINDOW_DAYS, ESCALATION_LIMIT };
