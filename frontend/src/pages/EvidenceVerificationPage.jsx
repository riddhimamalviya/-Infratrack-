import React, { useEffect, useState } from "react";
import { Camera, CheckCircle2, Info, Upload, XCircle } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner, LoadingSpinner, Modal, StatusBadge, SuccessBanner } from "../components/UI";

export default function EvidenceVerificationPage() {
  const { canUpdateProgress, canVerifyEvidence } = useAuth();
  const [projects, setProjects] = useState([]);
  const [activities, setActivities] = useState([]);
  const [evidenceList, setEvidenceList] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [uploadForm, setUploadForm] = useState({
    project_id: "",
    activity_id: "",
    description: "",
    file: null,
  });
  const [uploading, setUploading] = useState(false);

  const [verifyItem, setVerifyItem] = useState(null);
  const [verifyComment, setVerifyComment] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, aRes, eRes] = await Promise.all([
        api.get("/api/projects"),
        api.get("/api/activities"),
        api.get("/api/evidence", { params: { status: statusFilter || undefined } }),
      ]);
      setProjects(pRes.data);
      setActivities(aRes.data);
      setEvidenceList(eRes.data);
      if (!uploadForm.project_id && pRes.data.length > 0) {
        setUploadForm((f) => ({ ...f, project_id: String(pRes.data[0].id) }));
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleUpload = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!uploadForm.file) {
      setError("Please select a site photograph to upload.");
      return;
    }
    setUploading(true);
    const fd = new FormData();
    fd.append("project_id", uploadForm.project_id);
    if (uploadForm.activity_id) fd.append("activity_id", uploadForm.activity_id);
    fd.append("description", uploadForm.description);
    fd.append("file", uploadForm.file);

    try {
      await api.post("/api/evidence/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setSuccess("Site photograph uploaded for Project Manager verification.");
      setUploadForm((f) => ({ ...f, description: "", file: null }));
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const submitVerify = async (statusChoice) => {
    if (!verifyItem) return;
    setError("");
    try {
      await api.put(`/api/evidence/${verifyItem.id}/verify`, {
        status: statusChoice,
        verification_comment: verifyComment,
      });
      setSuccess(`Evidence #${verifyItem.id} marked ${statusChoice}.`);
      setVerifyItem(null);
      setVerifyComment("");
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const projectActivities = activities.filter(
    (a) => String(a.project_id) === String(uploadForm.project_id)
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Site Progress Evidence Verification</h2>
        <p className="text-sm text-slate-500">
          Site engineers submit geo-site photographs; Project Managers review and approve or reject proof.
        </p>
      </div>

      <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-900 flex items-center gap-2">
        <Info className="h-4 w-4 text-sky-600 shrink-0" />
        <span>
          Only <strong>Approved</strong> submissions count as verified site evidence. Photographs verify physical
          presence/milestone work and do not automatically modify engineering completion percentages.
        </span>
      </div>

      <ErrorBanner message={error} onClose={() => setError("")} />
      <SuccessBanner message={success} onClose={() => setSuccess("")} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upload Form */}
        {canUpdateProgress && (
          <div className="card p-5 h-fit">
            <h3 className="text-base font-semibold text-slate-900 mb-3 flex items-center gap-2">
              <Upload className="h-4 w-4 text-[#0D9488]" />
              Submit Site Photograph
            </h3>
            <form onSubmit={handleUpload} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Project *</label>
                <select
                  required
                  value={uploadForm.project_id}
                  onChange={(e) =>
                    setUploadForm({ ...uploadForm, project_id: e.target.value, activity_id: "" })
                  }
                  className="input-field"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.project_code} — {p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Related Activity</label>
                <select
                  value={uploadForm.activity_id}
                  onChange={(e) => setUploadForm({ ...uploadForm, activity_id: e.target.value })}
                  className="input-field"
                >
                  <option value="">General Project Site</option>
                  {projectActivities.map((a) => (
                    <option key={a.id} value={a.id}>{a.activity_code} — {a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Site Photo (JPG/PNG/WebP) *</label>
                <input
                  type="file"
                  accept="image/*"
                  required
                  onChange={(e) => setUploadForm({ ...uploadForm, file: e.target.files?.[0] || null })}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Observation Description *</label>
                <textarea
                  rows={3}
                  required
                  value={uploadForm.description}
                  onChange={(e) => setUploadForm({ ...uploadForm, description: e.target.value })}
                  className="input-field"
                  placeholder="Describe chainage, structural element, and date observed..."
                />
              </div>
              <button type="submit" disabled={uploading} className="btn-teal w-full">
                {uploading ? "Uploading..." : "Upload Evidence"}
              </button>
            </form>
          </div>
        )}

        {/* Evidence Gallery */}
        <div className={`${canUpdateProgress ? "lg:col-span-2" : "lg:col-span-3"} space-y-4`}>
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Camera className="h-4 w-4 text-[#1E3A8A]" /> Submitted Evidence ({evidenceList.length})
            </h3>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field w-40"
            >
              <option value="">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          {loading ? (
            <LoadingSpinner />
          ) : evidenceList.length === 0 ? (
            <div className="card p-10 text-center text-sm text-slate-400">
              No site evidence photographs submitted yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {evidenceList.map((ev) => (
                <div key={ev.id} className="card overflow-hidden flex flex-col">
                  <div className="h-48 bg-slate-100 overflow-hidden flex items-center justify-center">
                    <img
                      src={ev.file_url}
                      alt={ev.description}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3 text-xs">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-mono font-bold text-[#1E3A8A]">{ev.project_code}</span>
                        <StatusBadge value={ev.status} />
                      </div>
                      {ev.activity_name && (
                        <p className="font-medium text-slate-700">{ev.activity_name}</p>
                      )}
                      <p className="text-slate-600 mt-1">{ev.description}</p>
                      <p className="text-slate-400 mt-1">
                        Uploaded by {ev.uploaded_by_name} • {new Date(ev.created_at).toLocaleDateString()}
                      </p>
                      {ev.verification_comment && (
                        <p className="mt-2 rounded bg-slate-50 p-2 text-slate-700 border border-slate-200">
                          <strong>Verifier ({ev.verified_by_name}):</strong> {ev.verification_comment}
                        </p>
                      )}
                    </div>

                    {canVerifyEvidence && (
                      <button
                        onClick={() => {
                          setVerifyItem(ev);
                          setVerifyComment(ev.verification_comment || "");
                        }}
                        className="btn-secondary w-full py-1.5 text-xs"
                      >
                        Review & Verify
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(verifyItem)}
        onClose={() => setVerifyItem(null)}
        title={`Verify Evidence — ${verifyItem?.project_code || ""}`}
      >
        {verifyItem && (
          <div className="space-y-4">
            <img
              src={verifyItem.file_url}
              alt={verifyItem.description}
              className="w-full max-h-72 object-contain rounded-lg bg-slate-100"
            />
            <p className="text-sm text-slate-700">{verifyItem.description}</p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Verification Comment
              </label>
              <textarea
                rows={2}
                value={verifyComment}
                onChange={(e) => setVerifyComment(e.target.value)}
                className="input-field"
                placeholder="Add inspection notes..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => submitVerify("Rejected")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
              >
                <XCircle className="h-4 w-4" /> Reject
              </button>
              <button onClick={() => submitVerify("Approved")} className="btn-teal">
                <CheckCircle2 className="h-4 w-4" /> Approve Evidence
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
