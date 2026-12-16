import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import api from '../utils/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem('hotelpro_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [ready, setReady] = useState(false);

  const logout = useCallback(() => {
    localStorage.removeItem('hotelpro_token');
    localStorage.removeItem('hotelpro_user');
    setUser(null);
  }, []);

  const login = useCallback((token, nextUser) => {
    localStorage.setItem('hotelpro_token', token);
    localStorage.setItem('hotelpro_user', JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const setAndStoreUser = useCallback((nextUser) => {
    localStorage.setItem('hotelpro_user', JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('hotelpro_token');
    if (!token) {
      setReady(true);
      return;
    }
    api
      .get('/api/auth/me')
      .then((res) => {
        setAndStoreUser(res.data.user);
      })
      .catch((err) => {
        if (err.response && [401, 403].includes(err.response.status)) logout();
      })
      .finally(() => setReady(true));
  }, [logout, setAndStoreUser]);

  const value = useMemo(
    () => ({
      user,
      ready,
      token: typeof window !== 'undefined' ? localStorage.getItem('hotelpro_token') : null,
      isAuthenticated: !!user,
      isStaff: !!user && ['staff', 'admin'].includes(user.role),
      isAdmin: !!user && user.role === 'admin',
      login,
      logout,
      setAndStoreUser,
    }),
    [user, ready, login, logout, setAndStoreUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
