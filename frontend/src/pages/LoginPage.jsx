import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, Globe, Lock, Mail } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../services/api";
import { ErrorBanner } from "../components/UI";

const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@infratrack.gov.in" },
  { label: "Project Manager", email: "pm.priya@infratrack.gov.in" },
  { label: "Site Engineer", email: "eng.arjun@infratrack.gov.in" },
  { label: "Public Viewer", email: "viewer@infratrack.gov.in" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Please enter both email and password.");
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate("/dashboard");
    } catch (err) {
      setError(getErrorMessage(err, "Login failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-10 px-4">
      <div className="mx-auto w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F172A] text-white shadow-sm mb-3">
            <Building2 className="h-6 w-6 text-[#0D9488]" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Sign in to InfraTrack</h1>
          <p className="mt-1 text-sm text-slate-600">
            Infrastructure Project Progress & Delay Prediction System
          </p>
        </div>

        <div className="card p-6 sm:p-8 space-y-5">
          <ErrorBanner message={error} onClose={() => setError("")} />

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@infratrack.gov.in"
                  className="input-field pl-9"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-slate-700">Password</label>
                <Link to="/forgot-password" className="text-xs font-medium text-[#0D9488] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="input-field pl-9"
                />
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="border-t border-slate-200 pt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Quick-Fill Demonstration Accounts (Pass: InfraTrack@123)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("InfraTrack@123");
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-xs hover:border-[#0D9488] hover:bg-teal-50/40 transition-colors"
                >
                  <span className="font-semibold text-slate-800 block">{acc.label}</span>
                  <span className="text-slate-500 truncate block">{acc.email}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-sm">
            <Link to="/register" className="font-medium text-[#1E3A8A] hover:underline">
              Create new account
            </Link>
            <Link
              to="/public"
              className="inline-flex items-center gap-1.5 font-medium text-[#0D9488] hover:underline"
            >
              <Globe className="h-4 w-4" />
              Public Portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
