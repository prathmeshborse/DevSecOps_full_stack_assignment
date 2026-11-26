// Message model - one chat message inside a ticket (the conversation history).
// senderType "agent" is reserved for the AI chatbot that we will add later.
const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    ticket: { type: mongoose.Schema.Types.ObjectId, ref: "Ticket", required: true, index: true },
    senderType: { type: String, enum: ["customer", "staff", "agent", "system"], required: true },
    senderName: String,
    content: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Message", messageSchema);
