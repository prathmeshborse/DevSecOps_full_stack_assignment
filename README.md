# Support Desk (React + Express + MongoDB)

A simple e-commerce support app. Customers raise tickets, chat with support, and request refunds.
Support staff review tickets and approve or reject big refunds.

Each ticket has an **AI support assistant** (Google Gemini) that answers the customer, looks up orders,
checks the return policy, requests refunds and passes the case to a human when needed.

## What you need
- Node.js 18 or newer
- MongoDB running locally (or a free MongoDB Atlas connection string)

## Setup

### 1. Backend
```
cd backend
npm install
cp .env.example .env     # then edit .env (set MONGO_URI and JWT_SECRET)
npm run seed             # creates demo users and orders
npm run dev              # starts the API on http://localhost:5000
```

### 2. Frontend (in a second terminal)
```
cd frontend
npm install
npm run dev              # opens on http://localhost:5173
```

## Demo logins
| Role | Email | Password |
|------|-------|----------|
| Customer | alice@example.com | alice123 |
| Customer | bob@example.com | bob123 |
| Staff | staff@example.com | staff123 |

## Things to try
- Alice, order ORD-1001 (Rs. 1499, delivered 3 days ago): refund is processed automatically.
- Alice, order ORD-1002 (delivered 60 days ago): refund is refused, return window closed.
- Alice, order ORD-1003 (Rs. 24999): refund goes to "pending review". Log in as staff and approve or reject it.
- Alice, order ORD-1004 (still shipped): cannot be refunded.
- Try opening a Bob order id as Alice: you get "not found".

## AI chatbot
Files: `backend/services/agent.js` (Gemini loop), `agentTools.js` (the 4 tools), `mockAgent.js` (free fake AI),
`backend/data/return_policy.md` (policy text used for keyword search).

Add these to `backend/.env`:
```
GEMINI_API_KEY=your_key_from_aistudio.google.com/apikey
GEMINI_MODEL=gemini-flash-latest
MOCK_AI=false
```
- No key, or `MOCK_AI=true`: the built-in rule-based assistant is used (no internet or cost).
- The AI only chooses tools. The server decides what is allowed. The customer id and ticket id come from the
  login, never from the AI, and every refund goes through `requestRefund()` with all the rules.
- Once a ticket is escalated or a staff member sets it to in progress, the AI stops answering and the customer talks to a human.

## Escalations and audit log
- An **escalation** is created when a refund is above Rs. 5000 or when the AI assistant passes a chat to staff.
  Staff handle them in the **Escalations** tab: approve or reject the refund, ask the customer for more information
  (the question appears in the ticket chat and the customer's answer puts the escalation back to pending), or mark it resolved.
- The **audit log** records refund requests, refusals, approvals, rejections and escalations with who did it and when.
  Staff can read it in the **Audit log** tab. Nothing in the API can edit or delete it.

## Automated tests
```
cd backend
npm install        # installs jest and supertest (dev tools)
npm test
```
- Needs MongoDB running. Tests use their OWN database `support_app_test` (set `MONGO_URI_TEST` in `.env` to change it;
  the name must contain "test", otherwise the tests refuse to run). Your real data is never touched.
- They use the free mock assistant, so no Gemini key is needed.
- Files: `backend/tests/helpers.js` (setup) and `backend/tests/support.test.js` (the tests).
- Covered: login and access control, ticket and chat saving, missing order id, eligible refund, expired window,
  refund above Rs. 5000, duplicate and simultaneous requests, prompt injection, database and AI failures,
  escalation workflow and audit log.

## Business rules (backend/services/refundService.js)
- Only the owner can refund an order, and only if it is delivered
- Return window: 30 days after delivery
- Amount cannot be more than the order total
- Only one active refund per order (checked in code + unique database index)
- Refund above Rs. 5000 needs staff approval; otherwise it is processed (simulated, no real payment)

## API list
| Method | URL | Who | What it does |
|--------|-----|-----|--------------|
| POST | /api/auth/register | anyone | create customer account |
| POST | /api/auth/login | anyone | log in, returns token |
| GET | /api/auth/me | logged in | current user |
| GET | /api/orders | logged in | own orders (staff: all) |
| GET | /api/orders/:id | logged in | one order + refund |
| POST | /api/tickets | customer | create ticket |
| GET | /api/tickets | logged in | list tickets (filters: status, priority, search) |
| GET | /api/tickets/:id | logged in | ticket, messages, refunds |
| PATCH | /api/tickets/:id | staff | change status / priority |
| POST | /api/tickets/:id/messages | logged in | add chat message (staff replies) |
| POST | /api/tickets/:id/chat | customer | send message to the AI assistant, returns its reply |
| POST | /api/tickets/:id/notes | staff | add internal note |
| POST | /api/refunds | customer | request refund |
| GET | /api/refunds | logged in | list refunds (staff filter: status) |
| PATCH | /api/refunds/:id/review | staff | approve or reject a pending refund (also closes its escalation) |
| GET | /api/escalations | staff | list escalations (filter: status=pending,more_info) |
| PATCH | /api/escalations/:id | staff | action: approve, reject, request_info, resolve |
| GET | /api/audit | staff | audit log, newest first (limit up to 200) |

Errors always look like `{ "error": "message" }`.

## Folder structure
```
backend/   server.js, models/, routes/, middleware/, services/, seed.js
frontend/  src/pages, src/components, src/api.js, src/AuthContext.jsx
```

## Left for later
Swagger docs, automated tests, Docker.
