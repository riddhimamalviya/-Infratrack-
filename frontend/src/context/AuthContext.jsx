import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem("infratrack_user");
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem("infratrack_token")));

  useEffect(() => {
    const token = localStorage.getItem("infratrack_token");
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get("/api/auth/me")
      .then((res) => {
        setUser(res.data);
        localStorage.setItem("infratrack_user", JSON.stringify(res.data));
      })
      .catch(() => {
        localStorage.removeItem("infratrack_token");
        localStorage.removeItem("infratrack_user");
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const res = await api.post("/api/auth/login", { email, password });
    localStorage.setItem("infratrack_token", res.data.access_token);
    localStorage.setItem("infratrack_user", JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await api.post("/api/auth/register", payload);
    localStorage.setItem("infratrack_token", res.data.access_token);
    localStorage.setItem("infratrack_user", JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem("infratrack_token");
    localStorage.removeItem("infratrack_user");
    setUser(null);
  };

  const refreshUser = async () => {
    const res = await api.get("/api/auth/me");
    setUser(res.data);
    localStorage.setItem("infratrack_user", JSON.stringify(res.data));
    return res.data;
  };

  const role = user?.role || "Public Viewer";
  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      register,
      logout,
      refreshUser,
      isAdmin: role === "Admin",
      canManageProjects: role === "Admin" || role === "Project Manager",
      canUpdateProgress: role === "Admin" || role === "Project Manager" || role === "Site Engineer",
      canVerifyEvidence: role === "Admin" || role === "Project Manager",
      isPublicViewer: role === "Public Viewer",
    }),
    [user, loading, role]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
