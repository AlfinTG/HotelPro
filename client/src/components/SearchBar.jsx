import { useState } from 'react';
import { CalendarDays, Search, Users } from 'lucide-react';
import { addDaysISO, todayISTClient } from '../utils/format';

/**
 * Date, guest and area search. The server checks availability for these dates.
 */
export default function SearchBar({ initial = {}, areas = [], onSubmit, submitLabel = 'Search hotels' }) {
  const today = todayISTClient();
  const [checkIn, setCheckIn] = useState(initial.checkIn || today);
  const [checkOut, setCheckOut] = useState(initial.checkOut || addDaysISO(today, 2));
  const [adults, setAdults] = useState(Number(initial.adults) || 2);
  const [children, setChildren] = useState(Number(initial.children) || 0);
  const [area, setArea] = useState(initial.area || '');
  const [error, setError] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (!checkIn || !checkOut) {
      setError('Choose both dates.');
      return;
    }
    if (checkIn < today) {
      setError('Check-in cannot be in the past.');
      return;
    }
    if (checkOut <= checkIn) {
      setError('Check-out must be after check-in.');
      return;
    }
    setError('');
    onSubmit({ checkIn, checkOut, adults, children, area });
  };

  return (
    <form onSubmit={submit}>
      <div className="search-panel-grid">
        <div className="field">
          <label htmlFor="search-checkin">Check-in</label>
          <input id="search-checkin" type="date" value={checkIn} min={today} onChange={(e) => setCheckIn(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="search-checkout">Check-out</label>
          <input id="search-checkout" type="date" value={checkOut} min={addDaysISO(checkIn || today, 1)} onChange={(e) => setCheckOut(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="search-adults"><Users size={12} /> Adults</label>
          <select id="search-adults" value={adults} onChange={(e) => setAdults(Number(e.target.value))}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="search-children">Children</label>
          <select id="search-children" value={children} onChange={(e) => setChildren(Number(e.target.value))}>
            {[0, 1, 2].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        <div className="field span-2-sm">
          <label htmlFor="search-area">Area</label>
          <select id="search-area" value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">All of Indore</option>
            {areas.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-primary" style={{ height: 42 }}>
          <Search size={16} /> {submitLabel}
        </button>
      </div>
      {error && <div className="notice notice-error" style={{ marginTop: 10 }}>{error}</div>}
      <div className="tiny muted" style={{ marginTop: 8, display: 'flex', gap: 6, alignItems: 'center' }}>
        <CalendarDays size={12} /> Prices and availability are checked on the server for these dates.
      </div>
    </form>
  );
}
