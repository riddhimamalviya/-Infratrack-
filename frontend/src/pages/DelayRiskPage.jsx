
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
  const [historyFilterProjectId, setHistoryFilterProjectId] = useState('All');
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
        extractErrorMessage(err, 'Failed to load delay-risk assessments.')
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

      const prediction = res.data.prediction;

      setSuccessMsg(
        `Prediction generated successfully! Risk Level: ${prediction.riskLevel} | Score: ${prediction.delayRiskScore}/100`
      );

      await loadData();
    } catch (err) {
      setError(
        extractErrorMessage(err, 'Failed to generate delay-risk assessment.')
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

  const getRiskColor = (risk) => {
    switch (risk) {
      case 'Critical':
        return '#991b1b';
      case 'High':
        return '#dc2626';
      case 'Medium':
        return '#d97706';
      default:
        return '#059669';
    }
  };

  const filteredPredictions =
    historyFilterProjectId === 'All'
      ? predictions
      : predictions.filter((p) => p.project?._id === historyFilterProjectId);

  return (
    <div>
      {/* Page Heading */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Delay-Risk Analysis</h1>
          <p className="page-subtitle">
            Monitor project delays, understand risks, and take timely action.
          </p>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="alert-banner error">
          {error}
        </div>
      )}

      {/* Success Message */}
      {successMsg && (
        <div className="alert-banner success">
          {successMsg}
        </div>
      )}

      {/* Project Selection and Chart */}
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
                  onChange={(e) => setSelectedProjectId(e.target.value)}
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

              {!mlInfo?.health?.reachable && !loading && (
                <p style={{ color: '#dc2626', fontSize: '0.82rem', margin: 0 }}>
                  Risk assessment is currently unavailable. Please try again
                  later.
                </p>
              )}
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

      {/* Prediction History */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            Risk Assessment History ({filteredPredictions.length})
          </h3>
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 200 }}
            value={historyFilterProjectId}
            onChange={(e) => setHistoryFilterProjectId(e.target.value)}
            aria-label="Filter predictions by project"
          >
            <option value="All">All Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.projectCode} — {p.title}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="loading-box">
            Loading assessments...
          </div>
        ) : filteredPredictions.length === 0 ? (
          <div className="empty-state">
            No risk assessments generated yet.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 20 }}>
            {filteredPredictions.map((pred) => (
              <div
                key={pred._id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 14,
                  padding: 20,
                  background: '#ffffff',
                  display: 'grid',
                  gap: 20,
                }}
              >
                {/* Project and Risk Score */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 14,
                  }}
                >
                  <div>
                    <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem' }}>
                      {pred.project?.projectCode} — {pred.project?.title}
                    </h3>

                    <span style={{ color: '#64748b', fontSize: '0.8rem' }}>
                      Assessed on {formatDate(pred.predictedAt)}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                    }}
                  >
                    <div style={{ textAlign: 'right' }}>
                      <div
                        style={{
                          fontSize: '1.35rem',
                          fontWeight: 800,
                          color: getRiskColor(pred.riskLevel),
                        }}
                      >
                        {pred.delayRiskScore}/100
                      </div>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Risk Score
                      </span>
                    </div>

                    <StatusBadge value={pred.riskLevel} />
                  </div>
                </div>

                {/* 1. AI Risk Summary */}
                <section
                  style={{
                    background: '#f8fafc',
                    borderRadius: 10,
                    padding: 16,
                    borderLeft: '4px solid #4361a8',
                  }}
                >
                  <h4 style={{ margin: '0 0 10px', color: '#1e293b' }}>
                    1. AI Risk Summary
                  </h4>

                  <p
                    style={{
                      margin: 0,
                      color: '#475569',
                      fontSize: '0.9rem',
                      lineHeight: 1.7,
                    }}
                  >
                    {pred.llmExplanation ||
                      'No additional risk explanation is available.'}
                  </p>
                </section>

                {/* 2. Contributing Factors */}
                <section>
                  <h4 style={{ margin: '0 0 12px', color: '#1e293b' }}>
                    2. Contributing Factors
                  </h4>

                  {pred.contributingFactors?.length > 0 ? (
                    <div style={{ display: 'grid', gap: 10 }}>
                      {pred.contributingFactors.map((cf, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 10,
                            padding: 12,
                            background: '#fff7ed',
                            border: '1px solid #fed7aa',
                            borderRadius: 9,
                          }}
                        >
                          <span style={{ color: '#ea580c', fontSize: '1rem' }}>
                            ●
                          </span>

                          <div>
                            <strong style={{ color: '#334155', fontSize: '0.88rem' }}>
                              {typeof cf === 'string' ? cf : cf.factor}
                            </strong>

                            {typeof cf !== 'string' && cf.detail && (
                              <p
                                style={{
                                  margin: '4px 0 0',
                                  color: '#64748b',
                                  fontSize: '0.83rem',
                                  lineHeight: 1.5,
                                }}
                              >
                                {cf.detail}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: '#64748b', fontSize: '0.88rem' }}>
                      No contributing factors available.
                    </p>
                  )}
                </section>

                {/* 3. Recommended Mitigation Actions */}
                <section>
                  <h4 style={{ margin: '0 0 12px', color: '#1e293b' }}>
                    3. Recommended Mitigation Actions
                  </h4>

                  {pred.recommendations?.length > 0 ? (
                    <div style={{ display: 'grid', gap: 9 }}>
                      {pred.recommendations.map((recommendation, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 10,
                            padding: 10,
                            background: '#f0fdf4',
                            borderRadius: 8,
                          }}
                        >
                          <span style={{ color: '#16a34a', fontWeight: 700 }}>
                            ✓
                          </span>

                          <span
                            style={{
                              color: '#334155',
                              fontSize: '0.88rem',
                              lineHeight: 1.5,
                            }}
                          >
                            {recommendation}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: '#64748b', fontSize: '0.88rem' }}>
                      No mitigation actions available.
                    </p>
                  )}
                </section>

                {/* 4. Prediction Information */}
                <section
                  style={{
                    borderTop: '1px solid #e2e8f0',
                    paddingTop: 16,
                  }}
                >
                  <h4 style={{ margin: '0 0 12px', color: '#1e293b' }}>
                    4. Prediction Information
                  </h4>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                      gap: 12,
                    }}
                  >
                    <div style={{ background: '#f8fafc', padding: 12, borderRadius: 8 }}>
                      <span style={{ fontSize: '0.77rem', color: '#64748b' }}>
                        Predicted Delay
                      </span>
                      <div style={{ fontWeight: 700, marginTop: 5 }}>
                        {pred.predictedDelayDays ?? 0} days
                      </div>
                    </div>

                    <div style={{ background: '#f8fafc', padding: 12, borderRadius: 8 }}>
                      <span style={{ fontSize: '0.77rem', color: '#64748b' }}>
                        Risk Level
                      </span>
                      <div style={{ marginTop: 5 }}>
                        <StatusBadge value={pred.riskLevel} />
                      </div>
                    </div>

                    <div style={{ background: '#f8fafc', padding: 12, borderRadius: 8 }}>
                      <span style={{ fontSize: '0.77rem', color: '#64748b' }}>
                        Risk Score
                      </span>
                      <div style={{ fontWeight: 700, marginTop: 5 }}>
                        {pred.delayRiskScore}/100
                      </div>
                    </div>

                    <div style={{ background: '#f8fafc', padding: 12, borderRadius: 8 }}>
                      <span style={{ fontSize: '0.77rem', color: '#64748b' }}>
                        Assessment Date
                      </span>
                      <div style={{ fontWeight: 700, marginTop: 5 }}>
                        {formatDate(pred.predictedAt)}
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
