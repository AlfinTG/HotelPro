import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import api, { errorMessage } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Spinner } from '../components/ui';

const DEMO_ACCOUNTS = [
  { label: 'Demo guest', email: 'guest@hotelpro.demo', password: 'Guest@1234', hint: 'Riya Sharma · book and manage stays' },
  { label: 'Demo staff', email: 'staff@hotelpro.demo', password: 'Staff@1234', hint: 'Neha Kulkarni · front desk at Sayaji Indore' },
  { label: 'Demo manager', email: 'manager@hotelpro.demo', password: 'Manager@1234', hint: 'Aarav Mehta · admin, can manage staff' },
];

function safeNext(next) {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '';
  return next;
}

export default function Login() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { login, isAuthenticated, isStaff } = useAuth();
  const toast = useToast();
  const next = safeNext(params.get('next'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(next || (isStaff ? '/staff' : '/account/bookings'), { replace: true });
    }
  }, [isAuthenticated, isStaff, next, navigate]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/api/auth/login', { email, password });
      login(res.data.token, res.data.user);
      toast.success(`Welcome back, ${res.data.user.name.split(' ')[0]}.`);
      const staffUser = ['staff', 'admin'].includes(res.data.user.role);
      navigate(next || (staffUser ? '/staff' : '/account/bookings'), { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Could not sign in.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <div className="container auth-layout">
        <div className="card card-pad stack" style={{ maxWidth: 460, width: '100%', margin: '0 auto' }}>
          <div>
            <div className="eyebrow">Welcome back</div>
            <h1 style={{ fontSize: '1.9rem', marginBottom: 4 }}>Sign in to HotelPro</h1>
            <p className="muted" style={{ margin: 0, fontSize: '0.92rem' }}>Manage your stays, or open the hotel desk if you are staff.</p>
          </div>

          <form className="stack" onSubmit={submit}>
            <div className="field">
              <label htmlFor="login-email">Email</label>
              <input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoFocus />
            </div>
            <div className="field">
              <label htmlFor="login-password">Password</label>
              <input id="login-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
            </div>
            {error && <div className="notice notice-error" role="alert">{error}</div>}
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
              {busy ? <Spinner light /> : <LogIn size={17} />} Sign in
            </button>
          </form>

          <p className="tiny muted" style={{ margin: 0, textAlign: 'center' }}>
            New to HotelPro? <Link to={next ? `/register?next=${encodeURIComponent(next)}` : '/register'} style={{ textDecoration: 'underline' }}>Create a guest account</Link>
          </p>
        </div>

        <div className="soft-panel stack-sm" style={{ maxWidth: 460, width: '100%', margin: '0 auto' }}>
          <strong style={{ fontSize: '0.92rem' }}>Demo accounts</strong>
          <p className="tiny muted" style={{ margin: 0 }}>
            These accounts exist only in this course demo with sample data. Click one to fill the form.
          </p>
          <div className="stack-sm">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                className="demo-account"
                onClick={() => {
                  setEmail(a.email);
                  setPassword(a.password);
                  setError('');
                }}
              >
                <span>
                  <strong>{a.label}</strong>
                  <span className="tiny muted" style={{ display: 'block' }}>{a.hint}</span>
                </span>
                <span className="mono tiny">{a.email}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
