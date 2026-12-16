import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errorMessage, fieldErrors } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import AccountNav from '../components/AccountNav';
import { ErrorNote, Spinner } from '../components/ui';
import { initials } from '../utils/format';

export default function Profile() {
  const { user, setAndStoreUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({ name: user.name || '', phone: user.phone || '' });
  const [profileErrors, setProfileErrors] = useState({});
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [pwError, setPwError] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const saveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileError('');
    setProfileErrors({});
    try {
      const res = await api.put('/api/auth/me', { name: profile.name, phone: profile.phone });
      setAndStoreUser(res.data.user);
      toast.success('Profile updated.');
    } catch (err) {
      setProfileError(errorMessage(err, 'Could not update your profile.'));
      setProfileErrors(fieldErrors(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    setPwErrors({});
    if (pw.newPassword.length < 8) {
      setPwErrors({ newPassword: 'Use at least 8 characters.' });
      return;
    }
    if (pw.newPassword !== pw.confirm) {
      setPwErrors({ confirm: 'New passwords do not match.' });
      return;
    }
    setSavingPw(true);
    try {
      await api.put('/api/auth/me/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      toast.success('Password changed. Please sign in again.');
      logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setPwError(errorMessage(err, 'Could not change your password.'));
      setPwErrors(fieldErrors(err));
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="page">
      <div className="container">
        <div className="account-layout">
          <AccountNav />
          <div className="stack-lg">
            <div>
              <div className="eyebrow">Account</div>
              <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.2rem)', marginBottom: 4 }}>Profile &amp; password</h1>
              <p className="muted" style={{ margin: 0 }}>
                {user.role === 'guest'
                  ? 'Your guest details are used to pre-fill bookings.'
                  : 'Your account details for the hotel desk.'}
              </p>
            </div>

            <section className="card card-pad">
              <div className="row" style={{ gap: 14, alignItems: 'center' }}>
                <span className="avatar" style={{ width: 52, height: 52, fontSize: '1.1rem' }}>{initials(user.name)}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ display: 'block', fontSize: '1.05rem' }}>{user.name}</strong>
                  <span className="tiny muted" style={{ display: 'block', wordBreak: 'break-word' }}>{user.email}</span>
                  <div className="chip-row" style={{ marginTop: 6 }}>
                    <span className="badge badge-accent">
                      {user.role === 'guest' ? 'Guest account' : user.role === 'admin' ? 'Hotel admin' : 'Hotel staff'}
                    </span>
                    {user.hotel && user.hotel.name && (
                      <span className="chip">{user.hotel.name}</span>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <section className="card card-pad stack">
              <h3 style={{ margin: 0 }}>Your details</h3>
              <form className="stack" onSubmit={saveProfile}>
                <div className="field">
                  <label htmlFor="pr-email">Email</label>
                  <input id="pr-email" value={user.email} disabled />
                  <span className="hint">Email is your sign-in ID and cannot be changed in this demo.</span>
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="pr-name">Full name</label>
                    <input id="pr-name" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} maxLength={100} />
                    {profileErrors.name && <span className="error">{profileErrors.name}</span>}
                  </div>
                  <div className="field">
                    <label htmlFor="pr-phone">Phone</label>
                    <input id="pr-phone" type="tel" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
                    {profileErrors.phone && <span className="error">{profileErrors.phone}</span>}
                  </div>
                </div>

                {profileError && <ErrorNote message={profileError} />}
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                    {savingProfile ? <Spinner light /> : null} Save changes
                  </button>
                </div>
              </form>
            </section>

            <section className="card card-pad stack">
              <h3>Change password</h3>
              <form className="stack" onSubmit={savePassword} noValidate>
                <div className="field">
                  <label htmlFor="pw-current">Current password</label>
                  <input id="pw-current" type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} autoComplete="current-password" />
                  {pwErrors.currentPassword && <span className="error">{pwErrors.currentPassword}</span>}
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="pw-new">New password</label>
                    <input id="pw-new" type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} autoComplete="new-password" />
                    {pwErrors.newPassword ? <span className="error">{pwErrors.newPassword}</span> : <span className="hint">At least 8 characters.</span>}
                  </div>
                  <div className="field">
                    <label htmlFor="pw-confirm">Confirm new password</label>
                    <input id="pw-confirm" type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" />
                    {pwErrors.confirm && <span className="error">{pwErrors.confirm}</span>}
                  </div>
                </div>
                <div className="tiny muted">After a password change you are signed out and asked to sign in again.</div>
                {pwError && <ErrorNote message={pwError} />}
                <div>
                  <button type="submit" className="btn btn-outline" disabled={savingPw}>
                    {savingPw ? <Spinner /> : null} Change password
                  </button>
                </div>
              </form>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
