import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import api, { errorMessage } from '../../utils/api';
import StaffBookingModal from '../../components/StaffBookingModal';
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../../components/ui';
import { formatDate, formatINR, paymentStatusLabel } from '../../utils/format';

function Stat({ label, value, sub, tone }) {
  return (
    <div className="stat-card" style={tone ? { borderTop: `3px solid ${tone}` } : undefined}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

function BookingRows({ bookings, emptyText, onOpen, actionLabel }) {
  if (!bookings.length) return <p className="tiny muted" style={{ margin: 0 }}>{emptyText}</p>;
  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            <th>Guest</th>
            <th>Reference</th>
            <th>Room</th>
            <th>Dates</th>
            <th>Payment</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {bookings.map((b) => (
            <tr key={b.id}>
              <td data-label="Guest">
                <strong>{b.guest.name}</strong>
                <div className="tiny muted">{b.guest.phone}</div>
              </td>
              <td data-label="Reference" className="mono">{b.reference}</td>
              <td data-label="Room">
                {b.roomType.name}
                {b.room ? ` · ${b.room.roomNumber}` : ''}
              </td>
              <td data-label="Dates">
                {formatDate(b.checkIn)} → {formatDate(b.checkOut)}
                <div className="tiny muted">{b.nights} night{b.nights > 1 ? 's' : ''} · {b.adults + b.children} guest{b.adults + b.children > 1 ? 's' : ''}</div>
              </td>
              <td data-label="Status">
                <StatusBadge status={b.status} />
                <div className="tiny muted" style={{ marginTop: 3 }}>{paymentStatusLabel(b.payment.status)} · {formatINR(b.price.total)}</div>
              </td>
              <td data-label="Actions" style={{ textAlign: 'right' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => onOpen(b.id)}>
                  {actionLabel}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function FrontDesk() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);
  const [tab, setTab] = useState('arrivals');

  const load = useCallback(async () => {
    try {
      const res = await api.get('/api/staff/dashboard/today');
      setData(res.data);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not load the front desk.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <PageLoader label="Loading front desk…" />;
  if (error && !data) return <ErrorNote message={error} />;

  const { hotel, today, arrivals, departures, inHouse, pending, summary } = data;

  const tabs = [
    { key: 'arrivals', label: `Arrivals (${arrivals.length})`, list: arrivals, empty: 'No arrivals waiting. Confirmed bookings for today or earlier will show up here.', action: 'Check in' },
    { key: 'departures', label: `Departures (${departures.length})`, list: departures, empty: 'No departures due today.', action: 'Check out' },
    { key: 'inhouse', label: `In-house (${inHouse.length})`, list: inHouse, empty: 'No guests are checked in right now.', action: 'View' },
    { key: 'pending', label: `Pending (${pending.length})`, list: pending, empty: 'No pending bookings to confirm.', action: 'Review' },
  ];
  const active = tabs.find((t) => t.key === tab) || tabs[0];

  return (
    <>
      <div className="staff-topbar">
        <div>
          <div className="eyebrow">Front desk · {formatDate(today)}</div>
          <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.2rem)', marginBottom: 4 }}>{hotel.name}</h1>
          <p className="muted" style={{ margin: 0 }}>{hotel.area}, Indore · sample hotel for this course demo</p>
        </div>
        <Link to="/staff/walk-in" className="btn btn-primary">
          <UserPlus size={16} /> New walk-in booking
        </Link>
      </div>

      <ErrorNote message={error} />

      <div className="stat-grid" style={{ marginBottom: 20 }}>
        <Stat label="Occupied now" value={`${summary.occupiedRooms} / ${summary.totalRooms}`} sub={`${summary.occupancyRate}% of rooms · ${summary.sellableRooms} sellable`} tone="var(--green)" />
        <Stat label="Arrivals to check in" value={arrivals.length} sub="Confirmed, due today or earlier" tone="var(--blue)" />
        <Stat label="Departures due" value={departures.length} sub="Checked in, checkout today or earlier" tone="var(--accent)" />
        <Stat label="Pending bookings" value={pending.length} sub="Held until confirmed at the desk" tone="var(--amber)" />
        <Stat label="Free clean rooms" value={summary.freeCleanRooms} sub="Clean, not in maintenance, no hold" tone="var(--gold)" />
      </div>

      <div className="row" style={{ gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        <span className="tiny muted" style={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em' }}>Status legend:</span>
        <span className="badge badge-green">Confirmed</span>
        <span className="badge badge-blue">Checked in</span>
        <span className="badge badge-amber">Pending</span>
        <span className="badge badge-red">Cancelled</span>
        <span className="badge">Checked out</span>
      </div>

      <section className="panel">
        <div className="tabs" role="tablist" style={{ marginBottom: 14 }}>
          {tabs.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'departures' && (
          <p className="tiny muted" style={{ marginTop: 0 }}>Guests whose check-out date is today or earlier. Check them out from the booking window.</p>
        )}
        {active.list.length === 0 ? (
          <EmptyState title="Nothing here right now" text={active.empty} />
        ) : (
          <BookingRows bookings={active.list} emptyText={active.empty} onOpen={setOpenId} actionLabel={active.action} />
        )}
      </section>

      {openId && (
        <StaffBookingModal
          bookingId={openId}
          onClose={() => setOpenId(null)}
          onUpdated={() => {
            load();
          }}
        />
      )}
    </>
  );
}
