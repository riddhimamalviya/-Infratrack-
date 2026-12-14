import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Trash2, CheckCircle2, Flag, Pencil, AlertCircle } from 'lucide-react';
import apiClient, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import ProgressBar from '../components/ProgressBar';
import { formatDate, toInputDate } from '../utils/formatters';

export default function ActivitiesPage() {
  const { id: routeProjectId } = useParams();
  const { hasRole } = useAuth();
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(routeProjectId || '');
  const [statusFilter, setStatusFilter] = useState('All');
  const [milestoneOnly, setMilestoneOnly] = useState(false);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    project: routeProjectId || '',
    title: '',
    description: '',
    category: 'Civil Works',
    isMilestone: false,
    milestoneCode: '',
    sequenceOrder: 1,
    weightPercentage: 20,
    plannedStartDate: '',
    plannedEndDate: '',
    actualProgress: 0,
  });

  const loadActivities = async (projId = selectedProjectId) => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (projId) params.projectId = projId;
      if (statusFilter !== 'All') params.status = statusFilter;
      if (milestoneOnly) params.isMilestone = 'true';
      const res = await apiClient.get('/activities', { params });
      setActivities(res.data.activities || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load activities.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedProjectId(routeProjectId || '');
    if (routeProjectId) {
      setForm((prev) => ({ ...prev, project: routeProjectId }));
    }
  }, [routeProjectId]);

  useEffect(() => {
    apiClient
      .get('/projects')
      .then((res) => {
        const list = res.data.projects || [];
        setProjects(list);
        if (!routeProjectId && list.length > 0 && !form.project) {
          setForm((prev) => ({ ...prev, project: list[0]._id }));
        }
      })
      .catch(() => {});
  }, [routeProjectId]);

  useEffect(() => {
    loadActivities();
  }, [selectedProjectId, statusFilter, milestoneOnly]);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (
      form.plannedStartDate &&
      form.plannedEndDate &&
      new Date(form.plannedEndDate) < new Date(form.plannedStartDate)
    ) {
      setError('Planned end date must be on or after planned start date.');
      return;
    }
    try {
      const payload = {
        ...form,
        project: form.project || selectedProjectId,
        sequenceOrder: Number(form.sequenceOrder),
        weightPercentage: Number(form.weightPercentage),
        actualProgress: Number(form.actualProgress),
      };

      if (editingId) {
        await apiClient.put(`/activities/${editingId}`, payload);
        setSuccessMsg('Activity updated and project metrics recalculated.');
      } else {
        await apiClient.post('/activities', payload);
        setSuccessMsg('Activity created and project schedule metrics recalculated.');
      }

      setShowForm(false);
      setEditingId(null);
      setForm((prev) => ({
        ...prev,
        title: '',
        description: '',
        milestoneCode: '',
        actualProgress: 0,
      }));
      loadActivities();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save activity.'));
    }
  };

  const startEdit = (act) => {
    setEditingId(act._id);
    setForm({
      project: act.project?._id || act.project || selectedProjectId,
      title: act.title || '',
      description: act.description || '',
      category: act.category || 'Civil Works',
      isMilestone: Boolean(act.isMilestone),
      milestoneCode: act.milestoneCode || '',
      sequenceOrder: act.sequenceOrder || 1,
      weightPercentage: act.weightPercentage || 20,
      plannedStartDate: toInputDate(act.plannedStartDate),
      plannedEndDate: toInputDate(act.plannedEndDate),
      actualProgress: act.actualProgress || 0,
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStatusToggle = async (act, nextStatus) => {
    try {
      await apiClient.put(`/activities/${act._id}`, {
        status: nextStatus,
        actualProgress: nextStatus === 'Completed' ? 100 : act.actualProgress,
      });
      loadActivities();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update activity.'));
    }
  };

  const handleDelete = async (actId) => {
    if (!window.confirm('Delete this activity?')) return;
    try {
      await apiClient.delete(`/activities/${actId}`);
      loadActivities();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to delete activity.'));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Activities &amp; Milestone Management</h1>
          <p className="page-subtitle">
            Track work packages, milestone weights, planned windows, and computed schedule deviations.
          </p>
        </div>
        {hasRole('Admin', 'Project Manager', 'Site Engineer') && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingId(null);
              setShowForm((v) => !v);
            }}
          >
            <Plus size={16} />
            {showForm ? 'Close Form' : 'Add Activity / Milestone'}
          </button>
        )}
      </div>

      {error && <div className="alert-banner error">{error}</div>}
      {successMsg && <div className="alert-banner success">{successMsg}</div>}

      {showForm && (
        <div className="card" style={{ marginBottom: 20 }}>
          <h3 className="card-title" style={{ marginBottom: 14 }}>
            {editingId ? 'Edit Activity or Milestone' : 'New Activity or Milestone'}
          </h3>
          <form onSubmit={handleSave} className="form-grid">
            <div className="form-group">
              <label className="form-label">Project *</label>
              <select
                className="form-select"
                required
                value={form.project}
                onChange={(e) => setForm((p) => ({ ...p, project: e.target.value }))}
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
              <label className="form-label">Category</label>
              <input
                className="form-input"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              />
            </div>

            <div className="form-group full">
              <label className="form-label">Activity Title *</label>
              <input
                className="form-input"
                required
                placeholder="e.g., Span P-50 Girder Stressing & Load Test"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Planned Start Date *</label>
              <input
                className="form-input"
                type="date"
                required
                value={form.plannedStartDate}
                onChange={(e) => setForm((p) => ({ ...p, plannedStartDate: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Planned End Date *</label>
              <input
                className="form-input"
                type="date"
                required
                value={form.plannedEndDate}
                onChange={(e) => setForm((p) => ({ ...p, plannedEndDate: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Weight (%) *</label>
              <input
                className="form-input"
                type="number"
                min="1"
                max="100"
                required
                value={form.weightPercentage}
                onChange={(e) => setForm((p) => ({ ...p, weightPercentage: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Initial Progress (%)</label>
              <input
                className="form-input"
                type="number"
                min="0"
                max="100"
                value={form.actualProgress}
                onChange={(e) => setForm((p) => ({ ...p, actualProgress: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <input
                  type="checkbox"
                  checked={form.isMilestone}
                  onChange={(e) => setForm((p) => ({ ...p, isMilestone: e.target.checked }))}
                />
                <span className="form-label" style={{ margin: 0 }}>
                  Mark as Key Milestone
                </span>
              </label>
            </div>

            <div className="form-group">
              <label className="form-label">Milestone Code (optional)</label>
              <input
                className="form-input"
                placeholder="e.g., MS-4"
                value={form.milestoneCode}
                onChange={(e) => setForm((p) => ({ ...p, milestoneCode: e.target.value }))}
              />
            </div>

            <div className="form-group full" style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary">
                Save Activity
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="card" style={{ marginBottom: 18 }}>
        <div className="filter-bar" style={{ marginBottom: 0 }}>
          <select
            className="form-select"
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.projectCode} — {p.title}
              </option>
            ))}
          </select>

          <select
            className="form-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="All">All Statuses</option>
            <option value="Not Started">Not Started</option>
            <option value="In Progress">In Progress</option>
            <option value="Delayed">Delayed</option>
            <option value="Blocked">Blocked</option>
            <option value="Completed">Completed</option>
          </select>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.88rem' }}>
            <input
              type="checkbox"
              checked={milestoneOnly}
              onChange={(e) => setMilestoneOnly(e.target.checked)}
            />
            Milestones Only
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.88rem' }}>
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
            />
            Overdue Only
          </label>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div className="loading-box">Loading activities...</div>
        ) : (overdueOnly
            ? activities.filter(
                (a) =>
                  a.actualProgress < 100 &&
                  new Date(a.plannedEndDate).getTime() < Date.now()
              )
            : activities
          ).length === 0 ? (
          <div className="empty-state">No activities found for the selected filter.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Activity / Milestone</th>
                  <th>Weight</th>
                  <th>Baseline Dates</th>
                  <th>Progress</th>
                  <th>Deviation</th>
                  <th>Status</th>
                  {hasRole('Admin', 'Project Manager', 'Site Engineer') && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {(overdueOnly
                  ? activities.filter(
                      (a) =>
                        a.actualProgress < 100 &&
                        new Date(a.plannedEndDate).getTime() < Date.now()
                    )
                  : activities
                ).map((a) => {
                  const isOverdue =
                    a.actualProgress < 100 &&
                    new Date(a.plannedEndDate).getTime() < Date.now();
                  return (
                  <tr key={a._id}>
                    <td>
                      <strong>{a.project?.projectCode}</strong>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                        {a.isMilestone && <Flag size={14} color="#2563eb" />}
                        {a.title}
                        {isOverdue && (
                          <span className="badge badge-danger">
                            <AlertCircle size={11} /> Overdue
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        {a.category} {a.milestoneCode ? `• ${a.milestoneCode}` : ''}
                      </div>
                    </td>
                    <td>{a.weightPercentage}%</td>
                    <td style={{ fontSize: '0.8rem' }}>
                      {formatDate(a.plannedStartDate)} &rarr; {formatDate(a.plannedEndDate)}
                    </td>
                    <td>
                      <ProgressBar value={a.actualProgress} planned={a.plannedProgress} />
                    </td>
                    <td
                      style={{
                        fontWeight: 600,
                        color: a.scheduleDeviationDays > 0 ? '#dc2626' : '#059669',
                      }}
                    >
                      {a.scheduleDeviationDays > 0
                        ? `+${a.scheduleDeviationDays}d`
                        : `${a.scheduleDeviationDays}d`}
                    </td>
                    <td>
                      <StatusBadge value={a.status} />
                    </td>
                    {hasRole('Admin', 'Project Manager', 'Site Engineer') && (
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            title="Edit Activity"
                            onClick={() => startEdit(a)}
                          >
                            <Pencil size={14} />
                          </button>
                          {a.status !== 'Completed' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              title="Mark Completed"
                              onClick={() => handleStatusToggle(a, 'Completed')}
                            >
                              <CheckCircle2 size={14} color="#059669" />
                            </button>
                          )}
                          {hasRole('Admin', 'Project Manager') && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              title="Delete Activity"
                              onClick={() => handleDelete(a._id)}
                            >
                              <Trash2 size={14} color="#dc2626" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
