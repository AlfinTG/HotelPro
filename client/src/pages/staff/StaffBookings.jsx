import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import api, { errorMessage } from '../../utils/api';
import StaffBookingModal from '../../components/StaffBookingModal';
import { EmptyState, ErrorNote, StatusBadge } from '../../components/ui';
import { BOOKING_STATUS_LABELS, formatDate, formatINR, paymentStatusLabel } from '../../utils/format';

const STATUS_OPTIONS = ['', 'pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled'];

export default function StaffBookings() {
  const [filters, setFilters] = useState({ status: '', from: '', to: '', q: '' });
  const [applied, setApplied] = useState({ status: '', from: '', to: '', q: '' });
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = {};
    Object.entries(applied).forEach(([k, v]) => {
      if (v) params[k] = v;
    });
    try {
      const res = await api.get('/api/staff/bookings', { params });
      setBookings(res.data.bookings || []);
    } catch (err) {
      setError(errorMessage(err, 'Could not load bookings.'));
    } finally {
      setLoading(false);
    }
  }, [applied]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = (e) => {
    e.preventDefault();
    if (filters.from && filters.to && filters.from > filters.to) {
      setError('The “from” date must be before the “to” date.');
      return;
    }
    setApplied({ ...filters });
  };

  const clear = () => {
    const empty = { status: '', from: '', to: '', q: '' };
    setFilters(empty);
    setApplied(empty);
  };

  return (
    <>
      <div className="staff-topbar">
        <div>
          <div className="eyebrow">Reservations</div>
          <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.2rem)', marginBottom: 4 }}>Bookings</h1>
          <p className="muted" style={{ margin: 0 }}>Search bookings for this hotel, confirm pending holds, assign rooms, cancel with a reason, or check guests in and out.</p>
        </div>
      </div>

      <form className="panel" onSubmit={submit} style={{ marginBottom: 16 }}>
        <div className="search-panel-grid staff-filters">
          <div className="field span-2-sm">
            <label htmlFor="sb-q">Search</label>
            <input id="sb-q" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="Reference, guest name, email or phone" maxLength={80} />
          </div>
          <div className="field">
            <label htmlFor="sb-status">Status</label>
            <select id="sb-status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s ? BOOKING_STATUS_LABELS[s] : 'Any status'}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="sb-from">Check-in from</label>
            <input id="sb-from" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="sb-to">Check-in to</label>
            <input id="sb-to" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
          </div>
          <button type="submit" className="btn btn-primary" style={{ height: 42 }}><Search size={16} /> Apply</button>
          <button type="button" className="btn btn-ghost" style={{ height: 42 }} onClick={clear}>Clear</button>
        </div>
      </form>

      <ErrorNote message={error} />

      <section className="panel">
        <div className="panel-head">
          <h3>{loading ? 'Loading…' : `${bookings.length} booking${bookings.length === 1 ? '' : 's'}`}</h3>
          <span className="tiny muted">Showing up to 300 results, newest check-in first</span>
        </div>
        {loading ? (
          <div className="stack-sm">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 46 }} />)}
          </div>
        ) : bookings.length === 0 ? (
          <EmptyState title="No bookings match" text="Change the filters or clear the search to see all bookings." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Guest</th>
                  <th>Room</th>
                  <th>Stay</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td data-label="Reference">
                      <span className="mono">{b.reference}</span>
                      <div className="tiny muted">{b.source === 'walk_in' ? 'Walk-in' : 'Online'}</div>
                    </td>
                    <td data-label="Guest">
                      <strong>{b.guest.name}</strong>
                      <div className="tiny muted">{b.guest.phone}</div>
                    </td>
                    <td data-label="Room">
                      {b.roomType.name}
                      {b.room ? <div className="tiny muted">Room {b.room.roomNumber}</div> : <div className="tiny muted">Unassigned</div>}
                    </td>
                    <td data-label="Stay">
                      {formatDate(b.checkIn)} → {formatDate(b.checkOut)}
                      <div className="tiny muted">{b.nights} night{b.nights > 1 ? 's' : ''}</div>
                    </td>
                    <td data-label="Status"><StatusBadge status={b.status} /></td>
                    <td data-label="Payment">{paymentStatusLabel(b.payment.status)}</td>
                    <td data-label="Total" style={{ textAlign: 'right' }}>{formatINR(b.price.total)}</td>
                    <td data-label="Actions" style={{ textAlign: 'right' }}>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpenId(b.id)}>Manage</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {openId && (
        <StaffBookingModal bookingId={openId} onClose={() => setOpenId(null)} onUpdated={load} />
      )}
    </>
  );
}
