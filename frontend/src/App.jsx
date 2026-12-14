
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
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

// Basic Settings page
function SettingsPage() {
  const { user } = useAuth();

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
        <h3 style={{ marginTop: 0 }}>Account Information</h3>

        <div style={{ marginBottom: 16 }}>
          <strong>Name</strong>
          <p>{user?.name || 'Not available'}</p>
        </div>

        <div style={{ marginBottom: 16 }}>
          <strong>Email</strong>
          <p>{user?.email || 'Not available'}</p>
        </div>

        <div>
          <strong>Role</strong>
          <p>{user?.role || 'Not available'}</p>
        </div>
      </div>

      <div className="card" style={{ padding: 24 }}>
        <h3 style={{ marginTop: 0 }}>Application Settings</h3>
        <p style={{ color: '#64748b' }}>
          Your account settings will be managed from this section.
        </p>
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
