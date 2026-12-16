import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, CheckCircle2, Clock, FileText, MapPin, XCircle } from 'lucide-react';
import api, { errorMessage } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DemoNote, EmptyState, ErrorNote, PageLoader, PriceBreakdown, Spinner, StatusBadge } from '../components/ui';
import AccountNav from '../components/AccountNav';
import {
  BOOKING_STATUS_LABELS,
  formatDate,
  formatDateTime,
  formatINR,
  paymentMethodLabel,
  paymentStatusLabel,
} from '../utils/format';

export default function BookingDetail() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isNew = new URLSearchParams(location.search).get('new') === '1';
  const { user, isStaff } = useAuth();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [reason, setReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/api/bookings/${id}`);
      setData(res.data);
      setError('');
    } catch (err) {
      if (err.response && [403, 404].includes(err.response.status)) {
        if (err.response.status === 404) setNotFound(true);
        else setError(errorMessage(err));
      } else {
        setError(errorMessage(err, 'Could not load this booking.'));
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const cancelBooking = async () => {
    setCancelling(true);
    setCancelError('');
    try {
      const res = await api.post(`/api/bookings/${id}/cancel`, { reason });
      toast.success('Booking cancelled.');
      setData((d) => ({ ...d, booking: res.data.booking, canCancel: false }));
      setShowCancel(false);
      setReason('');
    } catch (err) {
      setCancelError(errorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  if (loading) return <PageLoader label="Loading booking…" />;

  if (notFound) {
    return (
      <div className="page container container-narrow">
        <EmptyState
          title="Booking not found"
          text="This booking does not exist or belongs to another guest."
          action={<Link to="/account/bookings" className="btn btn-outline">My bookings</Link>}
        />
      </div>
    );
  }

  const wrapper = (content) => {
    if (isStaff) return <div className="page"><div className="container container-narrow">{content}</div></div>;
    return (
      <div className="page">
        <div className="container">
          <div className="account-layout">
            <AccountNav />
            <div>{content}</div>
          </div>
        </div>
      </div>
    );
  };

  if (error || !data) {
    return wrapper(<ErrorNote message={error || 'Could not load this booking.'} />);
  }

  const { booking: b, canCancel } = data;
  const isOwner = b && user && (!isStaff || b.guest.email === user.email);
  const payAtDesk = b.status === 'pending' && b.payment.method === 'pay_at_hotel';

  return wrapper(
    <>
      <Link to={isStaff ? '/staff/bookings' : '/account/bookings'} className="btn btn-ghost btn-sm" style={{ marginBottom: 12 }}>
        <ArrowLeft size={15} /> {isStaff ? 'Back to bookings' : 'My bookings'}
      </Link>

      {isNew && (
        <div className={`notice ${b.status === 'confirmed' ? 'notice-success' : 'notice-warn'}`} style={{ marginBottom: 16, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          {b.status === 'confirmed' ? <CheckCircle2 size={20} /> : <Clock size={20} />}
          <div>
            <strong>
              {b.status === 'confirmed'
                ? 'Booking confirmed with demo payment.'
                : 'Booking held — pay at the hotel to confirm.'}
            </strong>
            <div style={{ fontSize: '0.84rem' }}>
              Your booking reference is <span className="mono">{b.reference}</span>. Keep it handy for the front desk.
            </div>
          </div>
        </div>
      )}

      <div className="card card-pad stack">
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="eyebrow">Booking reference</div>
            <div className="reference-box">{b.reference}</div>
            <div className="tiny muted" style={{ marginTop: 6 }}>Invoice {b.invoiceNumber}</div>
          </div>
          <div className="stack-sm" style={{ alignItems: 'flex-end' }}>
            <StatusBadge status={b.status} />
            <span className={`badge ${b.payment.status === 'demo_paid' ? 'badge-green' : b.payment.status === 'refunded_demo' ? 'badge-blue' : b.payment.status === 'pending' ? 'badge-amber' : 'badge-red'}`}>
              {paymentStatusLabel(b.payment.status)}
            </span>
          </div>
        </div>

        {b.status === 'cancelled' && (
          <div className="notice notice-warn">
            This booking was cancelled{b.cancel && b.cancel.at ? ` on ${formatDateTime(b.cancel.at)}` : ''}. {b.cancel && b.cancel.reason ? `Reason: ${b.cancel.reason}.` : ''}
            {b.payment.status === 'refunded_demo' ? ' The demo payment is marked as refunded.' : ''}
          </div>
        )}
        {payAtDesk && (
          <div className="notice notice-info">
            This booking is held as <strong>pending</strong>. The hotel desk will confirm it and record the demo payment at the front desk. The room is blocked for your dates.
          </div>
        )}

        <div className="form-grid">
          <div>
            <div className="eyebrow">Hotel</div>
            <strong>{b.hotel.name}</strong>
            <div className="tiny muted" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><MapPin size={12} /> {b.hotel.area}, Indore</div>
            <div className="tiny muted">{b.hotel.address}</div>
          </div>
          <div>
            <div className="eyebrow">Room</div>
            <strong>{b.roomType.name}{b.room ? ` · Room ${b.room.roomNumber}` : ''}</strong>
            <div className="tiny muted">
              {b.nights} night{b.nights > 1 ? 's' : ''} · {b.adults} adult{b.adults > 1 ? 's' : ''}
              {b.children ? `, ${b.children} child${b.children > 1 ? 'ren' : ''}` : ''}
            </div>
            <div className="tiny muted">{b.source === 'walk_in' ? 'Walk-in booking' : 'Online booking'}</div>
          </div>
          <div>
            <div className="eyebrow">Stay dates</div>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><CalendarDays size={15} /> {formatDate(b.checkIn)} → {formatDate(b.checkOut)}</strong>
            <div className="tiny muted">Booked on {formatDateTime(b.createdAt)}</div>
          </div>
          <div>
            <div className="eyebrow">Guest</div>
            <strong>{b.guest.name}</strong>
            <div className="tiny muted">{b.guest.email}</div>
            <div className="tiny muted">{b.guest.phone}</div>
          </div>
          <div>
            <div className="eyebrow">Payment · demo</div>
            <strong>{paymentMethodLabel(b.payment.method)}</strong>
            <div className="tiny muted">{paymentStatusLabel(b.payment.status)}</div>
            {b.payment.reference && <div className="tiny muted mono">{b.payment.reference}</div>}
          </div>
        </div>

        <div className="soft-panel">
          <div className="eyebrow" style={{ marginBottom: 8 }}>Price breakdown</div>
          <PriceBreakdown price={b.price} offer={b.offer} />
        </div>

        <div className="row-between">
          <Link to={`/account/bookings/${b.id}/invoice`} className="btn btn-outline">
            <FileText size={16} /> View invoice
          </Link>
          {isOwner && canCancel && (
            <button type="button" className="btn btn-danger" onClick={() => setShowCancel((v) => !v)}>
              <XCircle size={16} /> Cancel booking
            </button>
          )}
        </div>

        {isOwner && !canCancel && ['pending', 'confirmed'].includes(b.status) && (
          <div className="tiny muted">Online cancellation is closed on the check-in day. Please contact the hotel front desk.</div>
        )}

        {showCancel && (
          <div className="soft-panel stack-sm">
            <strong>Cancel this booking?</strong>
            <div className="tiny muted">
              The room is released for other guests. If you paid with the demo online payment, the payment status becomes “demo refunded”.
            </div>
            <div className="field">
              <label htmlFor="guest-cancel-reason">Reason (optional)</label>
              <input id="guest-cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="e.g. Travel plans changed" />
            </div>
            {cancelError && <ErrorNote message={cancelError} />}
            <div className="row">
              <button type="button" className="btn btn-danger" disabled={cancelling} onClick={cancelBooking}>
                {cancelling ? <Spinner light /> : null} Yes, cancel booking
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setShowCancel(false)}>Keep booking</button>
            </div>
          </div>
        )}
      </div>

      <div className="card card-pad stack" style={{ marginTop: 16 }}>
        <div className="eyebrow">Status history</div>
        <div className="timeline">
          {b.history.map((h, i) => (
            <div className="timeline-item" key={`${h.status}-${i}`}>
              <div>
                <strong style={{ fontSize: '0.9rem' }}>{BOOKING_STATUS_LABELS[h.status] || h.status}</strong>
                <div className="tiny muted">{formatDateTime(h.at)}</div>
                {h.note && <div className="tiny">{h.note}</div>}
              </div>
            </div>
          ))}
        </div>
      </div>

      <DemoNote style={{ marginTop: 16 }}>
        <strong>Demo booking.</strong> This is a course demo reservation. Payment is simulated, no real money was charged, and the hotel is not
        expecting you.
      </DemoNote>
    </>
  );
}
