import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import api, { errorMessage, fieldErrors } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DemoNote, EmptyState, ErrorNote, PageLoader, PriceBreakdown, Spinner } from '../components/ui';
import { formatDate, formatINR, nightsBetween, todayISTClient } from '../utils/format';

export default function Checkout() {
  const { roomTypeId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const today = todayISTClient();

  const checkIn = params.get('checkIn') || '';
  const checkOut = params.get('checkOut') || '';
  const adults = Number(params.get('adults')) || 2;
  const children = Number(params.get('children')) || 0;
  const offer = params.get('offer') || '';
  const datesValid = useMemo(() => !!checkIn && !!checkOut && checkIn >= today && checkOut > checkIn, [checkIn, checkOut, today]);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    guestName: user.name || '',
    guestEmail: user.email || '',
    guestPhone: user.phone || '',
  });
  const [paymentMethod, setPaymentMethod] = useState('demo_online');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!datesValid) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setError('');
    const q = new URLSearchParams({ checkIn, checkOut, adults: String(adults), children: String(children) });
    if (offer) q.set('offer', offer);
    api
      .get(`/api/room-types/${roomTypeId}?${q.toString()}`)
      .then((res) => {
        if (alive) setData(res.data);
      })
      .catch((err) => {
        if (alive) setError(errorMessage(err, 'Could not load this room.'));
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [roomTypeId, datesValid, checkIn, checkOut, adults, children, offer]);

  if (!datesValid) {
    return (
      <div className="page container container-narrow">
        <EmptyState
          title="Choose valid dates first"
          text="Pick a check-in and a later check-out date to book a room."
          action={<Link to="/hotels" className="btn btn-primary">Browse hotels</Link>}
        />
      </div>
    );
  }

  if (loading && !data) return <PageLoader label="Preparing your booking…" />;

  const quote = data && data.quote;
  const roomType = data && data.roomType;
  const hotel = data && data.hotel;
  const unavailable = data && (data.availableCount === 0 || data.guestsFit === false);
  const offerRejected = error && offer;

  const chooseOffer = (code) => {
    const next = new URLSearchParams(params);
    if (code) next.set('offer', code);
    else next.delete('offer');
    setParams(next, { replace: true });
  };

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErrors({});
    setSubmitError('');
    try {
      const res = await api.post('/api/bookings', {
        roomTypeId: roomTypeId,
        checkIn,
        checkOut,
        adults,
        children,
        guestName: form.guestName,
        guestEmail: form.guestEmail,
        guestPhone: form.guestPhone,
        offerCode: offer || undefined,
        paymentMethod,
      });
      toast.success(
        res.data.booking.status === 'confirmed' ? 'Booking confirmed with demo payment.' : 'Booking held. Pay at the hotel to confirm.'
      );
      navigate(`/booking/${res.data.booking.id}?new=1`, { replace: true });
    } catch (err) {
      const status = err.response && err.response.status;
      if (status === 401) {
        navigate(`/login?next=${encodeURIComponent(`/book/${roomTypeId}?${params.toString()}`)}`);
        return;
      }
      setSubmitError(errorMessage(err, 'Could not complete the booking.'));
      const fe = fieldErrors(err);
      const mapped = {};
      if (fe.guestName) mapped.guestName = fe.guestName;
      if (fe.guestEmail) mapped.guestEmail = fe.guestEmail;
      if (fe.guestPhone) mapped.guestPhone = fe.guestPhone;
      setErrors(mapped);
    } finally {
      setSubmitting(false);
    }
  };

  const nights = nightsBetween(checkIn, checkOut);

  return (
    <div className="page">
      <div className="container">
        <Link to={`/hotels/${data?.hotel?.slug || ''}`} className="btn btn-ghost btn-sm" style={{ marginBottom: 12 }}>
          <ArrowLeft size={15} /> Back to hotel
        </Link>
        <div className="section-head">
          <div>
            <div className="eyebrow">Secure checkout · demo</div>
            <h1 style={{ fontSize: 'clamp(1.8rem, 3.4vw, 2.4rem)', marginBottom: 4 }}>Complete your booking</h1>
            <p className="muted" style={{ margin: 0 }}>Review your stay, add guest details and choose a demo payment option.</p>
          </div>
        </div>

        {offerRejected ? (
          <div className="stack">
            <ErrorNote message={error} />
            <button type="button" className="btn btn-outline" onClick={() => chooseOffer('')} style={{ alignSelf: 'flex-start' }}>
              Continue without the offer
            </button>
          </div>
        ) : !data ? (
          <ErrorNote message={error || 'Something went wrong.'} />
        ) : (
          <div className="detail-layout">
            <form className="stack-lg" onSubmit={submit} noValidate>
              {unavailable && (
                <div className="notice notice-error">
                  {data.availableCount === 0
                    ? 'Sorry, this room type is no longer available for the selected dates.'
                    : `This room allows up to ${roomType.maxGuests} guests. Go back and reduce the guest count.`}
                </div>
              )}

              <section className="panel stack">
                <div className="panel-head" style={{ marginBottom: 0 }}>
                  <h3>1 · Guest details</h3>
                  <span className="tiny muted">Signed in as {user.email}</span>
                </div>
                <div className="form-grid">
                  <div className={`field span-2 ${errors.guestName ? '' : ''}`}>
                    <label htmlFor="co-name">Guest full name</label>
                    <input id="co-name" value={form.guestName} onChange={(e) => setForm({ ...form, guestName: e.target.value })} maxLength={100} required autoComplete="name" />
                    {errors.guestName && <span className="error">{errors.guestName}</span>}
                  </div>
                  <div className="field">
                    <label htmlFor="co-email">Email for confirmation</label>
                    <input id="co-email" type="email" value={form.guestEmail} onChange={(e) => setForm({ ...form, guestEmail: e.target.value })} required autoComplete="email" />
                    {errors.guestEmail && <span className="error">{errors.guestEmail}</span>}
                  </div>
                  <div className="field">
                    <label htmlFor="co-phone">Phone number</label>
                    <input id="co-phone" type="tel" value={form.guestPhone} onChange={(e) => setForm({ ...form, guestPhone: e.target.value })} required autoComplete="tel" />
                    {errors.guestPhone && <span className="error">{errors.guestPhone}</span>}
                  </div>
                </div>
              </section>

              <section className="panel stack">
                <div className="panel-head" style={{ marginBottom: 0 }}>
                  <h3>2 · Offer</h3>
                  <span className="tiny muted">Applied by the server</span>
                </div>
                <label className={`radio-card ${!offer ? 'selected' : ''}`}>
                  <input type="radio" name="offer" checked={!offer} onChange={() => chooseOffer('')} />
                  <div>
                    <strong>Standard rate — no offer</strong>
                    <span>{offer ? 'Remove the offer to return to the standard rate.' : `Total ${formatINR(quote ? quote.total : 0)} incl. GST`}</span>
                  </div>
                </label>
                {(data.eligibleOffers || []).length === 0 && (
                  <div className="tiny muted">No offers apply to this stay. That is normal for shorter or close-in dates.</div>
                )}
                {(data.eligibleOffers || []).map((o) => (
                  <label key={o.code} className={`radio-card ${offer === o.code ? 'selected' : ''}`}>
                    <input type="radio" name="offer" checked={offer === o.code} onChange={() => chooseOffer(o.code)} />
                    <div>
                      <strong>{o.name} · {o.percent}% off · code {o.code}</strong>
                      <span>{o.description} New total {formatINR(o.total)} incl. GST.</span>
                    </div>
                  </label>
                ))}
              </section>

              <section className="panel stack">
                <div className="panel-head" style={{ marginBottom: 0 }}>
                  <h3>3 · Payment</h3>
                  <span className="badge badge-amber">Demo only</span>
                </div>
                <label className={`radio-card ${paymentMethod === 'demo_online' ? 'selected' : ''}`}>
                  <input type="radio" name="payment" checked={paymentMethod === 'demo_online'} onChange={() => setPaymentMethod('demo_online')} />
                  <div>
                    <strong>Demo online payment (simulated)</strong>
                    <span>Booking is confirmed at once and marked “demo paid”. No card details are asked for, collected or stored.</span>
                  </div>
                </label>
                <label className={`radio-card ${paymentMethod === 'pay_at_hotel' ? 'selected' : ''}`}>
                  <input type="radio" name="payment" checked={paymentMethod === 'pay_at_hotel'} onChange={() => setPaymentMethod('pay_at_hotel')} />
                  <div>
                    <strong>Pay at the hotel</strong>
                    <span>Booking is held as “pending” and the room is blocked. The hotel front desk confirms it and records the demo payment.</span>
                  </div>
                </label>
                <div className="demo-note">
                  <strong>No real payment.</strong> This course demo does not use a payment gateway. Nothing is charged and no card fields exist in the booking form or database.
                </div>
              </section>

              {submitError && <ErrorNote message={submitError} />}

              <div className="row-between">
                <span className="tiny muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Lock size={13} /> By booking you agree this is a demo reservation, not a real hotel booking.
                </span>
                <button type="submit" className="btn btn-primary btn-lg" disabled={submitting || unavailable}>
                  {submitting ? <Spinner light /> : null}{' '}
                  {paymentMethod === 'demo_online' ? 'Confirm booking (demo payment)' : 'Hold booking (pay at hotel)'}
                </button>
              </div>
            </form>

            <aside className="card booking-widget stack">
              <div>
                <div className="eyebrow">Your stay</div>
                <strong style={{ fontSize: '1.05rem' }}>{hotel.name}</strong>
                <div className="tiny muted">{hotel.area}, Indore</div>
              </div>
              <div className="soft-panel stack-sm">
                <div className="row-between"><span className="tiny muted">Room</span><strong style={{ fontSize: '0.88rem' }}>{roomType.name}</strong></div>
                <div className="row-between"><span className="tiny muted">Check-in</span><span style={{ fontSize: '0.86rem' }}>{formatDate(checkIn)}</span></div>
                <div className="row-between"><span className="tiny muted">Check-out</span><span style={{ fontSize: '0.86rem' }}>{formatDate(checkOut)}</span></div>
                <div className="row-between">
                  <span className="tiny muted">Guests</span>
                  <span style={{ fontSize: '0.86rem' }}>{adults} adult{adults > 1 ? 's' : ''}{children ? `, ${children} child${children > 1 ? 'ren' : ''}` : ''}</span>
                </div>
              </div>
              <PriceBreakdown price={quote} offer={quote.offerApplied} />
              <div className="tiny muted">
                {nights} night{nights > 1 ? 's' : ''} · Free online cancellation until the day before check-in. Demo-paid bookings are marked “demo refunded”.
              </div>
              <div className="tiny muted" style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                <ShieldCheck size={14} style={{ flex: 'none', marginTop: 1 }} />
                Totals and GST are calculated by the server. The browser does not send prices.
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
