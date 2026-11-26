// TicketDetail.jsx - one ticket: conversation, reply box, refund info.
// Customers can chat and request a refund. Staff can also change status/priority and add internal notes.
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../AuthContext.jsx";
import Badge from "../components/Badge.jsx";
import RefundForm from "../components/RefundForm.jsx";
import { formatMoney, formatTime } from "../utils.js";

export default function TicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const isStaff = user.role === "staff";

  const [data, setData] = useState(null); // { ticket, messages, refunds }
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState("");
  const [sending, setSending] = useState(false); // true while waiting for the AI assistant to answer

  const load = useCallback(() => {
    api("/tickets/" + id).then(setData).catch((err) => setError(err.message));
  }, [id]);

  useEffect(load, [load]);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading...</p>;

  const { ticket, messages, refunds } = data;
  const activeRefund = refunds.find((r) => r.isActive);

  // Send a chat message.
  // Customers use /chat: the message goes to the AI assistant, which answers (and may process a refund).
  // Staff use /messages: a normal reply from a human.
  async function sendReply(e) {
    e.preventDefault();
    if (!reply.trim() || sending) return;
    setActionError("");
    setSending(true);
    try {
      const path = isStaff ? "messages" : "chat";
      await api(`/tickets/${id}/${path}`, { method: "POST", body: { content: reply } });
      setReply("");
    } catch (err) {
      setActionError(err.message); // for example "The support assistant is unavailable right now..."
    } finally {
      setSending(false);
      load(); // reload either way: the customer's message is saved even if the AI failed
    }
  }

  // Staff: change status or priority. "changes" looks like { status: "resolved" }
  async function updateTicket(changes) {
    setActionError("");
    try {
      await api("/tickets/" + id, { method: "PATCH", body: changes });
      load();
    } catch (err) {
      setActionError(err.message);
    }
  }

  // Staff: add an internal note
  async function addNote(e) {
    e.preventDefault();
    if (!note.trim()) return;
    setActionError("");
    try {
      await api(`/tickets/${id}/notes`, { method: "POST", body: { text: note } });
      setNote("");
      load();
    } catch (err) {
      setActionError(err.message);
    }
  }

  return (
    <>
      <Link to="/" className="muted">← Back</Link>
      <h1>{ticket.subject}</h1>
      <p>
        <Badge value={ticket.status} /> <Badge value={ticket.priority} />{" "}
        <span className="muted">
          {ticket.category}
          {ticket.order && <> · order <Link to={"/orders/" + ticket.order._id}>{ticket.order.orderNumber}</Link></>}
          {isStaff && <> · from {ticket.customer.name}</>}
        </span>
      </p>

      {/* Staff controls */}
      {isStaff && (
        <div className="box row-gap">
          <label>Status
            <select value={ticket.status} onChange={(e) => updateTicket({ status: e.target.value })}>
              <option value="open">open</option>
              <option value="in_progress">in progress</option>
              <option value="resolved">resolved</option>
              <option value="closed">closed</option>
            </select>
          </label>
          <label>Priority
            <select value={ticket.priority} onChange={(e) => updateTicket({ priority: e.target.value })}>
              <option value="low">low</option>
              <option value="medium">medium</option>
              <option value="high">high</option>
            </select>
          </label>
        </div>
      )}

      {/* Conversation */}
      <h2>Conversation</h2>
      <div className="chat">
        {messages.map((m) => (
          <div key={m._id} className={"bubble bubble-" + m.senderType}>
            <div className="bubble-head">{m.senderName || m.senderType} · {formatTime(m.createdAt)}</div>
            {/* React escapes text automatically, so user messages can't inject HTML */}
            <div>{m.content}</div>
          </div>
        ))}
      </div>

      {/* Tell the customer who they are talking to */}
      {!isStaff && ticket.status === "open" && (
        <p className="muted small">Our AI assistant replies instantly. Type "talk to a human" to reach our support team.</p>
      )}
      {!isStaff && ticket.status === "in_progress" && (
        <p className="muted small">A support agent is handling this ticket and will reply here.</p>
      )}
      {sending && !isStaff && ticket.status === "open" && <p className="muted">Assistant is typing...</p>}

      {ticket.status === "closed" ? <p className="muted">This ticket is closed.</p> : (
        <form onSubmit={sendReply} className="form">
          <textarea rows="3" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a message..." />
          <button className="btn" disabled={sending}>{sending ? "Sending..." : "Send"}</button>
        </form>
      )}
      {actionError && <p className="error">{actionError}</p>}

      {/* Refund section */}
      <h2>Refund</h2>
      {refunds.length === 0 && <p className="muted">No refund for this ticket.</p>}
      {refunds.map((r) => (
        <div key={r._id} className="box">
          {formatMoney(r.amount)} <Badge value={r.status} />
          <p className="muted">Reason: {r.reason}</p>
        </div>
      ))}
      {/* Customers can request a refund here if the ticket has an order and none is active */}
      {!isStaff && ticket.order && ticket.order.status === "delivered" && !activeRefund && (
        <>
          <h3>Request a refund for {ticket.order.orderNumber}</h3>
          <RefundForm order={ticket.order} ticketId={ticket._id} onDone={load} />
        </>
      )}

      {/* Internal notes (staff only, backend doesn't send them to customers) */}
      {isStaff && (
        <>
          <h2>Internal notes</h2>
          {ticket.notes.length === 0 && <p className="muted">No notes yet.</p>}
          {ticket.notes.map((n) => (
            <div key={n._id} className="box note">
              <div className="bubble-head">{n.authorName} · {formatTime(n.createdAt)}</div>
              {n.text}
            </div>
          ))}
          <form onSubmit={addNote} className="form">
            <textarea rows="2" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note only staff can see..." />
            <button className="btn btn-light">Add note</button>
          </form>
        </>
      )}
    </>
  );
}
