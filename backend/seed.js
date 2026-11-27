// seed.js - fills the database with demo users and orders. Run with: npm run seed
// WARNING: it deletes existing users, orders, tickets, messages, refunds, escalations and audit logs first.
require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("./models/User");
const Order = require("./models/Order");
const Ticket = require("./models/Ticket");
const Message = require("./models/Message");
const Refund = require("./models/Refund");
const Escalation = require("./models/Escalation");
const AuditLog = require("./models/AuditLog");

// helper: a date that is "n" days in the past
const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all([User.deleteMany(), Order.deleteMany(), Ticket.deleteMany(), Message.deleteMany(), Refund.deleteMany(), Escalation.deleteMany(), AuditLog.deleteMany()]);
  await Refund.syncIndexes(); // makes sure the unique "one active refund per order" index exists

  const hash = (p) => bcrypt.hash(p, 10);
  const staff = await User.create({ name: "Support Agent", email: "staff@example.com", passwordHash: await hash("staff123"), role: "staff" });
  const alice = await User.create({ name: "Alice", email: "alice@example.com", passwordHash: await hash("alice123") });
  const bob = await User.create({ name: "Bob", email: "bob@example.com", passwordHash: await hash("bob123") });

  await Order.create([
    // Alice: small recent order -> refund is processed automatically
    { customer: alice._id, orderNumber: "ORD-1001", status: "delivered", deliveryDate: daysAgo(3), totalAmount: 1499,
      items: [{ name: "Running Shoes", category: "footwear", price: 1499, quantity: 1 }] },
    // Alice: delivered 60 days ago -> return window expired
    { customer: alice._id, orderNumber: "ORD-1002", status: "delivered", deliveryDate: daysAgo(60), totalAmount: 2999,
      items: [{ name: "Bluetooth Speaker", category: "electronics", price: 2999, quantity: 1 }] },
    // Alice: expensive order -> refund goes to staff for review (above Rs. 5000)
    { customer: alice._id, orderNumber: "ORD-1003", status: "delivered", deliveryDate: daysAgo(5), totalAmount: 24999,
      items: [{ name: "Smartphone", category: "electronics", price: 24999, quantity: 1 }] },
    // Alice: not delivered yet -> cannot be refunded
    { customer: alice._id, orderNumber: "ORD-1004", status: "shipped", totalAmount: 799,
      items: [{ name: "Cotton T-Shirt", category: "clothing", price: 399, quantity: 2 }] },
    // Bob: used to test that Alice can't see Bob's orders
    { customer: bob._id, orderNumber: "ORD-2001", status: "delivered", deliveryDate: daysAgo(2), totalAmount: 3499,
      items: [{ name: "Backpack", category: "accessories", price: 3499, quantity: 1 }] },
  ]);

  console.log("Seed done. Demo logins:");
  console.log("  customer: alice@example.com / alice123");
  console.log("  customer: bob@example.com   / bob123");
  console.log("  staff:    staff@example.com / staff123");
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
