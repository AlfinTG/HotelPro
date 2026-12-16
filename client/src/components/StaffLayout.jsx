import { useEffect, useState } from 'react';
import { Menu, X as XIcon } from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  LayoutDashboard,
  BedDouble,
  UserPlus,
  Users,
  Building2,
  BarChart3,
  ShieldCheck,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { initials } from '../utils/format';

const NAV = [
  { to: '/staff', label: 'Front desk', icon: LayoutDashboard, end: true },
  { to: '/staff/board', label: 'Room board', icon: BedDouble },
  { to: '/staff/walk-in', label: 'New walk-in', icon: UserPlus },
  { to: '/staff/bookings', label: 'Bookings', icon: CalendarDays },
  { to: '/staff/guests', label: 'Guests', icon: Users },
  { to: '/staff/rooms', label: 'Rooms & rates', icon: Building2 },
  { to: '/staff/reports', label: 'Reports', icon: BarChart3 },
  { to: '/staff/users', label: 'Staff & users', icon: ShieldCheck, adminOnly: true },
];

export default function StaffLayout() {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [hotel, setHotel] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .get('/api/staff/dashboard/today')
      .then((res) => {
        if (alive) setHotel(res.data.hotel);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const items = NAV.filter((n) => !n.adminOnly || isAdmin);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="staff-shell">
      <aside className="staff-sidebar">
        <Link to="/staff" className="staff-brand">
          <span className="brand-mark">H</span> HotelPro
        </Link>
        <div className="staff-hotel">
          <span style={{ textTransform: 'uppercase', letterSpacing: '0.09em', fontSize: '0.66rem', opacity: 0.7 }}>Hotel desk</span>
          <strong>{hotel ? hotel.name : 'Loading hotel…'}</strong>
          {hotel && <span>{hotel.area}, Indore</span>}
        </div>
        <nav className="staff-nav" aria-label="Hotel desk navigation">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? 'active' : '')}
            >
              <item.icon size={17} /> {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="staff-sidebar-foot">
          <div className="row" style={{ gap: 8, padding: '0 6px 6px' }}>
            <span className="avatar" style={{ background: 'rgba(255,255,255,0.12)', color: '#fff' }}>{initials(user.name)}</span>
            <div style={{ lineHeight: 1.3 }}>
              <strong style={{ color: '#fff', display: 'block', fontSize: '0.84rem' }}>{user.name}</strong>
              <span style={{ fontSize: '0.74rem' }}>{user.role === 'admin' ? 'Hotel admin' : 'Hotel staff'}</span>
            </div>
          </div>
          <Link to="/">
            <ExternalLink size={15} /> View public site
          </Link>
          <button type="button" onClick={handleLogout}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </aside>

      <div className="staff-main">
        <div className="staff-mobile-topbar" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span className="brand-mark" style={{ background: 'var(--ink)', color: '#f4c27a' }}>H</span>
            <div style={{ minWidth: 0, lineHeight: 1.2 }}>
              <strong style={{ display: 'block', fontSize: '0.95rem', color: 'var(--ink)' }}>{hotel ? hotel.name : 'HotelPro'}</strong>
              <span className="tiny muted">Hotel desk · {user.role === 'admin' ? 'Admin' : 'Staff'}</span>
            </div>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu size={16} /> Menu
          </button>
        </div>
        <Outlet />
      </div>

      {menuOpen && (
        <div className="staff-mobile-menu open" onClick={() => setMenuOpen(false)}>
          <div className="staff-mobile-menu-panel" onClick={(e) => e.stopPropagation()}>
            <div className="menu-user">
              <div className="row" style={{ gap: 10 }}>
                <span className="avatar">{initials(user.name)}</span>
                <div style={{ lineHeight: 1.3 }}>
                  <strong style={{ display: 'block', fontSize: '0.9rem' }}>{user.name}</strong>
                  <span className="tiny muted">{user.role === 'admin' ? 'Hotel admin' : 'Hotel staff'} · {hotel ? hotel.area : ''}, Indore</span>
                </div>
              </div>
            </div>
            {items.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'active' : '')} onClick={() => setMenuOpen(false)}>
                <item.icon size={17} /> {item.label}
              </NavLink>
            ))}
            <Link to="/" onClick={() => setMenuOpen(false)}>
              <ExternalLink size={15} /> View public site
            </Link>
            <button type="button" onClick={() => { setMenuOpen(false); handleLogout(); }}>
              <LogOut size={15} /> Sign out
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMenuOpen(false)} style={{ marginTop: 6 }}>
              <XIcon size={15} /> Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
