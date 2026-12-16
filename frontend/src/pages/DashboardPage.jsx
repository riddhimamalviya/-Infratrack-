
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  FolderKanban,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Gauge,
  ArrowRight,
  CalendarDays,
  Clock3,
  TrendingUp,
} from 'lucide-react';

import '../utils/chartSetup';
import apiClient, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import ProgressBar from '../components/ProgressBar';
import { formatCurrency, formatDate, formatIndianCurrency } from '../utils/formatters';

export default function DashboardPage() {
  const { user, hasRole } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const res = await apiClient.get('/dashboard');
        setData(res.data);
      } catch (err) {
        setError(
          extractErrorMessage(err, 'Failed to load dashboard data.')
        );
      } finally {
        setLoading(false);
      }
    };

    fetchDashboard();
  }, []);

  if (loading) {
    return (
      <div className="loading-box">
        Loading your InfraTrack dashboard...
      </div>
    );
  }

  if (error) {
    return <div className="alert-banner error">{error}</div>;
  }

  if (!data?.stats || !data?.charts) {
    return (
      <div className="empty-state">
        Dashboard information is not available.
      </div>
    );
  }

  const {
    stats,
    charts,
    recentUpdates = [],
    recentAlerts = [],
    projects = [],
  } = data;

  const activeProjects = stats.ongoingProjects ?? 0;
  const atRiskProjects = stats.delayedProjects ?? 0;

  const progressChartData = {
    labels: (charts.projectProgressComparison || []).map(
      (project) => project.projectCode
    ),
    datasets: [
      {
        label: 'Planned Progress',
        data: (charts.projectProgressComparison || []).map(
          (project) => project.plannedProgress
        ),
        backgroundColor: '#344f9b',
        borderRadius: 6,
        barThickness: 15,
      },
      {
        label: 'Actual Progress',
        data: (charts.projectProgressComparison || []).map(
          (project) => project.actualProgress
        ),
        backgroundColor: '#6c9fe8',
        borderRadius: 6,
        barThickness: 15,
      },
    ],
  };

  const statusLabels = Object.keys(stats.statusBreakdown || {});

  const statusChartData = {
    labels: statusLabels.length ? statusLabels : ['No Projects'],
    datasets: [
      {
        data: statusLabels.length
          ? Object.values(stats.statusBreakdown)
          : [1],
        backgroundColor: [
          '#36a77e',
          '#6c9fe8',
          '#e9a23b',
          '#e46e78',
          '#9aa9c1',
        ],
        borderWidth: 3,
        borderColor: '#ffffff',
        hoverOffset: 5,
      },
    ],
  };

  const progressChartOptions = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          padding: 18,
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        max: 100,
        grid: {
          color: '#e5ecf7',
          borderDash: [4, 4],
        },
        ticks: {
          callback: (value) => `${value}%`,
        },
      },
      y: {
        grid: {
          display: false,
        },
      },
    },
  };

  const statusChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '65%',
    plugins: {
      legend: {
        display: false,
      },
    },
  };

  const firstName = user?.name?.split(' ')[0] || 'User';
  const currentHour = new Date().getHours();

  const greeting =
    currentHour < 12
      ? 'Good Morning'
      : currentHour < 17
        ? 'Good Afternoon'
        : 'Good Evening';

  return (
    <div className="dashboard-page">

      {/* Welcome Section */}
      <section className="dashboard-welcome">
        <div className="welcome-copy">
          <span className="welcome-label">INFRATRACK OVERVIEW</span>
          <h1>
            {greeting}, {user?.role || 'User'}
          </h1>
          <p>
            Welcome back, {firstName}. You are monitoring{' '}
            <strong>{activeProjects} active projects</strong> with{' '}
            <strong>{stats.averageProgress ?? 0}% average completion.</strong>
            {' '}Keep track of project progress and important updates.
          </p>
        </div>

        <div className="welcome-actions">
          <Link to="/reports" className="btn btn-secondary">
            <TrendingUp size={16} />
            View Reports
          </Link>

          {hasRole('Admin', 'Project Manager') && (
            <Link to="/projects/new" className="btn btn-primary">
              <FolderKanban size={16} />
              Add New Project
            </Link>
          )}
        </div>
      </section>

      {/* Summary Cards */}
      <section className="dashboard-kpi-grid">

        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-top">
            <span>Total Projects</span>
            <div className="dashboard-kpi-icon blue">
              <FolderKanban size={20} />
            </div>
          </div>
          <strong>{stats.totalProjects ?? 0}</strong>
          <small>Tracked projects</small>
        </div>

        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-top">
            <span>Active Projects</span>
            <div className="dashboard-kpi-icon sky">
              <Activity size={20} />
            </div>
          </div>
          <strong>{activeProjects}</strong>
          <small>{stats.totalActivities ?? 0} total activities</small>
        </div>

        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-top">
            <span>Projects At Risk</span>
            <div className="dashboard-kpi-icon red">
              <AlertTriangle size={20} />
            </div>
          </div>
          <strong className="kpi-danger">{atRiskProjects}</strong>
          <small>Delayed projects</small>
        </div>

        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-top">
            <span>Completed Projects</span>
            <div className="dashboard-kpi-icon green">
              <CheckCircle2 size={20} />
            </div>
          </div>
          <strong>{stats.completedProjects ?? 0}</strong>
          <small>Successfully completed</small>
        </div>

        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-top">
            <span>Overall Progress</span>
            <div className="dashboard-kpi-icon purple">
              <Gauge size={20} />
            </div>
          </div>
          <strong>{stats.averageProgress ?? 0}%</strong>
          <small>Average completion</small>
        </div>

      </section>

      {/* Charts */}
      <section className="dashboard-chart-grid">

        <div className="dashboard-panel progress-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h3>Project Progress Overview</h3>
              <p>Planned and actual progress by project</p>
            </div>
            <Link to="/projects" className="dashboard-text-link">
              View All <ArrowRight size={15} />
            </Link>
          </div>

          {charts.projectProgressComparison?.length > 0 ? (
            <div className="dashboard-chart-container">
              <Bar
                data={progressChartData}
                options={progressChartOptions}
              />
            </div>
          ) : (
            <div className="dashboard-empty">
              No project progress data available yet.
            </div>
          )}
        </div>

        <div className="dashboard-panel status-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h3>Project Status Distribution</h3>
              <p>Breakdown by current project status</p>
            </div>
          </div>

          <div className="dashboard-doughnut-container">
            <Doughnut
              data={statusChartData}
              options={statusChartOptions}
            />
          </div>

          <div className="dashboard-status-legend">
            {statusLabels.map((label, index) => {
              const colors = [
                '#36a77e',
                '#6c9fe8',
                '#e9a23b',
                '#e46e78',
                '#9aa9c1',
              ];

              return (
                <div className="status-legend-item" key={label}>
                  <span
                    className="status-legend-dot"
                    style={{ background: colors[index % colors.length] }}
                  />
                  <span>{label}</span>
                  <strong>{stats.statusBreakdown[label]}</strong>
                </div>
              );
            })}
          </div>
        </div>

      </section>

      {/* Project Table */}
      <section className="dashboard-panel dashboard-projects-panel">
        <div className="dashboard-panel-heading">
          <div>
            <h3>Tracked Projects</h3>
            <p>Overview of your accessible infrastructure projects</p>
          </div>
          <Link to="/projects" className="dashboard-text-link">
            View All <ArrowRight size={15} />
          </Link>
        </div>

        {projects.length === 0 ? (
          <div className="dashboard-empty">
            No projects are assigned to your account yet.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Sector</th>
                  <th>Progress</th>
                  <th>Schedule Deviation</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => (
                  <tr key={project._id}>
                    <td>
                      <strong>{project.title}</strong>
                      <div className="dashboard-table-subtext">
                        {project.projectCode}
                      </div>
                    </td>
                    <td>{project.sector}</td>
                    <td>
                      <ProgressBar
                        value={project.overallProgress}
                        planned={project.plannedProgress}
                      />
                    </td>
                    <td>
                      <span
                        className={
                          project.scheduleDeviationDays > 0
                            ? 'deviation-late'
                            : 'deviation-normal'
                        }
                      >
                        {project.scheduleDeviationDays > 0
                          ? `+${project.scheduleDeviationDays} days`
                          : `${project.scheduleDeviationDays ?? 0} days`}
                      </span>
                    </td>
                    <td>
                      <StatusBadge value={project.status} />
                    </td>
                    <td>
                      <Link
                        to={`/projects/${project._id}`}
                        className="btn btn-secondary btn-sm"
                      >
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Updates and Alerts */}
      <section className="dashboard-bottom-grid">

        <div className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h3>Recent Activities</h3>
              <p>Latest site work updates</p>
            </div>
            <Link to="/progress-updates" className="dashboard-text-link">
              View All
            </Link>
          </div>

          {recentUpdates.length === 0 ? (
            <div className="dashboard-empty">
              No progress updates logged yet.
            </div>
          ) : (
            <div className="dashboard-list">
              {recentUpdates.map((update) => (
                <div className="dashboard-list-item" key={update._id}>
                  <div className="dashboard-list-item-heading">
                    <strong>
                      {update.activity?.title || 'Progress update'}
                    </strong>
                    <span className="dashboard-progress-value">
                      {update.reportedProgress}%
                    </span>
                  </div>
                  <p>{update.workSummary}</p>
                  <div className="dashboard-list-meta">
                    <Clock3 size={13} />
                    {update.submittedBy?.name || 'User'}
                    <span>•</span>
                    {update.project?.projectCode || 'Project'}
                    <span>•</span>
                    {formatDate(update.updateDate)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h3>Recent Alerts</h3>
              <p>Important project notifications</p>
            </div>
            <Link to="/alerts" className="dashboard-text-link">
              View All
            </Link>
          </div>

          {recentAlerts.length === 0 ? (
            <div className="dashboard-empty">
              No active alerts.
            </div>
          ) : (
            <div className="dashboard-list">
              {recentAlerts.map((alert) => (
                <div className="dashboard-list-item" key={alert._id}>
                  <div className="dashboard-list-item-heading">
                    <strong>{alert.title}</strong>
                    <StatusBadge value={alert.severity} />
                  </div>
                  <p>{alert.message}</p>
                  <div className="dashboard-list-meta">
                    <CalendarDays size={13} />
                    {alert.project?.projectCode || 'Project'}
                    <span>•</span>
                    {formatDate(alert.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </section>

      {/* Budget and activity summary */}
      <section className="dashboard-footer-note">
        <div>
          <span className="dashboard-footer-icon">
            <TrendingUp size={18} />
          </span>
          <div>
            <strong>Project Budget Overview</strong>
            <p>
              Total recorded spending:{' '}
              <strong>{formatIndianCurrency(stats.totalBudgetSpent ?? 0)}</strong>{' '}
              ({formatCurrency(stats.totalBudgetSpent ?? 0)})
            </p>
          </div>
        </div>
        <Link to="/reports" className="dashboard-text-link">
          Explore Reports <ArrowRight size={15} />
        </Link>
      </section>

    </div>
  );
}
