// AuthContext.jsx - keeps track of who is logged in and shares it with all pages.
import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true while we check if a saved login is still valid

  // When the app opens, check the saved token (so refreshing the page doesn't log you out)
  useEffect(() => {
    if (!localStorage.getItem("token")) {
      setLoading(false);
      return;
    }
    api("/auth/me")
      .then((data) => setUser(data.user))
      .catch(() => localStorage.removeItem("token")) // token expired or invalid
      .finally(() => setLoading(false));
  }, []);

  // Saves the token and user after a successful login or register
  function saveLogin(data) {
    localStorage.setItem("token", data.token);
    setUser(data.user);
  }

  async function login(email, password) {
    saveLogin(await api("/auth/login", { method: "POST", body: { email, password } }));
  }

  async function register(name, email, password) {
    saveLogin(await api("/auth/register", { method: "POST", body: { name, email, password } }));
  }

  function logout() {
    localStorage.removeItem("token");
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
