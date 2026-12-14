
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, Eye, Pencil, ListChecks } from 'lucide-react';

import apiClient, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import ProgressBar from '../components/ProgressBar';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function ProjectsListPage() {
  const { hasRole } = useAuth();

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    search: '',
    status: 'All',
    sector: 'All',
  });

  const [searchParams, setSearchParams] = useSearchParams();

  const urlSearch = searchParams.get('search') || '';

  // Keep search input synchronized with URL
  useEffect(() => {
    setFilters((current) => ({
      ...current,
      search: urlSearch,
    }));
  }, [urlSearch]);

  // Fetch projects whenever search or filters change
  useEffect(() => {
    let cancelled = false;

    const loadProjects = async () => {
      setLoading(true);
      setError('');

      try {
        const res = await apiClient.get('/projects', {
          params: {
            search: urlSearch,
            status: filters.status,
            sector: filters.sector,
          },
        });

        if (!cancelled) {
          setProjects(res.data.projects || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            extractErrorMessage(err, 'Unable to fetch projects.')
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadProjects();

    return () => {
      cancelled = true;
    };
  }, [urlSearch, filters.status, filters.sector]);

  // Search submission
  const handleSearchSubmit = (e) => {
    e.preventDefault();

    const search = filters.search.trim();

    if (search) {
      setSearchParams({ search });
    } else {
      setSearchParams({});
    }
  };

  return (
    <div>

      {/* PAGE HEADER */}
      <div className="page-header">

        <div>
          <h1 className="page-title">
            Infrastructure Projects
          </h1>

          <p className="page-subtitle">
            Browse, filter, and inspect planned vs. actual execution across all authorized projects.
          </p>
        </div>

        {hasRole('Admin', 'Project Manager') && (
          <Link to="/projects/new" className="btn btn-primary">
            <Plus size={16} />
            Create Project
          </Link>
        )}

      </div>

      {/* SEARCH AND FILTERS */}
      <div className="card" style={{ marginBottom: 18 }}>

        <form
          onSubmit={handleSearchSubmit}
          className="filter-bar"
          style={{ marginBottom: 0 }}
        >

          <input
            className="form-input"
            placeholder="Search by code, title, city, contractor..."
            style={{ minWidth: 260, flex: 1 }}
            value={filters.search}
            onChange={(e) =>
              setFilters((current) => ({
                ...current,
                search: e.target.value,
              }))
            }
          />

          <select
            className="form-select"
            value={filters.status}
            onChange={(e) =>
              setFilters((current) => ({
                ...current,
                status: e.target.value,
              }))
            }
          >
            <option value="All">All Statuses</option>
            <option value="Planned">Planned</option>
            <option value="In Progress">In Progress</option>
            <option value="At Risk">At Risk</option>
            <option value="Delayed">Delayed</option>
            <option value="Completed">Completed</option>
            <option value="On Hold">On Hold</option>
          </select>

          <select
            className="form-select"
            value={filters.sector}
            onChange={(e) =>
              setFilters((current) => ({
                ...current,
                sector: e.target.value,
              }))
            }
          >
            <option value="All">All Sectors</option>
            <option value="Transportation">Transportation</option>
            <option value="Water & Sanitation">Water &amp; Sanitation</option>
            <option value="Energy">Energy</option>
            <option value="Urban Housing">Urban Housing</option>
            <option value="Smart City">Smart City</option>
            <option value="Healthcare">Healthcare</option>
            <option value="Education">Education</option>
          </select>

          <button type="submit" className="btn btn-secondary">
            <Search size={15} />
            Search
          </button>

        </form>
      </div>

      {/* ERROR MESSAGE */}
      {error && (
        <div className="alert-banner error">
          {error}
        </div>
      )}

      {/* PROJECT TABLE */}
      <div className="card">

        {loading ? (
          <div className="loading-box">
            Loading projects...
          </div>

        ) : projects.length === 0 ? (
          <div className="empty-state">
            No projects matched your current filters.
          </div>

        ) : (

          <div className="table-wrap">

            <table>

              <thead>
                <tr>
                  <th>Project</th>
                  <th>Sector &amp; Location</th>
                  <th>Timeline</th>
                  <th>Budget</th>
                  <th>Progress</th>
                  <th>Deviation</th>
                  <th>Visibility</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {projects.map((p) => (

                  <tr key={p._id}>

                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {p.title}
                      </div>

                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        {p.projectCode} &bull; {p.contractorName}
                      </div>
                    </td>

                    <td>
                      <div>{p.sector}</div>

                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        {p.location?.city}, {p.location?.state}
                      </div>
                    </td>

                    <td style={{ fontSize: '0.8rem' }}>
                      <div>
                        Start: {formatDate(p.plannedStartDate)}
                      </div>

                      <div>
                        End: {formatDate(p.plannedEndDate)}
                      </div>
                    </td>

                    <td style={{ fontSize: '0.82rem' }}>
                      <div>
                        <strong>
                          {formatCurrency(p.budgetSpent)}
                        </strong>
                      </div>

                      <div style={{ color: '#64748b' }}>
                        of {formatCurrency(p.budgetPlanned)}
                      </div>
                    </td>

                    <td>
                      <ProgressBar
                        value={p.overallProgress}
                        planned={p.plannedProgress}
                      />
                    </td>

                    <td>
                      <span
                        style={{
                          fontWeight: 600,
                          color:
                            p.scheduleDeviationDays > 0
                              ? '#dc2626'
                              : '#059669',
                        }}
                      >
                        {p.scheduleDeviationDays > 0
                          ? `+${p.scheduleDeviationDays}d`
                          : `${p.scheduleDeviationDays}d`}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`badge ${p.isPublic
                            ? 'badge-info'
                            : 'badge-neutral'
                          }`}
                      >
                        {p.isPublic ? 'Public' : 'Private'}
                      </span>
                    </td>

                    <td>
                      <StatusBadge value={p.status} />
                    </td>

                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>

                        <Link
                          to={`/projects/${p._id}`}
                          className="btn btn-secondary btn-sm"
                          title="Project Details"
                        >
                          <Eye size={14} />
                        </Link>

                        <Link
                          to={`/projects/${p._id}/activities`}
                          className="btn btn-secondary btn-sm"
                          title="Activities & Milestones"
                        >
                          <ListChecks size={14} />
                        </Link>

                        {hasRole('Admin', 'Project Manager') && (
                          <Link
                            to={`/projects/${p._id}/edit`}
                            className="btn btn-secondary btn-sm"
                            title="Edit Project"
                          >
                            <Pencil size={14} />
                          </Link>
                        )}

                      </div>
                    </td>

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
