import React, { useState } from "react";
import { Link } from "react-router-dom";
import { KeyRound } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { ErrorBanner, SuccessBanner } from "../components/UI";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState(1);
  const [simToken, setSimToken] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const requestReset = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await api.post("/api/auth/forgot-password", { email });
      setMessage(res.data.message);
      if (res.data.demo_reset_token) {
        setSimToken(res.data.demo_reset_token);
        setResetToken(res.data.demo_reset_token);
      }
      setStep(2);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const confirmReset = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await api.post("/api/auth/reset-password", {
        email,
        reset_token: resetToken,
        new_password: newPassword,
      });
      setMessage(res.data.message);
      setStep(3);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-10 px-4">
      <div className="mx-auto w-full max-w-md card p-6 sm:p-8 space-y-5">
        <div className="text-center">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F172A] text-white mb-2">
            <KeyRound className="h-5 w-5 text-[#0D9488]" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Reset Password</h1>
          <p className="text-xs text-slate-500 mt-1">Verify your account email to set a new password</p>
        </div>

        <ErrorBanner message={error} onClose={() => setError("")} />
        <SuccessBanner message={message} />

        {simToken && step === 2 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <strong>Local Simulation Reset Code:</strong>{" "}
            <code className="font-mono font-bold">{simToken}</code>
          </div>
        )}

        {step === 1 && (
          <form onSubmit={requestReset} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Registered Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                placeholder="you@infratrack.gov.in"
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? "Generating code..." : "Send Reset Code"}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={confirmReset} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Reset Code</label>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="input-field font-mono"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">New Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="input-field"
                placeholder="Min 6 characters"
              />
            </div>
            <button type="submit" disabled={loading} className="btn-teal w-full">
              {loading ? "Updating..." : "Reset Password"}
            </button>
          </form>
        )}

        <div className="text-center text-sm pt-2">
          <Link to="/login" className="font-medium text-[#1E3A8A] hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
