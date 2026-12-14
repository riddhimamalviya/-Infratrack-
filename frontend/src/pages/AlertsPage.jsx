import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Plus } from 'lucide-react';
import apiClient, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import { formatDate } from '../utils/formatters';

export default function AlertsPage() {
  const { hasRole } = useAuth();
  const [projects, setProjects] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [filters, setFilters] = useState({ status: 'All', severity: 'All' });
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [form, setForm] = useState({
    projectId: '',
    alertType: 'System',
    severity: 'Warning',
    title: '',
    message: '',
    sendWhatsapp: false,
    sendSms: false,
    recipientPhone: '',
  });

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const [projRes, alertRes] = await Promise.all([
        apiClient.get('/projects'),
        apiClient.get('/alerts', { params: filters }),
      ]);
      const projList = projRes.data.projects || [];
      setProjects(projList);
      setAlerts(alertRes.data.alerts || []);
      if (projList.length > 0 && !form.projectId) {
        setForm((p) => ({ ...p, projectId: projList[0]._id }));
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load alerts.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [filters.status, filters.severity]);

  const handleStatusChange = async (id, status) => {
    try {
      await apiClient.patch(`/alerts/${id}/status`, { status });
      loadAlerts();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update alert status.'));
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiClient.post('/alerts', form);
      const externalLogs = (res.data.alert.deliveryLog || []).filter(
        (d) => d.channel !== 'inApp'
      );
      const extStatusText = externalLogs.length
        ? externalLogs.map((d) => `${d.channel}: ${d.status}`).join(', ')
        : 'in-app only';
      setSuccessMsg(`Alert saved (${extStatusText}).`);
      setShowCreate(false);
      setForm((p) => ({ ...p, title: '', message: '' }));
      loadAlerts();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to create alert.'));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Alerts &amp; WhatsApp / SMS Notifications</h1>
          <p className="page-subtitle">
            Automated deviation, completion, milestone, and delay-risk alerts stored in MongoDB with Twilio delivery logs.
          </p>
        </div>
        {hasRole('Admin', 'Project Manager') && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreate((v) => !v)}
          >
            <Plus size={16} />
            {showCreate ? 'Close Form' : 'Dispatch Alert'}
          </button>
        )}
      </div>

      {error && <div className="alert-banner error">{error}</div>}
      {successMsg && <div className="alert-banner success">{successMsg}</div>}

      {showCreate && (
        <div className="card" style={{ marginBottom: 20 }}>
          <h3 className="card-title" style={{ marginBottom: 14 }}>
            Create &amp; Dispatch Stakeholder Alert
          </h3>
          <form onSubmit={handleCreate} className="form-grid">
            <div className="form-group">
              <label className="form-label">Project *</label>
              <select
                className="form-select"
                required
                value={form.projectId}
                onChange={(e) => setForm((p) => ({ ...p, projectId: e.target.value }))}
              >
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.projectCode} — {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Severity</label>
              <select
                className="form-select"
                value={form.severity}
                onChange={(e) => setForm((p) => ({ ...p, severity: e.target.value }))}
              >
                <option value="Info">Info</option>
                <option value="Warning">Warning</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Alert Type</label>
              <select
                className="form-select"
                value={form.alertType}
                onChange={(e) => setForm((p) => ({ ...p, alertType: e.target.value }))}
              >
                <option value="System">System</option>
                <option value="Schedule Deviation">Schedule Deviation</option>
                <option value="Delay Risk">Delay Risk</option>
                <option value="Activity Completed">Activity Completed</option>
                <option value="Milestone Reached">Milestone Reached</option>
                <option value="Budget Overrun">Budget Overrun</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Recipient Phone (E.164, optional)</label>
              <input
                className="form-input"
                placeholder="+919876543210"
                value={form.recipientPhone}
                onChange={(e) => setForm((p) => ({ ...p, recipientPhone: e.target.value }))}
              />
            </div>

            <div className="form-group full">
              <label className="form-label">Alert Title *</label>
              <input
                className="form-input"
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              />
            </div>

            <div className="form-group full">
              <label className="form-label">Message *</label>
              <textarea
                className="form-textarea"
                rows={2}
                required
                value={form.message}
                onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
              />
            </div>

            <div className="form-group full" style={{ flexDirection: 'row', gap: 18 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={form.sendWhatsapp}
                  onChange={(e) => setForm((p) => ({ ...p, sendWhatsapp: e.target.checked }))}
                />
                Send WhatsApp via Twilio
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={form.sendSms}
                  onChange={(e) => setForm((p) => ({ ...p, sendSms: e.target.checked }))}
                />
                Send SMS via Twilio
              </label>
            </div>

            <div className="form-group full" style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary">
                <Bell size={15} /> Create Alert
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="filter-bar">
        <select
          className="form-select"
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
        >
          <option value="All">All Statuses</option>
          <option value="Unread">Unread</option>
          <option value="Acknowledged">Acknowledged</option>
          <option value="Resolved">Resolved</option>
        </select>

        <select
          className="form-select"
          value={filters.severity}
          onChange={(e) => setFilters((f) => ({ ...f, severity: e.target.value }))}
        >
          <option value="All">All Severities</option>
          <option value="Info">Info</option>
          <option value="Warning">Warning</option>
          <option value="High">High</option>
          <option value="Critical">Critical</option>
        </select>
      </div>

      <div className="card">
        {loading ? (
          <div className="loading-box">Loading alerts...</div>
        ) : alerts.length === 0 ? (
          <div className="empty-state">No alerts matched your filters.</div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {alerts.map((a) => (
              <div
                key={a._id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 16,
                  background: a.status === 'Unread' ? '#fff' : '#f8fafc',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginBottom: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <StatusBadge value={a.severity} />
                    <span className="badge badge-neutral">{a.alertType}</span>
                    <strong>{a.title}</strong>
                  </div>
                  <StatusBadge value={a.status} />
                </div>

                <p style={{ margin: '0 0 10px', color: '#334155', fontSize: '0.88rem' }}>
                  {a.message}
                </p>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    fontSize: '0.78rem',
                    color: '#64748b',
                  }}
                >
                  <div>
                    Project: <strong>{a.project?.projectCode}</strong> &bull; {formatDate(a.createdAt)}
                    {a.deliveryLog?.length > 0 && (
                      <span>
                        {' '}
                        &bull; Channels:{' '}
                        {a.deliveryLog.map((d) => `${d.channel} (${d.status})`).join(', ')}
                      </span>
                    )}
                  </div>

                  {hasRole('Admin', 'Project Manager', 'Site Engineer') && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      {a.status === 'Unread' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleStatusChange(a._id, 'Acknowledged')}
                        >
                          Acknowledge
                        </button>
                      )}
                      {a.status !== 'Resolved' && (
                        <button
                          type="button"
                          className="btn btn-success btn-sm"
                          onClick={() => handleStatusChange(a._id, 'Resolved')}
                        >
                          <CheckCircle2 size={14} /> Resolve
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
