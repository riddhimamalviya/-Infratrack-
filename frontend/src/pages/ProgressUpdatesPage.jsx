import { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { Send } from 'lucide-react';
import '../utils/chartSetup';
import apiClient, { extractErrorMessage } from '../api/client';
import StatusBadge from '../components/StatusBadge';
import { formatDate } from '../utils/formatters';

export default function ProgressUpdatesPage() {
  const [projects, setProjects] = useState([]);
  const [activities, setActivities] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [form, setForm] = useState({
    project: '',
    activity: '',
    reportedProgress: 50,
    workSummary: '',
    issuesFaced: '',
    weatherOrSiteCondition: 'Clear',
    workersOnSite: 25,
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [projRes, updRes] = await Promise.all([
        apiClient.get('/projects'),
        apiClient.get('/progress'),
      ]);
      const projList = projRes.data.projects || [];
      setProjects(projList);
      setUpdates(updRes.data.updates || []);

      if (projList.length > 0 && !form.project) {
        const firstId = projList[0]._id;
        setForm((p) => ({ ...p, project: firstId }));
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load progress data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const loadActivitiesForProject = async (projectId, preserveSelection = false) => {
    if (!projectId) {
      setActivities([]);
      return;
    }
    try {
      const res = await apiClient.get('/activities', { params: { projectId } });
      const list = res.data.activities || [];
      setActivities(list);
      if (list.length > 0) {
        setForm((prev) => {
          const matched = preserveSelection
            ? list.find((a) => a._id === prev.activity) || list[0]
            : list[0];
          return {
            ...prev,
            activity: matched._id,
            reportedProgress: matched.actualProgress || 0,
          };
        });
      } else {
        setForm((prev) => ({ ...prev, activity: '' }));
      }
    } catch {
      // ignore dropdown fetch error
    }
  };

  useEffect(() => {
    loadActivitiesForProject(form.project, false);
  }, [form.project]);

  const handleActivityChange = (actId) => {
    const act = activities.find((a) => a._id === actId);
    setForm((prev) => ({
      ...prev,
      activity: actId,
      reportedProgress: act ? act.actualProgress : prev.reportedProgress,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await apiClient.post('/progress', {
        ...form,
        reportedProgress: Number(form.reportedProgress),
        workersOnSite: Number(form.workersOnSite),
      });
      setSuccessMsg(
        `Progress logged! Project updated to ${res.data.updatedProject.overallProgress}% (${res.data.updatedProject.status}).`
      );
      setForm((prev) => ({ ...prev, workSummary: '', issuesFaced: '' }));
      await Promise.all([loadAll(), loadActivitiesForProject(form.project, true)]);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to submit progress update.'));
    } finally {
      setSubmitting(false);
    }
  };

  const chartUpdates = [...updates].slice(0, 8).reverse();
  const chartData = {
    labels: chartUpdates.map((u) => formatDate(u.updateDate)),
    datasets: [
      {
        label: 'Reported Progress (%)',
        data: chartUpdates.map((u) => u.reportedProgress),
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37, 99, 235, 0.15)',
        fill: true,
        tension: 0.3,
      },
      {
        label: 'Planned at Time (%)',
        data: chartUpdates.map((u) => u.plannedProgressAtTime),
        borderColor: '#94a3b8',
        borderDash: [5, 5],
        tension: 0.3,
      },
    ],
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Field Progress Updates</h1>
          <p className="page-subtitle">
            Submit daily/periodic activity completion logs. Automatically recalculates schedule deviation and triggers alerts.
          </p>
        </div>
      </div>

      {error && <div className="alert-banner error">{error}</div>}
      {successMsg && <div className="alert-banner success">{successMsg}</div>}

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Log Site Progress</h3>
          </div>
          <form onSubmit={handleSubmit} className="form-grid">
            <div className="form-group full">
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

            <div className="form-group full">
              <label className="form-label">Activity / Milestone *</label>
              <select
                className="form-select"
                required
                value={form.activity}
                onChange={(e) => handleActivityChange(e.target.value)}
              >
                <option value="">Select activity</option>
                {activities.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.title} (Current: {a.actualProgress}%)
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Reported Progress (%): {form.reportedProgress}%</label>
              <input
                type="range"
                min="0"
                max="100"
                value={form.reportedProgress}
                onChange={(e) => setForm((p) => ({ ...p, reportedProgress: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Workers On Site</label>
              <input
                className="form-input"
                type="number"
                min="0"
                value={form.workersOnSite}
                onChange={(e) => setForm((p) => ({ ...p, workersOnSite: e.target.value }))}
              />
            </div>

            <div className="form-group full">
              <label className="form-label">Site / Weather Condition</label>
              <select
                className="form-select"
                value={form.weatherOrSiteCondition}
                onChange={(e) =>
                  setForm((p) => ({ ...p, weatherOrSiteCondition: e.target.value }))
                }
              >
                <option value="Clear">Clear</option>
                <option value="Normal">Normal</option>
                <option value="Rain">Rain</option>
                <option value="Extreme Heat">Extreme Heat</option>
                <option value="Supply Delay">Supply Delay</option>
                <option value="Equipment Issue">Equipment Issue</option>
              </select>
            </div>

            <div className="form-group full">
              <label className="form-label">Work Summary *</label>
              <textarea
                className="form-textarea"
                rows={3}
                required
                placeholder="Describe concrete pours, segments erected, pipeline tests, etc."
                value={form.workSummary}
                onChange={(e) => setForm((p) => ({ ...p, workSummary: e.target.value }))}
              />
            </div>

            <div className="form-group full">
              <label className="form-label">Issues / Blockers (optional)</label>
              <input
                className="form-input"
                placeholder="Any material, permit, or equipment constraints"
                value={form.issuesFaced}
                onChange={(e) => setForm((p) => ({ ...p, issuesFaced: e.target.value }))}
              />
            </div>

            <div className="form-group full" style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={submitting || !form.activity}>
                <Send size={15} />
                {submitting ? 'Submitting...' : 'Submit Progress Update'}
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Progress vs. Planned History</h3>
          </div>
          <div className="chart-container" style={{ height: 340 }}>
            <Line
              data={chartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: { y: { beginAtZero: true, max: 100 } },
              }}
            />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Chronological Progress History ({updates.length})</h3>
        </div>
        {loading ? (
          <div className="loading-box">Loading history...</div>
        ) : updates.length === 0 ? (
          <div className="empty-state">No progress updates recorded yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Project</th>
                  <th>Activity</th>
                  <th>Progress</th>
                  <th>Deviation</th>
                  <th>Condition</th>
                  <th>Summary</th>
                  <th>Engineer</th>
                </tr>
              </thead>
              <tbody>
                {updates.map((u) => (
                  <tr key={u._id}>
                    <td>{formatDate(u.updateDate)}</td>
                    <td>
                      <strong>{u.project?.projectCode}</strong>
                    </td>
                    <td>{u.activity?.title}</td>
                    <td>
                      {u.previousProgress}% &rarr; <strong>{u.reportedProgress}%</strong>{' '}
                      <span style={{ fontSize: '0.75rem', color: u.progressDelta >= 0 ? '#059669' : '#dc2626' }}>
                        ({u.progressDelta >= 0 ? `+${u.progressDelta}` : u.progressDelta}%)
                      </span>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600, color: u.scheduleDeviationDays > 0 ? '#dc2626' : '#059669' }}>
                        {u.scheduleDeviationDays}d
                      </span>
                    </td>
                    <td>
                      <StatusBadge value={u.weatherOrSiteCondition === 'Clear' ? 'Completed' : 'Warning'} />
                    </td>
                    <td style={{ maxWidth: 280 }}>{u.workSummary}</td>
                    <td>{u.submittedBy?.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
