// services/agentTools.js - the 4 tools the AI assistant can use.
// IMPORTANT SAFETY IDEA: the logged-in customer id and the ticket id come from the SERVER (ctx),
// never from the AI. So the AI cannot look at another customer's order or refund for someone else.
// All refund rules are still checked by requestRefund(), the AI only asks for it.
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Order = require("../models/Order");
const Refund = require("../models/Refund");
const Ticket = require("../models/Ticket");
const { requestRefund, addSystemMessage } = require("./refundService");
const { createEscalation } = require("./escalationService");

// ---- Tool descriptions that are sent to Gemini so it knows what it can call ----
const toolDeclarations = [
  {
    name: "get_order_details",
    description: "Get status, delivery date, items, prices and refund status of ONE of the customer's orders. Needs an order number like ORD-1001.",
    parameters: {
      type: "object",
      properties: { order_id: { type: "string", description: "Order number, for example ORD-1001" } },
      required: ["order_id"],
    },
  },
  {
    name: "search_return_policy",
    description: "Look up the return and refund policy text for an item category.",
    parameters: {
      type: "object",
      properties: { category: { type: "string", description: "electronics, footwear, clothing, accessories or general" } },
      required: ["category"],
    },
  },
  {
    name: "process_refund",
    description: "Request a refund for an order. The server checks all rules, so the result is the truth. Only call this when the customer clearly wants a refund and you know the order number, amount and reason.",
    parameters: {
      type: "object",
      properties: {
        order_id: { type: "string", description: "Order number, for example ORD-1001" },
        amount: { type: "number", description: "Refund amount in rupees" },
        reason: { type: "string", description: "Reason given by the customer" },
      },
      required: ["order_id", "amount", "reason"],
    },
  },
  {
    name: "escalate_to_human",
    description: "Pass this conversation to a human support agent. Use it when the customer asks for a person, is upset, or you cannot solve the problem.",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Short summary of the problem for the support agent" },
        priority: { type: "string", description: "low, medium or high" },
      },
      required: ["summary", "priority"],
    },
  },
];

// Finds an order by order number (ORD-1001) or id, but ONLY if it belongs to this customer.
async function findOwnOrder(ctx, ref) {
  const text = String(ref || "").trim();
  if (!text) return null;
  const query = mongoose.isValidObjectId(text) ? { _id: text } : { orderNumber: text.toUpperCase() };
  return Order.findOne({ ...query, customer: ctx.userId });
}

const NOT_FOUND = { found: false, error: "No order with that number was found on this customer's account." };

// ---- Tool 1: order details (safe fields only) ----
async function getOrderDetails(ctx, args) {
  const order = await findOwnOrder(ctx, args.order_id);
  if (!order) return NOT_FOUND;
  const refund = await Refund.findOne({ order: order._id }).sort({ createdAt: -1 });
  return {
    found: true,
    orderNumber: order.orderNumber,
    status: order.status,
    deliveryDate: order.deliveryDate ? order.deliveryDate.toISOString().slice(0, 10) : null,
    totalAmount: order.totalAmount,
    items: order.items.map((i) => ({ name: i.name, category: i.category, price: i.price, quantity: i.quantity })),
    refund: refund ? { status: refund.status, amount: refund.amount } : null,
  };
}

// ---- Tool 2: policy lookup (simple keyword retrieval from a local text file) ----
// The file is split into sections that start with "## name". We return "general" plus the matching category.
function searchReturnPolicy(ctx, args) {
  const file = fs.readFileSync(path.join(__dirname, "../data/return_policy.md"), "utf8");
  const sections = file.split(/^## /m).filter(Boolean).map((s) => {
    const [title, ...lines] = s.split("\n");
    return { title: title.trim().toLowerCase(), text: lines.join("\n").trim() };
  });
  const wanted = String(args.category || "").toLowerCase();
  const matched = sections.filter((s) => s.title === "general" || wanted.includes(s.title) || s.title.includes(wanted));
  return { policy: matched.map((s) => `[${s.title}]\n${s.text}`).join("\n\n") };
}

// ---- Tool 3: refund (all checking happens inside requestRefund) ----
async function processRefund(ctx, args) {
  const order = await findOwnOrder(ctx, args.order_id);
  if (!order) return { success: false, error: NOT_FOUND.error };
  try {
    const refund = await requestRefund({
      userId: ctx.userId,
      orderId: order._id,
      ticketId: ctx.ticketId,
      amount: args.amount,
      reason: args.reason,
      source: "ai", // for the audit log
    });
    return {
      success: true,
      status: refund.status,
      amount: refund.amount,
      message:
        refund.status === "processed"
          ? "Refund processed."
          : "The amount is above Rs. 5000, so it was sent to the support team for review. It is NOT approved yet.",
    };
  } catch (err) {
    if (err.status) return { success: false, error: err.message }; // a normal rule said no (window expired, duplicate...)
    throw err; // real failure, handled in executeTool
  }
}

// ---- Tool 4: escalate. Creates an escalation record for staff, sets the ticket priority and hands the chat to a human ----
async function escalateToHuman(ctx, args) {
  const priority = ["low", "medium", "high"].includes(args.priority) ? args.priority : "medium";
  const summary = String(args.summary || "").slice(0, 500) || "Customer asked for a human agent.";

  // createEscalation also raises the ticket priority and writes the audit log
  await createEscalation({ ticketId: ctx.ticketId, summary, priority, source: "ai" });

  const ticket = await Ticket.findById(ctx.ticketId);
  ticket.status = "in_progress"; // from now on the customer talks to a human (see /chat route)
  await ticket.save();
  await addSystemMessage(ticket._id, "This conversation was passed to our support team. An agent will reply here.");
  return { success: true, message: "The conversation was passed to a human agent." };
}

const tools = {
  get_order_details: getOrderDetails,
  search_return_policy: searchReturnPolicy,
  process_refund: processRefund,
  escalate_to_human: escalateToHuman,
};

// Runs one tool by name. If something breaks we return an honest error, so the AI never claims success.
async function executeTool(name, args, ctx) {
  console.log(JSON.stringify({ event: "tool_call", tool: name, ticket: String(ctx.ticketId) })); // no personal data in logs
  if (!tools[name]) return { error: "Unknown tool" };
  try {
    return await tools[name](ctx, args || {});
  } catch (err) {
    console.error("Tool failed:", name, err.message);
    return { success: false, error: "The system had a problem. The action was NOT completed." };
  }
}

module.exports = { toolDeclarations, executeTool };
