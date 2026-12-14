import React, { useEffect, useState } from "react";
import { Edit2, Plus, Trash2 } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner, LoadingSpinner, Modal, StatusBadge, SuccessBanner } from "../components/UI";

const ACTIVITY_STATUSES = ["Not Started", "In Progress", "Completed", "Delayed", "On Hold"];

export default function ActivitiesPage() {
  const { canManageProjects, canUpdateProgress } = useAuth();
  const [projects, setProjects] = useState([]);
  const [activities, setActivities] = useState([]);
  const [users, setUsers] = useState([]);
  const [projectFilter, setProjectFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    project_id: "",
    name: "",
    description: "",
    planned_start_date: new Date().toISOString().slice(0, 10),
    planned_end_date: "",
    planned_progress: "0",
    actual_progress: "0",
    weight: "1",
    assigned_engineer_id: "",
    status: "Not Started",
    resource_info: "",
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [projRes, actRes, usrRes] = await Promise.all([
        api.get("/api/projects"),
        api.get("/api/activities", { params: { project_id: projectFilter || undefined } }),
        canUpdateProgress ? api.get("/api/users") : Promise.resolve({ data: [] }),
      ]);
      setProjects(projRes.data);
      setActivities(actRes.data);
      setUsers(usrRes.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [projectFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      project_id: projectFilter || (projects[0]?.id ? String(projects[0].id) : ""),
      name: "",
      description: "",
      planned_start_date: new Date().toISOString().slice(0, 10),
      planned_end_date: "",
      planned_progress: "0",
      actual_progress: "0",
      weight: "1",
      assigned_engineer_id: "",
      status: "Not Started",
      resource_info: "",
    });
    setModalOpen(true);
  };

  const openEdit = (a) => {
    setEditing(a);
    setForm({
      project_id: String(a.project_id),
      name: a.name,
      description: a.description || "",
      planned_start_date: a.planned_start_date,
      planned_end_date: a.planned_end_date,
      planned_progress: String(a.planned_progress),
      actual_progress: String(a.actual_progress),
      weight: String(a.weight),
      assigned_engineer_id: a.assigned_engineer_id ? String(a.assigned_engineer_id) : "",
      status: a.status,
      resource_info: a.resource_info || "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (form.planned_end_date < form.planned_start_date) {
      setError("Planned end date cannot precede planned start date.");
      return;
    }
    const payload = {
      project_id: Number(form.project_id),
      name: form.name,
      description: form.description || null,
      planned_start_date: form.planned_start_date,
      planned_end_date: form.planned_end_date,
      planned_progress: Number(form.planned_progress || 0),
      actual_progress: Number(form.actual_progress || 0),
      weight: Number(form.weight || 1),
      assigned_engineer_id: form.assigned_engineer_id ? Number(form.assigned_engineer_id) : null,
      status: form.status,
      resource_info: form.resource_info || null,
    };
    try {
      if (editing) {
        await api.put(`/api/activities/${editing.id}`, payload);
        setSuccess(`Updated activity ${editing.activity_code}.`);
      } else {
        const res = await api.post("/api/activities", payload);
        setSuccess(`Created activity ${res.data.activity_code}.`);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleDelete = async (a) => {
    if (!window.confirm(`Delete activity ${a.activity_code}?`)) return;
    try {
      await api.delete(`/api/activities/${a.id}`);
      setSuccess(`Deleted ${a.activity_code}.`);
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Project Activities</h2>
          <p className="text-sm text-slate-500">Break down projects into trackable work packages and engineering tasks.</p>
        </div>
        {canManageProjects && (
          <button onClick={openCreate} className="btn-teal" disabled={projects.length === 0}>
            <Plus className="h-4 w-4" /> Add Activity
          </button>
        )}
      </div>

      <ErrorBanner message={error} onClose={() => setError("")} />
      <SuccessBanner message={success} onClose={() => setSuccess("")} />

      <div className="card p-4 flex flex-wrap items-center gap-3">
        <label className="text-xs font-semibold text-slate-600">Filter by Project:</label>
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="input-field w-72"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.project_code} — {p.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Activity ID</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Activity Name</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Planned / Actual</th>
                  <th className="px-4 py-3">Engineer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activities.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#1E3A8A]">{a.activity_code}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{a.project_code}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{a.name}</p>
                      {a.resource_info && <p className="text-xs text-slate-500">{a.resource_info}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {a.planned_start_date} → {a.planned_end_date}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-bold text-[#0D9488]">{a.actual_progress}%</span>
                      <span className="text-slate-400"> / {a.computed_planned_progress}%</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{a.assigned_engineer_name || "Unassigned"}</td>
                    <td className="px-4 py-3"><StatusBadge value={a.status} /></td>
                    <td className="px-4 py-3 text-right">
                      {canUpdateProgress && (
                        <div className="inline-flex gap-1">
                          <button onClick={() => openEdit(a)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100">
                            <Edit2 className="h-4 w-4" />
                          </button>
                          {canManageProjects && (
                            <button onClick={() => handleDelete(a)} className="rounded p-1.5 text-slate-500 hover:text-rose-600">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Activity" : "New Activity"}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Project *</label>
            <select
              required
              disabled={Boolean(editing)}
              value={form.project_id}
              onChange={(e) => setForm({ ...form, project_id: e.target.value })}
              className="input-field"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.project_code} — {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Activity Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Planned Start *</label>
              <input
                type="date"
                required
                value={form.planned_start_date}
                onChange={(e) => setForm({ ...form, planned_start_date: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Planned End *</label>
              <input
                type="date"
                required
                value={form.planned_end_date}
                onChange={(e) => setForm({ ...form, planned_end_date: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="input-field"
              >
                {ACTIVITY_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Engineer</label>
              <select
                value={form.assigned_engineer_id}
                onChange={(e) => setForm({ ...form, assigned_engineer_id: e.target.value })}
                className="input-field"
              >
                <option value="">Unassigned</option>
                {users
                  .filter((u) => u.role === "Site Engineer" || u.role === "Project Manager")
                  .map((u) => (
                    <option key={u.id} value={u.id}>{u.full_name} ({u.role})</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Actual Progress (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={form.actual_progress}
                onChange={(e) => setForm({ ...form, actual_progress: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Activity Weight</label>
              <input
                type="number"
                min={0.1}
                max={100}
                step="0.1"
                value={form.weight}
                onChange={(e) => setForm({ ...form, weight: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Resource Information</label>
            <input
              type="text"
              value={form.resource_info}
              onChange={(e) => setForm({ ...form, resource_info: e.target.value })}
              className="input-field"
              placeholder="e.g., 2 Excavators, 30 Crew, 1 Batching Plant"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editing ? "Update" : "Create Activity"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
