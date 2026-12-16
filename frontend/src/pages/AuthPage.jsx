
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Building2,
  BarChart3,
  BellRing,
  Mail,
  LockKeyhole,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../api/client';
import PasswordStrengthField from '../components/PasswordStrengthField';
import { evaluatePasswordStrength } from '../utils/passwordStrength';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@infratrack.io', pass: 'Admin@123' },
  { label: 'Project Manager', email: 'pm@infratrack.io', pass: 'Manager@123' },
  { label: 'Site Engineer', email: 'engineer@infratrack.io', pass: 'Engineer@123' },
  { label: 'Public Viewer', email: 'public@infratrack.io', pass: 'Public@123' },
];

export default function AuthPage({ initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'Site Engineer',
    phone: '',
    department: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (mode !== 'login') {
      const strength = evaluatePasswordStrength(form.password);
      if (!strength.isStrong) {
        setError(
          `Password is too weak. Please include ${strength.missing.join(', ')}.`
        );
        return;
      }
    }

    setSubmitting(true);

    try {
      if (mode === 'login') {
        const user = await login(form.email, form.password);
        navigate(user.role === 'Public Viewer' ? '/public' : '/dashboard');
      } else {
        const user = await register(form);
        navigate(user.role === 'Public Viewer' ? '/public' : '/dashboard');
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Authentication failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (acc) => {
    setMode('login');
    setForm((prev) => ({
      ...prev,
      email: acc.email,
      password: acc.pass,
    }));
    setError('');
  };

  const isLogin = mode === 'login';

  return (
    <div className="auth-page">
      <section className="auth-hero">
        <div className="auth-brand">
          <div className="auth-brand-icon">
            <Building2 size={23} />
          </div>
          <div>
            <div className="auth-brand-name">InfraTrack</div>
            <div className="auth-brand-subtitle">Project Tracker</div>
          </div>
        </div>

        <div className="auth-hero-content">
          <div className="auth-eyebrow">
            <ShieldCheck size={17} />
            Infrastructure Project Tracking System
          </div>

          <h1>
            Centralized Progress Tracking &amp; Predictive Delay Intelligence
          </h1>

          <p className="auth-hero-description">
            Monitor highway corridors, metro viaducts, and municipal utilities
            in real time with ML delay risk scoring, AI-generated summaries,
            and automated in-app project alerts.
          </p>

          <div className="auth-feature-grid">
            <div className="auth-feature-card">
              <BarChart3 size={21} />
              <strong>Planned vs Actual</strong>
              <span>Live schedule deviation tracking</span>
            </div>

            <div className="auth-feature-card">
              <BellRing size={21} />
              <strong>Project Alerting</strong>
              <span>Automated delay &amp; milestone alerts</span>
            </div>
          </div>
        </div>

        <div className="auth-footer">
          © 2026 InfraTrack Infrastructure Systems
          <span className="auth-footer-dot">•</span>
          <Link to="/public">View Public Transparency Portal</Link>
        </div>
      </section>

      <section className="auth-card-wrap">
        <div className="auth-card">
          <div className="auth-card-heading">
            <h2>{isLogin ? 'Welcome back' : 'Create your account'}</h2>
            <p>
              {isLogin
                ? 'Sign in to access your infrastructure project workspace.'
                : 'Register to access the InfraTrack project workspace.'}
            </p>
          </div>

          {error && <div className="alert-banner error">{error}</div>}

          <form onSubmit={handleSubmit} className="auth-form">
            {!isLogin && (
              <div className="auth-field">
                <label htmlFor="auth-name">Full Name</label>
                <input
                  id="auth-name"
                  className="auth-input"
                  name="name"
                  required
                  placeholder="e.g., Ananya Rao"
                  value={form.name}
                  onChange={handleChange}
                />
              </div>
            )}

            <div className="auth-field">
              <label htmlFor="auth-email">Work Email</label>
              <div className="auth-input-wrap">
                <Mail size={18} />
                <input
                  id="auth-email"
                  className="auth-input"
                  type="email"
                  name="email"
                  required
                  placeholder="name@infratrack.io"
                  value={form.email}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="auth-field">
              <PasswordStrengthField
                id="auth-password"
                name="password"
                label="Password"
                value={form.password}
                onChange={handleChange}
                placeholder={isLogin ? 'Enter your password' : 'Minimum 8 characters'}
                showStrength={!isLogin}
                withIcon={true}
                inputClassName="auth-input"
              />
            </div>

            {!isLogin && (
              <>
                <div className="auth-field">
                  <label htmlFor="auth-role">Role</label>
                  <select
                    id="auth-role"
                    className="auth-input"
                    name="role"
                    value={form.role}
                    onChange={handleChange}
                  >
                    <option value="Project Manager">Project Manager</option>
                    <option value="Site Engineer">Site Engineer</option>
                    <option value="Public Viewer">Public Viewer</option>
                  </select>
                </div>

                <div className="auth-register-grid">
                  <div className="auth-field">
                    <label htmlFor="auth-phone">Phone</label>
                    <input
                      id="auth-phone"
                      className="auth-input"
                      name="phone"
                      placeholder="+9198..."
                      value={form.phone}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="auth-field">
                    <label htmlFor="auth-department">Department</label>
                    <input
                      id="auth-department"
                      className="auth-input"
                      name="department"
                      placeholder="Civil Works"
                      value={form.department}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              className="auth-submit-btn"
              disabled={submitting}
            >
              <ArrowRight size={17} />
              {submitting
                ? 'Processing...'
                : isLogin
                  ? 'Sign In to Dashboard'
                  : 'Create Account'}
            </button>
          </form>

          <div className="auth-switch">
            {isLogin ? (
              <>
                New to InfraTrack?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                >
                  Sign in
                </button>
              </>
            )}
          </div>

          <div className="auth-demo-section">
            <span className="auth-demo-title">Quick demo account fill</span>
            <div className="demo-accounts-grid">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="auth-demo-btn"
                  onClick={() => fillDemo(acc)}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="auth-public-link">
            <Link to="/public">Open Public Transparency Portal →</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
