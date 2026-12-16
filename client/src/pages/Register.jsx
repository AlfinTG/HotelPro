import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import api, { errorMessage, fieldErrors } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Spinner } from '../components/ui';

function safeNext(next) {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '';
  return next;
}

export default function Register() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { login, isAuthenticated, isStaff } = useAuth();
  const toast = useToast();
  const next = safeNext(params.get('next'));

  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(next || (isStaff ? '/staff' : '/account/bookings'), { replace: true });
    }
  }, [isAuthenticated, isStaff, next, navigate]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setErrors({});
    const local = {};
    if (!form.name.trim()) local.name = 'Enter your full name.';
    if (!form.email.trim()) local.email = 'Enter your email.';
    if (!form.phone.trim()) local.phone = 'Enter your phone number.';
    if (form.password.length < 8) local.password = 'Use at least 8 characters.';
    if (form.password !== form.confirm) local.confirm = 'Passwords do not match.';
    if (Object.keys(local).length > 0) {
      setErrors(local);
      return;
    }
    setBusy(true);
    try {
      const res = await api.post('/api/auth/register', {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
      });
      login(res.data.token, res.data.user);
      toast.success('Account created. Welcome to HotelPro.');
      navigate(next || '/account/bookings', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Could not create the account.'));
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <div className="container" style={{ maxWidth: 560 }}>
        <div className="card card-pad stack">
          <div>
            <div className="eyebrow">Guest account</div>
            <h1 style={{ fontSize: '1.9rem', marginBottom: 4 }}>Create your account</h1>
            <p className="muted" style={{ margin: 0, fontSize: '0.92rem' }}>
              Save your details for faster booking, see your stays and download demo invoices. This creates a guest account only.
            </p>
          </div>

          <form className="stack" onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="reg-name">Full name</label>
              <input id="reg-name" value={form.name} onChange={set('name')} autoComplete="name" maxLength={100} />
              {errors.name && <span className="error">{errors.name}</span>}
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="reg-email">Email</label>
                <input id="reg-email" type="email" value={form.email} onChange={set('email')} autoComplete="email" />
                {errors.email && <span className="error">{errors.email}</span>}
              </div>
              <div className="field">
                <label htmlFor="reg-phone">Phone</label>
                <input id="reg-phone" type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" />
                {errors.phone && <span className="error">{errors.phone}</span>}
              </div>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="reg-password">Password</label>
                <input id="reg-password" type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
                {errors.password ? <span className="error">{errors.password}</span> : <span className="hint">At least 8 characters.</span>}
              </div>
              <div className="field">
                <label htmlFor="reg-confirm">Confirm password</label>
                <input id="reg-confirm" type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
                {errors.confirm && <span className="error">{errors.confirm}</span>}
              </div>
            </div>
            {error && <div className="notice notice-error" role="alert">{error}</div>}
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
              {busy ? <Spinner light /> : <UserPlus size={17} />} Create guest account
            </button>
          </form>

          <p className="tiny muted" style={{ margin: 0, textAlign: 'center' }}>
            Already have an account? <Link to={next ? `/login?next=${encodeURIComponent(next)}` : '/login'} style={{ textDecoration: 'underline' }}>Sign in</Link>
          </p>
          <div className="demo-note" style={{ margin: 0 }}>
            Hotel staff and admin accounts are created by the hotel admin from the hotel desk. Public sign-up always creates a guest account.
          </div>
        </div>
      </div>
    </div>
  );
}
