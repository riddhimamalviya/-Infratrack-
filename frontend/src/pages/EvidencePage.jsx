import { useEffect, useRef, useState } from 'react';
import { Upload, Check, X, MapPin } from 'lucide-react';
import apiClient, { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import { formatDate } from '../utils/formatters';

export default function EvidencePage() {
  const { hasRole } = useAuth();
  const [projects, setProjects] = useState([]);
  const [activities, setActivities] = useState([]);
  const [evidenceList, setEvidenceList] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [form, setForm] = useState({
    project: '',
    activity: '',
    title: '',
    description: '',
    locationName: '',
    imageUrl: '',
  });
  const [file, setFile] = useState(null);
  const fileInputRef = useRef(null);

  const loadEvidence = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/evidence', {
        params: statusFilter !== 'All' ? { verificationStatus: statusFilter } : {},
      });
      setEvidenceList(res.data.evidence || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load site evidence.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiClient
      .get('/projects')
      .then((res) => {
        const list = res.data.projects || [];
        setProjects(list);
        if (list.length > 0) {
          setForm((p) => ({ ...p, project: list[0]._id }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadEvidence();
  }, [statusFilter]);

  useEffect(() => {
    if (!form.project) return;
    apiClient
      .get('/activities', { params: { projectId: form.project } })
      .then((res) => setActivities(res.data.activities || []))
      .catch(() => {});
  }, [form.project]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      const fd = new FormData();
      fd.append('project', form.project);
      if (form.activity) fd.append('activity', form.activity);
      fd.append('title', form.title);
      fd.append('description', form.description);
      fd.append('locationName', form.locationName);
      if (file) {
        fd.append('image', file);
      } else if (form.imageUrl) {
        fd.append('imageUrl', form.imageUrl);
      }

      await apiClient.post('/evidence', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setSuccessMsg('Evidence uploaded and queued for Project Manager approval.');
      setForm((p) => ({ ...p, title: '', description: '', locationName: '', imageUrl: '' }));
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      loadEvidence();
    } catch (err) {
      setError(extractErrorMessage(err, 'Evidence submission failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (id, verificationStatus) => {
    const verificationRemarks =
      verificationStatus === 'Rejected'
        ? window.prompt('Enter rejection remarks:', 'Image unclear or location mismatch') || ''
        : 'Verified by Project Manager';
    try {
      await apiClient.patch(`/evidence/${id}/verify`, {
        verificationStatus,
        verificationRemarks,
      });
      loadEvidence();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update verification status.'));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Evidence Submission &amp; Verification</h1>
          <p className="page-subtitle">
            Upload site inspection photos (Cloudinary or local storage fallback) and verify completion claims.
          </p>
        </div>
      </div>

      {error && <div className="alert-banner error">{error}</div>}
      {successMsg && <div className="alert-banner success">{successMsg}</div>}

      {hasRole('Admin', 'Project Manager', 'Site Engineer') && (
        <div className="card" style={{ marginBottom: 22 }}>
          <div className="card-header">
            <h3 className="card-title">Submit Site Evidence</h3>
          </div>
          <form onSubmit={handleSubmit} className="form-grid">
            <div className="form-group">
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

            <div className="form-group">
              <label className="form-label">Related Activity (optional)</label>
              <select
                className="form-select"
                value={form.activity}
                onChange={(e) => setForm((p) => ({ ...p, activity: e.target.value }))}
              >
                <option value="">General Site Evidence</option>
                {activities.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Evidence Title *</label>
              <input
                className="form-input"
                required
                placeholder="e.g., Pier P-48 Reinforcement Cage Inspection"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Site Location Tag</label>
              <input
                className="form-input"
                placeholder="e.g., Chainage km 6.4, Hinjewadi"
                value={form.locationName}
                onChange={(e) => setForm((p) => ({ ...p, locationName: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Upload Image File (JPEG/PNG/WEBP)</label>
              <input
                ref={fileInputRef}
                className="form-input"
                type="file"
                accept="image/*"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Or External Image URL</label>
              <input
                className="form-input"
                placeholder="https://..."
                value={form.imageUrl}
                onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
              />
            </div>

            <div className="form-group full">
              <label className="form-label">Inspection Notes</label>
              <input
                className="form-input"
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              />
            </div>

            <div className="form-group full" style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Upload size={15} />
                {submitting ? 'Uploading...' : 'Submit Evidence'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="filter-bar">
        <select
          className="form-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="All">All Approval Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      {loading ? (
        <div className="loading-box">Loading evidence gallery...</div>
      ) : evidenceList.length === 0 ? (
        <div className="card empty-state">No evidence records found.</div>
      ) : (
        <div className="grid-3">
          {evidenceList.map((ev) => (
            <div key={ev._id} className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <img
                src={ev.imageUrl}
                alt={ev.title}
                style={{ width: '100%', height: 180, objectFit: 'cover', display: 'block' }}
              />
              <div style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                  <span className="badge badge-neutral">{ev.project?.projectCode}</span>
                  <StatusBadge value={ev.verificationStatus} />
                </div>
                <h4 style={{ margin: '0 0 6px', fontSize: '0.98rem' }}>{ev.title}</h4>
                <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: '#475569' }}>
                  {ev.description || 'No description provided.'}
                </p>
                <div style={{ fontSize: '0.76rem', color: '#64748b', display: 'grid', gap: 4 }}>
                  {ev.geoTag?.locationName && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <MapPin size={12} /> {ev.geoTag.locationName}
                    </span>
                  )}
                  <span>
                    By {ev.submittedBy?.name} &bull; {formatDate(ev.capturedAt)}
                  </span>
                  <span>Storage: {ev.storageProvider}</span>
                  {ev.verificationRemarks && (
                    <span style={{ color: '#334155' }}>Remarks: {ev.verificationRemarks}</span>
                  )}
                </div>

                {hasRole('Admin', 'Project Manager') && ev.verificationStatus === 'Pending' && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => handleVerify(ev._id, 'Approved')}
                    >
                      <Check size={14} /> Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => handleVerify(ev._id, 'Rejected')}
                    >
                      <X size={14} /> Reject
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
