import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Flag,
  FolderKanban,
  Search,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api, { getErrorMessage } from "../services/api";
import { ErrorBanner, LoadingSpinner, StatCard, StatusBadge } from "../components/UI";

const PIE_COLORS = ["#0D9488", "#1E3A8A", "#E11D48", "#10B981", "#64748B"];

export default function DashboardPage() {
  const [summary, setSummary] = useState(null);
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/api/dashboard/summary"), api.get("/api/projects")])
      .then(([sumRes, projRes]) => {
        setSummary(sumRes.data);
        setProjects(projRes.data);
      })
      .catch((err) => setError(getErrorMessage(err, "Failed to load dashboard analytics.")))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading real-time dashboard analytics..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!summary) return null;

  const { cards, charts, recent_updates, recent_evidence, upcoming_milestones, high_risk_alerts } = summary;

  const filteredProjects = projects.filter((p) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.project_code.toLowerCase().includes(q) ||
      p.location.toLowerCase().includes(q);
    const matchesStatus = !statusFilter || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Executive Operations Dashboard</h2>
          <p className="text-sm text-slate-500">
            Live portfolio metrics computed directly from MySQL project, activity, and ML tables.
          </p>
        </div>
        <Link to="/projects" className="btn-teal">
          Manage Projects
        </Link>
      </div>

      {/* High-Risk Alerts Banner */}
      {high_risk_alerts.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-4">
          <div className="flex items-center gap-2 text-rose-800 font-semibold text-sm mb-2">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            <span>High Delay Risk Alerts ({high_risk_alerts.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {high_risk_alerts.map((alert) => (
              <div
                key={alert.project_id}
                className="flex items-center justify-between rounded-lg bg-white border border-rose-200 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900">{alert.project_code}</span>{" "}
                  <span className="text-slate-700">{alert.project_name}</span>
                  <p className="text-slate-500 mt-0.5">
                    Predicted delay: <strong className="text-rose-700">{alert.predicted_delay_days} days</strong> •
                    Est. completion: {alert.estimated_completion_date}
                  </p>
                </div>
                <Link
                  to={`/delay-prediction?project=${alert.project_id}`}
                  className="font-semibold text-[#1E3A8A] hover:underline shrink-0 ml-2"
                >
                  Inspect ML
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <StatCard
          title="Total Projects"
          value={cards.total_projects}
          subtitle="Tracked infrastructure works"
          icon={FolderKanban}
          accent="navy"
        />
        <StatCard
          title="Active Projects"
          value={cards.active_projects}
          subtitle="Planned, In Progress & Delayed"
          icon={Activity}
          accent="blue"
        />
        <StatCard
          title="Completed Projects"
          value={cards.completed_projects}
          subtitle="Handed over / finished"
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Delayed Projects"
          value={cards.delayed_projects}
          subtitle="Behind schedule or delayed tasks"
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="High-Risk Projects (ML)"
          value={cards.high_risk_projects}
          subtitle="Flagged by delay predictor"
          icon={AlertTriangle}
          accent="rose"
        />
        <StatCard
          title="Average Project Progress"
          value={`${cards.average_progress}%`}
          subtitle="Weighted physical completion"
          icon={TrendingUp}
          accent="teal"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card p-5 lg:col-span-2">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Planned vs Actual Project Progress (%)</h3>
          <p className="text-xs text-slate-500 mb-4">Project-wise physical progress compared to schedule baseline</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.planned_vs_actual}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="project_code" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="planned_progress" name="Planned %" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual_progress" name="Actual %" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Project Status Distribution</h3>
          <p className="text-xs text-slate-500 mb-4">Current portfolio lifecycle breakdown</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.status_distribution}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="45%"
                  innerRadius={50}
                  outerRadius={82}
                  paddingAngle={3}
                  label
                >
                  {charts.status_distribution.map((entry, idx) => (
                    <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Project Delay Analysis</h3>
          <p className="text-xs text-slate-500 mb-4">Predicted delay days vs delayed activity count</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.delay_analysis}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="project_code" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="predicted_delay_days" name="Predicted Delay (Days)" fill="#E11D48" radius={[4, 4, 0, 0]} />
                <Bar dataKey="delayed_activities" name="Delayed Activities" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Monthly Progress Trends</h3>
          <p className="text-xs text-slate-500 mb-4">Average logged planned vs actual snapshots by month</p>
          <div className="h-64">
            {charts.monthly_trends.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No progress history logs recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={charts.monthly_trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="avg_planned" name="Planned %" stroke="#1E3A8A" strokeWidth={2} />
                  <Line type="monotone" dataKey="avg_actual" name="Actual %" stroke="#0D9488" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Operational Feeds */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#0D9488]" />
            Recent Progress Updates
          </h3>
          <div className="space-y-3">
            {recent_updates.length === 0 && <p className="text-xs text-slate-400">No updates yet.</p>}
            {recent_updates.map((u) => (
              <div key={u.id} className="border-b border-slate-100 pb-2.5 last:border-0 text-xs">
                <div className="flex justify-between font-medium text-slate-800">
                  <span>{u.project_code} — {u.activity_name}</span>
                  <span className="text-[#0D9488] font-bold">{u.new_progress}%</span>
                </div>
                <p className="text-slate-500 mt-0.5">{u.remarks || "Progress logged"}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {u.updated_by} • {u.update_date}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <Flag className="h-4 w-4 text-[#1E3A8A]" />
            Upcoming Milestones
          </h3>
          <div className="space-y-3">
            {upcoming_milestones.length === 0 && <p className="text-xs text-slate-400">All milestones completed.</p>}
            {upcoming_milestones.map((m) => (
              <div key={m.id} className="border-b border-slate-100 pb-2.5 last:border-0 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800 truncate">{m.title}</span>
                  <StatusBadge value={m.status} />
                </div>
                <p className="text-slate-500 mt-0.5">
                  {m.project_code} • Target: {m.target_date} ({m.days_remaining >= 0 ? `${m.days_remaining}d left` : `${Math.abs(m.days_remaining)}d overdue`})
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <Camera className="h-4 w-4 text-amber-600" />
            Recent Evidence Submissions
          </h3>
          <div className="space-y-3">
            {recent_evidence.length === 0 && (
              <p className="text-xs text-slate-400">No site photos uploaded yet.</p>
            )}
            {recent_evidence.map((ev) => (
              <div key={ev.id} className="border-b border-slate-100 pb-2.5 last:border-0 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800">{ev.project_code}</span>
                  <StatusBadge value={ev.status} />
                </div>
                <p className="text-slate-600 mt-0.5 line-clamp-2">{ev.description}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">By {ev.uploaded_by}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Project Filter Table */}
      <div className="card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h3 className="text-base font-semibold text-slate-900">Portfolio Overview & Search</h3>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code, name, location..."
                className="input-field pl-9 w-56"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field w-40"
            >
              <option value="">All Statuses</option>
              <option value="Planned">Planned</option>
              <option value="In Progress">In Progress</option>
              <option value="Delayed">Delayed</option>
              <option value="Completed">Completed</option>
              <option value="On Hold">On Hold</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2.5 pr-4">Project ID</th>
                <th className="py-2.5 pr-4">Name</th>
                <th className="py-2.5 pr-4">Category</th>
                <th className="py-2.5 pr-4">Location</th>
                <th className="py-2.5 pr-4">Progress (Actual / Plan)</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">ML Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProjects.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#1E3A8A]">
                    <Link to={`/projects/${p.id}`} className="hover:underline">
                      {p.project_code}
                    </Link>
                  </td>
                  <td className="py-3 pr-4 font-medium text-slate-900">{p.name}</td>
                  <td className="py-3 pr-4 text-slate-600 text-xs">{p.project_type}</td>
                  <td className="py-3 pr-4 text-slate-600 text-xs">{p.district}, {p.state}</td>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0D9488]"
                          style={{ width: `${Math.min(100, p.metrics.overall_progress)}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium text-slate-700">
                        {p.metrics.overall_progress}% / {p.metrics.planned_progress}%
                      </span>
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge value={p.status} />
                  </td>
                  <td className="py-3">
                    {p.metrics.latest_delay_risk ? (
                      <StatusBadge value={p.metrics.latest_delay_risk} />
                    ) : (
                      <span className="text-xs text-slate-400">Not Run</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
