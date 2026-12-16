
import { useEffect, useRef, useState } from 'react';
import {
  NavLink,
  Outlet,
  useNavigate,
  useLocation,
  Link,
} from 'react-router-dom';

import {
  LayoutDashboard,
  Building2,
  FolderKanban,
  ListChecks,
  TrendingUp,
  Camera,
  AlertTriangle,
  FileText,
  Bell,
  Globe,
  LogOut,
  Menu,
  X,
  PlusCircle,
  Settings,
  Search,
  CalendarDays,
  User,
  ChevronDown,
} from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import apiClient from '../api/client';
import { formatDateTime } from '../utils/formatters';
import ConfirmDialog from './ConfirmDialog';

export default function Layout() {
  const { user, logout, hasRole } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const today = new Date();
  const localDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');

  const [selectedDate, setSelectedDate] = useState(localDate);

  const dateInputRef = useRef(null);
  const profileMenuRef = useRef(null);
  const notificationsMenuRef = useRef(null);

  const loadNotificationSummary = async () => {
    if (!user) return;
    try {
      const res = await apiClient.get('/alerts/summary');
      setUnreadCount(res.data.unreadCount || 0);
      setNotifications(res.data.notifications || []);
    } catch {
      // Keep UI responsive even if summary refresh fails momentarily
    }
  };

  useEffect(() => {
    loadNotificationSummary();
  }, [user?._id, location.pathname]);

  useEffect(() => {
    const handleAlertsUpdated = () => {
      loadNotificationSummary();
    };
    window.addEventListener('infratrack:alerts-updated', handleAlertsUpdated);
    return () => {
      window.removeEventListener('infratrack:alerts-updated', handleAlertsUpdated);
    };
  }, [user?._id]);

  // Update top search when URL changes
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setSearchTerm(params.get('search') || '');
  }, [location.search]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target)
      ) {
        setProfileOpen(false);
      }
      if (
        notificationsMenuRef.current &&
        !notificationsMenuRef.current.contains(event.target)
      ) {
        setNotificationsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, []);

  const handleMarkNotificationRead = async (id, e) => {
    e?.stopPropagation();
    try {
      await apiClient.patch(`/alerts/${id}/status`, { status: 'Acknowledged' });
      await loadNotificationSummary();
      window.dispatchEvent(new Event('infratrack:alerts-updated'));
    } catch {
      // ignore transient error
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await apiClient.patch('/alerts/mark-all-read');
      await loadNotificationSummary();
      window.dispatchEvent(new Event('infratrack:alerts-updated'));
    } catch {
      // ignore transient error
    }
  };

  // Logout confirmation trigger
  const handleLogout = () => {
    setProfileOpen(false);
    setLogoutConfirmOpen(true);
  };

  const confirmLogout = () => {
    setLogoutConfirmOpen(false);
    logout();
    navigate('/login');
  };

  // Top search
  const handleSearch = (e) => {
    e.preventDefault();

    const search = searchTerm.trim();

    navigate({
      pathname: '/projects',
      search: search ? `?search=${encodeURIComponent(search)}` : '',
    });
  };

  // Open calendar
  const handleOpenCalendar = () => {
    const input = dateInputRef.current;

    if (!input) return;

    if (typeof input.showPicker === 'function') {
      input.showPicker();
    } else {
      input.click();
    }
  };

  // Format selected date
  const formattedDate = new Date(
    `${selectedDate}T00:00:00`
  ).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const navItems = [
    {
      heading: 'Project Tracking',
      items: [
        { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
        { to: '/projects', label: 'Projects', icon: FolderKanban },
        ...(hasRole('Admin', 'Project Manager')
          ? [{ to: '/projects/new', label: 'Create Project', icon: PlusCircle }]
          : []),
        { to: '/activities', label: 'Activities & Milestones', icon: ListChecks },
        ...(hasRole('Admin', 'Project Manager', 'Site Engineer')
          ? [{ to: '/progress-updates', label: 'Progress Tracking', icon: TrendingUp }]
          : []),
        { to: '/evidence', label: 'Evidence & Verification', icon: Camera },
      ],
    },
    {
      heading: 'Analysis & Alerts',
      items: [
        { to: '/delay-risk', label: 'Delay Risk Analysis', icon: AlertTriangle },
        { to: '/reports', label: 'Reports & AI Insights', icon: FileText },
        { to: '/alerts', label: 'Alerts & Notifications', icon: Bell },
      ],
    },
    {
      heading: 'Public View',
      items: [
        { to: '/public', label: 'Public Transparency', icon: Globe },
      ],
    },
  ];

  const pageTitles = {
    '/dashboard': 'Dashboard Overview',
    '/projects': 'Projects',
    '/projects/new': 'Create Project',
    '/activities': 'Activities & Milestones',
    '/progress-updates': 'Progress Tracking',
    '/evidence': 'Evidence & Verification',
    '/delay-risk': 'Delay Risk Analysis',
    '/reports': 'Reports & AI Insights',
    '/alerts': 'Alerts & Notifications',
    '/settings': 'Settings',
    '/public': 'Public Transparency',
  };

  const pageTitle = pageTitles[location.pathname] || 'InfraTrack';

  const initials = user?.name
    ? user.name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()
    : 'U';

  return (
    <div className="app-shell">

      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>

        <div className="sidebar-brand">
          <div className="brand-icon">
            <Building2 size={23} />
          </div>

          <div>
            <div className="brand-title">InfraTrack</div>
            <div className="brand-sub">Project Tracker</div>
          </div>
        </div>

        <nav className="sidebar-nav">

          {navItems.map((section) => (
            <div className="sidebar-section" key={section.heading}>

              <div className="nav-section-label">
                {section.heading}
              </div>

              {section.items.map((item) => {
                const Icon = item.icon;

                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={
                      item.to === '/projects' ||
                      item.to === '/dashboard'
                    }
                    className={({ isActive }) =>
                      `nav-link ${isActive ? 'active' : ''}`
                    }
                    onClick={() => setSidebarOpen(false)}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}

            </div>
          ))}

        </nav>

        {/* SIDEBAR FOOTER */}
        <div className="sidebar-footer">

          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `nav-link sidebar-settings-link ${isActive ? 'active' : ''}`
            }
            onClick={() => setSidebarOpen(false)}
          >
            <Settings size={18} />
            <span>Settings</span>
          </NavLink>

          {user && (
            <div className="sidebar-user-card">

              <div className="user-avatar">{initials}</div>

              <div className="sidebar-user-details">
                <strong>{user.name}</strong>
                <span>{user.role}</span>
              </div>

              <button
                type="button"
                className="sidebar-logout"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={17} />
              </button>

            </div>
          )}

        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="main-area">

        {/* TOPBAR */}
        <header className="topbar dashboard-topbar">

          <div className="topbar-left">

            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen((value) => !value)}
              aria-label="Toggle Menu"
            >
              {sidebarOpen ? <X size={19} /> : <Menu size={19} />}
            </button>

            <span className="topbar-page-title">
              {pageTitle}
            </span>

          </div>

          <div className="topbar-right">

            {/* SEARCH */}
            <form
              className="topbar-search"
              onSubmit={handleSearch}
            >
              <Search size={17} />

              <input
                type="text"
                placeholder="Search projects..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </form>

            {/* DATE PICKER */}
            <div style={{ position: 'relative' }}>

              <button
                type="button"
                className="topbar-date"
                onClick={handleOpenCalendar}
                title="Open calendar"
              >
                <CalendarDays size={16} />
                {formattedDate}
              </button>

              <input
                ref={dateInputRef}
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedDate(e.target.value);
                  }
                }}
                aria-label="Select date"
                style={{
                  position: 'absolute',
                  width: '1px',
                  height: '1px',
                  opacity: 0,
                  pointerEvents: 'none',
                  bottom: 0,
                  left: 0,
                }}
              />

            </div>

            {/* NOTIFICATIONS */}
            <div ref={notificationsMenuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="topbar-icon-btn"
                title="Notifications"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => {
                  setProfileOpen(false);
                  setNotificationsOpen((v) => !v);
                }}
                style={{ position: 'relative' }}
              >
                <Bell size={19} />
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: -4,
                      right: -4,
                      minWidth: 18,
                      height: 18,
                      padding: '0 5px',
                      borderRadius: 999,
                      background: '#dc2626',
                      color: '#ffffff',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      lineHeight: 1,
                    }}
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 12px)',
                    right: 0,
                    width: 'min(360px, 90vw)',
                    background: '#ffffff',
                    border: '1px solid #dce5f5',
                    borderRadius: '12px',
                    boxShadow: '0 10px 28px rgba(30, 50, 90, 0.16)',
                    zIndex: 1000,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      padding: '12px 14px',
                      borderBottom: '1px solid #e5eaf3',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <strong style={{ fontSize: '0.92rem', color: '#0f172a' }}>
                      Notifications ({unreadCount} unread)
                    </strong>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllNotificationsRead}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: '#2563eb',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>

                  <div style={{ maxHeight: 340, overflowY: 'auto' }}>
                    {notifications.length === 0 ? (
                      <div
                        style={{
                          padding: 20,
                          textAlign: 'center',
                          fontSize: '0.84rem',
                          color: '#64748b',
                        }}
                      >
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.map((item) => {
                        const isUnread = item.status === 'Unread';
                        return (
                          <div
                            key={item._id}
                            onClick={() => {
                              setNotificationsOpen(false);
                              navigate('/alerts');
                            }}
                            style={{
                              padding: '10px 14px',
                              borderBottom: '1px solid #f1f5f9',
                              background: isUnread ? '#eff6ff' : '#ffffff',
                              cursor: 'pointer',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'flex-start',
                                gap: 8,
                              }}
                            >
                              <strong style={{ fontSize: '0.82rem', color: '#0f172a' }}>
                                {item.title}
                              </strong>
                              {isUnread && (
                                <span
                                  style={{
                                    width: 8,
                                    height: 8,
                                    borderRadius: '50%',
                                    background: '#2563eb',
                                    flexShrink: 0,
                                    marginTop: 5,
                                  }}
                                />
                              )}
                            </div>
                            <p
                              style={{
                                margin: '4px 0',
                                fontSize: '0.77rem',
                                color: '#475569',
                                lineHeight: 1.4,
                              }}
                            >
                              {item.message}
                            </p>
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                                fontSize: '0.72rem',
                                color: '#64748b',
                              }}
                            >
                              <span>
                                {item.project?.title || item.project?.projectCode || 'Project'} &bull;{' '}
                                {formatDateTime(item.createdAt)}
                              </span>
                              {isUnread && (
                                <button
                                  type="button"
                                  onClick={(e) => handleMarkNotificationRead(item._id, e)}
                                  style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#2563eb',
                                    fontSize: '0.72rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    padding: 0,
                                  }}
                                >
                                  Mark read
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <Link
                    to="/alerts"
                    onClick={() => setNotificationsOpen(false)}
                    style={{
                      display: 'block',
                      textAlign: 'center',
                      padding: '10px 14px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      color: '#2563eb',
                      background: '#f8fafc',
                      borderTop: '1px solid #e5eaf3',
                      textDecoration: 'none',
                    }}
                  >
                    View all alerts &amp; notifications →
                  </Link>
                </div>
              )}
            </div>

            {/* PROFILE DROPDOWN */}
            {user && (
              <div
                ref={profileMenuRef}
                style={{ position: 'relative' }}
              >

                <button
                  type="button"
                  className="topbar-user"
                  onClick={() => setProfileOpen((value) => !value)}
                  aria-expanded={profileOpen}
                  aria-label="Open profile menu"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    font: 'inherit',
                    textAlign: 'left',
                  }}
                >

                  <div className="user-avatar">{initials}</div>

                  <div className="topbar-user-details">
                    <strong>{user.name}</strong>
                    <span>{user.role}</span>
                  </div>

                  <ChevronDown size={15} />

                </button>

                {profileOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 12px)',
                      right: 0,
                      width: '230px',
                      background: '#ffffff',
                      border: '1px solid #dce5f5',
                      borderRadius: '12px',
                      padding: '12px',
                      boxShadow: '0 8px 25px rgba(30, 50, 90, 0.15)',
                      zIndex: 1000,
                    }}
                  >

                    <div
                      style={{
                        padding: '8px',
                        borderBottom: '1px solid #e5eaf3',
                        marginBottom: '8px',
                      }}
                    >
                      <strong style={{ display: 'block' }}>
                        {user.name}
                      </strong>

                      <span style={{ fontSize: '12px', color: '#64748b' }}>
                        {user.role}
                      </span>
                    </div>

                    <Link
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '10px',
                        textDecoration: 'none',
                        color: '#243b63',
                        borderRadius: '7px',
                      }}
                    >
                      <User size={17} />
                      My Account
                    </Link>

                    <Link
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '10px',
                        textDecoration: 'none',
                        color: '#243b63',
                        borderRadius: '7px',
                      }}
                    >
                      <Settings size={17} />
                      Settings
                    </Link>

                    <button
                      type="button"
                      onClick={handleLogout}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        width: '100%',
                        padding: '10px',
                        border: 'none',
                        background: 'transparent',
                        color: '#dc2626',
                        cursor: 'pointer',
                        textAlign: 'left',
                        borderRadius: '7px',
                        fontSize: '14px',
                      }}
                    >
                      <LogOut size={17} />
                      Logout
                    </button>

                  </div>
                )}

              </div>
            )}

          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="page-content">
          <Outlet />
        </main>

      </div>

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Confirm Logout"
        message="Are you sure you want to log out?"
        cancelLabel="Cancel"
        confirmLabel="Yes, Logout"
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={confirmLogout}
      />
    </div>
  );
}
