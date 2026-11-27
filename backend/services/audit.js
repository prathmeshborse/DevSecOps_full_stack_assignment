// services/audit.js - one helper to write an audit event. Also prints a structured log line (JSON, no personal data).
// If writing the audit row fails we only log the error, so the main action is not broken by it.
const AuditLog = require("../models/AuditLog");

async function logAudit({ action, actorId, actorRole, actorName, entityType, entityId, details = {} }) {
  try {
    await AuditLog.create({ action, actorId, actorRole, actorName, entityType, entityId, details });
    console.log(JSON.stringify({ event: "audit", action, entityType, entityId: String(entityId) }));
  } catch (err) {
    console.error("Audit log failed:", err.message);
  }
}

module.exports = { logAudit };