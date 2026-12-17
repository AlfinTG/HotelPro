import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Menu, X, LogOut, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { initials } from '../utils/format';

export default function SiteLayout() {
  const { user, isAuthenticated, isStaff, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const close = () => setOpen(false);
  const handleLogout = () => {
    logout();
    close();
    navigate('/');
  };

  return (
    <>
      <div className="demo-strip">
        <strong>Course demo.</strong> Hotel names &amp; areas are from public sources. Rooms, prices, photos, ratings and availability are sample
        data. No hotel is partnered with or endorses this project.
      </div>
      <header className="site-header">
        <div className="container site-header-inner">
          <Link to="/" className="brand" onClick={close}>
            <span className="brand-mark">H</span>
            <span>
              HotelPro
              <small>Indore stays</small>
            </span>
          </Link>

          <nav className={`nav-links ${open ? 'open' : ''}`} aria-label="Main navigation">
            <NavLink to="/hotels" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={close}>
              Hotels
            </NavLink>
            <Link to="/#offers" className="nav-link" onClick={close}>
              Offers
            </Link>
            {isStaff && (
              <NavLink to="/staff" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={close}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <LayoutDashboard size={15} /> Hotel desk
                </span>
              </NavLink>
            )}
            {isAuthenticated && !isStaff && (
              <NavLink to="/account/bookings" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={close}>
                My bookings
              </NavLink>
            )}
            {isAuthenticated && isStaff && (
              <NavLink to="/account/bookings" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={close}>
                My stays
              </NavLink>
            )}
            {isAuthenticated ? (
              <>
                <Link to="/account/profile" className="nav-link nav-user" onClick={close}>
                  <span className="avatar">{initials(user.name)}</span>
                  {user.name.split(' ')[0]}
                </Link>
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
                  <LogOut size={15} /> Sign out
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={close}>
                  Sign in
                </NavLink>
                <Link to="/register" className="btn btn-primary btn-sm" onClick={close}>
                  Create account
                </Link>
              </>
            )}
          </nav>

          <button type="button" className="nav-toggle" aria-label="Toggle menu" onClick={() => setOpen((v) => !v)}>
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      <main style={{ minHeight: '70vh' }}>
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div>
              <div className="brand" style={{ color: '#fff', marginBottom: 10 }}>
                <span className="brand-mark" style={{ background: 'rgba(255,255,255,0.12)' }}>H</span>
                <span>
                  HotelPro
                  <small style={{ color: '#9ea79f' }}>Indore stays</small>
                </span>
              </div>
              <p style={{ maxWidth: 380 }}>
                A course demo project: a guide to Indore hotels on one side, and a hotel front-desk console on the other. Built with React,
                Express and MongoDB.
              </p>
            </div>
            <div>
              <h4>Explore</h4>
              <div className="stack-sm">
                <Link to="/hotels">All hotels in Indore</Link>
                <Link to="/#offers">Current offers</Link>
                {isAuthenticated ? (
                  <>
                    <Link to="/account/profile">Signed in as {user.name}</Link>
                    <Link to="/account/bookings">{isStaff ? 'My stays' : 'My bookings'}</Link>
                    <button type="button" className="footer-link" onClick={handleLogout}>
                      Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <Link to="/account/bookings">My bookings</Link>
                    <Link to="/login">Sign in</Link>
                  </>
                )}
              </div>
            </div>
            <div>
              <h4>Honest notes</h4>
              <div className="stack-sm">
                <span>Hotel names and areas come from public sources.</span>
                <span>Rooms, rates, photos, ratings and availability are sample data.</span>
                <span>Payments are simulated. No card numbers are collected or stored.</span>
                <span>No hotel is partnered with or endorses this project.</span>
              </div>
            </div>
          </div>
          <div className="footer-bottom">
            HotelPro · Indore, Madhya Pradesh · Demo project {new Date().getFullYear()}
          </div>
        </div>
      </footer>
    </>
  );
}
