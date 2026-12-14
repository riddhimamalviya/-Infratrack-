import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Building2, Calendar, Globe, MapPin, Search, ShieldCheck } from "lucide-react";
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
import { ErrorBanner, LoadingSpinner, StatusBadge } from "../components/UI";

export default function PublicDashboardPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchPublic = () => {
    setLoading(true);
    api
      .get("/api/public/projects", {
        params: {
          search: search || undefined,
          location: locationFilter || undefined,
        },
      })
      .then((res) => {
        setProjects(res.data);
        if (res.data.length > 0 && !selected) {
          setSelected(res.data[0]);
        }
      })
      .catch((err) => setError(getErrorMessage(err, "Failed to load public projects.")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchPublic();
  }, []);

  const chartData = projects.map((p) => ({
    code: p.project_code,
    Planned: p.planned_progress,
    Actual: p.overall_progress,
  }));

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Public Portal Header */}
      <header className="bg-[#0F172A] text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#0D9488] flex items-center justify-center">
              <Globe className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold">InfraTrack Public Transparency Portal</h1>
              <p className="text-xs text-slate-300">
                Read-only citizen portal for public infrastructure progress & expected completion dates
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link to="/dashboard" className="btn-teal text-xs">
                Return to Workspace
              </Link>
            ) : (
              <Link to="/login" className="btn-teal text-xs">
                Staff / Engineer Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 flex items-center gap-2.5 text-xs text-teal-900">
          <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0" />
          <span>
            <strong>Privacy & Read-Only Guarantee:</strong> Public records omit internal staff credentials,
            private contractor financials, and internal verification notes.
          </span>
        </div>

        {/* Search Bar */}
        <div className="card p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search public project by name or ID..."
              className="input-field pl-9"
            />
          </div>
          <div className="relative sm:w-64">
            <MapPin className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              placeholder="Filter by state, district, city..."
              className="input-field pl-9"
            />
          </div>
          <button onClick={fetchPublic} className="btn-primary">
            Search Projects
          </button>
        </div>

        <ErrorBanner message={error} />
        {loading ? (
          <LoadingSpinner label="Loading public infrastructure records..." />
        ) : (
          <>
            {/* Public Chart */}
            {projects.length > 0 && (
              <div className="card p-5">
                <h2 className="text-base font-semibold text-slate-900 mb-1">
                  Public Infrastructure Progress Comparison (%)
                </h2>
                <p className="text-xs text-slate-500 mb-4">Planned schedule progress vs verified actual completion</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="Planned" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Actual" fill="#0D9488" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Project Cards & Selected Detail */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {projects.length === 0 && (
                  <div className="card p-8 text-center text-sm text-slate-500 col-span-2">
                    No matching public infrastructure projects found.
                  </div>
                )}
                {projects.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => setSelected(p)}
                    className={`card p-5 cursor-pointer transition-all hover:border-[#0D9488] ${
                      selected?.id === p.id ? "ring-2 ring-[#0D9488]" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-mono text-xs font-semibold text-[#1E3A8A]">{p.project_code}</span>
                      <StatusBadge value={p.status} />
                    </div>
                    <h3 className="font-semibold text-slate-900 text-sm line-clamp-2">{p.name}</h3>
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5" /> {p.project_type}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {p.location}, {p.district}, {p.state}
                    </p>

                    <div className="mt-4">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-600">Overall Completion</span>
                        <span className="font-bold text-[#0D9488]">{p.overall_progress}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0D9488]"
                          style={{ width: `${Math.min(100, p.overall_progress)}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" /> Expected: {p.expected_completion_date}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Detail Panel */}
              <div className="card p-5 h-fit">
                {selected ? (
                  <div className="space-y-4">
                    <div>
                      <span className="font-mono text-xs font-semibold text-[#1E3A8A]">
                        {selected.project_code}
                      </span>
                      <h3 className="text-lg font-bold text-slate-900 mt-0.5">{selected.name}</h3>
                      <p className="text-xs text-slate-500 mt-1">{selected.description}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg text-xs">
                      <div>
                        <span className="text-slate-500 block">Actual Progress</span>
                        <span className="text-base font-bold text-[#0D9488]">{selected.overall_progress}%</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Planned Progress</span>
                        <span className="text-base font-bold text-slate-800">{selected.planned_progress}%</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Start Date</span>
                        <span className="font-medium text-slate-800">{selected.start_date}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Expected Completion</span>
                        <span className="font-medium text-slate-800">{selected.expected_completion_date}</span>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                        Public Milestones
                      </h4>
                      <div className="space-y-2">
                        {selected.milestones.length === 0 && (
                          <p className="text-xs text-slate-400">No milestones published.</p>
                        )}
                        {selected.milestones.map((m, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 text-xs"
                          >
                            <div>
                              <p className="font-medium text-slate-800">{m.title}</p>
                              <p className="text-slate-500">Target: {m.target_date}</p>
                            </div>
                            <StatusBadge value={m.status} />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">Select a project card to view public details.</p>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
