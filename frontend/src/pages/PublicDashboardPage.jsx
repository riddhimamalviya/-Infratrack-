
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  Globe,
  ShieldCheck,
  ArrowLeft,
  CheckCircle2,
  FolderKanban,
  TrendingUp,
  Wallet,
  ClipboardCheck,
  Search,
  MapPin,
  CalendarDays,
  Building2,
  FileText,
  Activity,
} from 'lucide-react';

import '../utils/chartSetup';
import apiClient, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import ProgressBar from '../components/ProgressBar';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function PublicDashboardPage() {
  const { isAuthenticated } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sectorFilter, setSectorFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    apiClient
      .get('/public/dashboard')
      .then((res) => setData(res.data))
      .catch((err) =>
        setError(
          extractErrorMessage(
            err,
            'Failed to load public transparency portal.'
          )
        )
      )
      .finally(() => setLoading(false));
  }, []);

  const projects = data?.projects || [];
  const summary = data?.summary || {};
  const milestones = data?.milestones || [];
  const verifiedEvidence = data?.verifiedEvidence || [];
  const publicReports = data?.publicReports || [];

  const sectors = useMemo(
    () => [...new Set(projects.map((p) => p.sector).filter(Boolean))],
    [projects]
  );

  const filteredProjects = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return projects.filter((project) => {
      const matchesSearch =
        !query ||
        project.title?.toLowerCase().includes(query) ||
        project.projectCode?.toLowerCase().includes(query) ||
        project.location?.city?.toLowerCase().includes(query);

      const matchesSector =
        sectorFilter === 'All' || project.sector === sectorFilter;

      const matchesStatus =
        statusFilter === 'All' || project.status === statusFilter;

      return matchesSearch && matchesSector && matchesStatus;
    });
  }, [projects, searchTerm, sectorFilter, statusFilter]);

  if (loading) {
    return (
      <div className="public-loading">
        <div className="public-loading-icon">
          <Globe size={25} />
        </div>
        <h3>Loading transparency dashboard</h3>
        <p>Fetching the latest public infrastructure information...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="public-error-page">
        <div className="public-error-card">
          <ShieldCheck size={30} />
          <h2>Unable to load dashboard</h2>
          <p>{error}</p>
          <button
            className="public-primary-btn"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const sectorLabels = Object.keys(summary.sectorBreakdown || {});
  const sectorValues = Object.values(summary.sectorBreakdown || {});

  const sectorColors = [
    '#344f9b',
    '#6c9fe8',
    '#8bb8ee',
    '#536fc0',
    '#a7c8f3',
    '#7184a5',
  ];

  const sectorData = {
    labels: sectorLabels.length ? sectorLabels : ['No data'],
    datasets: [
      {
        data: sectorLabels.length ? sectorValues : [1],
        backgroundColor: sectorColors,
        borderColor: '#ffffff',
        borderWidth: 4,
        hoverOffset: 7,
      },
    ],
  };

  const progressData = {
    labels: projects.map((p) => p.projectCode),
    datasets: [
      {
        label: 'Planned Progress',
        data: projects.map((p) => p.plannedProgress || 0),
        backgroundColor: '#dce5f5',
        borderRadius: 6,
        barThickness: 13,
      },
      {
        label: 'Actual Progress',
        data: projects.map((p) => p.overallProgress || 0),
        backgroundColor: '#6c9fe8',
        borderRadius: 6,
        barThickness: 13,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          pointStyle: 'circle',
          padding: 20,
          color: '#64748b',
          font: { size: 11 },
        },
      },
    },
  };

  const progressOptions = {
    ...chartOptions,
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#7184a5', font: { size: 10 } },
      },
      y: {
        beginAtZero: true,
        max: 100,
        grid: { color: '#edf1f8' },
        ticks: {
          color: '#7184a5',
          callback: (value) => `${value}%`,
        },
      },
    },
  };

  return (
    <div className="public-dashboard">

      {/* HEADER */}
      <header className="public-header">
        <Link to="/" className="public-brand">
          <div className="public-brand-icon">
            <Building2 size={23} />
          </div>
          <div>
            <strong>InfraTrack</strong>
            <span>PROJECT TRACKER</span>
          </div>
        </Link>

        <div className="public-header-actions">
          <div className="public-live-indicator">
            <span />
            Public information portal
          </div>

          {isAuthenticated ? (
            <Link to="/dashboard" className="public-header-btn">
              <ArrowLeft size={15} />
              Workspace
            </Link>
          ) : (
            <Link to="/login" className="public-header-btn">
              Staff Sign In
            </Link>
          )}
        </div>
      </header>

      <main className="public-main">

        {/* INTRODUCTION */}
        <section className="public-hero">
          <div className="public-hero-content">
            <div className="public-eyebrow">
              <Globe size={15} />
              TRANSPARENCY & ACCOUNTABILITY
            </div>

            <h1>
              Infrastructure progress,
              <span> open to everyone.</span>
            </h1>

            <p>
              Explore public infrastructure projects, monitor development
              progress and access verified project updates in one place.
            </p>

            <div className="public-hero-meta">
              <span>
                <ShieldCheck size={15} />
                Verified public information
              </span>
              <span>
                <Activity size={15} />
                Project progress monitoring
              </span>
            </div>
          </div>

          <div className="public-hero-visual">
            <div className="public-visual-circle">
              <Globe size={65} strokeWidth={1.15} />
            </div>
            <div className="public-visual-tag">
              <CheckCircle2 size={16} />
              Open & Transparent
            </div>
          </div>
        </section>

        {/* INFORMATION NOTICE */}
        <div className="public-notice">
          <div className="public-notice-icon">
            <ShieldCheck size={19} />
          </div>
          <div>
            <strong>Public access information</strong>
            <p>
              This portal displays only projects marked Public, approved site
              evidence and published transparency reports. Private records
              and internal notes are excluded.
            </p>
          </div>
        </div>

        {/* STATISTICS */}
        <section className="public-section">
          <div className="public-section-heading">
            <div>
              <span className="public-section-label">AT A GLANCE</span>
              <h2>Public infrastructure overview</h2>
              <p>A quick look at the current project portfolio.</p>
            </div>
          </div>

          <div className="public-kpi-grid">
            <div className="public-kpi-card">
              <div className="public-kpi-top">
                <span>Public Projects</span>
                <div className="public-kpi-icon indigo">
                  <FolderKanban size={20} />
                </div>
              </div>
              <strong>{summary.totalPublicProjects ?? 0}</strong>
              <small>{summary.onTrackProjects ?? 0} active / on-track</small>
            </div>

            <div className="public-kpi-card">
              <div className="public-kpi-top">
                <span>Average Completion</span>
                <div className="public-kpi-icon sky">
                  <TrendingUp size={20} />
                </div>
              </div>
              <strong>{summary.averageProgress ?? 0}%</strong>
              <small>{summary.completedProjects ?? 0} completed projects</small>
            </div>

            <div className="public-kpi-card">
              <div className="public-kpi-top">
                <span>Public Budget</span>
                <div className="public-kpi-icon purple">
                  <Wallet size={20} />
                </div>
              </div>
              <strong>{formatCurrency(summary.totalAllocatedBudget ?? 0)}</strong>
              <small>{summary.delayedProjects ?? 0} delayed / at-risk</small>
            </div>

            <div className="public-kpi-card">
              <div className="public-kpi-top">
                <span>Verified Evidence</span>
                <div className="public-kpi-icon green">
                  <ClipboardCheck size={20} />
                </div>
              </div>
              <strong>{verifiedEvidence.length}</strong>
              <small>{milestones.length} tracked milestones</small>
            </div>
          </div>
        </section>

        {/* CHARTS */}
        <section className="public-section">
          <div className="public-section-heading">
            <div>
              <span className="public-section-label">PROJECT ANALYTICS</span>
              <h2>Understanding project progress</h2>
              <p>Visual insights into public infrastructure development.</p>
            </div>
          </div>

          <div className="public-chart-grid">
            <div className="public-panel">
              <div className="public-panel-heading">
                <div>
                  <h3>Planned vs Actual Progress</h3>
                  <p>Project-wise completion comparison</p>
                </div>
                <div className="public-panel-icon">
                  <TrendingUp size={18} />
                </div>
              </div>

              {projects.length === 0 ? (
                <div className="public-empty">No public project data available.</div>
              ) : (
                <div className="public-chart">
                  <Bar data={progressData} options={progressOptions} />
                </div>
              )}
            </div>

            <div className="public-panel">
              <div className="public-panel-heading">
                <div>
                  <h3>Projects by Sector</h3>
                  <p>Distribution across infrastructure sectors</p>
                </div>
                <div className="public-panel-icon">
                  <Globe size={18} />
                </div>
              </div>

              {sectorLabels.length === 0 ? (
                <div className="public-empty">No sector data available.</div>
              ) : (
                <div className="public-doughnut">
                  <Doughnut
                    data={sectorData}
                    options={{
                      ...chartOptions,
                      cutout: '70%',
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* PROJECTS */}
        <section className="public-section">
          <div className="public-section-heading">
            <div>
              <span className="public-section-label">PUBLIC PROJECT REGISTER</span>
              <h2>Published infrastructure projects</h2>
              <p>Explore project details and monitor development status.</p>
            </div>
            <div className="public-count">
              {filteredProjects.length} projects
            </div>
          </div>

          <div className="public-panel public-project-panel">
            <div className="public-filter-bar">
              <div className="public-search">
                <Search size={17} />
                <input
                  type="text"
                  placeholder="Search project name, code or city..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                aria-label="Filter by sector"
              >
                <option value="All">All sectors</option>
                {sectors.map((sector) => (
                  <option key={sector} value={sector}>{sector}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
              >
                <option value="All">All statuses</option>
                {[...new Set(projects.map((p) => p.status).filter(Boolean))].map(
                  (status) => (
                    <option key={status} value={status}>{status}</option>
                  )
                )}
              </select>
            </div>

            {filteredProjects.length === 0 ? (
              <div className="public-empty">
                <FolderKanban size={30} />
                <strong>No matching public projects</strong>
                <p>Try changing your search or filters.</p>
              </div>
            ) : (
              <div className="public-table-wrap">
                <table className="public-table">
                  <thead>
                    <tr>
                      <th>Project</th>
                      <th>Location</th>
                      <th>Sector</th>
                      <th>Budget</th>
                      <th>Progress</th>
                      <th>Target End</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProjects.map((p) => (
                      <tr key={p._id}>
                        <td>
                          <div className="public-project-name">{p.title}</div>
                          <div className="public-project-code">{p.projectCode}</div>
                          {p.description && (
                            <div className="public-project-description">
                              {p.description}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className="public-table-location">
                            <MapPin size={13} />
                            {p.location?.city || '—'}
                            {p.location?.state ? `, ${p.location.state}` : ''}
                          </span>
                        </td>
                        <td>{p.sector || '—'}</td>
                        <td>{formatCurrency(p.budgetPlanned ?? 0)}</td>
                        <td>
                          <div className="public-progress-cell">
                            <ProgressBar
                              value={p.overallProgress}
                              planned={p.plannedProgress}
                            />
                            <strong>{p.overallProgress ?? 0}%</strong>
                          </div>
                        </td>
                        <td>
                          <span className="public-date">
                            <CalendarDays size={13} />
                            {formatDate(p.plannedEndDate)}
                          </span>
                        </td>
                        <td><StatusBadge value={p.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* MILESTONES */}
        <section className="public-section">
          <div className="public-section-heading">
            <div>
              <span className="public-section-label">PROJECT TIMELINES</span>
              <h2>Public project milestones</h2>
              <p>Track important stages of infrastructure development.</p>
            </div>
            <div className="public-count">{milestones.length} milestones</div>
          </div>

          <div className="public-panel">
            {milestones.length === 0 ? (
              <div className="public-empty">No public milestones listed.</div>
            ) : (
              <div className="public-table-wrap">
                <table className="public-table">
                  <thead>
                    <tr>
                      <th>Project</th>
                      <th>Milestone</th>
                      <th>Target Date</th>
                      <th>Progress</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {milestones.map((m) => (
                      <tr key={m._id}>
                        <td>
                          <strong>{m.project?.projectCode || '—'}</strong>
                        </td>
                        <td>
                          <div className="public-project-name">{m.title}</div>
                          {m.milestoneCode && (
                            <div className="public-project-code">{m.milestoneCode}</div>
                          )}
                        </td>
                        <td>{formatDate(m.plannedEndDate)}</td>
                        <td>
                          <div className="public-progress-cell">
                            <ProgressBar
                              value={m.actualProgress}
                              planned={m.plannedProgress}
                            />
                            <strong>{m.actualProgress ?? 0}%</strong>
                          </div>
                        </td>
                        <td><StatusBadge value={m.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* EVIDENCE AND REPORTS */}
        <section className="public-section">
          <div className="public-section-heading">
            <div>
              <span className="public-section-label">PUBLIC RECORDS</span>
              <h2>Evidence and transparency reports</h2>
              <p>Approved site records and published project summaries.</p>
            </div>
          </div>

          <div className="public-records-grid">
            <div className="public-panel">
              <div className="public-panel-heading">
                <div>
                  <h3>Approved Site Evidence</h3>
                  <p>Verified public site captures</p>
                </div>
                <div className="public-panel-icon">
                  <CheckCircle2 size={18} />
                </div>
              </div>

              {verifiedEvidence.length === 0 ? (
                <div className="public-empty">No approved public site evidence yet.</div>
              ) : (
                <div className="public-record-list">
                  {verifiedEvidence.map((ev) => (
                    <div className="public-evidence-card" key={ev._id}>
                      <img
                        src={ev.imageUrl}
                        alt={ev.title || 'Approved site evidence'}
                      />
                      <div className="public-record-info">
                        <strong>
                          <CheckCircle2 size={14} />
                          {ev.title}
                        </strong>
                        <span>
                          {ev.project?.projectCode || 'Project'} ·{' '}
                          {ev.geoTag?.locationName || 'Site Capture'}
                        </span>
                        <small>{formatDate(ev.capturedAt)}</small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="public-panel">
              <div className="public-panel-heading">
                <div>
                  <h3>Transparency Digests</h3>
                  <p>Published public project reports</p>
                </div>
                <div className="public-panel-icon">
                  <FileText size={18} />
                </div>
              </div>

              {publicReports.length === 0 ? (
                <div className="public-empty">No public digest reports published yet.</div>
              ) : (
                <div className="public-record-list">
                  {publicReports.map((rep) => (
                    <div className="public-report-card" key={rep._id}>
                      <div className="public-report-icon">
                        <Building2 size={19} />
                      </div>
                      <div className="public-record-info">
                        <strong>{rep.title}</strong>
                        <p>{rep.summaryText}</p>
                        <span>
                          {rep.project?.projectCode || 'Project'} · Published{' '}
                          {formatDate(rep.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* FOOTER */}
        <footer className="public-footer">
          <div className="public-footer-brand">
            <div className="public-brand-icon small">
              <Building2 size={19} />
            </div>
            <div>
              <strong>InfraTrack</strong>
              <span>Project Tracker</span>
            </div>
          </div>
          <div className="public-footer-note">
            <ShieldCheck size={15} />
            Public information portal · Restricted records excluded
          </div>
        </footer>

      </main>
    </div>
  );
}
