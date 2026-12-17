import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, FileText, MapPin } from 'lucide-react';
import api, { errorMessage } from '../utils/api';
import AccountNav from '../components/AccountNav';
import { EmptyState, ErrorNote, PageLoader, StatusBadge } from '../components/ui';
import { formatDate, formatINR, paymentStatusLabel } from '../utils/format';

const TABS = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'current_past', label: 'Current & past' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'all', label: 'All' },
];

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('upcoming');

  useEffect(() => {
    let alive = true;
    api
      .get('/api/bookings/mine')
      .then((res) => {
        if (alive) setBookings(res.data.bookings || []);
      })
      .catch((err) => {
        if (alive) setError(errorMessage(err, 'Could not load your bookings.'));
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const counts = useMemo(() => {
    const c = { upcoming: 0, current_past: 0, cancelled: 0, all: bookings.length };
    bookings.forEach((b) => {
      if (b.status === 'pending' || b.status === 'confirmed') c.upcoming += 1;
      else if (b.status === 'cancelled') c.cancelled += 1;
      else c.current_past += 1;
    });
    return c;
  }, [bookings]);

  const filtered = bookings.filter((b) => {
    if (tab === 'all') return true;
    if (tab === 'cancelled') return b.status === 'cancelled';
    if (tab === 'upcoming') return b.status === 'pending' || b.status === 'confirmed';
    return b.status === 'checked_in' || b.status === 'checked_out';
  });

  return (
    <div className="page">
      <div className="container">
        <div className="account-layout">
          <AccountNav />
          <div>
            <div className="section-head" style={{ marginBottom: 14 }}>
              <div>
                <div className="eyebrow">Your stays</div>
                <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.2rem)', marginBottom: 4 }}>My bookings</h1>
                <p className="muted" style={{ margin: 0 }}>Every booking made with your account, with status, payment and invoice links.</p>
              </div>
              <Link to="/hotels" className="btn btn-primary">Book a stay</Link>
            </div>

            {loading ? (
              <PageLoader label="Loading your bookings…" />
            ) : error ? (
              <ErrorNote message={error} />
            ) : bookings.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No bookings yet"
                text="Find a hotel in Indore, pick your dates and your booking will show up here."
                action={<Link to="/hotels" className="btn btn-primary">Browse hotels</Link>}
              />
            ) : (
              <>
                <div className="tabs" role="tablist">
                  {TABS.map((t) => (
                    <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
                      {t.label} <span className="count">{counts[t.key]}</span>
                    </button>
                  ))}
                </div>

                {filtered.length === 0 ? (
                  <EmptyState icon={CalendarDays} title="Nothing here" text="No bookings in this tab yet." />
                ) : (
                  <div className="stack">
                    {filtered.map((b) => (
                      <article className="card card-pad booking-card" key={b.id}>
                        <div className="row-between" style={{ alignItems: 'flex-start' }}>
                          <div>
                            <div className="eyebrow" style={{ marginBottom: 2 }}>{b.reference}</div>
                            <h3 style={{ marginBottom: 4, fontSize: '1.15rem' }}>{b.hotel.name}</h3>
                            <div className="tiny muted" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <MapPin size={12} /> {b.hotel.area}, Indore · {b.roomType.name}
                              {b.room ? ` · Room ${b.room.roomNumber}` : ''}
                            </div>
                          </div>
                          <div className="stack-sm" style={{ alignItems: 'flex-end' }}>
                            <StatusBadge status={b.status} />
                            <span className="tiny muted">{paymentStatusLabel(b.payment.status)}</span>
                          </div>
                        </div>

                        <div className="booking-card-meta">
                          <div>
                            <span className="tiny muted" style={{ display: 'block' }}>Check-in</span>
                            <strong style={{ fontSize: '0.9rem' }}>{formatDate(b.checkIn)}</strong>
                          </div>
                          <div>
                            <span className="tiny muted" style={{ display: 'block' }}>Check-out</span>
                            <strong style={{ fontSize: '0.9rem' }}>{formatDate(b.checkOut)}</strong>
                          </div>
                          <div>
                            <span className="tiny muted" style={{ display: 'block' }}>Nights / guests</span>
                            <strong style={{ fontSize: '0.9rem' }}>{b.nights} · {b.adults + b.children} guest{b.adults + b.children > 1 ? 's' : ''}</strong>
                          </div>
                          <div>
                            <span className="tiny muted" style={{ display: 'block' }}>Total (incl. GST)</span>
                            <strong style={{ fontSize: '0.9rem' }}>{formatINR(b.price.total)}</strong>
                          </div>
                        </div>

                        <div className="row booking-card-actions" style={{ justifyContent: 'flex-end' }}>
                          <Link to={`/account/bookings/${b.id}/invoice`} className="btn btn-ghost btn-sm">
                            <FileText size={15} /> Invoice
                          </Link>
                          <Link to={`/account/bookings/${b.id}`} className="btn btn-outline btn-sm">
                            View booking
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
