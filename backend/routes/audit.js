// routes/audit.js - staff can read the audit log (newest first). Nobody can change it through the API.
const express = require("express");
const AuditLog = require("../models/AuditLog");
const { protect, staffOnly } = require("../middleware/auth");

const router = express.Router();
router.use(protect, staffOnly);

// GET /api/audit?limit=50   (limit between 1 and 200)
router.get("/", async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 200);
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(limit).populate("actorId", "name");
  res.json({ logs });
});

module.exports = router;
