import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Edit2, Eye, Plus, Search, Trash2, Users } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import {
  ErrorBanner,
  LoadingSpinner,
  Modal,
  StatusBadge,
  SuccessBanner,
  formatCurrencyINR,
} from "../components/UI";

const PROJECT_TYPES = [
  "Road Construction",
  "Bridge Construction",
  "Railway Projects",
  "Water Supply",
  "Drainage Systems",
  "Government Buildings",
  "Hospital Construction",
  "Educational Buildings",
];

const PROJECT_STATUSES = ["Planned", "In Progress", "Delayed", "Completed", "On Hold"];

const EMPTY_FORM = {
  name: "",
  project_type: "Road Construction",
  location: "",
  state: "",
  district: "",
  contractor_name: "",
  budget: "",
  budget_utilized: "0",
  start_date: new Date().toISOString().slice(0, 10),
  expected_completion_date: "",
  description: "",
  status: "Planned",
  resource_availability_score: 7,
  weather_impact_score: 2,
  historical_contractor_delay_days: 0,
  is_public: true,
  member_assignments: [],
};

export default function ProjectsPage() {
  const { canManageProjects } = useAuth();
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [projRes, usersRes] = await Promise.all([
        api.get("/api/projects", {
          params: {
            search: search || undefined,
            project_type: typeFilter || undefined,
            status: statusFilter || undefined,
          },
        }),
        canManageProjects ? api.get("/api/users") : Promise.resolve({ data: [] }),
      ]);
      setProjects(projRes.data);
      setUsers(usersRes.data);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load projects."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [typeFilter, statusFilter]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      project_type: p.project_type,
      location: p.location,
      state: p.state,
      district: p.district,
      contractor_name: p.contractor_name,
      budget: String(p.budget),
      budget_utilized: String(p.budget_utilized),
      start_date: p.start_date,
      expected_completion_date: p.expected_completion_date,
      description: p.description || "",
      status: p.status,
      resource_availability_score: p.resource_availability_score,
      weather_impact_score: p.weather_impact_score,
      historical_contractor_delay_days: p.historical_contractor_delay_days,
      is_public: p.is_public,
      member_assignments: p.members.map((m) => ({
        user_id: m.user_id,
        assignment_role: m.assignment_role,
      })),
    });
    setModalOpen(true);
  };

  const toggleMember = (userId, assignmentRole) => {
    setForm((prev) => {
      const exists = prev.member_assignments.find((m) => m.user_id === userId);
      if (exists) {
        return {
          ...prev,
          member_assignments: prev.member_assignments.filter((m) => m.user_id !== userId),
        };
      }
      return {
        ...prev,
        member_assignments: [
          ...prev.member_assignments,
          { user_id: userId, assignment_role: assignmentRole },
        ],
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (form.expected_completion_date < form.start_date) {
      setError("Expected completion date must be on or after start date.");
      return;
    }
    setSaving(true);
    const payload = {
      ...form,
      budget: Number(form.budget),
      budget_utilized: Number(form.budget_utilized || 0),
      resource_availability_score: Number(form.resource_availability_score),
      weather_impact_score: Number(form.weather_impact_score),
      historical_contractor_delay_days: Number(form.historical_contractor_delay_days),
    };
    try {
      if (editingId) {
        const res = await api.put(`/api/projects/${editingId}`, payload);
        setSuccess(`Updated project ${res.data.project_code}.`);
      } else {
        const res = await api.post("/api/projects", payload);
        setSuccess(`Created project ${res.data.project_code} (${res.data.name}).`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p) => {
    if (!window.confirm(`Delete project ${p.project_code} (${p.name})? This cannot be undone.`)) return;
    setError("");
    try {
      await api.delete(`/api/projects/${p.id}`);
      setSuccess(`Deleted project ${p.project_code}.`);
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Infrastructure Projects</h2>
          <p className="text-sm text-slate-500">
            Manage infrastructure projects, budgets, schedules, and assigned engineering teams.
          </p>
        </div>
        {canManageProjects && (
          <button onClick={openCreate} className="btn-teal">
            <Plus className="h-4 w-4" />
            Add New Project
          </button>
        )}
      </div>

      <ErrorBanner message={error} onClose={() => setError("")} />
      <SuccessBanner message={success} onClose={() => setSuccess("")} />

      {/* Search & Filters */}
      <div className="card p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadData()}
            placeholder="Search by project ID, name, district, state..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="input-field w-48"
        >
          <option value="">All Categories</option>
          {PROJECT_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field w-40"
        >
          <option value="">All Statuses</option>
          {PROJECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button onClick={loadData} className="btn-secondary">
          Apply
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading projects..." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Project ID</th>
                  <th className="px-4 py-3">Project Name & Contractor</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Budget</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projects.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                      No projects match the current filter.
                    </td>
                  </tr>
                )}
                {projects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#1E3A8A]">
                      {p.project_code}
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/projects/${p.id}`} className="font-semibold text-slate-900 hover:text-[#0D9488]">
                        {p.name}
                      </Link>
                      <p className="text-xs text-slate-500">{p.contractor_name}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{p.project_type}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {p.district}, {p.state}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold text-slate-800">{formatCurrencyINR(p.budget)}</span>
                      <p className="text-slate-500">{p.metrics.budget_utilization_pct}% utilized</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-bold text-[#0D9488]">{p.metrics.overall_progress}%</span>
                      <span className="text-slate-400"> / {p.metrics.planned_progress}% plan</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={p.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/projects/${p.id}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#1E3A8A]"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        {canManageProjects && (
                          <>
                            <button
                              onClick={() => openEdit(p)}
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0D9488]"
                              title="Edit"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(p)}
                              className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Edit Infrastructure Project" : "Create New Infrastructure Project"}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Project Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-field"
                placeholder="e.g., Metro Rail Corridor Phase III"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Project Category *</label>
              <select
                value={form.project_type}
                onChange={(e) => setForm({ ...form, project_type: e.target.value })}
                className="input-field"
              >
                {PROJECT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status *</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="input-field"
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Site Location *</label>
              <input
                type="text"
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Contractor Name *</label>
              <input
                type="text"
                required
                value={form.contractor_name}
                onChange={(e) => setForm({ ...form, contractor_name: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">State *</label>
              <input
                type="text"
                required
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">District *</label>
              <input
                type="text"
                required
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Total Budget (INR) *</label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: e.target.value })}
                className="input-field"
                placeholder="e.g., 150000000"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Budget Utilized (INR)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.budget_utilized}
                onChange={(e) => setForm({ ...form, budget_utilized: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Expected Completion Date *
              </label>
              <input
                type="date"
                required
                value={form.expected_completion_date}
                onChange={(e) => setForm({ ...form, expected_completion_date: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Resource Availability (1–10)
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={form.resource_availability_score}
                onChange={(e) => setForm({ ...form, resource_availability_score: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Weather Impact (0–10)
              </label>
              <input
                type="number"
                min={0}
                max={10}
                value={form.weather_impact_score}
                onChange={(e) => setForm({ ...form, weather_impact_score: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Project Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-field"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              id="is_public_chk"
              type="checkbox"
              checked={form.is_public}
              onChange={(e) => setForm({ ...form, is_public: e.target.checked })}
              className="rounded border-slate-300 text-[#0D9488]"
            />
            <label htmlFor="is_public_chk" className="text-xs font-medium text-slate-700">
              Publish summary on Citizen Public Transparency Portal
            </label>
          </div>

          {users.length > 0 && (
            <div className="border-t border-slate-200 pt-3">
              <p className="text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#0D9488]" />
                Assign Project Managers & Site Engineers
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                {users
                  .filter((u) => u.role === "Project Manager" || u.role === "Site Engineer")
                  .map((u) => {
                    const checked = form.member_assignments.some((m) => m.user_id === u.id);
                    const assignRole = u.role === "Project Manager" ? "Project Manager" : "Site Engineer";
                    return (
                      <label
                        key={u.id}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMember(u.id, assignRole)}
                        />
                        <span className="font-medium text-slate-800">{u.full_name}</span>
                        <span className="text-slate-400">({u.role})</span>
                      </label>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving..." : editingId ? "Save Changes" : "Create Project"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
