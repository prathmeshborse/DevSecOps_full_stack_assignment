// Register.jsx - creates a new customer account.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // one function updates any field: setField("email")(event)
  const setField = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!form.name || !form.email || !form.password) return setError("Please fill in all fields.");
    if (form.password.length < 6) return setError("Password must be at least 6 characters.");
    setLoading(true);
    try {
      await register(form.name, form.email, form.password);
      navigate("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="narrow">
      <h1>Create account</h1>
      <form onSubmit={handleSubmit} className="form">
        <label>Name<input value={form.name} onChange={setField("name")} /></label>
        <label>Email<input type="email" value={form.email} onChange={setField("email")} /></label>
        <label>Password<input type="password" value={form.password} onChange={setField("password")} /></label>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={loading}>{loading ? "Creating..." : "Register"}</button>
      </form>
      <p>Already have an account? <Link to="/login">Log in</Link></p>
    </div>
  );
}
