
import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import apiClient, { extractErrorMessage } from './api/client';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import PasswordStrengthField from './components/PasswordStrengthField';
import { evaluatePasswordStrength } from './utils/passwordStrength';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import ProjectsListPage from './pages/ProjectsListPage';
import CreateProjectPage from './pages/CreateProjectPage';
import EditProjectPage from './pages/EditProjectPage';
import ProjectDetailsPage from './pages/ProjectDetailsPage';
import ActivitiesPage from './pages/ActivitiesPage';
import ProgressUpdatesPage from './pages/ProgressUpdatesPage';
import EvidencePage from './pages/EvidencePage';
import DelayRiskPage from './pages/DelayRiskPage';
import ReportsPage from './pages/ReportsPage';
import AlertsPage from './pages/AlertsPage';
import PublicDashboardPage from './pages/PublicDashboardPage';

// Settings page: Account Information (with Edit Profile) and Change Password
function SettingsPage() {
  const { user, updateUser } = useAuth();

  // Edit Profile state
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    department: user?.department || '',
    organization: user?.organization || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  // Change Password state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        department: user.department || '',
        organization: user.organization || '',
      });
    }
  }, [user]);

  const handleStartEditProfile = () => {
    setProfileError('');
    setProfileSuccess('');
    setProfileForm({
      name: user?.name || '',
      email: user?.email || '',
      phone: user?.phone || '',
      department: user?.department || '',
      organization: user?.organization || '',
    });
    setEditingProfile(true);
  };

  const handleCancelEditProfile = () => {
    setEditingProfile(false);
    setProfileError('');
    setProfileForm({
      name: user?.name || '',
      email: user?.email || '',
      phone: user?.phone || '',
      department: user?.department || '',
      organization: user?.organization || '',
    });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    if (!profileForm.name.trim() || profileForm.name.trim().length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(profileForm.email.trim())) {
      setProfileError('Please enter a valid email address.');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await apiClient.put('/auth/profile', profileForm);
      updateUser(res.data.user, res.data.token);
      setEditingProfile(false);
      setProfileSuccess(res.data.message || 'Account details updated successfully.');
    } catch (err) {
      setProfileError(extractErrorMessage(err, 'Failed to update account details.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    const strength = evaluatePasswordStrength(passwordForm.newPassword);
    if (!strength.isStrong) {
      setPasswordError(
        `New password is too weak. Please include ${strength.missing.join(', ')}.`
      );
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await apiClient.put('/auth/change-password', {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordSuccess(res.data.message || 'Password updated successfully.');
    } catch (err) {
      setPasswordError(extractErrorMessage(err, 'Failed to update password.'));
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Manage your account information and application settings.
          </p>
        </div>
      </div>

      <div className="card" style={{ padding: 24, marginBottom: 18 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <h3 style={{ margin: 0 }}>Account Information</h3>
          {!editingProfile && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleStartEditProfile}
            >
              Edit Profile
            </button>
          )}
        </div>

        {profileError && <div className="alert-banner error">{profileError}</div>}
        {profileSuccess && <div className="alert-banner success">{profileSuccess}</div>}

        {!editingProfile ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 14,
            }}
          >
            <div>
              <strong>Name</strong>
              <p style={{ margin: '4px 0 0' }}>{user?.name || 'Not available'}</p>
            </div>
            <div>
              <strong>Email</strong>
              <p style={{ margin: '4px 0 0' }}>{user?.email || 'Not available'}</p>
            </div>
            <div>
              <strong>Phone Number</strong>
              <p style={{ margin: '4px 0 0' }}>{user?.phone || 'Not provided'}</p>
            </div>
            <div>
              <strong>Role</strong>
              <p style={{ margin: '4px 0 0' }}>{user?.role || 'Not available'}</p>
            </div>
            <div>
              <strong>Department</strong>
              <p style={{ margin: '4px 0 0' }}>{user?.department || 'Not specified'}</p>
            </div>
            <div>
              <strong>Organization</strong>
              <p style={{ margin: '4px 0 0' }}>{user?.organization || 'Not specified'}</p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveProfile} className="form-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="profile-name">
                Full Name *
              </label>
              <input
                id="profile-name"
                className="form-input"
                required
                minLength={2}
                value={profileForm.name}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, name: e.target.value }))
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="profile-email">
                Email Address *
              </label>
              <input
                id="profile-email"
                type="email"
                className="form-input"
                required
                value={profileForm.email}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, email: e.target.value }))
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="profile-phone">
                Phone Number
              </label>
              <input
                id="profile-phone"
                className="form-input"
                placeholder="+919876543210"
                value={profileForm.phone}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, phone: e.target.value }))
                }
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="profile-department">
                Department
              </label>
              <input
                id="profile-department"
                className="form-input"
                value={profileForm.department}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, department: e.target.value }))
                }
              />
            </div>

            <div className="form-group full">
              <label className="form-label" htmlFor="profile-organization">
                Organization
              </label>
              <input
                id="profile-organization"
                className="form-input"
                value={profileForm.organization}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, organization: e.target.value }))
                }
              />
            </div>

            <div
              className="form-group full"
              style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleCancelEditProfile}
                disabled={savingProfile}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={savingProfile}
              >
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="card" style={{ padding: 24, marginBottom: 18 }}>
        <h3 style={{ marginTop: 0 }}>Change Password</h3>
        {passwordError && <div className="alert-banner error">{passwordError}</div>}
        {passwordSuccess && <div className="alert-banner success">{passwordSuccess}</div>}

        <form onSubmit={handleChangePassword} className="form-grid">
          <div className="form-group">
            <PasswordStrengthField
              id="current-password"
              name="currentPassword"
              label="Current Password *"
              value={passwordForm.currentPassword}
              onChange={(e) =>
                setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))
              }
              placeholder="Enter current password"
              showStrength={false}
            />
          </div>

          <div className="form-group">
            <PasswordStrengthField
              id="new-password"
              name="newPassword"
              label="New Password *"
              value={passwordForm.newPassword}
              onChange={(e) =>
                setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))
              }
              placeholder="Minimum 8 characters"
              showStrength={true}
            />
          </div>

          <div className="form-group full">
            <PasswordStrengthField
              id="confirm-password"
              name="confirmPassword"
              label="Confirm New Password *"
              value={passwordForm.confirmPassword}
              onChange={(e) =>
                setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
              }
              placeholder="Re-enter new password"
              showStrength={false}
            />
          </div>

          <div
            className="form-group full"
            style={{ flexDirection: 'row', justifyContent: 'flex-end' }}
          >
            <button
              type="submit"
              className="btn btn-primary"
              disabled={savingPassword}
            >
              {savingPassword ? 'Updating Password...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<AuthPage initialMode="login" />} />
          <Route path="/register" element={<AuthPage initialMode="register" />} />
          <Route path="/public" element={<PublicDashboardPage />} />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />

            <Route path="dashboard" element={<DashboardPage />} />

            <Route path="projects" element={<ProjectsListPage />} />

            <Route
              path="projects/new"
              element={
                <ProtectedRoute roles={['Admin', 'Project Manager']}>
                  <CreateProjectPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="projects/:id/edit"
              element={
                <ProtectedRoute roles={['Admin', 'Project Manager']}>
                  <EditProjectPage />
                </ProtectedRoute>
              }
            />

            <Route path="projects/:id" element={<ProjectDetailsPage />} />

            <Route path="projects/:id/activities" element={<ActivitiesPage />} />

            <Route path="activities" element={<ActivitiesPage />} />

            <Route
              path="progress-updates"
              element={
                <ProtectedRoute roles={['Admin', 'Project Manager', 'Site Engineer']}>
                  <ProgressUpdatesPage />
                </ProtectedRoute>
              }
            />

            <Route path="evidence" element={<EvidencePage />} />
            <Route path="delay-risk" element={<DelayRiskPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="alerts" element={<AlertsPage />} />

            {/* Settings route */}
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
