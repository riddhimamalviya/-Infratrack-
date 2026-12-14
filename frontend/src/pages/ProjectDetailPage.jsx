import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BrainCircuit, Calendar, FileBarChart2, MapPin, TrendingUp, Users } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { ErrorBanner, LoadingSpinner, StatusBadge, formatCurrencyINR } from "../components/UI";

export default function ProjectDetailPage() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [progressData, setProgressData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api.get(`/api/projects/${projectId}`),
      api.get(`/api/progress/${projectId}`),
    ])
      .then(([projRes, progRes]) => {
        setProject(projRes.data);
        setProgressData(progRes.data);
      })
      .catch((err) => setError(getErrorMessage(err, "Failed to load project details.")))
      .finally(() => setLoading(false));
  }, [projectId]);

  if (loading) return <LoadingSpinner label="Loading project workspace..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!project) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/projects" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Projects
          </Link>
          <div className="flex items-center gap-3">
            <span className="rounded-md bg-[#1E3A8A] px-2.5 py-1 font-mono text-xs font-bold text-white">
              {project.project_code}
            </span>
            <h2 className="text-2xl font-bold text-slate-900">{project.name}</h2>
            <StatusBadge value={project.status} />
          </div>
          <p className="text-sm text-slate-500 mt-1 flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#0D9488]" />
            {project.location}, {project.district}, {project.state} • Contractor: {project.contractor_name}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to={`/progress?project=${project.id}`} className="btn-secondary">
            <TrendingUp className="h-4 w-4" /> Progress
          </Link>
          <Link to={`/delay-prediction?project=${project.id}`} className="btn-teal">
            <BrainCircuit className="h-4 w-4" /> Run ML Risk
          </Link>
          <Link to={`/reports?project=${project.id}`} className="btn-primary">
            <FileBarChart2 className="h-4 w-4" /> AI Report
          </Link>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <p className="text-xs text-slate-500">Overall Actual vs Planned</p>
          <p className="text-xl font-bold text-[#0D9488] mt-1">
            {project.metrics.overall_progress}%{" "}
            <span className="text-sm font-normal text-slate-500">/ {project.metrics.planned_progress}%</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Variance: {project.metrics.schedule_variance}%</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500">Budget & Utilization</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{formatCurrencyINR(project.budget)}</p>
          <p className="text-xs text-slate-500 mt-1">{project.metrics.budget_utilization_pct}% utilized</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500">Activities & Delays</p>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {project.metrics.completed_activities}/{project.metrics.total_activities}
          </p>
          <p className="text-xs text-rose-600 mt-1">{project.metrics.delayed_activities} delayed</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500">Timeline</p>
          <p className="text-sm font-bold text-slate-900 mt-1 flex items-center gap-1">
            <Calendar className="h-4 w-4 text-[#1E3A8A]" />
            Due {project.expected_completion_date}
          </p>
          <p className="text-xs text-slate-500 mt-1">{project.metrics.remaining_duration_days} days remaining</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card p-5 lg:col-span-2">
          <h3 className="text-base font-semibold text-slate-900 mb-3">Activities Breakdown</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Activity</th>
                  <th className="py-2 pr-3">Planned %</th>
                  <th className="py-2 pr-3">Actual %</th>
                  <th className="py-2 pr-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(progressData?.activity_breakdown || []).map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#1E3A8A]">{a.activity_code}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-800">{a.name}</td>
                    <td className="py-2.5 pr-3">{a.planned_progress}%</td>
                    <td className="py-2.5 pr-3 font-bold text-[#0D9488]">{a.actual_progress}%</td>
                    <td className="py-2.5 pr-3"><StatusBadge value={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Users className="h-4 w-4 text-[#0D9488]" /> Assigned Team
          </h3>
          <div className="space-y-2">
            {project.members.length === 0 && <p className="text-xs text-slate-400">No members assigned yet.</p>}
            {project.members.map((m) => (
              <div key={m.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <p className="font-semibold text-slate-800">{m.full_name}</p>
                <p className="text-slate-500">{m.assignment_role} • {m.email}</p>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-200 pt-3 text-xs text-slate-600">
            <p className="font-semibold text-slate-800 mb-1">Description</p>
            <p>{project.description || "No description provided."}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
