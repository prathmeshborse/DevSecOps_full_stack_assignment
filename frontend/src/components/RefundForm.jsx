// RefundForm.jsx - lets a customer ask for a refund. Used on the order page and the ticket page.
// Props: order (the order object), ticketId (optional), onDone (called after the request finishes).
import { useState } from "react";
import { api } from "../api.js";

export default function RefundForm({ order, ticketId, onDone }) {
  const [amount, setAmount] = useState(order.totalAmount);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!reason.trim()) return setError("Please write a reason."); // quick check, the backend checks again
    setSaving(true);
    try {
      await api("/refunds", { method: "POST", body: { orderId: order._id, ticketId, amount: Number(amount), reason } });
      onDone(); // parent page reloads its data
    } catch (err) {
      setError(err.message); // e.g. "return window has closed"
      onDone(); // reload anyway, because the ticket chat may have a new system note
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <label>
        Refund amount (₹)
        <input type="number" min="1" max={order.totalAmount} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <label>
        Reason
        <textarea rows="3" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why do you want a refund?" />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={saving}>{saving ? "Sending..." : "Request refund"}</button>
    </form>
  );
}
