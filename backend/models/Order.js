// Order model - orders are mock data created by seed.js (there is no real shop connected).
const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    orderNumber: { type: String, required: true, unique: true },
    status: { type: String, enum: ["placed", "shipped", "delivered", "cancelled"], default: "placed" },
    deliveryDate: Date, // only set once the order is delivered
    totalAmount: { type: Number, required: true }, // in rupees
    items: [{ name: String, category: String, price: Number, quantity: Number }],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Order", orderSchema);
