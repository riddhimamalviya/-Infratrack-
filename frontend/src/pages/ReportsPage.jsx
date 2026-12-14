import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileBarChart2, Sparkles } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import MarkdownView from "../components/MarkdownView";
import { ErrorBanner, LoadingSpinner, SuccessBanner } from "../components/UI";

const REPORT_TYPES = [
  { value: "risk_explanation", label: "Delay-Risk Explanation & Recommendations" },
  { value: "weekly", label: "Weekly Project Report" },
  { value: "monthly", label: "Monthly Project Report" },
  { value: "executive_summary", label: "Executive Summary" },
];

export default function ReportsPage() {
  const { canUpdateProgress } = useAuth();
  const [searchParams] = useSearchParams();

  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(searchParams.get("project") || "");
  const [reportType, setReportType] = useState("risk_explanation");
  const [customFocus, setCustomFocus] = useState("");
  const [reports, setReports] = useState([]);
  const [activeReport, setActiveReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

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

  const fetchReports = async (pid) => {
    if (!pid) return;
    try {
      const res = await api.get(`/api/reports/${pid}`);
      setReports(res.data);
      setActiveReport(res.data[0] || null);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  useEffect(() => {
    if (selectedProjectId) fetchReports(selectedProjectId);
  }, [selectedProjectId]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setGenerating(true);
    try {
      const res = await api.post(`/api/reports/generate/${selectedProjectId}`, {
        report_type: reportType,
        custom_focus: customFocus || null,
      });
      setActiveReport(res.data);
      setSuccess(
        `Report generated via ${
          res.data.generation_mode === "gemini"
            ? `Google Gemini (${res.data.model_used})`
            : "Grounded Deterministic Engine (configure GEMINI_API_KEY in backend/.env for live Gemini)"
        }.`
      );
      await fetchReports(selectedProjectId);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">AI Reports & Risk Explanations</h2>
          <p className="text-sm text-slate-500">
            Gemini API synthesis strictly grounded in real MySQL progress metrics and Scikit-learn ML predictions.
          </p>
        </div>
        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="input-field w-80"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.project_code} — {p.name}</option>
          ))}
        </select>
      </div>

      <ErrorBanner message={error} onClose={() => setError("")} />
      <SuccessBanner message={success} onClose={() => setSuccess("")} />

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            {canUpdateProgress && (
              <div className="card p-5">
                <h3 className="text-base font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#0D9488]" />
                  Generate Grounded Report
                </h3>
                <form onSubmit={handleGenerate} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Report Type</label>
                    <select
                      value={reportType}
                      onChange={(e) => setReportType(e.target.value)}
                      className="input-field"
                    >
                      {REPORT_TYPES.map((rt) => (
                        <option key={rt.value} value={rt.value}>{rt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Optional Focus Area
                    </label>
                    <input
                      type="text"
                      value={customFocus}
                      onChange={(e) => setCustomFocus(e.target.value)}
                      className="input-field"
                      placeholder="e.g., Resource bottlenecks & recovery plan"
                    />
                  </div>
                  <button type="submit" disabled={generating} className="btn-primary w-full">
                    {generating ? "Generating Report..." : "Generate Report"}
                  </button>
                </form>
              </div>
            )}

            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Saved Reports ({reports.length})</h3>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {reports.length === 0 && (
                  <p className="text-xs text-slate-400">No reports generated for this project yet.</p>
                )}
                {reports.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setActiveReport(r)}
                    className={`w-full text-left rounded-lg border p-3 text-xs transition-colors ${
                      activeReport?.id === r.id
                        ? "border-[#0D9488] bg-teal-50/60"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <p className="font-semibold text-slate-900">{r.title}</p>
                    <p className="text-slate-500 mt-1">
                      Mode: {r.generation_mode} • {new Date(r.created_at).toLocaleString()}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="card p-6 lg:col-span-2">
            {!activeReport ? (
              <div className="py-16 text-center text-sm text-slate-400 flex flex-col items-center gap-2">
                <FileBarChart2 className="h-8 w-8 text-slate-300" />
                <span>Select or generate a report to inspect AI risk explanations and recommendations.</span>
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 mb-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{activeReport.title}</h3>
                    <p className="text-xs text-slate-500">
                      Generated by {activeReport.generated_by_name} • Mode:{" "}
                      <span className="font-semibold text-[#0D9488]">{activeReport.generation_mode}</span> (
                      {activeReport.model_used})
                    </p>
                  </div>
                </div>
                <MarkdownView content={activeReport.content_markdown} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
