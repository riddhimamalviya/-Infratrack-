import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save, Trash2 } from 'lucide-react';
import apiClient, { extractErrorMessage } from '../api/client';
import {
  formatIndianNumber,
  parseIndianNumberString,
  toInputDate,
} from '../utils/formatters';

export default function EditProjectPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);

  useEffect(() => {
    Promise.all([apiClient.get(`/projects/${id}`), apiClient.get('/auth/users')])
      .then(([projRes, usersRes]) => {
        const p = projRes.data.project;
        setUsers(usersRes.data.users || []);
        setForm({
          projectCode: p.projectCode || '',
          title: p.title || '',
          description: p.description || '',
          sector: p.sector || 'Transportation',
          city: p.location?.city || '',
          state: p.location?.state || '',
          address: p.location?.address || '',
          contractorName: p.contractorName || '',
          contractorContact: p.contractorContact || '',
          budgetPlanned: formatIndianNumber(p.budgetPlanned ?? 0),
          budgetSpent: formatIndianNumber(p.budgetSpent ?? 0),
          plannedStartDate: toInputDate(p.plannedStartDate),
          plannedEndDate: toInputDate(p.plannedEndDate),
          status: p.status || 'Planned',
          isPublic: Boolean(p.isPublic),
          publicSummary: p.publicSummary || '',
          internalNotes: p.internalNotes || '',
          manager: p.manager?._id || '',
          assignedEngineers: (p.assignedEngineers || []).map((u) => u._id || u),
        });
      })
      .catch((err) => setError(extractErrorMessage(err, 'Failed to load project.')))
      .finally(() => setLoading(false));
  }, [id]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleBudgetChange = (e) => {
    const input = e.target;
    const { name, value, selectionStart } = input;
    const rawBeforeCursor = value.slice(0, selectionStart || 0);
    const digitsBeforeCursor = rawBeforeCursor.replace(/[^0-9.]/g, '').length;
    const formatted = formatIndianNumber(value);

    setForm((prev) => ({
      ...prev,
      [name]: formatted,
    }));

    window.requestAnimationFrame(() => {
      if (!input || document.activeElement !== input) return;
      let seen = 0;
      let nextPos = formatted.length;
      for (let i = 0; i < formatted.length; i += 1) {
        if (/[0-9.]/.test(formatted[i])) {
          seen += 1;
        }
        if (seen >= digitsBeforeCursor) {
          nextPos = digitsBeforeCursor === 0 ? 0 : i + 1;
          break;
        }
      }
      input.setSelectionRange(nextPos, nextPos);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (
      form.plannedStartDate &&
      form.plannedEndDate &&
      new Date(form.plannedEndDate) < new Date(form.plannedStartDate)
    ) {
      setError('Planned end date must be on or after planned start date.');
      return;
    }
    setSaving(true);
    try {
      await apiClient.put(`/projects/${id}`, {
        projectCode: form.projectCode,
        title: form.title,
        description: form.description,
        sector: form.sector,
        location: {
          city: form.city,
          state: form.state,
          address: form.address,
        },
        contractorName: form.contractorName,
        contractorContact: form.contractorContact,
        budgetPlanned: Number(parseIndianNumberString(form.budgetPlanned) || 0),
        budgetSpent: Number(parseIndianNumberString(form.budgetSpent) || 0),
        plannedStartDate: form.plannedStartDate,
        plannedEndDate: form.plannedEndDate,
        status: form.status,
        isPublic: form.isPublic,
        publicSummary: form.publicSummary,
        internalNotes: form.internalNotes,
        manager: form.manager || undefined,
        assignedEngineers: form.assignedEngineers,
      });
      navigate(`/projects/${id}`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update project.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this project and all linked activities, updates, and alerts?')) {
      return;
    }
    try {
      await apiClient.delete(`/projects/${id}`);
      navigate('/projects');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to delete project.'));
    }
  };

  if (loading) return <div className="loading-box">Loading project editor...</div>;
  if (!form) return <div className="alert-banner error">{error || 'Project not found.'}</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Edit Project — {form.projectCode}</h1>
          <p className="page-subtitle">Update schedule baseline, budgets, visibility, or status.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Link to={`/projects/${id}`} className="btn btn-secondary">
            <ArrowLeft size={16} /> Back
          </Link>
          <button type="button" className="btn btn-danger" onClick={handleDelete}>
            <Trash2 size={16} /> Delete
          </button>
        </div>
      </div>

      {error && <div className="alert-banner error">{error}</div>}

      <div className="card">
        <form onSubmit={handleSubmit} className="form-grid">
          <div className="form-group">
            <label className="form-label">Project Code</label>
            <input
              className="form-input"
              name="projectCode"
              required
              value={form.projectCode}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Sector</label>
            <select className="form-select" name="sector" value={form.sector} onChange={handleChange}>
              <option value="Transportation">Transportation</option>
              <option value="Water & Sanitation">Water &amp; Sanitation</option>
              <option value="Energy">Energy</option>
              <option value="Urban Housing">Urban Housing</option>
              <option value="Smart City">Smart City</option>
              <option value="Healthcare">Healthcare</option>
              <option value="Education">Education</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="form-group full">
            <label className="form-label">Project Title</label>
            <input
              className="form-input"
              name="title"
              required
              value={form.title}
              onChange={handleChange}
            />
          </div>

          <div className="form-group full">
            <label className="form-label">Description</label>
            <textarea
              className="form-textarea"
              rows={3}
              name="description"
              required
              value={form.description}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label className="form-label">City</label>
            <input className="form-input" name="city" required value={form.city} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label className="form-label">State</label>
            <input className="form-input" name="state" required value={form.state} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label className="form-label">Contractor Name</label>
            <input
              className="form-input"
              name="contractorName"
              required
              value={form.contractorName}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Contractor Contact (Private)</label>
            <input
              className="form-input"
              name="contractorContact"
              value={form.contractorContact}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Planned Budget (₹)</label>
            <input
              className="form-input"
              type="text"
              inputMode="numeric"
              name="budgetPlanned"
              required
              value={form.budgetPlanned}
              onChange={handleBudgetChange}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Budget Spent (₹)</label>
            <input
              className="form-input"
              type="text"
              inputMode="numeric"
              name="budgetSpent"
              value={form.budgetSpent}
              onChange={handleBudgetChange}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Planned Start Date</label>
            <input
              className="form-input"
              type="date"
              name="plannedStartDate"
              required
              value={form.plannedStartDate}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Planned End Date</label>
            <input
              className="form-input"
              type="date"
              name="plannedEndDate"
              required
              value={form.plannedEndDate}
              onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Project Manager</label>
            <select className="form-select" name="manager" value={form.manager} onChange={handleChange}>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Status</label>
            <select className="form-select" name="status" value={form.status} onChange={handleChange}>
              <option value="Planned">Planned</option>
              <option value="In Progress">In Progress</option>
              <option value="At Risk">At Risk</option>
              <option value="Delayed">Delayed</option>
              <option value="Completed">Completed</option>
              <option value="On Hold">On Hold</option>
            </select>
          </div>

          <div className="form-group full">
            <label className="form-label">Associated Team Members / Site Engineers</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {users
                .filter((u) => ['Site Engineer', 'Project Manager'].includes(u.role))
                .map((u) => {
                  const checked = (form.assignedEngineers || []).includes(u._id);
                  return (
                    <label
                      key={u._id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 10px',
                        border: '1px solid #cbd5e1',
                        borderRadius: 8,
                        fontSize: '0.84rem',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setForm((prev) => ({
                            ...prev,
                            assignedEngineers: e.target.checked
                              ? [...(prev.assignedEngineers || []), u._id]
                              : (prev.assignedEngineers || []).filter((uid) => uid !== u._id),
                          }));
                        }}
                      />
                      {u.name} ({u.role})
                    </label>
                  );
                })}
            </div>
          </div>

          <div className="form-group full">
            <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input type="checkbox" name="isPublic" checked={form.isPublic} onChange={handleChange} />
              <span className="form-label" style={{ margin: 0 }}>
                Visible on Public Transparency Portal
              </span>
            </label>
          </div>

          <div className="form-group full">
            <label className="form-label">Public Transparency Summary</label>
            <input
              className="form-input"
              name="publicSummary"
              value={form.publicSummary}
              onChange={handleChange}
            />
          </div>

          <div className="form-group full">
            <label className="form-label">Internal Notes (Private)</label>
            <textarea
              className="form-textarea"
              rows={2}
              name="internalNotes"
              value={form.internalNotes}
              onChange={handleChange}
            />
          </div>

          <div className="form-group full" style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={16} />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
