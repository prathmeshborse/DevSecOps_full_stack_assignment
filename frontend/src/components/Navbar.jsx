// Navbar.jsx - top bar with the app name and login/logout links.
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand">Support Desk</Link>
        {user ? (
          <div className="nav-right">
            <span className="muted">{user.name} ({user.role})</span>
            <button className="btn btn-light" onClick={handleLogout}>Log out</button>
          </div>
        ) : (
          <div className="nav-right">
            <Link to="/login">Log in</Link>
            <Link to="/register">Register</Link>
          </div>
        )}
      </div>
    </header>
  );
}
