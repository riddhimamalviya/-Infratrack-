import React, { useEffect, useState } from "react";
import { CheckCircle, Plus, Trash2 } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner, LoadingSpinner, Modal, StatusBadge, SuccessBanner } from "../components/UI";

export default function MilestonesPage() {
  const { canManageProjects, canUpdateProgress } = useAuth();
  const [projects, setProjects] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [projectFilter, setProjectFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    project_id: "",
    title: "",
    description: "",
    target_date: "",
    completion_percentage: "0",
    status: "Pending",
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [pRes, mRes] = await Promise.all([
        api.get("/api/projects"),
        api.get("/api/milestones", { params: { project_id: projectFilter || undefined } }),
      ]);
      setProjects(pRes.data);
      setMilestones(mRes.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [projectFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      await api.post("/api/milestones", {
        ...form,
        project_id: Number(form.project_id),
        completion_percentage: Number(form.completion_percentage || 0),
      });
      setModalOpen(false);
      setSuccess("Milestone created.");
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const markComplete = async (ms) => {
    setError("");
    try {
      await api.put(`/api/milestones/${ms.id}`, {
        status: "Completed",
        completion_percentage: 100,
      });
      setSuccess(`Milestone '${ms.title}' marked Completed and stakeholder alert triggered.`);
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this milestone?")) return;
    try {
      await api.delete(`/api/milestones/${id}`);
      await loadAll();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Project Milestones</h2>
          <p className="text-sm text-slate-500">Track key delivery checkpoints and trigger completion alerts.</p>
        </div>
        {canManageProjects && (
          <button
            onClick={() => {
              setForm({
                project_id: projectFilter || (projects[0]?.id ? String(projects[0].id) : ""),
                title: "",
                description: "",
                target_date: new Date().toISOString().slice(0, 10),
                completion_percentage: "0",
                status: "Pending",
              });
              setModalOpen(true);
            }}
            className="btn-teal"
            disabled={projects.length === 0}
          >
            <Plus className="h-4 w-4" /> Add Milestone
          </button>
        )}
      </div>

      <ErrorBanner message={error} onClose={() => setError("")} />
      <SuccessBanner message={success} onClose={() => setSuccess("")} />

      <div className="card p-4 flex items-center gap-3">
        <label className="text-xs font-semibold text-slate-600">Project:</label>
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="input-field w-72"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.project_code} — {p.name}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {milestones.map((m) => (
            <div key={m.id} className="card p-5 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-mono text-xs font-bold text-[#1E3A8A]">{m.project_code}</span>
                  <StatusBadge value={m.status} />
                </div>
                <h3 className="font-semibold text-slate-900">{m.title}</h3>
                <p className="text-xs text-slate-500 mt-1">{m.description || m.project_name}</p>
              </div>
              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Target Date: {m.target_date}</span>
                  <span className="font-semibold text-[#0D9488]">{m.completion_percentage}%</span>
                </div>
                {canUpdateProgress && m.status !== "Completed" && (
                  <div className="flex items-center justify-between pt-1">
                    <button onClick={() => markComplete(m)} className="btn-teal text-xs py-1.5 px-3">
                      <CheckCircle className="h-3.5 w-3.5" /> Mark Completed
                    </button>
                    {canManageProjects && (
                      <button onClick={() => handleDelete(m.id)} className="text-slate-400 hover:text-rose-600 p-1">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Project Milestone">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Project *</label>
            <select
              required
              value={form.project_id}
              onChange={(e) => setForm({ ...form, project_id: e.target.value })}
              className="input-field"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.project_code} — {p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Milestone Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Target Date *</label>
              <input
                type="date"
                required
                value={form.target_date}
                onChange={(e) => setForm({ ...form, target_date: e.target.value })}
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
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Delayed">Delayed</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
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
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Milestone</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
