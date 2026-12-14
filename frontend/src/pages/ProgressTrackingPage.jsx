import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PlusCircle } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner, LoadingSpinner, StatusBadge, SuccessBanner } from "../components/UI";

export default function ProgressTrackingPage() {
  const { canUpdateProgress } = useAuth();
  const [searchParams] = useSearchParams();

  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(searchParams.get("project") || "");
  const [progressData, setProgressData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    activity_id: "",
    new_progress: "",
    remarks: "",
    resource_availability_score: "7",
    weather_impact_score: "2",
    budget_spent_delta: "0",
    update_date: new Date().toISOString().slice(0, 10),
    mark_delayed: false,
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api
      .get("/api/projects")
      .then((res) => {
        setProjects(res.data);
        if (!selectedProjectId && res.data.length > 0) {
          setSelectedProjectId(String(res.data[0].id));
        }
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const fetchProgress = async (pid) => {
    if (!pid) return;
    setLoading(true);
    try {
      const res = await api.get(`/api/progress/${pid}`);
      setProgressData(res.data);
      const firstAct = res.data.activity_breakdown?.[0];
      if (firstAct) {
        setForm((f) => ({
          ...f,
          activity_id: String(firstAct.id),
          new_progress: String(firstAct.actual_progress),
        }));
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedProjectId) fetchProgress(selectedProjectId);
  }, [selectedProjectId]);

  const handleSubmitUpdate = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      await api.post("/api/progress", {
        project_id: Number(selectedProjectId),
        activity_id: Number(form.activity_id),
        new_progress: Number(form.new_progress),
        remarks: form.remarks,
        resource_availability_score: Number(form.resource_availability_score),
        weather_impact_score: Number(form.weather_impact_score),
        budget_spent_delta: Number(form.budget_spent_delta || 0),
        update_date: form.update_date,
        mark_delayed: form.mark_delayed,
      });
      setSuccess("Progress update logged to MySQL history and project KPIs recalculated.");
      setForm((f) => ({ ...f, remarks: "", budget_spent_delta: "0" }));
      await fetchProgress(selectedProjectId);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Project Progress Tracking</h2>
          <p className="text-sm text-slate-500">
            Compare planned vs actual execution, inspect schedule variance, and log site progress history.
          </p>
        </div>
        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="input-field w-80"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.project_code} — {p.name}
            </option>
          ))}
        </select>
      </div>

      <ErrorBanner message={error} onClose={() => setError("")} />
      <SuccessBanner message={success} onClose={() => setSuccess("")} />

      {loading && <LoadingSpinner />}

      {!loading && progressData && (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="card p-4">
              <span className="text-xs text-slate-500">Actual Completion</span>
              <p className="text-2xl font-bold text-[#0D9488] mt-1">{progressData.metrics.overall_progress}%</p>
            </div>
            <div className="card p-4">
              <span className="text-xs text-slate-500">Planned Progress</span>
              <p className="text-2xl font-bold text-[#1E3A8A] mt-1">{progressData.metrics.planned_progress}%</p>
            </div>
            <div className="card p-4">
              <span className="text-xs text-slate-500">Schedule Variance</span>
              <p
                className={`text-2xl font-bold mt-1 ${
                  progressData.metrics.schedule_variance < 0 ? "text-rose-600" : "text-emerald-600"
                }`}
              >
                {progressData.metrics.schedule_variance > 0 ? "+" : ""}
                {progressData.metrics.schedule_variance}%
              </p>
            </div>
            <div className="card p-4">
              <span className="text-xs text-slate-500">Delayed Activities</span>
              <p className="text-2xl font-bold text-amber-600 mt-1">{progressData.metrics.delayed_activities}</p>
            </div>
            <div className="card p-4">
              <span className="text-xs text-slate-500">Remaining Duration</span>
              <p className="text-2xl font-bold text-slate-800 mt-1">
                {progressData.metrics.remaining_duration_days}d
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Activity Planned vs Actual Chart */}
            <div className="card p-5 lg:col-span-2">
              <h3 className="text-base font-semibold text-slate-900 mb-1">
                Activity-wise Planned vs Actual Progress (%)
              </h3>
              <p className="text-xs text-slate-500 mb-4">Calculated live from activity schedules and site updates</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={progressData.activity_breakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="activity_code" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="planned_progress" name="Planned %" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actual_progress" name="Actual %" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Site Engineer Progress Update Form */}
            <div className="card p-5">
              <h3 className="text-base font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <PlusCircle className="h-4 w-4 text-[#0D9488]" />
                Log Site Progress Update
              </h3>
              {!canUpdateProgress ? (
                <p className="text-xs text-slate-500">Read-only access. Sign in as Site Engineer, PM, or Admin to log progress.</p>
              ) : progressData.activity_breakdown.length === 0 ? (
                <p className="text-xs text-slate-500">Add activities to this project before logging progress.</p>
              ) : (
                <form onSubmit={handleSubmitUpdate} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Activity *</label>
                    <select
                      required
                      value={form.activity_id}
                      onChange={(e) => {
                        const act = progressData.activity_breakdown.find((a) => String(a.id) === e.target.value);
                        setForm({
                          ...form,
                          activity_id: e.target.value,
                          new_progress: act ? String(act.actual_progress) : form.new_progress,
                        });
                      }}
                      className="input-field"
                    >
                      {progressData.activity_breakdown.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.activity_code} — {a.name} ({a.actual_progress}%)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">New Progress (%) *</label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={100}
                        step="0.5"
                        value={form.new_progress}
                        onChange={(e) => setForm({ ...form, new_progress: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Update Date *</label>
                      <input
                        type="date"
                        required
                        value={form.update_date}
                        onChange={(e) => setForm({ ...form, update_date: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Resources (1-10)</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={form.resource_availability_score}
                        onChange={(e) => setForm({ ...form, resource_availability_score: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Weather Impact (0-10)</label>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={form.weather_impact_score}
                        onChange={(e) => setForm({ ...form, weather_impact_score: e.target.value })}
                        className="input-field"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Budget Spent Delta (INR)</label>
                    <input
                      type="number"
                      min={0}
                      value={form.budget_spent_delta}
                      onChange={(e) => setForm({ ...form, budget_spent_delta: e.target.value })}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Site Remarks</label>
                    <textarea
                      rows={2}
                      value={form.remarks}
                      onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                      className="input-field"
                      placeholder="Describe work completed or site constraints..."
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.mark_delayed}
                      onChange={(e) => setForm({ ...form, mark_delayed: e.target.checked })}
                    />
                    Flag activity as Delayed
                  </label>
                  <button type="submit" disabled={submitting} className="btn-teal w-full">
                    {submitting ? "Logging update..." : "Submit Progress Update"}
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Progress History Table */}
          <div className="card p-5">
            <h3 className="text-base font-semibold text-slate-900 mb-3">Progress Update Audit History</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Activity</th>
                    <th className="py-2 pr-3">Updated By</th>
                    <th className="py-2 pr-3">Previous → New</th>
                    <th className="py-2 pr-3">Planned Snapshot</th>
                    <th className="py-2">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {progressData.history.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 pr-3 font-medium text-slate-800">{h.update_date}</td>
                      <td className="py-2.5 pr-3">{h.activity_name}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{h.updated_by_name}</td>
                      <td className="py-2.5 pr-3">
                        <span className="text-slate-500">{h.previous_progress}%</span> →{" "}
                        <span className="font-bold text-[#0D9488]">{h.new_progress}%</span>
                      </td>
                      <td className="py-2.5 pr-3">{h.planned_progress_snapshot}%</td>
                      <td className="py-2.5 text-slate-600">{h.remarks || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
