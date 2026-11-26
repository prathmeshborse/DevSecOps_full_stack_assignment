// OrderDetail.jsx - one order with its items, refund progress and the refund request form.
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../AuthContext.jsx";
import Badge from "../components/Badge.jsx";
import RefundForm from "../components/RefundForm.jsx";
import { formatDate, formatMoney } from "../utils.js";

export default function OrderDetail() {
  const { id } = useParams(); // the :id from the URL
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api("/orders/" + id).then(setData).catch((err) => setError(err.message));
  }, [id]);

  useEffect(load, [load]);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading...</p>;

  const { order, refund } = data;
  // Show the refund form only for customers, on delivered orders, when there is no active refund
  const canRequestRefund = user.role === "customer" && order.status === "delivered" && (!refund || !refund.isActive);

  return (
    <>
      <Link to="/" className="muted">← Back</Link>
      <h1>{order.orderNumber} <Badge value={order.status} /></h1>
      <p className="muted">Delivered: {formatDate(order.deliveryDate)}</p>

      <h2>Items</h2>
      <div className="list">
        {order.items.map((item, i) => (
          <div key={i} className="list-item">
            <span>{item.name} <span className="muted">x{item.quantity} · {item.category}</span></span>
            <span>{formatMoney(item.price)}</span>
          </div>
        ))}
        <div className="list-item"><strong>Total</strong><strong>{formatMoney(order.totalAmount)}</strong></div>
      </div>

      <h2>Refund</h2>
      {refund ? (
        <div className="box">
          <p>{formatMoney(refund.amount)} <Badge value={refund.status} /></p>
          <p className="muted">Reason: {refund.reason}</p>
          {refund.status === "pending_review" && <p>Our support team is reviewing this refund.</p>}
          {refund.status === "processed" && <p>This refund has been processed.</p>}
          {refund.status === "rejected" && <p>This refund was rejected. {refund.reviewNote}</p>}
        </div>
      ) : <p className="muted">No refund requested for this order.</p>}

      {canRequestRefund && (
        <>
          <h2>Request a refund</h2>
          <RefundForm order={order} onDone={load} />
        </>
      )}
    </>
  );
}
