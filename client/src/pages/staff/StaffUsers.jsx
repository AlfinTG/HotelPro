import { useCallback, useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import api, { errorMessage, fieldErrors } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { EmptyState, ErrorNote, PageLoader, Spinner } from '../../components/ui';
import { formatDate } from '../../utils/format';

export default function StaffUsers() {
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', role: 'staff' });
  const [formError, setFormError] = useState('');
  const [errors, setErrors] = useState({});
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/api/staff/users');
      setUsers(res.data.users || []);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not load staff accounts.'));
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  const update = async (u, patch) => {
    setBusyId(u.id);
    setError('');
    try {
      const res = await api.put(`/api/staff/users/${u.id}`, patch);
      toast.success(res.data.message);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const create = async (e) => {
    e.preventDefault();
    setCreating(true);
    setFormError('');
    setErrors({});
    try {
      const res = await api.post('/api/staff/users', form);
      toast.success(res.data.message);
      setForm({ name: '', email: '', phone: '', password: '', role: 'staff' });
      await load();
    } catch (err) {
      setFormError(errorMessage(err, 'Could not create the staff account.'));
      setErrors(fieldErrors(err));
    } finally {
      setCreating(false);
    }
  };

  if (!isAdmin) {
    return (
      <>
        <div className="staff-topbar">
          <div>
            <div className="eyebrow">Administration</div>
            <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.2rem)', marginBottom: 4 }}>Staff &amp; users</h1>
          </div>
        </div>
        <div className="notice notice-warn">
          Only a hotel admin can view or manage staff accounts. Sign in with the demo manager account (<span className="mono">manager@hotelpro.demo</span>) to use this page.
        </div>
      </>
    );
  }

  return (
    <>
      <div className="staff-topbar">
        <div>
          <div className="eyebrow">Administration</div>
          <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.2rem)', marginBottom: 4 }}>Staff &amp; users</h1>
          <p className="muted" style={{ margin: 0 }}>Staff and admin accounts for this hotel. Public sign-ups are always guest accounts and are not listed here.</p>
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="detail-layout">
        <section className="panel">
          <div className="panel-head">
            <h3>Hotel team ({users.length})</h3>
            <span className="tiny muted">Staff can use the desk; admins can also manage this team</span>
          </div>
          {loading ? (
            <PageLoader label="Loading team…" />
          ) : users.length === 0 ? (
            <EmptyState title="No staff accounts" text="Add the first staff account with the form." />
          ) : (
            <>
              <div className="staff-users-table table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email / phone</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Added</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => {
                      const isSelf = u.id === user.id || u.email === user.email;
                      return (
                        <tr key={u.id}>
                          <td data-label="Name">
                            <strong>{u.name}</strong> {isSelf && <span className="badge badge-blue">You</span>}
                          </td>
                          <td data-label="Contact">
                            {u.email}
                            <div className="tiny muted">{u.phone}</div>
                          </td>
                          <td data-label="Role">
                            <select
                              className="input"
                              style={{ width: 'auto', padding: '6px 8px', fontSize: '0.82rem' }}
                              value={u.role}
                              disabled={isSelf || busyId === u.id}
                              onChange={(e) => update(u, { role: e.target.value })}
                              aria-label={`Role for ${u.name}`}
                            >
                              <option value="staff">Staff</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>
                          <td data-label="Status">{u.active ? <span className="badge badge-green">Active</span> : <span className="badge badge-red">Inactive</span>}</td>
                          <td data-label="Added">{formatDate(u.createdAt)}</td>
                          <td data-label="Actions" style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className={`btn btn-sm ${u.active ? 'btn-outline' : 'btn-primary'}`}
                              disabled={isSelf || busyId === u.id}
                              onClick={() => update(u, { active: !u.active })}
                            >
                              {busyId === u.id ? <Spinner /> : null} {u.active ? 'Deactivate' : 'Reactivate'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="staff-users-cards">
                {users.map((u) => {
                  const isSelf = u.id === user.id || u.email === user.email;
                  return (
                    <div className="card card-pad" key={u.id} style={{ padding: 16 }}>
                      <div className="row-between" style={{ marginBottom: 8 }}>
                        <div>
                          <strong style={{ fontSize: '1rem' }}>{u.name}</strong>{' '}
                          {isSelf && <span className="badge badge-blue">You</span>}
                          <div className="tiny muted">{u.email}</div>
                          <div className="tiny muted">{u.phone}</div>
                        </div>
                        {u.active ? <span className="badge badge-green">Active</span> : <span className="badge badge-red">Inactive</span>}
                      </div>
                      <div className="field" style={{ marginBottom: 8 }}>
                        <label htmlFor={`role-${u.id}`}>Role</label>
                        <select
                          id={`role-${u.id}`}
                          className="input"
                          value={u.role}
                          disabled={isSelf || busyId === u.id}
                          onChange={(e) => update(u, { role: e.target.value })}
                          aria-label={`Role for ${u.name}`}
                        >
                          <option value="staff">Staff — front desk and inventory</option>
                          <option value="admin">Admin — also manages staff</option>
                        </select>
                      </div>
                      <div className="tiny muted" style={{ marginBottom: 10 }}>Added {formatDate(u.createdAt)}</div>
                      <button
                        type="button"
                        className={`btn btn-block ${u.active ? 'btn-outline' : 'btn-primary'}`}
                        disabled={isSelf || busyId === u.id}
                        onClick={() => update(u, { active: !u.active })}
                      >
                        {busyId === u.id ? <Spinner /> : null} {u.active ? 'Deactivate account' : 'Reactivate account'}
                      </button>
                      {isSelf && <div className="tiny muted" style={{ marginTop: 6, textAlign: 'center' }}>You cannot change your own role or status.</div>}
                    </div>
                  );
                })}
              </div>
            </>
          )}
          <p className="tiny muted" style={{ margin: '12px 0 0' }}>
            You cannot demote or deactivate your own admin account, and the hotel always keeps at least one active admin. Deactivated staff cannot sign in.
          </p>
        </section>

        <aside className="panel stack">
          <div>
            <h3 style={{ marginBottom: 2 }}>Add staff account</h3>
            <p className="tiny muted" style={{ margin: 0 }}>The new account belongs to this hotel only.</p>
          </div>
          <form className="stack-sm" onSubmit={create} noValidate>
            <div className="field">
              <label htmlFor="su-name">Full name</label>
              <input id="su-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100} />
              {errors.name && <span className="error">{errors.name}</span>}
            </div>
            <div className="field">
              <label htmlFor="su-email">Email</label>
              <input id="su-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="off" />
              {errors.email && <span className="error">{errors.email}</span>}
            </div>
            <div className="field">
              <label htmlFor="su-phone">Phone</label>
              <input id="su-phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              {errors.phone && <span className="error">{errors.phone}</span>}
            </div>
            <div className="field">
              <label htmlFor="su-password">Temporary password</label>
              <input id="su-password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
              {errors.password ? <span className="error">{errors.password}</span> : <span className="hint">At least 8 characters. Share it with the staff member directly.</span>}
            </div>
            <div className="field">
              <label htmlFor="su-role">Role</label>
              <select id="su-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="staff">Staff — front desk, rooms and bookings</option>
                <option value="admin">Admin — staff management and reports</option>
              </select>
              <span className="hint">Admins can also create and deactivate staff accounts.</span>
            </div>
            <ErrorNote message={formError} />
            <button type="submit" className="btn btn-primary btn-block" disabled={creating}>
              {creating ? <Spinner light /> : <UserPlus size={16} />} Create account
            </button>
          </form>
        </aside>
      </div>
    </>
  );
}
