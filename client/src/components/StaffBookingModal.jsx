import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { Modal, Spinner, StatusBadge, PriceBreakdown, DemoNote } from './ui';
import {
  formatDate,
  formatDateTime,
  formatINR,
  paymentMethodLabel,
  paymentStatusLabel,
  BOOKING_STATUS_LABELS,
} from '../utils/format';

export default function StaffBookingModal({ bookingId, onClose, onUpdated }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [roomId, setRoomId] = useState('');
  const [showCancel, setShowCancel] = useState(false);
  const [reason, setReason] = useState('');
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/api/staff/bookings/${bookingId}`);
      setData(res.data);
      setRoomId(res.data.booking.room ? res.data.booking.room.id : '');
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not load this booking.'));
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (action, body) => {
    setBusy(action);
    setError('');
    try {
      const res = await api.post(`/api/staff/bookings/${bookingId}/${action}`, body || {});
      toast.success(res.data.message || 'Done.');
      setShowCancel(false);
      setReason('');
      if (onUpdated) onUpdated();
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const booking = data && data.booking;
  const roomOptions = (data && data.roomOptions) || [];
  const canAssign = booking && ['pending', 'confirmed'].includes(booking.status);
  const selectedChanged = booking && roomId && booking.room && roomId !== booking.room.id;

  return (
    <Modal
      title={booking ? `Booking ${booking.reference}` : 'Booking'}
      onClose={onClose}
      wide
      footer={
        booking && (
          <>
            {booking.status === 'checked_in' && (
              <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => act('check-out')}>
                {busy === 'check-out' ? <Spinner light /> : null} Check out guest
              </button>
            )}
            {booking.status === 'confirmed' && (
              <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => act('check-in', { roomId })}>
                {busy === 'check-in' ? <Spinner light /> : null} Check in
              </button>
            )}
            {booking.status === 'pending' && (
              <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => act('confirm')}>
                {busy === 'confirm' ? <Spinner light /> : null} Confirm &amp; record demo payment
              </button>
            )}
            {canAssign && selectedChanged && (
              <button type="button" className="btn btn-outline" disabled={!!busy} onClick={() => act('assign-room', { roomId })}>
                {busy === 'assign-room' ? <Spinner /> : null} Move to selected room
              </button>
            )}
            {['pending', 'confirmed'].includes(booking.status) && (
              <button type="button" className="btn btn-danger" disabled={!!busy} onClick={() => setShowCancel((v) => !v)}>
                Cancel booking
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
          </>
        )
      }
    >
      {loading ? (
        <div className="page-loader"><Spinner /></div>
      ) : !booking ? (
        <div className="notice notice-error">{error || 'Booking not found.'}</div>
      ) : (
        <>
          {error && <div className="notice notice-error" role="alert">{error}</div>}
          <div className="row" style={{ gap: 8 }}>
            <StatusBadge status={booking.status} />
            <span className="badge">{booking.source === 'walk_in' ? 'Walk-in' : 'Online'}</span>
            <span className="badge badge-green">{paymentStatusLabel(booking.payment.status)}</span>
            {booking.offer && <span className="badge badge-accent">{booking.offer.code}</span>}
          </div>

          <div className="form-grid">
            <div>
              <div className="eyebrow">Guest</div>
              <strong>{booking.guest.name}</strong>
              <div className="muted tiny">{booking.guest.email}</div>
              <div className="muted tiny">{booking.guest.phone}</div>
            </div>
            <div>
              <div className="eyebrow">Stay</div>
              <strong>{booking.roomType.name}{booking.room ? ` · Room ${booking.room.roomNumber}` : ''}</strong>
              <div className="muted tiny">
                {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)} · {booking.nights} night{booking.nights > 1 ? 's' : ''}
              </div>
              <div className="muted tiny">
                {booking.adults} adult{booking.adults > 1 ? 's' : ''}
                {booking.children ? `, ${booking.children} child${booking.children > 1 ? 'ren' : ''}` : ''}
              </div>
            </div>
            <div>
              <div className="eyebrow">Hotel</div>
              <strong>{booking.hotel.name}</strong>
              <div className="muted tiny">{booking.hotel.area}, Indore</div>
            </div>
            <div>
              <div className="eyebrow">Payment · demo</div>
              <strong>{formatINR(booking.price.total)}</strong>
              <div className="muted tiny">{paymentMethodLabel(booking.payment.method)}</div>
              {booking.payment.reference && <div className="muted tiny mono">{booking.payment.reference}</div>}
            </div>
          </div>

          {canAssign && roomOptions.length > 0 && (
            <div className="field">
              <label htmlFor="staff-room-select">
                {booking.status === 'confirmed' ? 'Room for check-in (can change to another free clean room)' : 'Room (can change before check-in)'}
              </label>
              <select id="staff-room-select" value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                {roomOptions.map((r) => (
                  <option key={r.id} value={r.id}>
                    Room {r.roomNumber} · Floor {r.floor} · {r.housekeeping === 'clean' ? 'clean' : 'dirty (clean first)'}
                    {booking.room && r.id === booking.room.id ? ' · current' : ''}
                  </option>
                ))}
              </select>
              <span className="hint">Check-in needs a clean room. If the room is dirty, mark it clean on the room board first.</span>
            </div>
          )}

          {showCancel && (
            <div className="soft-panel stack-sm">
              <strong>Cancel this booking?</strong>
              <div className="field">
                <label htmlFor="cancel-reason">Reason (optional)</label>
                <input id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Guest called the front desk" maxLength={300} />
              </div>
              <div className="row">
                <button type="button" className="btn btn-danger btn-sm" disabled={!!busy} onClick={() => act('cancel', { reason })}>
                  {busy === 'cancel' ? <Spinner light /> : null} Yes, cancel booking
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowCancel(false)}>Keep booking</button>
              </div>
              <span className="tiny muted">Cancelling releases the room. A demo-paid booking is marked “demo refunded”.</span>
            </div>
          )}

          <div className="soft-panel">
            <div className="eyebrow" style={{ marginBottom: 8 }}>Price breakdown (computed on the server)</div>
            <PriceBreakdown price={booking.price} offer={booking.offer} />
          </div>

          <div>
            <div className="eyebrow" style={{ marginBottom: 8 }}>Status history</div>
            <div className="timeline">
              {booking.history.map((h, i) => (
                <div className="timeline-item" key={`${h.status}-${i}`}>
                  <div>
                    <strong style={{ fontSize: '0.88rem' }}>{BOOKING_STATUS_LABELS[h.status] || h.status}</strong>
                    <div className="tiny muted">{formatDateTime(h.at)} · {h.byRole}</div>
                    {h.note && <div className="tiny">{h.note}</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {booking.status === 'cancelled' && booking.cancel && (
            <div className="notice notice-warn">
              Cancelled {formatDateTime(booking.cancel.at)}{booking.cancel.reason ? ` — ${booking.cancel.reason}` : ''}
            </div>
          )}
          {booking.status === 'checked_in' && (
            <DemoNote>Checking out marks this room dirty so housekeeping can see it on the room board.</DemoNote>
          )}
        </>
      )}
    </Modal>
  );
}
