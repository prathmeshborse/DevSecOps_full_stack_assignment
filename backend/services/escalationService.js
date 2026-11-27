// services/escalationService.js - creates escalation records (used by refundService and the AI tool).
const Escalation = require("../models/Escalation");
const Ticket = require("../models/Ticket");
const { logAudit } = require("./audit");

const RANK = { low: 1, medium: 2, high: 3 };

// Creates an escalation. If one already exists for the same refund / same ticket we return that one,
// so repeated requests or AI retries do not create duplicates.
async function createEscalation({ ticketId, refund, summary, priority = "medium", source }) {
  const existing = await Escalation.findOne(
    refund ? { refund: refund._id } : { ticket: ticketId, status: { $in: ["pending", "more_info"] } }
  );
  if (existing) return existing;

  const escalation = await Escalation.create({
    ticket: ticketId || undefined,
    refund: refund ? refund._id : undefined,
    summary: String(summary).slice(0, 500),
    priority,
    source,
  });

  // Raise the ticket priority if this escalation is more urgent (never lowers it)
  if (ticketId) {
    const ticket = await Ticket.findById(ticketId);
    if (ticket && RANK[priority] > RANK[ticket.priority]) {
      ticket.priority = priority;
      await ticket.save();
    }
  }

  await logAudit({
    action: "escalation.created",
    actorRole: source === "ai" ? "ai" : "system",
    actorName: source === "ai" ? "Support Assistant" : "System",
    entityType: "escalation",
    entityId: escalation._id,
    details: { summary: escalation.summary, priority, source },
  });
  return escalation;
}

module.exports = { createEscalation };
