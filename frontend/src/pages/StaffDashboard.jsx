// StaffDashboard.jsx - staff home: refunds waiting for approval + all tickets with search and filters.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import Badge from "../components/Badge.jsx";
import { formatDate, formatMoney } from "../utils.js";

export default function StaffDashboard() {
  const [tickets, setTickets] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [filters, setFilters] = useState({ search: "", status: "", priority: "" });
  const [notes, setNotes] = useState({}); // review note typed for each refund, by refund id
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

  const loadRefunds = useCallback(() => {
    api("/refunds?status=pending_review").then((d) => setRefunds(d.refunds)).catch((err) => setError(err.message));
  }, []);

  useEffect(() => { loadTickets(); }, [loadTickets]);
  useEffect(() => { loadRefunds(); }, [loadRefunds]);

  // Approve or reject a refund that was sent for review
  async function review(refundId, decision) {
    setError("");
    try {
      await api(`/refunds/${refundId}/review`, { method: "PATCH", body: { decision, note: notes[refundId] || "" } });
      loadRefunds();
    } catch (err) {
      setError(err.message);
    }
  }

  const setFilter = (field) => (e) => setFilters({ ...filters, [field]: e.target.value });

  return (
    <>
      <h1>Support dashboard</h1>
      {error && <p className="error">{error}</p>}

      <h2>Refunds waiting for review</h2>
      {refunds.length === 0 ? <p className="muted">Nothing to review right now.</p> : refunds.map((r) => (
        <div key={r._id} className="box">
          <p>
            <strong>{formatMoney(r.amount)}</strong> for {r.order.orderNumber} (order total {formatMoney(r.order.totalAmount)}){" "}
            <span className="muted">by {r.requestedBy.name} on {formatDate(r.createdAt)}</span>
          </p>
          <p className="muted">Reason: {r.reason}</p>
          {r.ticket && <p><Link to={"/tickets/" + r.ticket}>Open ticket</Link></p>}
          <input placeholder="Note for the customer (optional)" value={notes[r._id] || ""} onChange={(e) => setNotes({ ...notes, [r._id]: e.target.value })} />
          <div className="row-gap">
            <button className="btn" onClick={() => review(r._id, "approve")}>Approve</button>
            <button className="btn btn-light" onClick={() => review(r._id, "reject")}>Reject</button>
          </div>
        </div>
      ))}

      <h2>Tickets</h2>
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
        <div className="list">
          {tickets.map((t) => (
            <Link key={t._id} to={"/tickets/" + t._id} className="list-item">
              <span><strong>{t.subject}</strong> <span className="muted">{t.customer.name} · {formatDate(t.updatedAt)}</span></span>
              <span><Badge value={t.priority} /> <Badge value={t.status} /></span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
