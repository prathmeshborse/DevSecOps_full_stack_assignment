// TicketDetail.jsx - one ticket, split into tabs so the page is not one long scroll:
//   Details = request, order, refund (and staff controls)   Chat = conversation   Notes = internal notes (staff only)
// The chat is NOT opened automatically. The customer opens it from the "Chat" tab or the button on Details.
// Customers chat with the AI assistant (/chat). Staff reply as humans (/messages).
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../AuthContext.jsx";
import Badge from "../components/Badge.jsx";
import RefundForm from "../components/RefundForm.jsx";
import Tabs from "../components/Tabs.jsx";
import { formatDate, formatMoney, formatTime } from "../utils.js";

export default function TicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const isStaff = user.role === "staff";

  const [data, setData] = useState(null); // { ticket, messages, refunds }
  const [error, setError] = useState("");
  const [tab, setTab] = useState("details"); // the page always opens on Details
  const [reply, setReply] = useState("");
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState("");
  const [sending, setSending] = useState(false); // true while waiting for the AI assistant to answer
  const chatRef = useRef(null); // the scrollable chat box

  const load = useCallback(() => {
    api("/tickets/" + id).then(setData).catch((err) => setError(err.message));
  }, [id]);

  useEffect(load, [load]);

  // Whenever the chat tab opens or new messages arrive, scroll the chat box to the newest message
  useEffect(() => {
    if (tab === "chat" && chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [tab, data]);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading...</p>;

  const { ticket, messages, refunds } = data;
  const escalations = data.escalations || []; // only staff receive these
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

  const tabs = [
    { key: "details", label: "Details" },
    { key: "chat", label: "Chat", count: messages.length },
    ...(isStaff ? [{ key: "notes", label: "Notes", count: ticket.notes.length }] : []),
  ];

  return (
    <>
      <Link to="/" className="muted">← Back</Link>
      <h1>{ticket.subject}</h1>
      <p>
        <Badge value={ticket.status} /> <Badge value={ticket.priority} />{" "}
        <span className="muted">{ticket.category}{isStaff && <> · from {ticket.customer.name}</>}</span>
      </p>

      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {actionError && <p className="error">{actionError}</p>}

      {/* ---------------- DETAILS TAB ---------------- */}
      {tab === "details" && (
        <>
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

          {/* Staff: escalations raised for this ticket (they are handled from the dashboard) */}
          {isStaff && escalations.length > 0 && (
            <>
              <h2>Escalation</h2>
              {escalations.map((e) => (
                <div key={e._id} className="box">
                  <p><Badge value={e.priority} /> <Badge value={e.status} /></p>
                  <p>{e.summary}</p>
                  <p className="muted small">Decide it in the Escalations tab of the support dashboard.</p>
                </div>
              ))}
            </>
          )}

          <h2>{isStaff ? "Customer request" : "Your request"}</h2>
          <div className="box">
            <p className="muted small">Created {formatDate(ticket.createdAt)}</p>
            <p>{ticket.description}</p>
          </div>

          {/* Customers: opt-in chat button (the chat does not open on its own) */}
          {!isStaff && ticket.status !== "closed" && (
            <div className="box row-between">
              <span>
                {ticket.status === "open"
                  ? "Need quick help? Our AI assistant can check your order and handle refunds."
                  : "A support agent is handling this ticket. You can reply in the chat."}
              </span>
              <button className="btn btn-light" onClick={() => setTab("chat")}>Open chat</button>
            </div>
          )}

          {ticket.order && (
            <>
              <h2>Order</h2>
              <div className="box">
                <p><Link to={"/orders/" + ticket.order._id}><strong>{ticket.order.orderNumber}</strong></Link> <Badge value={ticket.order.status} /></p>
                <p className="muted">Total {formatMoney(ticket.order.totalAmount)} · Delivered {formatDate(ticket.order.deliveryDate)}</p>
              </div>
            </>
          )}

          <h2>Refund</h2>
          {refunds.length === 0 && <p className="muted">No refund for this ticket.</p>}
          {refunds.map((r) => (
            <div key={r._id} className="box">
              {formatMoney(r.amount)} <Badge value={r.status} />
              <p className="muted">Reason: {r.reason}</p>
            </div>
          ))}
          {/* Customers can request a refund here if the ticket has a delivered order and no active refund */}
          {!isStaff && ticket.order && ticket.order.status === "delivered" && !activeRefund && (
            <>
              <h3>Request a refund for {ticket.order.orderNumber}</h3>
              <RefundForm order={ticket.order} ticketId={ticket._id} onDone={load} />
            </>
          )}
        </>
      )}

      {/* ---------------- CHAT TAB ---------------- */}
      {tab === "chat" && (
        <>
          {!isStaff && ticket.status === "open" && (
            <p className="muted small">Our AI assistant replies instantly. Type "talk to a human" to reach our support team.</p>
          )}
          {!isStaff && ticket.status === "in_progress" && (
            <p className="muted small">A support agent is handling this ticket and will reply here.</p>
          )}

          <div className="chat-box" ref={chatRef}>
            <div className="chat">
              {messages.map((m) => (
                <div key={m._id} className={"bubble bubble-" + m.senderType}>
                  <div className="bubble-head">{m.senderName || m.senderType} · {formatTime(m.createdAt)}</div>
                  {/* React escapes text automatically, so user messages can't inject HTML */}
                  <div>{m.content}</div>
                </div>
              ))}
              {sending && !isStaff && ticket.status === "open" && <p className="muted small">Assistant is typing...</p>}
            </div>
          </div>

          {ticket.status === "closed" ? <p className="muted">This ticket is closed.</p> : (
            <form onSubmit={sendReply} className="form">
              <textarea rows="3" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a message..." />
              <button className="btn" disabled={sending}>{sending ? "Sending..." : "Send"}</button>
            </form>
          )}
        </>
      )}

      {/* ---------------- NOTES TAB (staff only, the backend never sends notes to customers) ---------------- */}
      {tab === "notes" && isStaff && (
        <>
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
