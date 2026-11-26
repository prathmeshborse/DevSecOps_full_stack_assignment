// NewTicket.jsx - form to create a support ticket (category, subject, description, optional order).
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";

export default function NewTicket() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [form, setForm] = useState({ category: "order", subject: "", description: "", orderId: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const setField = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  // Load the customer's orders for the optional dropdown
  useEffect(() => {
    api("/orders").then((d) => setOrders(d.orders)).catch(() => {}); // dropdown is optional, ignore errors
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!form.subject.trim() || !form.description.trim()) return setError("Subject and description are required.");
    setSaving(true);
    try {
      const data = await api("/tickets", { method: "POST", body: { ...form, orderId: form.orderId || undefined } });
      navigate("/tickets/" + data.ticket._id); // open the new ticket
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <div className="narrow">
      <h1>New ticket</h1>
      <form onSubmit={handleSubmit} className="form">
        <label>Category
          <select value={form.category} onChange={setField("category")}>
            <option value="order">Order</option>
            <option value="delivery">Delivery</option>
            <option value="refund">Refund</option>
            <option value="payment">Payment</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>Order (optional)
          <select value={form.orderId} onChange={setField("orderId")}>
            <option value="">No specific order</option>
            {orders.map((o) => <option key={o._id} value={o._id}>{o.orderNumber}</option>)}
          </select>
        </label>
        <label>Subject<input value={form.subject} onChange={setField("subject")} /></label>
        <label>Description<textarea rows="5" value={form.description} onChange={setField("description")} /></label>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={saving}>{saving ? "Creating..." : "Create ticket"}</button>
      </form>
    </div>
  );
}
