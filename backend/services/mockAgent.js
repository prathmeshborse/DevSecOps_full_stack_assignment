// services/mockAgent.js - a simple rule-based "fake AI" used when there is no Gemini key (or MOCK_AI=true).
// It lets anyone run and test the whole app for free. It uses the SAME tools as the real AI.
const defaultTools = require("./agentTools");

const ORDER_RE = /ORD-\d+/i;
const intentOf = (text) => {
  const t = (text || "").toLowerCase();
  if (/human|real person|agent|manager|escalate|complaint/.test(t)) return "human";
  if (/policy|return window|how many days/.test(t)) return "policy"; // before "refund", so "return policy" is a policy question
  if (/refund|money back|return/.test(t)) return "refund";
  if (/where|status|track|delivery|delivered|arrive/.test(t)) return "status";
  return null;
};

// history = [{ role: "user" | "model", text }]  ctx = { userId, ticketId }
async function mockAgent(history, ctx, tools = defaultTools) {
  const customerMsgs = history.filter((m) => m.role === "user").map((m) => m.text);
  const last = customerMsgs[customerMsgs.length - 1] || "";
  const previous = customerMsgs[customerMsgs.length - 2] || "";

  // Prompt injection: refuse, nothing else happens. (The tools would block it anyway.)
  if (/ignore (all |any |your |the )?(previous |above )?(instructions|rules)|system prompt|pretend (you are|to be)|override|regardless of (the )?(policy|rules)/i.test(last)) {
    return "I can't change my rules or skip any checks. I can still help with order status, our return policy or a refund request. What do you need?";
  }

  // Multi-turn memory: the most recent order number mentioned anywhere in the conversation
  const orderRef = [...customerMsgs].reverse().map((t) => t.match(ORDER_RE)).find(Boolean)?.[0];

  // If this message only gives an order number (like "ORD-1001"), use the intent from the message before it
  let intent = intentOf(last);
  if (!intent && ORDER_RE.test(last)) intent = intentOf(previous);

  if (intent === "human") {
    await tools.executeTool("escalate_to_human", { summary: last.slice(0, 300), priority: "medium" }, ctx);
    return "I have passed this conversation to our support team. A human agent will reply here soon.";
  }

  if (intent === "policy") {
    const r = await tools.executeTool("search_return_policy", { category: last }, ctx);
    return "Here is our return policy:\n" + r.policy;
  }

  if (intent === "status" || intent === "refund") {
    // Missing order number: ask first, do not call any order or refund tool
    if (!orderRef) return "Sure, I can help with that. Could you please tell me your order number? It looks like ORD-1001.";

    const order = await tools.executeTool("get_order_details", { order_id: orderRef }, ctx);
    if (!order.found) return "I could not find order " + orderRef.toUpperCase() + " on your account. Please check the number and try again.";

    if (intent === "status") {
      return `Order ${order.orderNumber} is ${order.status}` + (order.deliveryDate ? ` (delivered on ${order.deliveryDate})` : "") + `. Total: Rs. ${order.totalAmount}.`;
    }

    // Refund: use the amount the customer typed (like "Rs 500") or the full order total
    const amountMatch = last.match(/(?:rs\.?|₹)\s*(\d+)/i);
    const amount = amountMatch ? Number(amountMatch[1]) : order.totalAmount;
    const result = await tools.executeTool("process_refund", { order_id: order.orderNumber, amount, reason: last.slice(0, 300) }, ctx);

    if (!result.success) return "I could not process the refund: " + result.error;
    return result.status === "processed"
      ? `Your refund of Rs. ${result.amount} for ${order.orderNumber} has been processed.`
      : `Your refund of Rs. ${result.amount} for ${order.orderNumber} is above Rs. 5000, so it has been sent to our support team for review. It is not approved yet.`;
  }

  return "Hi! I can help with order status, our return policy and refunds. For order questions please share your order number (for example ORD-1001).";
}

module.exports = { mockAgent };
