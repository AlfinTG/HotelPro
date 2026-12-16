import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import api, { errorMessage } from '../../utils/api';
import { EmptyState, ErrorNote, Modal, PageLoader, Spinner, StatusBadge } from '../../components/ui';
import { formatDate, formatINR } from '../../utils/format';

export default function Guests() {
  const [q, setQ] = useState('');
  const [appliedQ, setAppliedQ] = useState('');
  const [guests, setGuests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/api/staff/guests', { params: appliedQ ? { q: appliedQ } : {} });
      setGuests(res.data.guests || []);
    } catch (err) {
      setError(errorMessage(err, 'Could not load guests.'));
    } finally {
      setLoading(false);
    }
  }, [appliedQ]);

  useEffect(() => {
    load();
  }, [load]);

  const openGuest = async (email) => {
    setDetail({ email });
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await api.get('/api/staff/guests/detail', { params: { email } });
      setDetail(res.data);
    } catch (err) {
      setDetailError(errorMessage(err, 'Could not load this guest.'));
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <>
      <div className="staff-topbar">
        <div>
          <div className="eyebrow">Guest records</div>
          <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.2rem)', marginBottom: 4 }}>Guests</h1>
          <p className="muted" style={{ margin: 0 }}>Everyone who has booked this hotel, grouped by email. Includes walk-in guests and online accounts.</p>
        </div>
      </div>

      <form
        className="panel row"
        style={{ marginBottom: 16, alignItems: 'flex-end' }}
        onSubmit={(e) => {
          e.preventDefault();
          setAppliedQ(q.trim());
        }}
      >
        <div className="field grow" style={{ minWidth: 220 }}>
          <label htmlFor="guest-q">Search guests</label>
          <input id="guest-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or phone" maxLength={80} />
        </div>
        <button type="submit" className="btn btn-primary" style={{ height: 42 }}><Search size={16} /> Search</button>
        {appliedQ && (
          <button type="button" className="btn btn-ghost" style={{ height: 42 }} onClick={() => { setQ(''); setAppliedQ(''); }}>Clear</button>
        )}
      </form>

      <ErrorNote message={error} />

      <section className="panel">
        <div className="panel-head">
          <h3>{loading ? 'Loading…' : `${guests.length} guest${guests.length === 1 ? '' : 's'}`}</h3>
          <span className="tiny muted">Total spend counts confirmed, checked-in and checked-out bookings (incl. GST)</span>
        </div>
        {loading ? (
          <PageLoader label="Loading guests…" />
        ) : guests.length === 0 ? (
          <EmptyState title="No guests found" text={appliedQ ? 'Nobody matches that search. Try a different name, email or phone.' : 'Guests appear here after their first booking.'} />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Guest</th>
                  <th>Contact</th>
                  <th style={{ textAlign: 'right' }}>Bookings</th>
                  <th style={{ textAlign: 'right' }}>Stays</th>
                  <th style={{ textAlign: 'right' }}>Active</th>
                  <th style={{ textAlign: 'right' }}>Total spend</th>
                  <th>Last check-in</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {guests.map((g) => (
                  <tr key={g.email}>
                    <td data-label="Guest">
                      <strong>{g.name}</strong>
                      <div>{g.hasAccount ? <span className="badge badge-blue">Account</span> : <span className="badge">Walk-in / guest</span>}</div>
                    </td>
                    <td data-label="Contact">
                      {g.email}
                      <div className="tiny muted">{g.phone}</div>
                    </td>
                    <td data-label="Bookings" style={{ textAlign: 'right' }}>{g.bookings}</td>
                    <td data-label="Stays" style={{ textAlign: 'right' }}>{g.stays}</td>
                    <td data-label="Active" style={{ textAlign: 'right' }}>{g.active}</td>
                    <td data-label="Spend" style={{ textAlign: 'right' }}>{formatINR(g.totalSpend)}</td>
                    <td data-label="Last check-in">{formatDate(g.lastCheckIn)}</td>
                    <td data-label="Actions" style={{ textAlign: 'right' }}>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => openGuest(g.email)}>View</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detail && (
        <Modal title={detail.guest ? detail.guest.name : 'Guest'} onClose={() => setDetail(null)} wide footer={<button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>Close</button>}>
          {detailLoading ? (
            <div className="page-loader"><Spinner /></div>
          ) : detailError ? (
            <ErrorNote message={detailError} />
          ) : detail.guest ? (
            <>
              <div className="row" style={{ gap: 8 }}>
                {detail.guest.hasAccount ? <span className="badge badge-blue">Has a guest account</span> : <span className="badge">No account · booked as guest or walk-in</span>}
                {detail.guest.memberSince && <span className="tiny muted">Member since {formatDate(detail.guest.memberSince)}</span>}
              </div>
              <div className="soft-panel">
                <strong>{detail.guest.name}</strong>
                <div className="tiny muted">{detail.guest.email} · {detail.guest.phone}</div>
              </div>
              <div className="eyebrow">Bookings at this hotel ({detail.bookings.length})</div>
              <div className="table-wrap" style={{ margin: 0, padding: 0 }}>
                <table className="data">
                  <thead>
                    <tr>
                      <th>Reference</th>
                      <th>Stay</th>
                      <th>Room</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="mono">{b.reference}</td>
                        <td>{formatDate(b.checkIn)} → {formatDate(b.checkOut)}<div className="tiny muted">{b.nights} night{b.nights > 1 ? 's' : ''}</div></td>
                        <td>{b.roomType.name}{b.room ? ` · ${b.room.roomNumber}` : ''}</td>
                        <td><StatusBadge status={b.status} /></td>
                        <td style={{ textAlign: 'right' }}>{formatINR(b.price.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </Modal>
      )}
    </>
  );
}
