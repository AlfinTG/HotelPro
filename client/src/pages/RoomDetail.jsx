import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BedDouble, Check, MapPin, Ruler, Users } from 'lucide-react';
import api, { errorMessage } from '../utils/api';
import { DemoNote, EmptyState, ErrorNote, PageLoader, PriceBreakdown, Spinner } from '../components/ui';
import { addDaysISO, formatDate, formatINR, nightsBetween, todayISTClient } from '../utils/format';

export default function RoomDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = todayISTClient();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);

  const [checkIn, setCheckIn] = useState(params.get('checkIn') || '');
  const [checkOut, setCheckOut] = useState(params.get('checkOut') || '');
  const [adults, setAdults] = useState(Number(params.get('adults')) || 2);
  const [children, setChildren] = useState(Number(params.get('children')) || 0);
  const [dateError, setDateError] = useState('');
  const [photoIndex, setPhotoIndex] = useState(0);

  const offer = params.get('offer') || '';
  const datesValid = useMemo(() => !!checkIn && !!checkOut && checkIn >= today && checkOut > checkIn, [checkIn, checkOut, today]);
  const nights = datesValid ? nightsBetween(checkIn, checkOut) : 0;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    setNotFound(false);
    const q = new URLSearchParams();
    if (datesValid) {
      q.set('checkIn', checkIn);
      q.set('checkOut', checkOut);
      q.set('adults', String(adults));
      q.set('children', String(children));
    }
    if (offer) q.set('offer', offer);
    const qs = q.toString();
    api
      .get(`/api/room-types/${id}${qs ? `?${qs}` : ''}`)
      .then((res) => {
        if (alive) setData(res.data);
      })
      .catch((err) => {
        if (!alive) return;
        if (err.response && err.response.status === 404) setNotFound(true);
        else setError(errorMessage(err, 'Could not load this room.'));
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id, datesValid, checkIn, checkOut, adults, children, offer]);

  const applyDates = (e) => {
    e.preventDefault();
    if (!checkIn || !checkOut) return setDateError('Choose both dates.');
    if (checkIn < today) return setDateError('Check-in cannot be in the past.');
    if (checkOut <= checkIn) return setDateError('Check-out must be after check-in.');
    setDateError('');
    const next = new URLSearchParams();
    next.set('checkIn', checkIn);
    next.set('checkOut', checkOut);
    next.set('adults', String(adults));
    next.set('children', String(children));
    if (offer) next.set('offer', offer);
    setParams(next);
  };

  const chooseOffer = (code) => {
    const next = new URLSearchParams(params);
    if (code) next.set('offer', code);
    else next.delete('offer');
    setParams(next);
  };

  if (loading && !data) return <PageLoader label="Loading room…" />;
  if (notFound) {
    return (
      <div className="page container container-narrow">
        <EmptyState
          title="Room not found"
          text="This room type is not listed in the demo guide."
          action={<Link to="/hotels" className="btn btn-outline"><ArrowLeft size={15} /> Back to hotels</Link>}
        />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="page container container-narrow">
        <ErrorNote message={error || 'Something went wrong.'} />
      </div>
    );
  }

  const { roomType, hotel, quote, availableCount, guestsFit, eligibleOffers } = data;
  const photos = roomType.photos && roomType.photos.length ? roomType.photos : hotel.photos;
  const activePhoto = photos[photoIndex % photos.length];
  const query = datesValid ? `checkIn=${checkIn}&checkOut=${checkOut}&adults=${adults}&children=${children}${offer ? `&offer=${offer}` : ''}` : '';
  const bookDisabled = datesValid && (availableCount === 0 || guestsFit === false);
  const hotelQuery = datesValid ? `?checkIn=${checkIn}&checkOut=${checkOut}&adults=${adults}&children=${children}` : '';

  return (
    <div className="page">
      <div className="container">
        <Link to={`/hotels/${hotel.slug}${hotelQuery}`} className="btn btn-ghost btn-sm" style={{ marginBottom: 12 }}>
          <ArrowLeft size={15} /> Back to {hotel.name}
        </Link>

        <div className="detail-layout">
          <div className="stack-lg">
            <div>
              <div className="card" style={{ overflow: 'hidden' }}>
                <img src={activePhoto} alt={`Representative sample photo of ${roomType.name}`} style={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover' }} />
                {photos.length > 1 && (
                  <div className="row" style={{ padding: 10, gap: 8 }}>
                    {photos.map((p, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setPhotoIndex(i)}
                        style={{ border: i === photoIndex % photos.length ? '2px solid var(--accent)' : '1px solid var(--line)', borderRadius: 9, padding: 0, overflow: 'hidden', width: 74, height: 54, cursor: 'pointer', background: 'none' }}
                        aria-label={`Show photo ${i + 1}`}
                      >
                        <img src={p} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div>
              <div className="eyebrow">
                <Link to={`/hotels/${hotel.slug}${hotelQuery}`}>{hotel.name}</Link> · {hotel.area}, Indore
              </div>
              <h1 style={{ fontSize: 'clamp(1.8rem, 3.4vw, 2.4rem)', marginBottom: 8 }}>{roomType.name}</h1>
              <div className="row" style={{ gap: 14, color: 'var(--muted)', fontSize: '0.88rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Users size={15} /> Up to {roomType.maxGuests} guests</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><BedDouble size={15} /> {roomType.bedType}</span>
                {roomType.sizeSqft > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Ruler size={15} /> {roomType.sizeSqft} sq ft</span>}
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><MapPin size={14} /> {hotel.area}</span>
              </div>
              <p style={{ marginTop: 14, color: 'var(--ink-soft)', maxWidth: 680 }}>{roomType.description}</p>
              {error && <ErrorNote message={error} />}
            </div>

            <section>
              <h2 style={{ fontSize: '1.35rem' }}>Room amenities</h2>
              <div className="amenity-grid">
                {(roomType.amenities || []).map((a) => (
                  <div className="amenity-item" key={a}><Check size={14} color="var(--green)" /> {a}</div>
                ))}
              </div>
            </section>

            <DemoNote>
              <strong>Sample room.</strong> Photos, amenities and rates are demo data for this course project. Photos are representative, not
              actual photos of {hotel.name}.
            </DemoNote>
          </div>

          <aside className="card booking-widget stack">
            <div>
              <div className="eyebrow">Your stay</div>
              <span className="price-tag">{formatINR(roomType.baseRate)}</span> <small className="muted">/ night + GST</small>
            </div>

            <form className="stack-sm" onSubmit={applyDates}>
              <div className="field">
                <label htmlFor="rd-checkin">Check-in</label>
                <input id="rd-checkin" type="date" value={checkIn} min={today} onChange={(e) => setCheckIn(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="rd-checkout">Check-out</label>
                <input id="rd-checkout" type="date" value={checkOut} min={checkIn ? addDaysISO(checkIn, 1) : addDaysISO(today, 1)} onChange={(e) => setCheckOut(e.target.value)} />
              </div>
              <div className="form-grid" style={{ gap: 10 }}>
                <div className="field">
                  <label htmlFor="rd-adults">Adults</label>
                  <select id="rd-adults" value={adults} onChange={(e) => setAdults(Number(e.target.value))}>
                    {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rd-children">Children</label>
                  <select id="rd-children" value={children} onChange={(e) => setChildren(Number(e.target.value))}>
                    {[0, 1, 2].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
              </div>
              {dateError && <div className="notice notice-error">{dateError}</div>}
              <button type="submit" className="btn btn-outline btn-block" disabled={loading}>
                {loading ? <Spinner /> : null} {datesValid ? 'Update dates' : 'Check price & availability'}
              </button>
            </form>

            {!datesValid && (
              <div className="tiny muted">Enter dates to see live availability and the full price breakdown.</div>
            )}

            {datesValid && quote && (
              <>
                {availableCount === 0 ? (
                  <div className="notice notice-error">Sold out for these dates. Try other dates or another room type.</div>
                ) : !guestsFit ? (
                  <div className="notice notice-warn">This room allows up to {roomType.maxGuests} guests. Reduce the guest count or pick a larger room.</div>
                ) : (
                  <div className="notice notice-success">
                    {availableCount} room{availableCount === 1 ? '' : 's'} free · {nights} night{nights > 1 ? 's' : ''} · {formatDate(checkIn)} → {formatDate(checkOut)}
                  </div>
                )}

                {eligibleOffers && eligibleOffers.length > 0 && (
                  <div className="stack-sm">
                    <div className="eyebrow">Apply an offer</div>
                    <label className="radio-card">
                      <input type="radio" name="offer" checked={!offer} onChange={() => chooseOffer('')} />
                      <div><strong>No offer</strong><span>Standard rate</span></div>
                    </label>
                    {eligibleOffers.map((o) => (
                      <label key={o.code} className={`radio-card ${offer === o.code ? 'selected' : ''}`}>
                        <input type="radio" name="offer" checked={offer === o.code} onChange={() => chooseOffer(o.code)} />
                        <div>
                          <strong>{o.name} · {o.percent}% off</strong>
                          <span>{o.description} Total {formatINR(o.total)}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                )}

                {quote && (
                  <div className="soft-panel">
                    <div className="eyebrow" style={{ marginBottom: 8 }}>Price breakdown</div>
                    <PriceBreakdown price={quote} offer={quote.offerApplied} />
                    <div className="tiny muted" style={{ marginTop: 8 }}>Calculated by the server. Demo payment only.</div>
                  </div>
                )}
              </>
            )}

            <button
              type="button"
              className="btn btn-primary btn-lg btn-block"
              disabled={!datesValid || bookDisabled}
              onClick={() => navigate(`/book/${roomType.id}?${query}`)}
            >
              {datesValid ? (bookDisabled ? 'Not available for these dates' : `Book for ${formatINR(quote.total)}`) : 'Choose dates to book'}
            </button>
            {datesValid && bookDisabled && (
              <div className="tiny muted">Update the dates or guest count above to continue.</div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
