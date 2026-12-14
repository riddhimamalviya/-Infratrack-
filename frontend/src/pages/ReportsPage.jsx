import { useEffect, useState } from 'react';
import { FileText, Sparkles, Printer } from 'lucide-react';
import apiClient, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/formatters';

export default function ReportsPage() {
  const { hasRole } = useAuth();
  const [projects, setProjects] = useState([]);
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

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
      loadReports();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to generate report.'));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Project Status Reports (Gemini &amp; Structured)</h1>
          <p className="page-subtitle">
            Generate executive, deviation, delay-risk, and public transparency reports from live MongoDB records.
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

      <div className="grid-2">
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
                <button
                  key={rep._id}
                  type="button"
                  onClick={() => setSelectedReport(rep)}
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
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>
                      <FileText size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                      {rep.title}
                    </strong>
                    <span className="badge badge-neutral">{rep.generationEngine}</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>
                    {rep.project?.projectCode} &bull; {rep.reportType} &bull;{' '}
                    {formatDate(rep.createdAt)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Report Reader</h3>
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
    </div>
  );
}
