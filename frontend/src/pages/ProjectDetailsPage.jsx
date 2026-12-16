import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bar } from 'react-chartjs-2';
import { ArrowLeft, Pencil, ListChecks, TrendingUp, AlertTriangle } from 'lucide-react';
import '../utils/chartSetup';
import apiClient, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import ProgressBar from '../components/ProgressBar';
import { formatCurrency, formatDate, formatIndianCurrency } from '../utils/formatters';

export default function ProjectDetailsPage() {
  const { id } = useParams();
  const { hasRole } = useAuth();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient
      .get(`/projects/${id}`)
      .then((res) => setPayload(res.data))
      .catch((err) => setError(extractErrorMessage(err, 'Failed to load project details.')))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="loading-box">Loading project details...</div>;
  if (error) return <div className="alert-banner error">{error}</div>;

  const { project, activities, recentUpdates, summary } = payload;

  const chartData = {
    labels: activities.map((a) => a.title.slice(0, 22)),
    datasets: [
      {
        label: 'Planned %',
        data: activities.map((a) => a.plannedProgress),
        backgroundColor: '#94a3b8',
        borderRadius: 5,
      },
      {
        label: 'Actual %',
        data: activities.map((a) => a.actualProgress),
        backgroundColor: '#2563eb',
        borderRadius: 5,
      },
    ],
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <span className="badge badge-neutral">{project.projectCode}</span>
            <StatusBadge value={project.status} />
            <span className={`badge ${project.isPublic ? 'badge-info' : 'badge-neutral'}`}>
              {project.isPublic ? 'Public' : 'Private'}
            </span>
          </div>
          <h1 className="page-title">{project.title}</h1>
          <p className="page-subtitle">
            {project.sector} &bull; {project.location?.city}, {project.location?.state} &bull; Contractor:{' '}
            {project.contractorName}
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Link to="/projects" className="btn btn-secondary">
            <ArrowLeft size={15} /> Projects
          </Link>
          <Link to={`/projects/${id}/activities`} className="btn btn-secondary">
            <ListChecks size={15} /> Manage Activities
          </Link>
          {hasRole('Admin', 'Project Manager', 'Site Engineer') && (
            <Link to="/progress-updates" className="btn btn-primary">
              <TrendingUp size={15} /> Log Progress
            </Link>
          )}
          {hasRole('Admin', 'Project Manager') && (
            <Link to={`/projects/${id}/edit`} className="btn btn-secondary">
              <Pencil size={15} /> Edit
            </Link>
          )}
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Overall Completion</div>
            <div className="kpi-value">{project.overallProgress}%</div>
            <div className="kpi-hint">Planned: {project.plannedProgress}%</div>
          </div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Schedule Deviation</div>
            <div
              className="kpi-value"
              style={{ color: project.scheduleDeviationDays > 0 ? '#dc2626' : '#059669' }}
            >
              {project.scheduleDeviationDays > 0
                ? `+${project.scheduleDeviationDays}d`
                : `${project.scheduleDeviationDays}d`}
            </div>
            <div className="kpi-hint">End: {formatDate(project.plannedEndDate)}</div>
          </div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Budget Utilization</div>
            <div className="kpi-value">{formatCurrency(project.budgetSpent)}</div>
            <div className="kpi-hint">
              {formatIndianCurrency(project.budgetSpent)} of{' '}
              {formatIndianCurrency(project.budgetPlanned)} planned
            </div>
          </div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-label">ML Delay Risk</div>
            <div className="kpi-value">
              {summary.latestPrediction ? `${summary.latestPrediction.delayRiskScore}/100` : 'N/A'}
            </div>
            <div className="kpi-hint">
              {summary.latestPrediction ? (
                <StatusBadge value={summary.latestPrediction.riskLevel} />
              ) : (
                'Not assessed yet'
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Project Scope &amp; Governance</h3>
          </div>
          <p style={{ marginTop: 0, color: '#334155', fontSize: '0.92rem' }}>{project.description}</p>
          <div style={{ display: 'grid', gap: 8, fontSize: '0.86rem', color: '#475569' }}>
            <div>
              <strong>Manager:</strong> {project.manager?.name} ({project.manager?.email})
            </div>
            <div>
              <strong>Assigned Engineers:</strong>{' '}
              {project.assignedEngineers?.length
                ? project.assignedEngineers.map((u) => u.name).join(', ')
                : 'None assigned'}
            </div>
            <div>
              <strong>Timeline:</strong> {formatDate(project.plannedStartDate)} &rarr;{' '}
              {formatDate(project.plannedEndDate)}
            </div>
            <div>
              <strong>Milestones:</strong> {summary.milestoneCount} milestones across{' '}
              {summary.activityCount} activities
            </div>
            <div>
              <strong>Evidence &amp; Alerts:</strong> {summary.evidenceCount} evidence items &bull;{' '}
              {summary.activeAlertsCount} active alerts
            </div>
            {project.internalNotes && (
              <div
                style={{
                  marginTop: 6,
                  padding: 10,
                  background: '#f8fafc',
                  borderRadius: 8,
                  border: '1px solid #e2e8f0',
                }}
              >
                <strong>Internal Notes:</strong> {project.internalNotes}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Activity Planned vs. Actual Progress</h3>
          </div>
          {activities.length === 0 ? (
            <div className="empty-state">No activities added to this project yet.</div>
          ) : (
            <div className="chart-container">
              <Bar
                data={chartData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: { y: { beginAtZero: true, max: 100 } },
                }}
              />
            </div>
          )}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 22 }}>
        <div className="card-header">
          <h3 className="card-title">Activities &amp; Milestones ({activities.length})</h3>
          <Link to={`/projects/${id}/activities`} className="btn btn-secondary btn-sm">
            Open Activity Manager
          </Link>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Activity</th>
                <th>Weight</th>
                <th>Planned Window</th>
                <th>Progress</th>
                <th>Deviation</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {activities.map((a) => (
                <tr key={a._id}>
                  <td>{a.sequenceOrder}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>
                      {a.title}{' '}
                      {a.isMilestone && (
                        <span className="badge badge-info" style={{ marginLeft: 6 }}>
                          Milestone {a.milestoneCode || ''}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{a.category}</div>
                  </td>
                  <td>{a.weightPercentage}%</td>
                  <td style={{ fontSize: '0.8rem' }}>
                    {formatDate(a.plannedStartDate)} &rarr; {formatDate(a.plannedEndDate)}
                  </td>
                  <td>
                    <ProgressBar value={a.actualProgress} planned={a.plannedProgress} />
                  </td>
                  <td style={{ fontWeight: 600, color: a.scheduleDeviationDays > 0 ? '#dc2626' : '#059669' }}>
                    {a.scheduleDeviationDays > 0
                      ? `+${a.scheduleDeviationDays}d`
                      : `${a.scheduleDeviationDays}d`}
                  </td>
                  <td>
                    <StatusBadge value={a.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Recent Progress History</h3>
          <Link to="/delay-risk" className="btn btn-secondary btn-sm">
            <AlertTriangle size={14} /> Run ML Risk Check
          </Link>
        </div>
        {recentUpdates.length === 0 ? (
          <div className="empty-state">No field updates submitted yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Activity</th>
                  <th>Change</th>
                  <th>Condition</th>
                  <th>Work Summary</th>
                  <th>Submitted By</th>
                </tr>
              </thead>
              <tbody>
                {recentUpdates.map((u) => (
                  <tr key={u._id}>
                    <td>{formatDate(u.updateDate)}</td>
                    <td>{u.activity?.title}</td>
                    <td>
                      {u.previousProgress}% &rarr; <strong>{u.reportedProgress}%</strong>
                    </td>
                    <td>{u.weatherOrSiteCondition}</td>
                    <td>{u.workSummary}</td>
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
