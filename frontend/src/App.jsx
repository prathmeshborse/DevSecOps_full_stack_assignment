// App.jsx - decides which page to show for each URL.
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./AuthContext.jsx";
import Navbar from "./components/Navbar.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import NewTicket from "./pages/NewTicket.jsx";
import TicketDetail from "./pages/TicketDetail.jsx";
import OrderDetail from "./pages/OrderDetail.jsx";
import StaffDashboard from "./pages/StaffDashboard.jsx";

// Wrapper for pages that need a login. "role" optionally limits the page to customers or staff.
// (This only controls what is shown. The real security checks are in the backend.)
function Protected({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="container muted">Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return children;
}

// "/" sends each user to their own home page
function Home() {
  const { user, loading } = useAuth();
  if (loading) return <p className="container muted">Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "staff" ? "/staff" : "/dashboard"} replace />;
}

export default function App() {
  return (
    <>
      <Navbar />
      <main className="container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* customer pages */}
          <Route path="/dashboard" element={<Protected role="customer"><Dashboard /></Protected>} />
          <Route path="/tickets/new" element={<Protected role="customer"><NewTicket /></Protected>} />

          {/* shared pages (both roles can open, backend decides what they may see) */}
          <Route path="/tickets/:id" element={<Protected><TicketDetail /></Protected>} />
          <Route path="/orders/:id" element={<Protected><OrderDetail /></Protected>} />

          {/* staff page */}
          <Route path="/staff" element={<Protected role="staff"><StaffDashboard /></Protected>} />

          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </>
  );
}
