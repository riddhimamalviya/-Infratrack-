import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BrainCircuit, Info, Play, ShieldAlert } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner, LoadingSpinner, StatusBadge, SuccessBanner } from "../components/UI";

export default function DelayPredictionPage() {
  const { canUpdateProgress } = useAuth();
  const [searchParams] = useSearchParams();

  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(searchParams.get("project") || "");
  const [history, setHistory] = useState([]);
  const [modelInfo, setModelInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [overrides, setOverrides] = useState({
    resource_availability_score: "",
    weather_impact_score: "",
    historical_contractor_delay_days: "",
  });

  useEffect(() => {
    Promise.all([api.get("/api/projects"), api.get("/api/ml/model-info")])
      .then(([pRes, mRes]) => {
        setProjects(pRes.data);
        setModelInfo(mRes.data);
        if (!selectedProjectId && pRes.data.length > 0) {
          setSelectedProjectId(String(pRes.data[0].id));
        }
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const loadHistory = async (pid) => {
    if (!pid) return;
    try {
      const res = await api.get(`/api/ml/history/${pid}`);
      setHistory(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  useEffect(() => {
    if (selectedProjectId) loadHistory(selectedProjectId);
  }, [selectedProjectId]);

  const handlePredict = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setRunning(true);
    const body = {};
    if (overrides.resource_availability_score !== "") {
      body.resource_availability_score = Number(overrides.resource_availability_score);
    }
    if (overrides.weather_impact_score !== "") {
      body.weather_impact_score = Number(overrides.weather_impact_score);
    }
    if (overrides.historical_contractor_delay_days !== "") {
      body.historical_contractor_delay_days = Number(overrides.historical_contractor_delay_days);
    }

    try {
      const res = await api.post(`/api/ml/predict/${selectedProjectId}`, body);
      setSuccess(
        `ML Prediction complete: ${res.data.delay_risk} Risk — Predicted Delay ${res.data.predicted_delay_days} days.`
      );
      await loadHistory(selectedProjectId);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  const latest = history[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">ML Delay Prediction Engine</h2>
          <p className="text-sm text-slate-500">
            Scikit-learn classification & regression predicting delay risk, delay days, and completion date.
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

      {modelInfo && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
          <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Model Transparency Notice:</strong> {modelInfo.dataset_disclaimer} (Dataset:{" "}
            {modelInfo.total_samples} demonstration samples, Best Classifier: <code>{modelInfo.best_classifier}</code>,
            Best Regressor: <code>{modelInfo.best_regressor}</code>).
          </div>
        </div>
      )}

      <ErrorBanner message={error} onClose={() => setError("")} />
      <SuccessBanner message={success} onClose={() => setSuccess("")} />

      {loading ? (
        <LoadingSpinner />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Run Prediction Card */}
            <div className="card p-5 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <BrainCircuit className="h-4 w-4 text-[#0D9488]" />
                Run Live ML Prediction
              </h3>
              <p className="text-xs text-slate-500">
                Features (schedule variance, planned/actual progress, delayed activities, budget utilization) are
                extracted automatically from MySQL. Optionally override site condition inputs for what-if analysis:
              </p>
              <form onSubmit={handlePredict} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Resource Availability Override (1–10)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={overrides.resource_availability_score}
                    onChange={(e) =>
                      setOverrides({ ...overrides, resource_availability_score: e.target.value })
                    }
                    className="input-field"
                    placeholder="Leave blank to use DB value"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Weather Impact Override (0–10)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={overrides.weather_impact_score}
                    onChange={(e) => setOverrides({ ...overrides, weather_impact_score: e.target.value })}
                    className="input-field"
                    placeholder="Leave blank to use DB value"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Historical Contractor Delay (Days)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={overrides.historical_contractor_delay_days}
                    onChange={(e) =>
                      setOverrides({ ...overrides, historical_contractor_delay_days: e.target.value })
                    }
                    className="input-field"
                    placeholder="Leave blank to use DB value"
                  />
                </div>
                {canUpdateProgress && (
                  <button type="submit" disabled={running || !selectedProjectId} className="btn-teal w-full">
                    <Play className="h-4 w-4" />
                    {running ? "Running Scikit-Learn Pipeline..." : "Predict Delay Risk"}
                  </button>
                )}
              </form>
            </div>

            {/* Latest Prediction Result */}
            <div className="card p-5 lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">Latest Delay Prediction Output</h3>
                {latest && <StatusBadge value={latest.delay_risk} />}
              </div>

              {!latest ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  No prediction stored yet for this project. Click &ldquo;Predict Delay Risk&rdquo; to run the ML model.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-slate-50 p-4 rounded-xl">
                    <div>
                      <span className="text-xs text-slate-500">Delay Risk</span>
                      <p className="text-lg font-bold text-slate-900 mt-1">{latest.delay_risk}</p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500">Predicted Delay</span>
                      <p className="text-lg font-bold text-rose-600 mt-1">
                        {latest.predicted_delay_days} days{" "}
                        <span className="text-xs font-normal text-slate-500">
                          (±{latest.prediction_uncertainty_days}d)
                        </span>
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500">Estimated Completion</span>
                      <p className="text-sm font-bold text-[#1E3A8A] mt-1">{latest.estimated_completion_date}</p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500">Model Confidence</span>
                      <p className="text-lg font-bold text-[#0D9488] mt-1">
                        {(latest.confidence_score * 100).toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5 text-[#0D9488]" />
                      Key Factors Contributing to Delay
                    </h4>
                    <div className="space-y-2">
                      {latest.contributing_factors_json.map((f, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-semibold text-slate-900">{f.factor}</span>{" "}
                            <span className="text-slate-500">({f.observed_value})</span>
                            <p className="text-slate-600 mt-0.5">{f.explanation}</p>
                          </div>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                            {f.impact}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Model Comparison Benchmarks */}
          {modelInfo && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="card p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">
                  Classification Model Comparison (Risk Tier)
                </h3>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Model</th>
                      <th className="py-2">Accuracy</th>
                      <th className="py-2">Precision</th>
                      <th className="py-2">Recall</th>
                      <th className="py-2">Macro F1</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {Object.entries(modelInfo.classification_comparison).map(([name, m]) => (
                      <tr key={name} className={name === modelInfo.best_classifier ? "bg-teal-50/50 font-semibold" : ""}>
                        <td className="py-2">{name}</td>
                        <td className="py-2">{m.accuracy}</td>
                        <td className="py-2">{m.precision_weighted}</td>
                        <td className="py-2">{m.recall_weighted}</td>
                        <td className="py-2">{m.f1_macro}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="card p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">
                  Regression Model Comparison (Delay Days)
                </h3>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Model</th>
                      <th className="py-2">MAE (Days)</th>
                      <th className="py-2">RMSE (Days)</th>
                      <th className="py-2">R² Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {Object.entries(modelInfo.regression_comparison).map(([name, m]) => (
                      <tr key={name} className={name === modelInfo.best_regressor ? "bg-teal-50/50 font-semibold" : ""}>
                        <td className="py-2">{name}</td>
                        <td className="py-2">{m.mae_days}</td>
                        <td className="py-2">{m.rmse_days}</td>
                        <td className="py-2">{m.r2_score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Prediction History */}
          {history.length > 0 && (
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Prediction Audit Log</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2 pr-3">Timestamp</th>
                      <th className="py-2 pr-3">Risk</th>
                      <th className="py-2 pr-3">Predicted Delay</th>
                      <th className="py-2 pr-3">Est. Completion</th>
                      <th className="py-2 pr-3">Confidence</th>
                      <th className="py-2">Models Used</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="py-2 pr-3">{new Date(h.created_at).toLocaleString()}</td>
                        <td className="py-2 pr-3"><StatusBadge value={h.delay_risk} /></td>
                        <td className="py-2 pr-3 font-semibold">{h.predicted_delay_days} days (±{h.prediction_uncertainty_days}d)</td>
                        <td className="py-2 pr-3">{h.estimated_completion_date}</td>
                        <td className="py-2 pr-3">{(h.confidence_score * 100).toFixed(1)}%</td>
                        <td className="py-2 text-slate-500">{h.model_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
