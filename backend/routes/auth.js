// routes/auth.js - register, login and "who am I".
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { protect } = require("../middleware/auth");

const router = express.Router();

// Creates a login token that is valid for 1 day
function makeToken(user) {
  return jwt.sign({ id: user._id, name: user.name, role: user.role }, process.env.JWT_SECRET, { expiresIn: "1d" });
}

// Only send safe fields back to the browser (never the password hash)
function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role };
}

// POST /api/auth/register  { name, email, password }
// Creates a new CUSTOMER account. Staff accounts are created by seed.js only,
// so nobody can make themselves staff by sending role in the request.
router.post("/register", async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) return res.status(400).json({ error: "Name, email and password are required" });
  if (password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });

  const exists = await User.findOne({ email: String(email).toLowerCase() });
  if (exists) return res.status(409).json({ error: "This email is already registered" });

  const passwordHash = await bcrypt.hash(password, 10); // hash = scrambled password, can't be reversed
  const user = await User.create({ name, email, passwordHash });

  res.status(201).json({ token: makeToken(user), user: publicUser(user) });
});

// POST /api/auth/login  { email, password }
router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: "Email and password are required" });

  const user = await User.findOne({ email: String(email).toLowerCase() });
  // Same message for "no such user" and "wrong password" so attackers can't find valid emails
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: "Wrong email or password" });
  }

  res.json({ token: makeToken(user), user: publicUser(user) });
});

// GET /api/auth/me - returns the logged in user (React uses this to restore the session on page refresh)
router.get("/me", protect, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(401).json({ error: "Account not found" });
  res.json({ user: publicUser(user) });
});

module.exports = router;
