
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

export default function Layout() {
  const { user, logout, hasRole } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);

  const today = new Date();
  const localDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');

  const [selectedDate, setSelectedDate] = useState(localDate);

  const dateInputRef = useRef(null);
  const profileMenuRef = useRef(null);

  // Update top search when URL changes
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setSearchTerm(params.get('search') || '');
  }, [location.search]);

  // Close profile dropdown when clicking outside
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target)
      ) {
        setProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, []);

  // Logout
  const handleLogout = () => {
    setProfileOpen(false);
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
            <NavLink
              to="/alerts"
              className="topbar-icon-btn"
              title="Notifications"
              aria-label="Notifications"
            >
              <Bell size={19} />
            </NavLink>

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
    </div>
  );
}
