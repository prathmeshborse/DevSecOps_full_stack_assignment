# Support Desk (React + Express + MongoDB)

A simple e-commerce support app. Customers raise tickets, chat with support, and request refunds.
Support staff review tickets and approve or reject big refunds.

The AI chatbot is **not built yet**. It will be added later and will reuse the same refund rules
(`backend/services/refundService.js`). Messages already support `senderType: "agent"` for it.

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
| POST | /api/tickets/:id/messages | logged in | add chat message |
| POST | /api/tickets/:id/notes | staff | add internal note |
| POST | /api/refunds | customer | request refund |
| GET | /api/refunds | logged in | list refunds (staff filter: status) |
| PATCH | /api/refunds/:id/review | staff | approve or reject |

Errors always look like `{ "error": "message" }`.

## Folder structure
```
backend/   server.js, models/, routes/, middleware/, services/, seed.js
frontend/  src/pages, src/components, src/api.js, src/AuthContext.jsx
```

## Left for later
AI chatbot and tools, Swagger docs, automated tests, audit log, Docker, escalation "request more info".
