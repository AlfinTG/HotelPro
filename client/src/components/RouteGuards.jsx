import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageLoader } from './ui';

export function ProtectedRoute() {
  const { ready, isAuthenticated } = useAuth();
  const location = useLocation();
  if (!ready) return <PageLoader />;
  if (!isAuthenticated) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <Outlet />;
}

export function StaffRoute() {
  const { ready, isAuthenticated, isStaff } = useAuth();
  const location = useLocation();
  if (!ready) return <PageLoader />;
  if (!isAuthenticated) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (!isStaff) return <Navigate to="/" replace />;
  return <Outlet />;
}

export function AdminOnly({ children }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) {
    return (
      <div className="notice notice-warn">
        Only the hotel admin can manage staff accounts. Sign in with the demo admin account to use this page.
      </div>
    );
  }
  return children;
}
