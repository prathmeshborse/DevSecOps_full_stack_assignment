// StaffDashboard.jsx - staff home with three tabs:
//   Tickets (search + filters), Escalations (approve / reject / ask for more info / resolve), Audit log (history of actions)
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import Badge from "../components/Badge.jsx";
import Tabs from "../components/Tabs.jsx";
import { formatDate, formatMoney, formatTime, label } from "../utils.js";

const isActive = (e) => e.status === "pending" || e.status === "more_info";

export default function StaffDashboard() {
  const [tickets, setTickets] = useState([]);
  const [escalations, setEscalations] = useState([]);
  const [logs, setLogs] = useState([]);
  const [tab, setTab] = useState("tickets");
  const [filters, setFilters] = useState({ search: "", status: "", priority: "" });
  const [scope, setScope] = useState("active"); // escalations: "active" or "all"
  const [notes, setNotes] = useState({}); // note typed for each escalation, by escalation id
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Loads tickets using the current filters. Runs again whenever a filter changes.
  const loadTickets = useCallback(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => value && params.set(key, value));
    return api("/tickets?" + params.toString())
      .then((d) => setTickets(d.tickets))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [filters]);

  const loadEscalations = useCallback(() => {
    const query = scope === "active" ? "?status=pending,more_info" : "";
    api("/escalations" + query).then((d) => setEscalations(d.escalations)).catch((err) => setError(err.message));
  }, [scope]);

  useEffect(() => { loadTickets(); }, [loadTickets]);
  useEffect(() => { loadEscalations(); }, [loadEscalations]);

  // The audit log is loaded only when its tab is opened
  useEffect(() => {
    if (tab === "audit") api("/audit?limit=100").then((d) => setLogs(d.logs)).catch((err) => setError(err.message));
  }, [tab]);

  // One function for all staff actions on an escalation: approve, reject, request_info, resolve
  async function act(escalationId, action) {
    setError("");
    try {
      await api("/escalations/" + escalationId, { method: "PATCH", body: { action, note: notes[escalationId] || "" } });
      setNotes({ ...notes, [escalationId]: "" });
      loadEscalations();
    } catch (err) {
      setError(err.message); // e.g. "Please write what information you need from the customer"
    }
  }

  const setFilter = (field) => (e) => setFilters({ ...filters, [field]: e.target.value });
  const activeCount = escalations.filter(isActive).length;

  return (
    <>
      <h1>Support dashboard</h1>
      {error && <p className="error">{error}</p>}

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "tickets", label: "Tickets", count: tickets.length },
          { key: "escalations", label: "Escalations", count: activeCount },
          { key: "audit", label: "Audit log" },
        ]}
      />

      {/* ---------------- TICKETS TAB ---------------- */}
      {tab === "tickets" && (
        <>
          <div className="row-gap filters">
            <input placeholder="Search subject..." value={filters.search} onChange={setFilter("search")} />
            <select value={filters.status} onChange={setFilter("status")}>
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
            <select value={filters.priority} onChange={setFilter("priority")}>
              <option value="">All priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          {loading ? <p className="muted">Loading...</p> : tickets.length === 0 ? <p className="muted">No tickets match these filters.</p> : (
            <div className="list" style={{ marginTop: "0.75rem" }}>
              {tickets.map((t) => (
                <Link key={t._id} to={"/tickets/" + t._id} className="list-item">
                  <span><strong>{t.subject}</strong> <span className="muted">{t.customer.name} · {formatDate(t.updatedAt)}</span></span>
                  <span><Badge value={t.priority} /> <Badge value={t.status} /></span>
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      {/* ---------------- ESCALATIONS TAB ---------------- */}
      {tab === "escalations" && (
        <>
          <div className="row-gap">
            <label>Show
              <select value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="active">Needs action</option>
                <option value="all">All (including closed)</option>
              </select>
            </label>
          </div>

          {escalations.length === 0 && <p className="muted">Nothing to review right now.</p>}

          {escalations.map((e) => {
            const refundPending = e.refund && e.refund.status === "pending_review";
            return (
              <div key={e._id} className="box">
                <p>
                  <Badge value={e.priority} /> <Badge value={e.status} />{" "}
                  <span className="muted small">{e.source === "ai" ? "Passed on by the AI assistant" : "Refund above Rs. 5000"} · {formatDate(e.createdAt)}</span>
                </p>
                <p>{e.summary}</p>
                {e.refund && (
                  <p className="muted">
                    Refund {formatMoney(e.refund.amount)} for {e.refund.order.orderNumber} ({label(e.refund.status)}) · Reason: {e.refund.reason}
                  </p>
                )}
                {e.ticket && (
                  <p>
                    <Link to={"/tickets/" + e.ticket._id}>{e.ticket.subject}</Link>
                    {e.ticket.customer && <span className="muted"> · {e.ticket.customer.name}</span>}
                  </p>
                )}
                {e.assignedTo && <p className="muted small">Handled by {e.assignedTo.name}</p>}

                {isActive(e) ? (
                  <>
                    <input
                      placeholder="Note (required when asking the customer for more info)"
                      value={notes[e._id] || ""}
                      onChange={(ev) => setNotes({ ...notes, [e._id]: ev.target.value })}
                    />
                    <div className="row-gap">
                      {refundPending && <button className="btn" onClick={() => act(e._id, "approve")}>Approve refund</button>}
                      {refundPending && <button className="btn btn-light" onClick={() => act(e._id, "reject")}>Reject refund</button>}
                      {e.ticket && <button className="btn btn-light" onClick={() => act(e._id, "request_info")}>Request more info</button>}
                      {!refundPending && <button className="btn btn-light" onClick={() => act(e._id, "resolve")}>Mark resolved</button>}
                    </div>
                  </>
                ) : (
                  e.internalNote && <p className="muted small">Note: {e.internalNote}</p>
                )}
              </div>
            );
          })}
        </>
      )}

      {/* ---------------- AUDIT LOG TAB ---------------- */}
      {tab === "audit" && (
        logs.length === 0 ? <p className="muted">No audit events yet.</p> : (
          <div className="list">
            {logs.map((l) => (
              <div key={l._id} className="list-item">
                <span>
                  <strong>{l.action}</strong>{" "}
                  <span className="muted">by {l.actorId ? l.actorId.name : l.actorName} ({l.actorRole})</span>
                  <br />
                  <span className="muted small">{Object.entries(l.details || {}).map(([k, v]) => `${k}: ${v}`).join(" · ")}</span>
                </span>
                <span className="muted small">{formatTime(l.createdAt)}</span>
              </div>
            ))}
          </div>
        )
      )}
    </>
  );
}
