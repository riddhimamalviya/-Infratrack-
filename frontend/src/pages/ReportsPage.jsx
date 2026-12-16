import { useEffect, useState } from 'react';
import { FileText, Sparkles, Printer, RefreshCw, Trash2 } from 'lucide-react';
import apiClient, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatDate } from '../utils/formatters';

export default function ReportsPage() {
  const { user, hasRole } = useAuth();
  const [projects, setProjects] = useState([]);
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [reportToDelete, setReportToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [insightsProjectId, setInsightsProjectId] = useState('');
  const [insightsResult, setInsightsResult] = useState(null);
  const [loadingInsights, setLoadingInsights] = useState(false);

  const [form, setForm] = useState({
    projectId: '',
    reportType: 'Executive Summary',
    title: '',
    isPublicReport: false,
  });

  const loadReports = async () => {
    setLoading(true);
    try {
      const [projRes, repRes] = await Promise.all([
        apiClient.get('/projects'),
        apiClient.get('/reports'),
      ]);
      const projList = projRes.data.projects || [];
      const repList = repRes.data.reports || [];
      setProjects(projList);
      setReports(repList);
      if (projList.length > 0 && !form.projectId) {
        setForm((p) => ({ ...p, projectId: projList[0]._id }));
      }
      if (projList.length > 0 && !insightsProjectId) {
        setInsightsProjectId(projList[0]._id);
      }
      if (repList.length > 0 && !selectedReport) {
        setSelectedReport(repList[0]);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load reports.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const canDeleteReport = (rep) => {
    if (!rep || !user) return false;
    if (user.role === 'Admin') return true;
    const ownerId = rep.generatedBy?._id || rep.generatedBy;
    return Boolean(ownerId && String(ownerId) === String(user._id));
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiClient.post('/reports/generate', form);
      setSuccessMsg(`Report generated (${res.data.report.generationEngine}).`);
      setSelectedReport(res.data.report);
      setForm((p) => ({ ...p, title: '' }));
      await loadReports();
      window.dispatchEvent(new Event('infratrack:alerts-updated'));
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to generate report.'));
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerate = async () => {
    if (!selectedReport?._id) return;
    setRegenerating(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiClient.post(`/reports/${selectedReport._id}/regenerate`);
      setSelectedReport(res.data.report);
      setReports((prev) =>
        prev.map((r) => (r._id === res.data.report._id ? res.data.report : r))
      );
      setSuccessMsg(`Report regenerated (${res.data.report.generationEngine}).`);
      window.dispatchEvent(new Event('infratrack:alerts-updated'));
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to regenerate report.'));
    } finally {
      setRegenerating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!reportToDelete?._id || deleting) return;
    const targetId = reportToDelete._id;
    setDeleting(true);
    setError('');
    setSuccessMsg('');
    try {
      await apiClient.delete(`/reports/${targetId}`);
      const remaining = reports.filter((r) => r._id !== targetId);
      setReports(remaining);
      if (selectedReport?._id === targetId) {
        setSelectedReport(remaining[0] || null);
      }
      setReportToDelete(null);
      setSuccessMsg('Report deleted successfully.');
    } catch (err) {
      setReportToDelete(null);
      setError(extractErrorMessage(err, 'Failed to delete report.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleGenerateInsights = async () => {
    if (!insightsProjectId) return;
    setLoadingInsights(true);
    setError('');
    try {
      const res = await apiClient.post('/predictions/insights', {
        projectId: insightsProjectId,
      });
      setInsightsResult(res.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to generate AI project insights.'));
    } finally {
      setLoadingInsights(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Project Status Reports</h1>
          <p className="page-subtitle">
            Generate clear reports on project progress, delays, performance, and overall development.
          </p>
        </div>
        {selectedReport && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => window.print()}
          >
            <Printer size={15} /> Print Report
          </button>
        )}
      </div>

      {error && <div className="alert-banner error">{error}</div>}
      {successMsg && <div className="alert-banner success">{successMsg}</div>}

      {hasRole('Admin', 'Project Manager', 'Site Engineer') && (
        <div className="card" style={{ marginBottom: 22 }}>
          <div className="card-header">
            <h3 className="card-title">Generate New Report</h3>
          </div>
          <form onSubmit={handleGenerate} className="form-grid">
            <div className="form-group">
              <label className="form-label">Project *</label>
              <select
                className="form-select"
                required
                value={form.projectId}
                onChange={(e) => setForm((p) => ({ ...p, projectId: e.target.value }))}
              >
                <option value="">Select project</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.projectCode} — {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Report Type</label>
              <select
                className="form-select"
                value={form.reportType}
                onChange={(e) => setForm((p) => ({ ...p, reportType: e.target.value }))}
              >
                <option value="Executive Summary">Executive Summary</option>
                <option value="Deviation Analysis">Deviation Analysis</option>
                <option value="Delay Risk Brief">Delay Risk Brief</option>
                <option value="Public Transparency Digest">Public Transparency Digest</option>
                <option value="Weekly Progress">Weekly Progress</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Custom Report Title (optional)</label>
              <input
                className="form-input"
                placeholder="Auto-generated if left blank"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              />
            </div>

            <div className="form-group" style={{ justifyContent: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 18 }}>
                <input
                  type="checkbox"
                  checked={form.isPublicReport}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, isPublicReport: e.target.checked }))
                  }
                />
                <span className="form-label" style={{ margin: 0 }}>
                  Publish to Public Transparency Portal (only if project is public)
                </span>
              </label>
            </div>

            <div className="form-group full" style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={generating || !form.projectId}
              >
                <Sparkles size={15} />
                {generating ? 'Generating Report...' : 'Generate & Save Report'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid-2" style={{ marginBottom: 22 }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Saved Reports ({reports.length})</h3>
          </div>
          {loading ? (
            <div className="loading-box">Loading reports...</div>
          ) : reports.length === 0 ? (
            <div className="empty-state">No reports generated yet.</div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {reports.map((rep) => (
                <div
                  key={rep._id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedReport(rep)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedReport(rep);
                    }
                  }}
                  style={{
                    textAlign: 'left',
                    padding: 14,
                    borderRadius: 10,
                    border:
                      selectedReport?._id === rep._id
                        ? '2px solid #2563eb'
                        : '1px solid #e2e8f0',
                    background: selectedReport?._id === rep._id ? '#eff6ff' : '#fff',
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 8,
                    }}
                  >
                    <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>
                      <FileText size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                      {rep.title}
                    </strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <span className="badge badge-neutral">{rep.generationEngine}</span>
                      {canDeleteReport(rep) && (
                        <button
                          type="button"
                          title="Delete report"
                          aria-label={`Delete ${rep.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setReportToDelete(rep);
                          }}
                          style={{
                            border: '1px solid #fecaca',
                            background: '#fef2f2',
                            color: '#dc2626',
                            borderRadius: 6,
                            padding: '4px 6px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>
                    {rep.project?.projectCode} &bull; {rep.reportType} &bull;{' '}
                    {formatDate(rep.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Report Reader</h3>
            {selectedReport && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {hasRole('Admin', 'Project Manager', 'Site Engineer') && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={regenerating}
                    onClick={handleRegenerate}
                  >
                    <RefreshCw size={14} />
                    {regenerating ? 'Regenerating...' : 'Regenerate AI Report'}
                  </button>
                )}
                {canDeleteReport(selectedReport) && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{
                      background: '#fef2f2',
                      color: '#dc2626',
                      border: '1px solid #fecaca',
                    }}
                    onClick={() => setReportToDelete(selectedReport)}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                )}
              </div>
            )}
          </div>
          {!selectedReport ? (
            <div className="empty-state">Select a report from the list to preview.</div>
          ) : (
            <div>
              <div style={{ marginBottom: 12 }}>
                <span className="badge badge-info">{selectedReport.reportType}</span>{' '}
                <span className="badge badge-neutral">{selectedReport.generationEngine}</span>
                {selectedReport.isPublicReport && (
                  <span className="badge badge-success" style={{ marginLeft: 6 }}>
                    Public Digest
                  </span>
                )}
              </div>
              <h3 style={{ margin: '0 0 6px' }}>{selectedReport.title}</h3>
              <p style={{ margin: '0 0 14px', fontSize: '0.82rem', color: '#64748b' }}>
                Generated by {selectedReport.generatedBy?.name} on{' '}
                {formatDate(selectedReport.createdAt)}
              </p>

              {selectedReport.keyMetricsSnapshot && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: 8,
                    marginBottom: 14,
                    padding: 12,
                    background: '#f8fafc',
                    borderRadius: 10,
                    fontSize: '0.82rem',
                  }}
                >
                  <div>
                    <strong>Actual Progress:</strong>{' '}
                    {selectedReport.keyMetricsSnapshot.overallProgress ?? '—'}%
                  </div>
                  <div>
                    <strong>Planned Progress:</strong>{' '}
                    {selectedReport.keyMetricsSnapshot.plannedProgress ?? '—'}%
                  </div>
                  <div>
                    <strong>Schedule Deviation:</strong>{' '}
                    {selectedReport.keyMetricsSnapshot.scheduleDeviationDays ?? 0}d
                  </div>
                  <div>
                    <strong>Budget Utilization:</strong>{' '}
                    {selectedReport.keyMetricsSnapshot.budgetUtilizationPct ?? '—'}%
                  </div>
                </div>
              )}

              <pre
                style={{
                  whiteSpace: 'pre-wrap',
                  fontFamily: 'inherit',
                  fontSize: '0.88rem',
                  lineHeight: 1.6,
                  background: '#f8fafc',
                  padding: 14,
                  borderRadius: 10,
                  border: '1px solid #e2e8f0',
                  margin: 0,
                }}
              >
                {selectedReport.aiNarrative || selectedReport.summaryText}
              </pre>
            </div>
          )}
        </div>
      </div>

      {/* AI Insights Section inside Reports & AI Insights */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">AI Project Insights</h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
              Analyze project performance trends, potential risks, ML delay-risk results, and actionable mitigations.
            </p>
          </div>
          {insightsResult?.insights?.engine && (
            <span className="badge badge-neutral">{insightsResult.insights.engine}</span>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            alignItems: 'flex-end',
            marginBottom: insightsResult ? 18 : 0,
          }}
        >
          <div className="form-group" style={{ flex: 1, minWidth: 240, margin: 0 }}>
            <label className="form-label">Select Project for AI Insights</label>
            <select
              className="form-select"
              value={insightsProjectId}
              onChange={(e) => setInsightsProjectId(e.target.value)}
            >
              <option value="">Select project</option>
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
            disabled={loadingInsights || !insightsProjectId}
            onClick={handleGenerateInsights}
          >
            <Sparkles size={15} />
            {loadingInsights ? 'Analyzing Project...' : 'Generate AI Insights'}
          </button>
        </div>

        {insightsResult?.insights && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div
              style={{
                background: '#f8fafc',
                borderRadius: 10,
                padding: 14,
                borderLeft: '4px solid #2563eb',
              }}
            >
              <strong style={{ display: 'block', marginBottom: 6 }}>Project Insight Summary</strong>
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#334155', lineHeight: 1.6 }}>
                {insightsResult.insights.summary}
              </p>
            </div>

            <div style={{ background: '#f8fafc', borderRadius: 10, padding: 14 }}>
              <strong style={{ display: 'block', marginBottom: 6 }}>Performance Trends</strong>
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#334155', lineHeight: 1.6 }}>
                {insightsResult.insights.performanceTrends}
              </p>
            </div>

            <div style={{ background: '#f8fafc', borderRadius: 10, padding: 14 }}>
              <strong style={{ display: 'block', marginBottom: 6 }}>
                ML Delay-Risk Prediction Explanation
              </strong>
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#334155', lineHeight: 1.6 }}>
                {insightsResult.insights.mlPredictionExplanation}
              </p>
            </div>

            <div className="grid-2">
              <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10, padding: 14 }}>
                <strong style={{ display: 'block', marginBottom: 8 }}>Potential Risks &amp; Factors</strong>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.86rem', color: '#334155', display: 'grid', gap: 6 }}>
                  {(insightsResult.insights.potentialRisks || []).map((r, i) => (
                    <li key={`risk-${i}`}>{r}</li>
                  ))}
                  {(insightsResult.insights.contributingFactorsExplained || []).map((f, i) => (
                    <li key={`fac-${i}`}>{f}</li>
                  ))}
                </ul>
              </div>

              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: 14 }}>
                <strong style={{ display: 'block', marginBottom: 8 }}>
                  Mitigation Strategies &amp; Recommendations
                </strong>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.86rem', color: '#334155', display: 'grid', gap: 6 }}>
                  {(insightsResult.insights.mitigationStrategies || []).map((m, i) => (
                    <li key={`mit-${i}`}>{m}</li>
                  ))}
                  {(insightsResult.insights.recommendations || []).map((rec, i) => (
                    <li key={`rec-${i}`}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(reportToDelete)}
        title="Delete Report"
        message={`Are you sure you want to delete "${reportToDelete?.title || 'this report'}"? This action cannot be undone.`}
        cancelLabel="Cancel"
        confirmLabel={deleting ? 'Deleting...' : 'Yes, Delete'}
        onCancel={() => {
          if (!deleting) setReportToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
