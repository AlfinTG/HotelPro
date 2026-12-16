import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BedDouble, Check, ExternalLink, MapPin, Ruler, Star, Users } from 'lucide-react';
import api, { errorMessage } from '../utils/api';
import { DemoNote, EmptyState, ErrorNote, PageLoader, Spinner } from '../components/ui';
import { addDaysISO, formatDate, formatINR, nightsBetween, todayISTClient } from '../utils/format';

export default function HotelDetail() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const today = todayISTClient();

  const [hotel, setHotel] = useState(null);
  const [roomTypes, setRoomTypes] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');

  const [checkIn, setCheckIn] = useState(params.get('checkIn') || '');
  const [checkOut, setCheckOut] = useState(params.get('checkOut') || '');
  const [adults, setAdults] = useState(Number(params.get('adults')) || 2);
  const [children, setChildren] = useState(Number(params.get('children')) || 0);
  const [dateError, setDateError] = useState('');

  const [avail, setAvail] = useState(null);
  const [availLoading, setAvailLoading] = useState(false);
  const [availError, setAvailError] = useState('');

  const datesValid = useMemo(
    () => !!checkIn && !!checkOut && checkIn >= today && checkOut > checkIn,
    [checkIn, checkOut, today]
  );

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setNotFound(false);
    api
      .get(`/api/hotels/${slug}`)
      .then((res) => {
        if (!alive) return;
        setHotel(res.data.hotel);
        setRoomTypes(res.data.roomTypes);
        setOffers(res.data.offers);
      })
      .catch((err) => {
        if (!alive) return;
        if (err.response && err.response.status === 404) setNotFound(true);
        else setError(errorMessage(err, 'Could not load this hotel.'));
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [slug]);

  const availabilityQuery = datesValid
    ? `checkIn=${checkIn}&checkOut=${checkOut}&adults=${adults}&children=${children}`
    : '';

  const loadAvailability = useCallback(async () => {
    if (!availabilityQuery) {
      setAvail(null);
      return;
    }
    setAvailLoading(true);
    setAvailError('');
    try {
      const res = await api.get(`/api/hotels/${slug}/availability?${availabilityQuery}`);
      setAvail(res.data);
    } catch (err) {
      setAvail(null);
      setAvailError(errorMessage(err, 'Could not check availability.'));
    } finally {
      setAvailLoading(false);
    }
  }, [availabilityQuery, slug]);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  const applyDates = (e) => {
    e.preventDefault();
    if (!checkIn || !checkOut) return setDateError('Choose both dates.');
    if (checkIn < today) return setDateError('Check-in cannot be in the past.');
    if (checkOut <= checkIn) return setDateError('Check-out must be after check-in.');
    setDateError('');
    const next = new URLSearchParams(params);
    next.set('checkIn', checkIn);
    next.set('checkOut', checkOut);
    next.set('adults', String(adults));
    next.set('children', String(children));
    setParams(next, { replace: true });
  };

  if (loading) return <PageLoader label="Loading hotel…" />;
  if (notFound) {
    return (
      <div className="page container container-narrow">
        <EmptyState
          title="Hotel not found"
          text="This hotel is not listed in the demo guide."
          action={<Link to="/hotels" className="btn btn-outline"><ArrowLeft size={15} /> Back to hotels</Link>}
        />
      </div>
    );
  }
  if (error || !hotel) {
    return (
      <div className="page container container-narrow">
        <ErrorNote message={error || 'Something went wrong.'} />
      </div>
    );
  }

  const nights = datesValid ? nightsBetween(checkIn, checkOut) : 0;
  const photos = hotel.photos || [];
  const queryBase = datesValid ? `checkIn=${checkIn}&checkOut=${checkOut}&adults=${adults}&children=${children}` : '';

  const availabilityFor = (rtId) => {
    if (!avail) return null;
    return avail.roomTypes.find((r) => r.id === rtId) || null;
  };

  return (
    <div className="page">
      <div className="container">
        <Link to="/hotels" className="btn btn-ghost btn-sm" style={{ marginBottom: 12 }}>
          <ArrowLeft size={15} /> All hotels
        </Link>

        <div className="hotel-hero">
          <div className="hotel-hero-main">
            <img src={photos[0]} alt={`Representative sample photo for ${hotel.name}`} />
          </div>
          <div className="hotel-hero-side">
            {photos.slice(1, 4).map((p, i) => (
              <img key={i} src={p} alt={`Representative sample photo for ${hotel.name}`} loading="lazy" />
            ))}
          </div>
        </div>

        <div className="row-between" style={{ alignItems: 'flex-start', marginBottom: 14 }}>
          <div>
            <div className="eyebrow">{hotel.area}, Indore</div>
            <h1 style={{ fontSize: 'clamp(1.8rem, 3.4vw, 2.5rem)', marginBottom: 6 }}>{hotel.name}</h1>
            <div className="row" style={{ gap: 10 }}>
              <span className="rating-pill"><Star size={12} fill="#f4c27a" color="#f4c27a" /> {hotel.demoRating.toFixed(1)}</span>
              <span className="tiny muted">Demo guest rating · {hotel.demoReviewCount} sample reviews</span>
            </div>
            <div className="row" style={{ gap: 6, marginTop: 8 }}>
              <MapPin size={14} color="var(--muted)" />
              <span className="muted" style={{ fontSize: '0.9rem' }}>{hotel.address}</span>
            </div>
          </div>
          <div className="tiny muted" style={{ maxWidth: 300 }}>
            Hotel name and area are from public sources:{' '}
            {(hotel.sources || []).map((s, i) => (
              <span key={s}>
                {i > 0 ? ', ' : ''}
                <a href={s} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>
                  source {i + 1} <ExternalLink size={10} style={{ verticalAlign: 'middle' }} />
                </a>
              </span>
            ))}
          </div>
        </div>

        <DemoNote style={{ marginBottom: 22 }}>
          <strong>Sample listing.</strong> Rooms, rates, photos, ratings and availability are demo data, not the hotel&apos;s live inventory.
          Photos are representative, not actual photos of this hotel. No hotel is partnered with or endorses this project.
        </DemoNote>

        <div className="detail-layout">
          <div className="stack-lg">
            <section>
              <h2 style={{ fontSize: '1.5rem' }}>About this stay</h2>
              <p style={{ color: 'var(--ink-soft)', maxWidth: 720 }}>{hotel.description}</p>
              <div className="row" style={{ gap: 16 }}>
                <span className="chip">Check-in from {hotel.checkInTime}</span>
                <span className="chip">Check-out by {hotel.checkOutTime}</span>
                <span className="chip">{hotel.area}, Indore</span>
              </div>
            </section>

            <section>
              <h2 style={{ fontSize: '1.5rem' }}>Amenities</h2>
              <div className="amenity-grid">
                {(hotel.amenities || []).map((a) => (
                  <div className="amenity-item" key={a}><Check size={14} color="var(--green)" /> {a}</div>
                ))}
              </div>
            </section>

            <section id="rooms">
              <div className="row-between" style={{ marginBottom: 12 }}>
                <div>
                  <h2 style={{ fontSize: '1.5rem', marginBottom: 4 }}>Rooms</h2>
                  <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                    {datesValid
                      ? `${nights} night${nights > 1 ? 's' : ''} · ${formatDate(checkIn)} → ${formatDate(checkOut)} · ${adults} adult${adults > 1 ? 's' : ''}${children ? `, ${children} children` : ''}`
                      : 'Pick your dates to see what is free and the full price with taxes.'}
                  </p>
                </div>
                {availLoading && <Spinner />}
              </div>
              {availError && <ErrorNote message={availError} />}
              <div className="stack">
                {roomTypes.map((rt) => {
                  const a = availabilityFor(rt.id);
                  const soldOut = a && (a.availableCount === 0 || !a.guestsFit);
                  const roomQuery = queryBase ? `?${queryBase}` : '';
                  return (
                    <article className="card room-row" key={rt.id}>
                      <div className="room-row-media">
                        <img src={rt.photos[0]} alt={`Sample photo of ${rt.name}`} loading="lazy" />
                      </div>
                      <div className="room-row-body">
                        <div className="row-between" style={{ alignItems: 'flex-start' }}>
                          <div>
                            <h3 style={{ marginBottom: 4 }}>{rt.name}</h3>
                            <div className="row" style={{ gap: 12, color: 'var(--muted)', fontSize: '0.82rem' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Users size={13} /> Up to {rt.maxGuests} guests</span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><BedDouble size={13} /> {rt.bedType}</span>
                              {rt.sizeSqft > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Ruler size={13} /> {rt.sizeSqft} sq ft</span>}
                            </div>
                          </div>
                          {datesValid && a && (
                            soldOut ? (
                              <span className="badge badge-red">{!a.guestsFit ? 'Too small for your group' : 'Sold out for these dates'}</span>
                            ) : (
                              <span className="badge badge-green">{a.availableCount} room{a.availableCount === 1 ? '' : 's'} free</span>
                            )
                          )}
                        </div>
                        <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>{rt.description}</p>
                        <div className="chip-row">
                          {(rt.amenities || []).slice(0, 5).map((am) => (
                            <span className="chip" key={am}>{am}</span>
                          ))}
                        </div>

                        {datesValid && a && a.availableCount > 0 && a.guestsFit && (
                          <div className="stack-sm">
                            <div className="tiny muted">
                              Total for {nights} night{nights > 1 ? 's' : ''} incl. GST: <strong style={{ color: 'var(--ink)' }}>{formatINR(a.quote.total)}</strong>
                              {' '}({formatINR(a.quote.roomSubtotal)} room + {formatINR(a.quote.taxTotal)} GST)
                            </div>
                            {(a.eligibleOffers || []).length > 0 && (
                              <div className="row" style={{ gap: 8 }}>
                                <span className="tiny muted">Offers:</span>
                                {a.eligibleOffers.map((o) => (
                                  <Link
                                    key={o.code}
                                    to={`/book/${rt.id}?${queryBase}&offer=${o.code}`}
                                    className="chip"
                                    style={{ background: 'var(--accent-soft)', borderColor: '#f0c9b4', color: 'var(--accent-dark)', fontWeight: 600 }}
                                    title={o.description}
                                  >
                                    {o.code} · {o.percent}% off → {formatINR(o.total)}
                                  </Link>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="room-row-foot">
                          <div>
                            <span className="price-tag">{formatINR(rt.baseRate)}</span>{' '}
                            <small className="muted">/ night + GST</small>
                            <div className="tiny muted">Sample rate · representative photo</div>
                          </div>
                          <div className="row" style={{ gap: 8 }}>
                            <Link to={`/rooms/${rt.id}${roomQuery}`} className="btn btn-outline btn-sm">
                              Room details
                            </Link>
                            {datesValid ? (
                              <Link
                                to={`/book/${rt.id}?${queryBase}`}
                                className={`btn btn-primary btn-sm ${soldOut ? 'disabled-link' : ''}`}
                                onClick={(e) => {
                                  if (soldOut) {
                                    e.preventDefault();
                                  }
                                }}
                                style={soldOut ? { opacity: 0.5, pointerEvents: 'none' } : undefined}
                              >
                                Book now
                              </Link>
                            ) : (
                              <a href="#booking-dates" className="btn btn-primary btn-sm">Check dates</a>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {offers.length > 0 && (
              <section>
                <h2 style={{ fontSize: '1.5rem' }}>Offers at this hotel</h2>
                <div className="stack-sm">
                  {offers.map((o) => (
                    <div className="soft-panel" key={o.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                      <div>
                        <strong>{o.name} — {o.percent}% off</strong>
                        <div className="tiny muted">{o.description}</div>
                        <div className="tiny muted">
                          {o.minNights > 1 ? `Minimum stay ${o.minNights} nights · ` : ''}
                          {o.advanceDays > 0 ? `Book at least ${o.advanceDays} days ahead · ` : ''}
                          Valid for check-ins {formatDate(o.validFrom)} – {formatDate(o.validTo)}
                          {o.roomTypes && o.roomTypes.length > 0 ? ' · Selected room types only' : ''}
                        </div>
                      </div>
                      <span className="badge badge-accent" style={{ alignSelf: 'center' }}>{o.code}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 style={{ fontSize: '1.5rem' }}>Good to know</h2>
              <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--ink-soft)', fontSize: '0.9rem' }}>
                {(hotel.policies || []).map((p) => (
                  <li key={p} style={{ marginBottom: 4 }}>{p}</li>
                ))}
                <li>Sample photos from Unsplash are used to show the room style only.</li>
              </ul>
            </section>
          </div>

          <aside>
            <form className="card booking-widget stack" id="booking-dates" onSubmit={applyDates}>
              <div>
                <div className="eyebrow">Check availability</div>
                <strong style={{ fontSize: '1.05rem' }}>
                  {datesValid ? `${nights} night${nights > 1 ? 's' : ''} in ${hotel.area}` : 'Choose your dates'}
                </strong>
              </div>
              <div className="field">
                <label htmlFor="hd-checkin">Check-in</label>
                <input id="hd-checkin" type="date" value={checkIn} min={today} onChange={(e) => setCheckIn(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="hd-checkout">Check-out</label>
                <input id="hd-checkout" type="date" value={checkOut} min={checkIn ? addDaysISO(checkIn, 1) : addDaysISO(today, 1)} onChange={(e) => setCheckOut(e.target.value)} />
              </div>
              <div className="form-grid" style={{ gap: 10 }}>
                <div className="field">
                  <label htmlFor="hd-adults">Adults</label>
                  <select id="hd-adults" value={adults} onChange={(e) => setAdults(Number(e.target.value))}>
                    {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="hd-children">Children</label>
                  <select id="hd-children" value={children} onChange={(e) => setChildren(Number(e.target.value))}>
                    {[0, 1, 2].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
              </div>
              {dateError && <div className="notice notice-error">{dateError}</div>}
              <button type="submit" className="btn btn-primary btn-block" disabled={availLoading}>
                {availLoading ? <Spinner light /> : null} {datesValid ? 'Update dates' : 'Check availability'}
              </button>
              <div className="tiny muted">
                Totals include GST (12% up to ₹7,500 per night, 18% above) and are calculated on the server.
              </div>
            </form>
          </aside>
        </div>
      </div>
    </div>
  );
}
