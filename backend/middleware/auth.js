// middleware/auth.js - small helper functions that run BEFORE a route handler.
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

// protect: the user must be logged in. Reads the token from the "Authorization: Bearer <token>" header
// and puts the user info (id, name, role) into req.user for the route to use.
function protect(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Please log in first" });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (err) {
    res.status(401).json({ error: "Your session has expired, please log in again" });
  }
}

// customerOnly / staffOnly: role checks. They must be used AFTER protect.
// The check happens on the server, so hiding buttons in React is only for looks, not for security.
function customerOnly(req, res, next) {
  if (req.user.role !== "customer") return res.status(403).json({ error: "Only customers can do this" });
  next();
}
function staffOnly(req, res, next) {
  if (req.user.role !== "staff") return res.status(403).json({ error: "Only support staff can do this" });
  next();
}

// validateId: makes sure :id in the URL looks like a real MongoDB id (stops errors on random text).
function validateId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: "Not found" });
  next();
}

module.exports = { protect, customerOnly, staffOnly, validateId };
