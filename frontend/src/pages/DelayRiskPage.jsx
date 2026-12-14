
import { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import { Sparkles } from 'lucide-react';
import '../utils/chartSetup';
import apiClient, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import { formatDate } from '../utils/formatters';

export default function DelayRiskPage() {
  const { hasRole } = useAuth();

  const [projects, setProjects] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [mlInfo, setMlInfo] = useState(null);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadData = async () => {
    setLoading(true);

    try {
      const [projRes, predRes, infoRes] = await Promise.all([
        apiClient.get('/projects'),
        apiClient.get('/predictions'),
        apiClient.get('/predictions/ml-info'),
      ]);

      const projList = projRes.data.projects || [];

      setProjects(projList);
      setPredictions(predRes.data.predictions || []);
      setMlInfo(infoRes.data);

      if (projList.length > 0 && !selectedProjectId) {
        setSelectedProjectId(projList[0]._id);
      }
    } catch (err) {
      setError(
        extractErrorMessage(err, 'Failed to load delay-risk intelligence.')
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRunPrediction = async () => {
    if (!selectedProjectId) return;

    setRunning(true);
    setError('');
    setSuccessMsg('');

    try {
      const res = await apiClient.post('/predictions/trigger', {
        projectId: selectedProjectId,
      });

      setSuccessMsg(
        `Prediction stored (${res.data.prediction.riskLevel}, score ${res.data.prediction.delayRiskScore}/100) via ${res.data.prediction.source}.`
      );

      loadData();
    } catch (err) {
      setError(
        extractErrorMessage(err, 'Failed to trigger delay-risk prediction.')
      );
    } finally {
      setRunning(false);
    }
  };

  const latestPerProject = Object.values(
    predictions.reduce((acc, pred) => {
      const pid = pred.project?._id;

      if (pid && !acc[pid]) {
        acc[pid] = pred;
      }

      return acc;
    }, {})
  );

  const chartData = {
    labels: latestPerProject.map(
      (p) => p.project?.projectCode || 'Project'
    ),

    datasets: [
      {
        label: 'Delay Risk Score (0-100)',
        data: latestPerProject.map((p) => p.delayRiskScore),

        backgroundColor: latestPerProject.map((p) =>
          p.delayRiskScore >= 75
            ? '#dc2626'
            : p.delayRiskScore >= 55
              ? '#f97316'
              : p.delayRiskScore >= 30
                ? '#d97706'
                : '#059669'
        ),

        borderRadius: 6,
      },
    ],
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Delay-Risk Analysis</h1>

          <p className="page-subtitle">
            Connects MongoDB project features to the external Python FastAPI ML
            model and enriches results with Gemini explanations.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert-banner error">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="alert-banner success">
          {successMsg}
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              Run Delay-Risk Assessment
            </h3>
          </div>

          {hasRole('Admin', 'Project Manager', 'Site Engineer') ? (
            <div style={{ display: 'grid', gap: 14 }}>
              <div className="form-group">
                <label className="form-label">
                  Select Project to Analyze
                </label>

                <select
                  className="form-select"
                  value={selectedProjectId}
                  onChange={(e) =>
                    setSelectedProjectId(e.target.value)
                  }
                >
                  <option value="">Select a project</option>

                  {projects.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.projectCode} — {p.title} ({p.overallProgress}% done)
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                disabled={
                  running ||
                  !selectedProjectId ||
                  !mlInfo?.health?.reachable
                }
                onClick={handleRunPrediction}
              >
                <Sparkles size={16} />

                {running
                  ? 'Generating Prediction...'
                  : 'Generate Prediction'}
              </button>
            </div>
          ) : (
            <div className="empty-state">
              Public Viewers can inspect published delay-risk assessments below.
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              Latest Risk Score by Project
            </h3>
          </div>

          <div className="chart-container">
            <Bar
              data={chartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  y: {
                    beginAtZero: true,
                    max: 100,
                  },
                },
              }}
            />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            Prediction History &amp; AI Explanations ({predictions.length})
          </h3>
        </div>

        {loading ? (
          <div className="loading-box">
            Loading predictions...
          </div>
        ) : predictions.length === 0 ? (
          <div className="empty-state">
            No predictions generated yet.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            {predictions.map((pred) => (
              <div
                key={pred._id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 18,
                  background: '#f8fafc',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginBottom: 10,
                  }}
                >
                  <div>
                    <strong style={{ fontSize: '1.02rem' }}>
                      {pred.project?.projectCode} — {pred.project?.title}
                    </strong>

                    <div
                      style={{
                        fontSize: '0.78rem',
                        color: '#64748b',
                      }}
                    >
                      Source:{' '}

                      <span
                        className={`badge ${pred.source === 'ml-fastapi'
                            ? 'badge-success'
                            : 'badge-warning'
                          }`}
                      >
                        {pred.source === 'demo-sample'
                          ? 'Demonstration Sample (ML Offline)'
                          : pred.source}
                      </span>

                      {' '}({pred.mlModelVersion}) &bull;{' '}
                      {formatDate(pred.predictedAt)}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: '1.05rem',
                      }}
                    >
                      Score: {pred.delayRiskScore}/100
                    </span>

                    <span className="badge badge-neutral">
                      +{pred.predictedDelayDays}d delay
                    </span>

                    <StatusBadge value={pred.riskLevel} />
                  </div>
                </div>

                <p
                  style={{
                    margin: '0 0 12px',
                    color: '#1e293b',
                    fontSize: '0.9rem',
                  }}
                >
                  {pred.llmExplanation}
                </p>

                {pred.contributingFactors?.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    {pred.contributingFactors.map((cf, idx) => (
                      <div
                        key={idx}
                        style={{
                          background: '#fff',
                          border: '1px solid #e2e8f0',
                          borderRadius: 8,
                          padding: '6px 10px',
                          fontSize: '0.78rem',
                        }}
                      >
                        <strong>{cf.factor}:</strong> {cf.detail}
                      </div>
                    ))}
                  </div>
                )}

                {pred.recommendations?.length > 0 && (
                  <div
                    style={{
                      fontSize: '0.82rem',
                      color: '#334155',
                    }}
                  >
                    <strong>Mitigation Actions:</strong>{' '}
                    {pred.recommendations.join(' • ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
