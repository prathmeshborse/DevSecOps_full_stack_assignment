// routes/tickets.js - create tickets, list them, read one, chat inside it, staff controls.
const express = require("express");
const mongoose = require("mongoose");
const Ticket = require("../models/Ticket");
const Order = require("../models/Order");
const Message = require("../models/Message");
const Refund = require("../models/Refund");
const Escalation = require("../models/Escalation");
const { protect, customerOnly, staffOnly, validateId } = require("../middleware/auth");
const { chatWithAgent } = require("../services/agent");

const router = express.Router();
router.use(protect); // every route below needs a logged in user

// Helper: loads a ticket and checks the current user is allowed to see it.
// Returns null if the ticket doesn't exist OR belongs to another customer.
async function getAllowedTicket(req) {
  const ticket = await Ticket.findById(req.params.id);
  if (!ticket) return null;
  if (req.user.role !== "staff" && String(ticket.customer) !== req.user.id) return null;
  return ticket;
}

// POST /api/tickets  { category, subject, description, orderId? }  (customers only)
router.post("/", customerOnly, async (req, res) => {
  const { category, subject, description, orderId } = req.body;

  if (!subject || !subject.trim()) return res.status(400).json({ error: "Subject is required" });
  if (!description || !description.trim()) return res.status(400).json({ error: "Description is required" });
  if (!Ticket.schema.path("category").enumValues.includes(category || "other")) {
    return res.status(400).json({ error: "Invalid category" });
  }

  // If an order was picked, make sure it is the customer's own order
  if (orderId) {
    const order = mongoose.isValidObjectId(orderId) ? await Order.findOne({ _id: orderId, customer: req.user.id }) : null;
    if (!order) return res.status(404).json({ error: "Order not found" });
  }

  const ticket = await Ticket.create({
    customer: req.user.id,
    order: orderId || undefined,
    category: category || "other",
    subject,
    description,
  });

  // The description becomes the first message of the conversation
  await Message.create({ ticket: ticket._id, senderType: "customer", senderName: req.user.name, content: description });

  // The AI assistant answers the first message. If the AI fails, the ticket is still created.
  try {
    await chatWithAgent({ user: req.user, ticket });
  } catch (err) {
    console.error("AI first reply failed:", err.message);
  }

  res.status(201).json({ ticket });
});

// GET /api/tickets?status=&priority=&search=
// Customers get their own tickets. Staff get all tickets and can filter/search.
router.get("/", async (req, res) => {
  const filter = req.user.role === "staff" ? {} : { customer: req.user.id };

  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.search) {
    // escape special characters so the search text is treated as plain text, not a pattern
    const safe = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.subject = { $regex: safe, $options: "i" };
  }

  const tickets = await Ticket.find(filter)
    .sort({ updatedAt: -1 })
    .populate("customer", "name email")
    .populate("order", "orderNumber");
  res.json({ tickets });
});

// GET /api/tickets/:id - ticket + conversation + refunds linked to it
router.get("/:id", validateId, async (req, res) => {
  const ticket = await getAllowedTicket(req);
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });

  await ticket.populate([
    { path: "customer", select: "name email" },
    { path: "order" },
  ]);

  const messages = await Message.find({ ticket: ticket._id }).sort({ createdAt: 1 });
  const refunds = await Refund.find({ ticket: ticket._id }).sort({ createdAt: -1 });

  const ticketData = ticket.toObject();
  if (req.user.role !== "staff") delete ticketData.notes; // internal notes stay hidden from customers

  // Staff also see the escalations of this ticket (customers get an empty list)
  const escalations = req.user.role === "staff" ? await Escalation.find({ ticket: ticket._id }).sort({ createdAt: -1 }) : [];

  res.json({ ticket: ticketData, messages, refunds, escalations });
});

// PATCH /api/tickets/:id  { status?, priority? }  (staff only)
router.patch("/:id", validateId, staffOnly, async (req, res) => {
  const ticket = await Ticket.findById(req.params.id);
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });

  const { status, priority } = req.body;
  if (status) {
    if (!Ticket.schema.path("status").enumValues.includes(status)) return res.status(400).json({ error: "Invalid status" });
    ticket.status = status;
  }
  if (priority) {
    if (!Ticket.schema.path("priority").enumValues.includes(priority)) return res.status(400).json({ error: "Invalid priority" });
    ticket.priority = priority;
  }
  await ticket.save();
  res.json({ ticket });
});

// POST /api/tickets/:id/messages  { content }  - customer or staff replies in the conversation
router.post("/:id/messages", validateId, async (req, res) => {
  const ticket = await getAllowedTicket(req);
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  if (ticket.status === "closed") return res.status(400).json({ error: "This ticket is closed" });

  const content = (req.body.content || "").trim();
  if (!content) return res.status(400).json({ error: "Message cannot be empty" });
  if (content.length > 2000) return res.status(400).json({ error: "Message is too long (max 2000 characters)" });

  const message = await Message.create({
    ticket: ticket._id,
    senderType: req.user.role === "staff" ? "staff" : "customer", // decided by the server, not the client
    senderName: req.user.name,
    content,
  });
  ticket.updatedAt = new Date(); // moves the ticket to the top of the list
  await ticket.save();

  res.status(201).json({ message });
});

// POST /api/tickets/:id/chat  { content }  (customers only)
// The customer's message goes to the AI assistant, which can look up orders, check policy,
// request refunds and escalate. Once the ticket is no longer "open" (a human has taken over),
// the message is just saved for the staff member and the AI does not answer.
router.post("/:id/chat", validateId, customerOnly, async (req, res) => {
  const ticket = await getAllowedTicket(req);
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  if (ticket.status === "closed") return res.status(400).json({ error: "This ticket is closed" });

  const content = (req.body.content || "").trim();
  if (!content) return res.status(400).json({ error: "Message cannot be empty" });
  if (content.length > 1000) return res.status(400).json({ error: "Message is too long (max 1000 characters)" });

  // Save the customer's message first, so it is never lost even if the AI fails
  const message = await Message.create({ ticket: ticket._id, senderType: "customer", senderName: req.user.name, content });
  ticket.updatedAt = new Date();
  await ticket.save();

  if (ticket.status !== "open") {
    // The customer answered a "more info" question: put the escalation back to pending so staff see it again
    await Escalation.updateMany({ ticket: ticket._id, status: "more_info" }, { status: "pending" });
    return res.status(201).json({ message, assistantReplied: false });
  }

  // If the AI fails, the error handler returns a clear 503 message (see AgentError in agent.js)
  const reply = await chatWithAgent({ user: req.user, ticket });
  res.status(201).json({ message, reply, assistantReplied: true });
});

// POST /api/tickets/:id/notes  { text }  - internal note, staff only
router.post("/:id/notes", validateId, staffOnly, async (req, res) => {
  const ticket = await Ticket.findById(req.params.id);
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });

  const text = (req.body.text || "").trim();
  if (!text) return res.status(400).json({ error: "Note cannot be empty" });

  ticket.notes.push({ text, authorName: req.user.name });
  await ticket.save();
  res.status(201).json({ notes: ticket.notes });
});

module.exports = router;
