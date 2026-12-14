import React, { useEffect, useState } from "react";
import { Bell, Info, Send } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner, LoadingSpinner, StatusBadge, SuccessBanner } from "../components/UI";

export default function NotificationsPage() {
  const { canManageProjects } = useAuth();
  const [data, setData] = useState({ twilio_configured: false, mode_label: "SIMULATION_MODE", items: [] });
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    project_id: "",
    recipient_phone: "",
    channel: "SMS",
    title: "",
    message: "",
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [nRes, pRes] = await Promise.all([api.get("/api/notifications"), api.get("/api/projects")]);
      setData(nRes.data);
      setProjects(pRes.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSend = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      const res = await api.post("/api/notifications/send", {
        project_id: form.project_id ? Number(form.project_id) : null,
        recipient_phone: form.recipient_phone || null,
        channel: form.channel,
        title: form.title,
        message: form.message,
      });
      setSuccess(
        res.data.delivery_mode === "LIVE"
          ? `Notification dispatched via ${res.data.channel} (${res.data.status}).`
          : `Notification logged in SIMULATION MODE (no live ${res.data.channel} sent without Twilio credentials).`
      );
      setForm({ project_id: "", recipient_phone: "", channel: "SMS", title: "", message: "" });
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const markRead = async (id) => {
    try {
      await api.put(`/api/notifications/${id}/read`);
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Notifications & Alert Log</h2>
        <p className="text-sm text-slate-500">
          Automated SMS / WhatsApp / In-App alerts for high delay risk, delayed activities, and milestone completions.
        </p>
      </div>

      <div
        className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2.5 ${
          data.twilio_configured
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-amber-200 bg-amber-50 text-amber-900"
        }`}
      >
        <Info className="h-4 w-4 shrink-0" />
        <span>
          {data.twilio_configured ? (
            <strong>Live Twilio Integration Active:</strong>
          ) : (
            <strong>Simulation Mode Active:</strong>
          )}{" "}
          {data.twilio_configured
            ? "SMS and WhatsApp messages are dispatched via Twilio credentials configured in backend .env."
            : "Twilio API credentials are not configured in backend/.env. Alerts are persisted in MySQL with status SIMULATED instead of claiming messages were externally delivered."}
        </span>
      </div>

      <ErrorBanner message={error} onClose={() => setError("")} />
      <SuccessBanner message={success} onClose={() => setSuccess("")} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {canManageProjects && (
          <div className="card p-5 h-fit">
            <h3 className="text-base font-semibold text-slate-900 mb-3 flex items-center gap-2">
              <Send className="h-4 w-4 text-[#0D9488]" /> Send Alert Notification
            </h3>
            <form onSubmit={handleSend} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Project (Optional)</label>
                <select
                  value={form.project_id}
                  onChange={(e) => setForm({ ...form, project_id: e.target.value })}
                  className="input-field"
                >
                  <option value="">General Alert</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.project_code} — {p.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Channel</label>
                  <select
                    value={form.channel}
                    onChange={(e) => setForm({ ...form, channel: e.target.value })}
                    className="input-field"
                  >
                    <option value="SMS">SMS</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="In-App">In-App</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient Phone</label>
                  <input
                    type="text"
                    value={form.recipient_phone}
                    onChange={(e) => setForm({ ...form, recipient_phone: e.target.value })}
                    className="input-field"
                    placeholder="+9198XXXXXXXX"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Alert Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Message *</label>
                <textarea
                  rows={3}
                  required
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  className="input-field"
                />
              </div>
              <button type="submit" className="btn-teal w-full">Dispatch Alert</button>
            </form>
          </div>
        )}

        <div className={`card p-5 ${canManageProjects ? "lg:col-span-2" : "lg:col-span-3"}`}>
          <h3 className="text-base font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#1E3A8A]" /> Notification History ({data.items.length})
          </h3>
          {loading ? (
            <LoadingSpinner />
          ) : (
            <div className="space-y-3">
              {data.items.length === 0 && (
                <p className="text-sm text-slate-400 py-8 text-center">No notifications logged yet.</p>
              )}
              {data.items.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-lg border p-3.5 text-xs ${
                    n.is_read ? "border-slate-200 bg-white" : "border-teal-200 bg-teal-50/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{n.title}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {n.channel}
                      </span>
                      <StatusBadge value={n.status} />
                    </div>
                    {!n.is_read && (
                      <button onClick={() => markRead(n.id)} className="text-[#0D9488] font-medium hover:underline">
                        Mark read
                      </button>
                    )}
                  </div>
                  <p className="text-slate-600 mt-1.5">{n.message}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {n.project_code ? `${n.project_code} • ` : ""}
                    Mode: {n.delivery_mode} • {n.recipient_phone || "Internal"} •{" "}
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
