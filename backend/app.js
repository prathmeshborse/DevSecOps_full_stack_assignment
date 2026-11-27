// app.js - builds the Express app (middleware + routes + error handling) but does NOT start it.
// server.js starts it for real, and the automated tests import it directly.
const express = require("express");
const cors = require("cors");

const app = express();

app.use(cors());          // allow the React app to call this API
app.use(express.json());  // read JSON request bodies

// Each file in /routes handles one part of the app
app.use("/api/auth", require("./routes/auth"));
app.use("/api/orders", require("./routes/orders"));
app.use("/api/tickets", require("./routes/tickets"));
app.use("/api/refunds", require("./routes/refunds"));
app.use("/api/escalations", require("./routes/escalations"));
app.use("/api/audit", require("./routes/audit"));

// Simple check to see if the server is running
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// Unknown URL -> 404 in the same { error } format as everything else
app.use((req, res) => res.status(404).json({ error: "Route not found" }));

// Error handler: any error thrown in a route ends up here (Express 5 catches async errors too).
// Errors that have a status (like RuleError) show their message, others show a safe generic message.
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500 && process.env.NODE_ENV !== "test") {
    console.error("Error:", err.message);
  }
  res.status(status).json({ error: err.status ? err.message : "Something went wrong on the server" });
});

module.exports = app;
