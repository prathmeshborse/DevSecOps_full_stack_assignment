// tests/helpers.js - shared setup for the automated tests.
// Tests run against a SEPARATE test database (never your real data) with the free mock AI.
require("dotenv").config(); // reads MONGO_URI_TEST from .env if you set it
// These are set AFTER dotenv so your real .env values can never leak into the tests
process.env.JWT_SECRET = "test-secret";
process.env.MOCK_AI = "true"; // free fake assistant, no Gemini key or internet needed
delete process.env.GEMINI_API_KEY;

const mongoose = require("mongoose");
const request = require("supertest");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const app = require("../app");

const User = require("../models/User");
const Order = require("../models/Order");
const Ticket = require("../models/Ticket");
const Message = require("../models/Message");
const Refund = require("../models/Refund");
const Escalation = require("../models/Escalation");
const AuditLog = require("../models/AuditLog");

// Safety: the tests delete all data, so the database name MUST contain "test"
const TEST_URI = process.env.MONGO_URI_TEST || "mongodb://127.0.0.1:27017/support_app_test";
const dbName = TEST_URI.split("/").pop().split("?")[0];
if (!dbName.toLowerCase().includes("test")) {
  throw new Error(`Refusing to run: test database name "${dbName}" must contain the word "test"`);
}

async function connectDb() {
  await mongoose.connect(TEST_URI);
  // Build the indexes. The unique "one active refund per order" index is needed by the duplicate-refund test.
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}
const clearDb = () => Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})));
const closeDb = () => mongoose.connection.close();

const HASH = bcrypt.hashSync("pass1234", 4); // low cost = fast tests
const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);

// Creates a delivered order (3 days ago, Rs. 1000) unless overrides say otherwise
function makeOrder(customer, overrides = {}) {
  return Order.create({
    customer: customer._id,
    orderNumber: "ORD-" + Math.floor(Math.random() * 1e9),
    status: "delivered",
    deliveryDate: daysAgo(3),
    totalAmount: 1000,
    items: [{ name: "Item", category: "general", price: 1000, quantity: 1 }],
    ...overrides,
  });
}

// Same demo data idea as seed.js: 1 staff, 2 customers, 5 orders
async function seedBasic() {
  const staff = await User.create({ name: "Staff", email: "staff@test.com", passwordHash: HASH, role: "staff" });
  const alice = await User.create({ name: "Alice", email: "alice@test.com", passwordHash: HASH });
  const bob = await User.create({ name: "Bob", email: "bob@test.com", passwordHash: HASH });

  const small = await makeOrder(alice, { orderNumber: "ORD-1001", totalAmount: 1499, deliveryDate: daysAgo(3) });
  const expired = await makeOrder(alice, { orderNumber: "ORD-1002", totalAmount: 2999, deliveryDate: daysAgo(60) });
  const big = await makeOrder(alice, { orderNumber: "ORD-1003", totalAmount: 24999, deliveryDate: daysAgo(5) });
  const shipped = await makeOrder(alice, { orderNumber: "ORD-1004", totalAmount: 799, status: "shipped", deliveryDate: undefined });
  const bobOrder = await makeOrder(bob, { orderNumber: "ORD-2001", totalAmount: 3499, deliveryDate: daysAgo(2) });
  return { staff, alice, bob, small, expired, big, shipped, bobOrder };
}

// Creates a login token directly (faster than calling /login every time)
const tokenFor = (user) => jwt.sign({ id: user._id, name: user.name, role: user.role }, process.env.JWT_SECRET, { expiresIn: "1h" });

// as(token).get("/api/orders") sends a request with that user's token
const as = (token) => {
  const auth = (req) => req.set("Authorization", "Bearer " + token);
  return {
    get: (url) => auth(request(app).get(url)),
    post: (url, body) => auth(request(app).post(url)).send(body),
    patch: (url, body) => auth(request(app).patch(url)).send(body),
    delete: (url) => auth(request(app).delete(url)),
  };
};

module.exports = {
  app, request, connectDb, clearDb, closeDb, seedBasic, makeOrder, tokenFor, as, daysAgo,
  models: { User, Order, Ticket, Message, Refund, Escalation, AuditLog },
};
