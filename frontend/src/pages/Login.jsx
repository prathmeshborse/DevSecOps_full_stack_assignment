// Login.jsx - login form. Demo accounts are shown at the bottom to make testing easy.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";

export default function Login() {
    const { login } = useAuth();
    const navigate = useNavigate();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault(); // stop the browser from reloading the page
        setError("");
        if (!email || !password) return setError("Please enter email and password.");
        setLoading(true);
        try {
            await login(email, password);
            navigate("/"); // Home sends us to the right dashboard
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="narrow">
            <h1>Log in</h1>
            <form onSubmit={handleSubmit} className="form">
                <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
                <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
                {error && <p className="error">{error}</p>}
                <button className="btn" disabled={loading}>{loading ? "Logging in..." : "Log in"}</button>
            </form>
            <p>New here? <Link to="/register">Create an account</Link></p>
            <p className="muted small">Demo: alice@example.com / alice123 (customer), staff@example.com / staff123 (staff)</p>
        </div>
    );
}
