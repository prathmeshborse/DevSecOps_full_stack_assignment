// Dashboard.jsx - customer home. Orders, tickets and refunds each have their own tab,
// so the page shows one list at a time instead of everything stacked.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import Badge from "../components/Badge.jsx";
import Tabs from "../components/Tabs.jsx";
import { formatDate, formatMoney } from "../utils.js";

export default function Dashboard() {
  const [orders, setOrders] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [tab, setTab] = useState("orders"); // which tab is open
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load all three lists at once when the page opens
  useEffect(() => {
    Promise.all([api("/orders"), api("/tickets"), api("/refunds")])
      .then(([o, t, r]) => {
        setOrders(o.orders);
        setTickets(t.tickets);
        setRefunds(r.refunds);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="muted">Loading...</p>;
  if (error) return <p className="error">{error}</p>;

  return (
    <>
      <div className="row-between">
        <h1>My dashboard</h1>
        <Link to="/tickets/new" className="btn">New ticket</Link>
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "orders", label: "Orders", count: orders.length },
          { key: "tickets", label: "Tickets", count: tickets.length },
          { key: "refunds", label: "Refunds", count: refunds.length },
        ]}
      />

      {tab === "orders" && (
        orders.length === 0 ? <p className="muted">You have no orders yet.</p> : (
          <div className="list">
            {orders.map((o) => (
              <Link key={o._id} to={"/orders/" + o._id} className="list-item">
                <span><strong>{o.orderNumber}</strong> <span className="muted">{o.items.map((i) => i.name).join(", ")}</span></span>
                <span>{formatMoney(o.totalAmount)} <Badge value={o.status} /></span>
              </Link>
            ))}
          </div>
        )
      )}

      {tab === "tickets" && (
        tickets.length === 0 ? <p className="muted">No tickets yet. Create one if you need help.</p> : (
          <div className="list">
            {tickets.map((t) => (
              <Link key={t._id} to={"/tickets/" + t._id} className="list-item">
                <span><strong>{t.subject}</strong> <span className="muted">{formatDate(t.createdAt)}</span></span>
                <Badge value={t.status} />
              </Link>
            ))}
          </div>
        )
      )}

      {tab === "refunds" && (
        refunds.length === 0 ? <p className="muted">No refund requests yet.</p> : (
          <div className="list">
            {refunds.map((r) => (
              <Link key={r._id} to={"/orders/" + r.order._id} className="list-item">
                <span><strong>{r.order.orderNumber}</strong> <span className="muted">{formatDate(r.createdAt)}</span></span>
                <span>{formatMoney(r.amount)} <Badge value={r.status} /></span>
              </Link>
            ))}
          </div>
        )
      )}
    </>
  );
}
