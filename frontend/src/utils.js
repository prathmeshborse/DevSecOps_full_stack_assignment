// utils.js - small formatting helpers used in many pages.
export const formatDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "-");
export const formatTime = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const formatMoney = (n) => "₹" + Number(n).toLocaleString("en-IN");
// "in_progress" -> "in progress"
export const label = (s) => String(s).replace(/_/g, " ");
