import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BedDouble, CalendarCheck, ClipboardCheck, ShieldCheck } from 'lucide-react';
import api from '../utils/api';
import SearchBar from '../components/SearchBar';
import HotelCard from '../components/HotelCard';
import { DemoNote } from '../components/ui';

const HERO_IMAGES = [
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=600&q=80',
];

export default function Home() {
  const navigate = useNavigate();
  const [meta, setMeta] = useState(null);
  const [hotels, setHotels] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([api.get('/api/hotels/meta'), api.get('/api/hotels'), api.get('/api/offers')])
      .then(([metaRes, hotelsRes, offersRes]) => {
        if (!alive) return;
        setMeta(metaRes.data);
        setHotels(hotelsRes.data.hotels || []);
        setOffers(offersRes.data.offers || []);
      })
      .catch(() => {
        if (alive) setError('Could not load hotels right now. Please refresh the page.');
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const search = (q) => {
    const params = new URLSearchParams({
      checkIn: q.checkIn,
      checkOut: q.checkOut,
      adults: String(q.adults),
      children: String(q.children),
    });
    if (q.area) params.set('area', q.area);
    navigate(`/hotels?${params.toString()}`);
  };

  const featured = hotels.slice(0, 6);
  const areaCounts = {};
  hotels.forEach((h) => {
    areaCounts[h.area] = (areaCounts[h.area] || 0) + 1;
  });
  // Show up to 6 distinct offers from different hotels
  const seenHotels = new Set();
  const homeOffers = [];
  for (const o of offers) {
    if (!o.hotel || seenHotels.has(o.hotel.slug)) continue;
    seenHotels.add(o.hotel.slug);
    homeOffers.push(o);
    if (homeOffers.length >= 3) break;
  }

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <div className="eyebrow">Indore · Hotel discovery &amp; hotel desk</div>
            <h1>
              Find your room in <em>Indore.</em>
            </h1>
            <p className="hero-lead">
              Compare hotels across Vijay Nagar, AB Road, South Tukoganj and more. Pick your dates, see a full price breakdown with taxes,
              and get a booking reference in seconds.
            </p>
            <div className="search-panel">
              <SearchBar areas={meta ? meta.areas : []} onSubmit={search} />
            </div>
          </div>
          <div className="hero-media" aria-hidden="true">
            <img src={HERO_IMAGES[0]} alt="" className="tall" />
            <div className="hero-media-side">
              <img src={HERO_IMAGES[1]} alt="" />
              <img src={HERO_IMAGES[2]} alt="" />
            </div>
          </div>
        </div>
      </section>

      <section className="container" style={{ marginTop: 10 }}>
        <DemoNote />
        {error && <div className="notice notice-error" style={{ marginTop: 14 }}>{error}</div>}
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="eyebrow">Browse by area</div>
              <h2>Where in Indore?</h2>
            </div>
          </div>
          <div className="area-grid">
            {(meta ? meta.areas : []).map((area) => (
              <Link key={area} to={`/hotels?area=${encodeURIComponent(area)}`} className="area-tile">
                {area}
                <span>{areaCounts[area] || 0} hotel{areaCounts[area] === 1 ? '' : 's'}</span>
              </Link>
            ))}
            {!meta &&
              Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 64 }} />)}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 8 }}>
        <div className="container">
          <div className="section-head">
            <div>
              <div className="eyebrow">Places to stay</div>
              <h2>Hotels in Indore</h2>
              <p className="muted">Real hotel names and areas from public sources. Rates, rooms and photos are sample data for this demo.</p>
            </div>
            <Link to="/hotels" className="btn btn-outline">
              View all {hotels.length || ''} hotels <ArrowRight size={16} />
            </Link>
          </div>
          {loading ? (
            <div className="hotel-grid">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="skeleton skeleton-card" />
              ))}
            </div>
          ) : (
            <div className="hotel-grid">
              {featured.map((h) => (
                <HotelCard key={h.id} hotel={h} />
              ))}
            </div>
          )}
        </div>
      </section>

      {homeOffers.length > 0 && (
        <section className="section" id="offers">
          <div className="container">
            <div className="section-head">
              <div>
                <div className="eyebrow">Offers that really apply</div>
                <h2>Save on your stay</h2>
                <p className="muted">Each offer takes a percentage off the room rate. The server checks the conditions and shows the discount in your price breakdown.</p>
              </div>
            </div>
            <div className="hotel-grid">
              {homeOffers.map((o) => (
                <div className="offer-card" key={o.id}>
                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <span className="percent">{o.percent}% off</span>
                    <span className="code">{o.code}</span>
                  </div>
                  <strong style={{ fontSize: '1.05rem' }}>{o.name} · {o.hotel.name}</strong>
                  <p>{o.description}</p>
                  <p>
                    {o.minNights > 1 ? `Minimum ${o.minNights} nights. ` : ''}
                    {o.advanceDays > 0 ? `Book ${o.advanceDays}+ days ahead. ` : ''}
                    Valid {o.validFrom} to {o.validTo} · {o.hotel.area}
                  </p>
                  <Link to={`/hotels/${o.hotel.slug}`}>See rooms and dates <ArrowRight size={13} style={{ verticalAlign: 'middle' }} /></Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="eyebrow">How it works</div>
              <h2>Three simple steps</h2>
            </div>
          </div>
          <div className="steps-grid">
            <div className="step-card">
              <div className="step-num">01</div>
              <h3>Pick dates and guests</h3>
              <p className="muted" style={{ margin: 0 }}>Choose your check-in, check-out and guest count. We check live room availability for those exact nights.</p>
            </div>
            <div className="step-card">
              <div className="step-num">02</div>
              <h3>See the full price</h3>
              <p className="muted" style={{ margin: 0 }}>Room rate, any offer discount, GST per night and the final total. All calculated on the server, never hidden fees.</p>
            </div>
            <div className="step-card">
              <div className="step-num">03</div>
              <h3>Get your reference</h3>
              <p className="muted" style={{ margin: 0 }}>Pay with a simulated demo payment or choose pay at hotel. You get a booking reference and a printable invoice.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="container" style={{ marginBottom: 30 }}>
        <div className="staff-cta">
          <div>
            <div className="eyebrow" style={{ color: '#f4c27a' }}>For the hotel side</div>
            <h2>A real front-desk console</h2>
            <p>
              The same product includes the hotel desk: today&apos;s arrivals and departures, a housekeeping room board, check-in and check-out,
              walk-in bookings, rate and offer management, guest records and reports with real numbers from the demo history.
            </p>
            <div className="row" style={{ marginTop: 14 }}>
              <span className="chip" style={{ background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.15)', color: '#f4eee2' }}>
                <CalendarCheck size={13} /> Arrivals &amp; departures
              </span>
              <span className="chip" style={{ background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.15)', color: '#f4eee2' }}>
                <BedDouble size={13} /> Room status board
              </span>
              <span className="chip" style={{ background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.15)', color: '#f4eee2' }}>
                <ClipboardCheck size={13} /> Reports &amp; charts
              </span>
            </div>
          </div>
          <div className="stack-sm">
            <Link to="/login" className="btn btn-primary btn-lg">
              Open the hotel desk <ArrowRight size={17} />
            </Link>
            <Link to="/register" className="btn btn-outline btn-lg" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.3)' }}>
              Create a guest account
            </Link>
            <span className="tiny" style={{ color: '#9ea79f' }}>
              <ShieldCheck size={12} style={{ verticalAlign: 'middle' }} /> Demo staff login is in the README. Payments are simulated.
            </span>
          </div>
        </div>
      </section>
    </>
  );
}
