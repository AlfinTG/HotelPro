import { NavLink } from 'react-router-dom';
import { CalendarDays, FolderOpen, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { initials } from '../utils/format';

export default function AccountNav() {
  const { user } = useAuth();
  return (
    <aside className="account-nav" aria-label="Account navigation">
      <div className="card card-pad" style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 12, alignItems: 'center', flexWrap: 'nowrap' }}>
          <span className="avatar" style={{ width: 44, height: 44, fontSize: '1rem', flex: 'none' }}>{initials(user.name)}</span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <strong style={{ display: 'block', fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.name}</strong>
            <span className="tiny muted" style={{ display: 'block', wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{user.email}</span>
          </div>
        </div>
        <div className="tiny muted" style={{ marginTop: 8 }}>
          {user.role === 'guest' ? 'Guest account' : user.role === 'admin' ? 'Hotel admin' : 'Hotel staff'}
          {user.hotel && user.hotel.name ? ` · ${user.hotel.name}` : ''}
        </div>
      </div>
      <NavLink to="/account/bookings" className={({ isActive }) => (isActive ? 'active' : '')}>
        <CalendarDays size={16} /> My bookings
      </NavLink>
      <NavLink to="/account/profile" className={({ isActive }) => (isActive ? 'active' : '')}>
        <UserRound size={16} /> Profile &amp; password
      </NavLink>
      <NavLink to="/hotels">
        <FolderOpen size={16} /> Browse hotels
      </NavLink>
    </aside>
  );
}
