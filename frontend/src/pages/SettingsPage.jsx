import React, { useEffect, useState } from "react";
import { Shield, UserCog } from "lucide-react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner, LoadingSpinner, SuccessBanner } from "../components/UI";

const ROLES = ["Admin", "Project Manager", "Site Engineer", "Public Viewer"];

export default function SettingsPage() {
  const { user, isAdmin, refreshUser } = useAuth();
  const [profile, setProfile] = useState({
    full_name: user?.full_name || "",
    phone: user?.phone || "",
    department: user?.department || "",
  });
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(isAdmin);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (isAdmin) {
      api
        .get("/api/users")
        .then((res) => setUsers(res.data))
        .catch((err) => setError(getErrorMessage(err)))
        .finally(() => setLoadingUsers(false));
    }
  }, [isAdmin]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      await api.put("/api/auth/profile", profile);
      await refreshUser();
      setSuccess("Profile updated successfully.");
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleRoleChange = async (uid, role) => {
    setError("");
    setSuccess("");
    try {
      await api.put(`/api/users/${uid}`, { role });
      setUsers((prev) => prev.map((u) => (u.id === uid ? { ...u, role } : u)));
      setSuccess("User role updated.");
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Account & System Settings</h2>
        <p className="text-sm text-slate-500">Manage your profile and role-based access permissions.</p>
      </div>

      <ErrorBanner message={error} onClose={() => setError("")} />
      <SuccessBanner message={success} onClose={() => setSuccess("")} />

      <div className="card p-6 max-w-xl">
        <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2">
          <UserCog className="h-4 w-4 text-[#0D9488]" /> My Profile ({user?.role})
        </h3>
        <form onSubmit={handleProfileSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={profile.full_name}
              onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone (SMS / WhatsApp)</label>
            <input
              type="text"
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
            <input
              type="text"
              value={profile.department}
              onChange={(e) => setProfile({ ...profile, department: e.target.value })}
              className="input-field"
            />
          </div>
          <button type="submit" className="btn-primary">Save Profile</button>
        </form>
      </div>

      {isAdmin && (
        <div className="card p-6">
          <h3 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#1E3A8A]" /> User Role Management (Admin Only)
          </h3>
          {loadingUsers ? (
            <LoadingSpinner />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Email</th>
                    <th className="py-2 pr-3">Department</th>
                    <th className="py-2">Assigned Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">{u.full_name}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{u.email}</td>
                      <td className="py-2.5 pr-3 text-slate-500">{u.department || "—"}</td>
                      <td className="py-2.5">
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          className="input-field w-44 py-1"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
