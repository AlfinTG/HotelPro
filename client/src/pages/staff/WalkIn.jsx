import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarPlus } from 'lucide-react';
import api, { errorMessage, fieldErrors } from '../../utils/api';
import { useToast } from '../../context/ToastContext';
import { DemoNote, ErrorNote, PageLoader, PriceBreakdown, Spinner, StatusBadge } from '../../components/ui';
import StaffBookingModal from '../../components/StaffBookingModal';
import { addDaysISO, formatDate, formatINR, nightsBetween, todayISTClient } from '../../utils/format';

const emptyForm = (today) => ({
  roomTypeId: '',
  checkIn: today,
  checkOut: addDaysISO(today, 1),
  adults: 2,
  children: 0,
  guestName: '',
  guestEmail: '',
  guestPhone: '',
  offerCode: '',
  paymentMethod: 'demo_online',
  checkInNow: true,
});

export default function WalkIn() {
  const today = todayISTClient();
  const toast = useToast();
  const navigate = useNavigate();

  const [hotel, setHotel] = useState(null);
  const [roomTypes, setRoomTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [form, setForm] = useState(() => emptyForm(today));
  const [availability, setAvailability] = useState(null);
  const [availLoading, setAvailLoading] = useState(false);
  const [availError, setAvailError] = useState('');

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState(null);
  const [openBookingId, setOpenBookingId] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api.get('/api/staff/dashboard/today'), api.get('/api/staff/room-types')])
      .then(([todayRes, rtRes]) => {
        if (!alive) return;
        setHotel(todayRes.data.hotel);
        setRoomTypes((rtRes.data.roomTypes || []).filter((rt) => rt.active));
      })
      .catch((err) => {
        if (alive) setLoadError(errorMessage(err, 'Could not load the walk-in form.'));
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const nights = useMemo(() => nightsBetween(form.checkIn, form.checkOut), [form.checkIn, form.checkOut]);
  const datesValid = !!form.checkIn && !!form.checkOut && form.checkIn >= today && form.checkOut > form.checkIn && nights >= 1 && nights <= 30;

  const loadAvailability = useCallback(async () => {
    if (!hotel || !datesValid) {
      setAvailability(null);
      return;
    }
    setAvailLoading(true);
    setAvailError('');
    try {
      const res = await api.get(`/api/hotels/${hotel.slug}/availability`, {
        params: { checkIn: form.checkIn, checkOut: form.checkOut, adults: form.adults, children: form.children },
      });
      setAvailability(res.data);
    } catch (err) {
      setAvailability(null);
      setAvailError(errorMessage(err, 'Could not check availability.'));
    } finally {
      setAvailLoading(false);
    }
  }, [hotel, datesValid, form.checkIn, form.checkOut, form.adults, form.children]);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  const set = (key) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === 'roomTypeId') next.offerCode = '';
      if (key === 'checkIn') {
        if (next.checkOut <= next.checkIn) next.checkOut = addDaysISO(next.checkIn, 1);
        if (next.checkIn !== today) next.checkInNow = false;
      }
      if (key === 'paymentMethod' && value !== 'demo_online') next.checkInNow = false;
      if (key === 'checkInNow' && value === true) {
        next.checkIn = today;
        next.checkOut = next.checkOut > today ? next.checkOut : addDaysISO(today, 1);
        next.paymentMethod = 'demo_online';
      }
      return next;
    });
  };

  const selectedType = roomTypes.find((rt) => rt.id === form.roomTypeId);
  const selectedAvail = availability && selectedType ? availability.roomTypes.find((r) => r.id === selectedType.id) : null;
  const eligibleOffers = (selectedAvail && selectedAvail.eligibleOffers) || [];
  const selectedOffer = eligibleOffers.find((o) => o.code === form.offerCode) || null;
  const displayTotal = selectedOffer ? selectedOffer.total : selectedAvail ? selectedAvail.quote.total : null;
  const canCheckInNow = form.checkIn === today && form.paymentMethod === 'demo_online';

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError('');
    setErrors({});
    try {
      const res = await api.post('/api/staff/bookings', {
        roomTypeId: form.roomTypeId,
        checkIn: form.checkIn,
        checkOut: form.checkOut,
        adults: Number(form.adults),
        children: Number(form.children),
        guestName: form.guestName,
        guestEmail: form.guestEmail,
        guestPhone: form.guestPhone,
        offerCode: form.offerCode || undefined,
        paymentMethod: form.paymentMethod,
        checkInNow: !!form.checkInNow && canCheckInNow,
      });
      setCreated(res.data);
      toast.success(res.data.message || 'Walk-in booking created.');
      if (res.data.checkInError) toast.error(res.data.checkInError);
      setForm({ ...emptyForm(today), roomTypeId: '' });
    } catch (err) {
      setSubmitError(errorMessage(err, 'Could not create the walk-in booking.'));
      setErrors(fieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader label="Loading walk-in form…" />;
  if (loadError) return <ErrorNote message={loadError} />;

  return (
    <>
      <div className="staff-topbar">
        <div>
          <div className="eyebrow">Front desk · Walk-in</div>
          <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.2rem)', marginBottom: 4 }}>New walk-in booking</h1>
          <p className="muted" style={{ margin: 0 }}>Book a room at the desk for {hotel.name}. Walk-in bookings use the same availability and pricing rules as online bookings.</p>
        </div>
      </div>

      {created && (
        <div className="panel stack-sm" style={{ marginBottom: 18, borderColor: 'var(--green)' }}>
          <div className="row-between">
            <div className="row">
              <strong>Walk-in booking {created.booking.reference}</strong>
              <StatusBadge status={created.booking.status} />
            </div>
            <div className="row">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpenBookingId(created.booking.id)}>Open booking</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/staff')}>Back to front desk</button>
            </div>
          </div>
          <div className="tiny muted">
            {created.booking.guest.name} · {created.booking.roomType.name}
            {created.booking.room ? ` · Room ${created.booking.room.roomNumber}` : ''} · {formatDate(created.booking.checkIn)} → {formatDate(created.booking.checkOut)}
          </div>
          {created.checkInError && <ErrorNote message={`Booking saved, but check-in failed: ${created.checkInError}`} />}
        </div>
      )}

      <div className="detail-layout">
        <form className="panel stack" onSubmit={submit} noValidate>
          <div className="panel-head" style={{ marginBottom: 0 }}>
            <h3>Stay &amp; room</h3>
            {availLoading && <Spinner />}
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="wi-checkin">Check-in</label>
              <input id="wi-checkin" type="date" value={form.checkIn} min={today} onChange={set('checkIn')} />
            </div>
            <div className="field">
              <label htmlFor="wi-checkout">Check-out</label>
              <input id="wi-checkout" type="date" value={form.checkOut} min={addDaysISO(form.checkIn || today, 1)} onChange={set('checkOut')} />
            </div>
            <div className="field">
              <label htmlFor="wi-adults">Adults</label>
              <select id="wi-adults" value={form.adults} onChange={set('adults')}>
                {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="wi-children">Children</label>
              <select id="wi-children" value={form.children} onChange={set('children')}>
                {[0, 1, 2].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          </div>
          {!datesValid && <div className="notice notice-warn">Choose valid dates first. Check-in cannot be in the past and check-out must be after check-in.</div>}
          {availError && <ErrorNote message={availError} />}

          <div className="field">
            <label htmlFor="wi-type">Room type</label>
            <select id="wi-type" value={form.roomTypeId} onChange={set('roomTypeId')}>
              <option value="">Select a room type…</option>
              {roomTypes.map((rt) => {
                const a = availability && availability.roomTypes.find((r) => r.id === rt.id);
                const suffix = a ? (a.availableCount === 0 ? ' — sold out' : ` — ${a.availableCount} free`) : '';
                return (
                  <option key={rt.id} value={rt.id}>
                    {rt.name} · {formatINR(rt.baseRate)}/night{suffix}
                  </option>
                );
              })}
            </select>
            {errors.roomTypeId && <span className="error">{errors.roomTypeId}</span>}
            {selectedAvail && (
              <span className="hint">
                {selectedAvail.availableCount === 0
                  ? 'No rooms of this type are free for the chosen dates.'
                  : selectedAvail.guestsFit === false
                    ? `This room type allows up to ${selectedType.maxGuests} guests.`
                    : `${selectedAvail.availableCount} room${selectedAvail.availableCount === 1 ? '' : 's'} free for these dates.`}
              </span>
            )}
          </div>

          {eligibleOffers.length > 0 && (
            <div className="field">
              <label htmlFor="wi-offer">Offer</label>
              <select id="wi-offer" value={form.offerCode} onChange={set('offerCode')}>
                <option value="">No offer (standard rate)</option>
                {eligibleOffers.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.name} · {o.percent}% off · total {formatINR(o.total)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="panel-head" style={{ marginBottom: 0 }}>
            <h3>Guest details</h3>
          </div>
          <div className="form-grid">
            <div className="field span-2">
              <label htmlFor="wi-name">Full name</label>
              <input id="wi-name" value={form.guestName} onChange={set('guestName')} maxLength={100} />
              {errors.guestName && <span className="error">{errors.guestName}</span>}
            </div>
            <div className="field">
              <label htmlFor="wi-email">Email</label>
              <input id="wi-email" type="email" value={form.guestEmail} onChange={set('guestEmail')} />
              {errors.guestEmail && <span className="error">{errors.guestEmail}</span>}
            </div>
            <div className="field">
              <label htmlFor="wi-phone">Phone</label>
              <input id="wi-phone" type="tel" value={form.guestPhone} onChange={set('guestPhone')} />
              {errors.guestPhone && <span className="error">{errors.guestPhone}</span>}
            </div>
          </div>

          <div className="panel-head" style={{ marginBottom: 0 }}>
            <h3>Payment (demo)</h3>
          </div>
          <label className={`radio-card ${form.paymentMethod === 'demo_online' ? 'selected' : ''}`}>
            <input type="radio" name="wi-payment" checked={form.paymentMethod === 'demo_online'} onChange={() => setForm((f) => ({ ...f, paymentMethod: 'demo_online' }))} />
            <div>
              <strong>Demo online payment at the desk (simulated)</strong>
              <span>Booking is confirmed at once and marked “demo paid”. No card fields are collected.</span>
            </div>
          </label>
          <label className={`radio-card ${form.paymentMethod === 'pay_at_hotel' ? 'selected' : ''}`}>
            <input type="radio" name="wi-payment" checked={form.paymentMethod === 'pay_at_hotel'} onChange={() => setForm((f) => ({ ...f, paymentMethod: 'pay_at_hotel', checkInNow: false }))} />
            <div>
              <strong>Pay at hotel</strong>
              <span>Booking is held as “pending” and the room is blocked. Confirm it later from Bookings or the front desk.</span>
            </div>
          </label>

          <label className="checkbox-row">
            <input type="checkbox" checked={form.checkInNow && canCheckInNow} disabled={!canCheckInNow} onChange={set('checkInNow')} />
            <span>
              Check the guest in immediately
              <span className="tiny muted" style={{ display: 'block' }}>
                {canCheckInNow
                  ? 'Only for check-in today with demo payment recorded. A clean, free room is assigned automatically.'
                  : 'Available only when check-in is today and demo payment is recorded.'}
              </span>
            </span>
          </label>

          <ErrorNote message={submitError} />
          <div className="row-between">
            <span className="tiny muted">Prices, offers, taxes and room assignment are handled by the server.</span>
            <button type="submit" className="btn btn-primary btn-lg btn-block-sm" disabled={submitting || !datesValid}>
              {submitting ? <Spinner light /> : <CalendarPlus size={17} />} Create walk-in booking
            </button>
          </div>
        </form>

        <aside className="booking-widget card stack">
          <div>
            <div className="eyebrow">Summary</div>
            <strong>{selectedType ? selectedType.name : 'Choose a room type'}</strong>
            <div className="tiny muted">
              {datesValid ? `${formatDate(form.checkIn)} → ${formatDate(form.checkOut)} · ${nights} night${nights > 1 ? 's' : ''}` : 'Dates not valid yet'}
            </div>
            <div className="tiny muted">
              {form.adults} adult{Number(form.adults) > 1 ? 's' : ''}{Number(form.children) ? `, ${form.children} child${Number(form.children) > 1 ? 'ren' : ''}` : ''}
            </div>
          </div>
          {selectedAvail && selectedAvail.quote && !selectedOffer && (
            <PriceBreakdown price={selectedAvail.quote} offer={null} compactLines />
          )}
          {selectedOffer && displayTotal !== null && (
            <div className="soft-panel stack-sm">
              <div className="row-between"><span>Offer</span><strong>{selectedOffer.code} · {selectedOffer.percent}% off</strong></div>
              <div className="row-between"><span>Discount</span><span>− {formatINR(selectedOffer.discountTotal)}</span></div>
              <div className="price-line total"><span>Total</span><span>{formatINR(selectedOffer.total)}</span></div>
            </div>
          )}
          {!selectedAvail && <div className="tiny muted">Pick dates and a room type to see the price. A final quote is calculated when you submit.</div>}
          <DemoNote style={{ margin: 0 }}>
            Walk-in guests do not need an account. Their email is stored on the booking as the guest record.
          </DemoNote>
        </aside>
      </div>

      {openBookingId && (
        <StaffBookingModal bookingId={openBookingId} onClose={() => setOpenBookingId(null)} onUpdated={() => setCreated((c) => c)} />
      )}
    </>
  );
}
