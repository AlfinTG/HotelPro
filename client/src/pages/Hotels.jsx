import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X } from 'lucide-react';
import api, { errorMessage } from '../utils/api';
import HotelCard from '../components/HotelCard';
import SearchBar from '../components/SearchBar';
import { EmptyState, ErrorNote } from '../components/ui';
import { addDaysISO, formatDate, todayISTClient } from '../utils/format';

const PRICE_OPTIONS = [
  { label: 'Any price', value: '' },
  { label: 'Up to ₹2,500', value: '2500' },
  { label: 'Up to ₹4,000', value: '4000' },
  { label: 'Up to ₹6,000', value: '6000' },
  { label: 'Up to ₹9,000', value: '9000' },
  { label: 'Up to ₹15,000', value: '15000' },
];

const RATING_OPTIONS = [
  { label: 'Any rating', value: '' },
  { label: '4.0+', value: '4' },
  { label: '4.3+', value: '4.3' },
  { label: '4.5+', value: '4.5' },
];

export default function Hotels() {
  const [params, setParams] = useSearchParams();
  const [meta, setMeta] = useState(null);
  const [hotels, setHotels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const today = todayISTClient();
  const checkIn = params.get('checkIn') || '';
  const checkOut = params.get('checkOut') || '';
  const adults = params.get('adults') || '2';
  const children = params.get('children') || '0';
  const datesValid = !!checkIn && !!checkOut && checkIn >= today && checkOut > checkIn;

  useEffect(() => {
    api
      .get('/api/hotels/meta')
      .then((res) => setMeta(res.data))
      .catch(() => {});
  }, []);

  const queryString = useMemo(() => {
    const q = new URLSearchParams();
    ['area', 'minPrice', 'maxPrice', 'roomType', 'amenities', 'minRating', 'sort'].forEach((key) => {
      const v = params.get(key);
      if (v) q.set(key, v);
    });
    return q.toString();
  }, [params]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    api
      .get(`/api/hotels${queryString ? `?${queryString}` : ''}`)
      .then((res) => {
        if (alive) setHotels(res.data.hotels || []);
      })
      .catch((err) => {
        if (alive) setError(errorMessage(err, 'Could not load hotels.'));
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [queryString]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const toggleAmenity = (amenity) => {
    const current = (params.get('amenities') || '').split(',').filter(Boolean);
    const next = current.includes(amenity) ? current.filter((a) => a !== amenity) : [...current, amenity];
    updateParam('amenities', next.join(','));
  };

  const clearFilters = () => {
    const next = new URLSearchParams();
    ['checkIn', 'checkOut', 'adults', 'children'].forEach((k) => {
      if (params.get(k)) next.set(k, params.get(k));
    });
    setParams(next, { replace: true });
  };

  const datesToUrl = (q) => {
    const next = new URLSearchParams(params);
    next.set('checkIn', q.checkIn);
    next.set('checkOut', q.checkOut);
    next.set('adults', String(q.adults));
    next.set('children', String(q.children));
    if (q.area) next.set('area', q.area);
    else next.delete('area');
    setParams(next);
  };

  const selectedAmenities = (params.get('amenities') || '').split(',').filter(Boolean);
  const area = params.get('area') || '';
  const hasFilters = ['area', 'maxPrice', 'roomType', 'amenities', 'minRating'].some((k) => params.get(k));

  const PRICE_LABEL = (v) => (PRICE_OPTIONS.find((o) => o.value === v) || {}).label || v;
  const activeChips = [];
  if (area) activeChips.push({ key: 'area', label: `Area: ${area}`, onRemove: () => updateParam('area', '') });
  if (params.get('maxPrice')) activeChips.push({ key: 'maxPrice', label: PRICE_LABEL(params.get('maxPrice')), onRemove: () => updateParam('maxPrice', '') });
  if (params.get('roomType')) activeChips.push({ key: 'roomType', label: `Room: ${params.get('roomType')}`, onRemove: () => updateParam('roomType', '') });
  if (params.get('minRating')) activeChips.push({ key: 'minRating', label: `Rating ${params.get('minRating')}+`, onRemove: () => updateParam('minRating', '') });
  selectedAmenities.forEach((a) => activeChips.push({ key: `amenity-${a}`, label: a, onRemove: () => toggleAmenity(a) }));

  return (
    <div className="page">
      <div className="container">
        <div className="section-head" style={{ marginBottom: 14 }}>
          <div>
            <div className="eyebrow">Indore hotel guide</div>
            <h1 style={{ fontSize: 'clamp(1.9rem, 3.6vw, 2.6rem)', marginBottom: 6 }}>
              {area ? `Hotels in ${area}` : 'Hotels in Indore'}
            </h1>
            <p className="muted" style={{ margin: 0 }}>
              {datesValid
                ? `Showing stays from ${formatDate(checkIn)} to ${formatDate(checkOut)} · ${adults} adult${Number(adults) > 1 ? 's' : ''}${Number(children) ? `, ${children} child${Number(children) > 1 ? 'ren' : ''}` : ''}`
                : 'Choose dates to see live room availability on each hotel page.'}
            </p>
          </div>
        </div>

        <div className="search-panel" style={{ marginTop: 0, marginBottom: 22, boxShadow: 'var(--shadow-sm)' }}>
          <SearchBar
            initial={{
              checkIn: datesValid ? checkIn : today,
              checkOut: datesValid ? checkOut : addDaysISO(today, 2),
              adults,
              children,
              area,
            }}
            areas={meta ? meta.areas : []}
            onSubmit={datesToUrl}
          />
        </div>

        <div className="list-layout">
          <button type="button" className="btn btn-outline filters-toggle" onClick={() => setFiltersOpen((o) => !o)} style={{ marginBottom: 12, width: '100%' }}>
            <SlidersHorizontal size={15} /> {filtersOpen ? 'Hide filters' : 'Filters'}
            {hasFilters && <span className="badge badge-accent" style={{ marginLeft: 6 }}>{activeChips.length}</span>}
          </button>
          <aside className={`filters filters-panel ${filtersOpen ? 'open' : ''}`} aria-label="Hotel filters">
            <div className="card filter-card stack">
              <div className="row-between">
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <SlidersHorizontal size={15} /> Filters
                </strong>
                {hasFilters && (
                  <button type="button" className="btn-link" onClick={clearFilters}>
                    Clear all
                  </button>
                )}
              </div>

              <div className="field">
                <label htmlFor="f-area">Area</label>
                <select id="f-area" value={area} onChange={(e) => updateParam('area', e.target.value)}>
                  <option value="">All areas</option>
                  {(meta ? meta.areas : []).map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="f-price">Nightly rate</label>
                <select id="f-price" value={params.get('maxPrice') || ''} onChange={(e) => updateParam('maxPrice', e.target.value)}>
                  {PRICE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="f-type">Room type</label>
                <select id="f-type" value={params.get('roomType') || ''} onChange={(e) => updateParam('roomType', e.target.value)}>
                  <option value="">Any room type</option>
                  {(meta ? meta.roomTypes : []).map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="f-rating">Demo guest rating</label>
                <select id="f-rating" value={params.get('minRating') || ''} onChange={(e) => updateParam('minRating', e.target.value)}>
                  {RATING_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Amenities</label>
                <div>
                  {(meta ? meta.amenities : []).map((a) => (
                    <label key={a} className="amenity-check">
                      <input type="checkbox" checked={selectedAmenities.includes(a)} onChange={() => toggleAmenity(a)} />
                      {a}
                    </label>
                  ))}
                </div>
              </div>

              <div className="row" style={{ gap: 8, marginTop: 4 }}>
                <button type="button" className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => setFiltersOpen(false)}>
                  Apply
                </button>
                <button type="button" className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => { clearFilters(); setFiltersOpen(false); }}>
                  Clear
                </button>
              </div>
            </div>
          </aside>

          <section>
            <div className="results-head">
              <span className="muted" style={{ fontSize: '0.9rem' }}>
                {loading ? 'Searching…' : `${hotels.length} hotel${hotels.length === 1 ? '' : 's'} found`}
              </span>
              <div className="row" style={{ gap: 8 }}>
                <label htmlFor="f-sort" className="tiny muted">Sort by</label>
                <select id="f-sort" className="input" style={{ width: 'auto', padding: '7px 10px', fontSize: '0.84rem' }} value={params.get('sort') || ''} onChange={(e) => updateParam('sort', e.target.value)}>
                  <option value="">Recommended</option>
                  <option value="price_low">Price: low to high</option>
                  <option value="price_high">Price: high to low</option>
                  <option value="rating">Demo rating</option>
                </select>
              </div>
            </div>

            {activeChips.length > 0 && (
              <div className="chip-row" style={{ marginBottom: 14 }}>
                {activeChips.map((c) => (
                  <span className="chip" key={c.key}>
                    {c.label}
                    <button type="button" onClick={c.onRemove} aria-label={`Remove ${c.label}`}>
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <ErrorNote message={error} />

            {loading ? (
              <div className="hotel-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="skeleton skeleton-card" />
                ))}
              </div>
            ) : hotels.length === 0 ? (
              <EmptyState
                title="No hotels match these filters"
                text="Try a different area, a higher price limit or fewer amenities."
                action={
                  <button type="button" className="btn btn-outline" onClick={clearFilters}>
                    Clear filters
                  </button>
                }
              />
            ) : (
              <div className="hotel-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                {hotels.map((h) => {
                  const hotelLink = datesValid
                    ? `/hotels/${h.slug}?checkIn=${checkIn}&checkOut=${checkOut}&adults=${adults}&children=${children}`
                    : `/hotels/${h.slug}`;
                  return (
                    <HotelCard key={h.id} hotel={h} to={hotelLink} />
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
