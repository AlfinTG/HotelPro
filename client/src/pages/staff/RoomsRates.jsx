import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, BedDouble, Tag } from 'lucide-react';
import api, { errorMessage, fieldErrors } from '../../utils/api';
import { useToast } from '../../context/ToastContext';
import { EmptyState, ErrorNote, Modal, PageLoader, Spinner } from '../../components/ui';
import { addDaysISO, formatDate, formatINR, todayISTClient } from '../../utils/format';

// ── Room types tab ────────────────────────────────────────────────────────────

function RoomTypeModal({ initial, onClose, onSaved }) {
  const isEdit = !!initial;
  const [form, setForm] = useState({
    name: initial ? initial.name : '',
    description: initial ? initial.description : '',
    maxGuests: initial ? initial.maxGuests : 2,
    bedType: initial ? initial.bedType : 'Queen bed',
    sizeSqft: initial ? initial.sizeSqft : 250,
    baseRate: initial ? initial.baseRate : 3500,
    amenities: initial ? (initial.amenities || []).join(', ') : '',
    photos: initial ? (initial.photos || []).join('\n') : '',
    active: initial ? initial.active !== false : true,
  });
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    const payload = {
      name: form.name,
      description: form.description,
      maxGuests: Number(form.maxGuests),
      bedType: form.bedType,
      sizeSqft: Number(form.sizeSqft),
      baseRate: Number(form.baseRate),
      amenities: form.amenities.split(',').map((s) => s.trim()).filter(Boolean),
      photos: form.photos.split('\n').map((s) => s.trim()).filter(Boolean),
      active: !!form.active,
    };
    try {
      const res = isEdit
        ? await api.put(`/api/staff/room-types/${initial.id}`, payload)
        : await api.post('/api/staff/room-types', payload);
      toast.success(res.data.message);
      onSaved();
    } catch (err) {
      setError(errorMessage(err, 'Could not save the room type.'));
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={isEdit ? `Edit ${initial.name}` : 'New room type'}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="rt-form" className="btn btn-primary" disabled={busy}>{busy ? <Spinner light /> : null} Save room type</button>
        </>
      }
    >
      <ErrorNote message={error} />
      <form id="rt-form" className="stack" onSubmit={submit}>
        <div className="form-grid">
          <div className="field span-2">
            <label htmlFor="rt-name">Name</label>
            <input id="rt-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} />
            {errors.name && <span className="error">{errors.name}</span>}
          </div>
          <div className="field span-2">
            <label htmlFor="rt-desc">Description</label>
            <textarea id="rt-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={1200} />
          </div>
          <div className="field">
            <label htmlFor="rt-rate">Base rate per night (₹, before GST)</label>
            <input id="rt-rate" type="number" min="500" step="50" value={form.baseRate} onChange={(e) => setForm({ ...form, baseRate: e.target.value })} />
            {errors.baseRate && <span className="error">{errors.baseRate}</span>}
          </div>
          <div className="field">
            <label htmlFor="rt-guests">Max guests</label>
            <input id="rt-guests" type="number" min="1" max="8" value={form.maxGuests} onChange={(e) => setForm({ ...form, maxGuests: e.target.value })} />
            {errors.maxGuests && <span className="error">{errors.maxGuests}</span>}
          </div>
          <div className="field">
            <label htmlFor="rt-bed">Bed type</label>
            <input id="rt-bed" value={form.bedType} onChange={(e) => setForm({ ...form, bedType: e.target.value })} maxLength={40} />
            {errors.bedType && <span className="error">{errors.bedType}</span>}
          </div>
          <div className="field">
            <label htmlFor="rt-size">Size (sq ft)</label>
            <input id="rt-size" type="number" min="0" value={form.sizeSqft} onChange={(e) => setForm({ ...form, sizeSqft: e.target.value })} />
            {errors.sizeSqft && <span className="error">{errors.sizeSqft}</span>}
          </div>
          <div className="field span-2">
            <label htmlFor="rt-amen">Amenities (comma separated)</label>
            <input id="rt-amen" value={form.amenities} onChange={(e) => setForm({ ...form, amenities: e.target.value })} placeholder="AC, Free Wi-Fi, Smart TV, Mini fridge" />
          </div>
          <div className="field span-2">
            <label htmlFor="rt-photos">Photo URLs (one per line)</label>
            <textarea id="rt-photos" value={form.photos} onChange={(e) => setForm({ ...form, photos: e.target.value })} placeholder="https://images.unsplash.com/…" />
            <span className="hint">Use free stock photo URLs (Unsplash). Photos are representative sample images, not the hotel&apos;s actual rooms.</span>
            {errors.photos && <span className="error">{errors.photos}</span>}
          </div>
        </div>
        <label className="checkbox-row">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          <span>Active — show this room type on the public site and allow new bookings</span>
        </label>
      </form>
    </Modal>
  );
}

function AddRoomModal({ roomType, onClose, onSaved }) {
  const [roomNumber, setRoomNumber] = useState('');
  const [floor, setFloor] = useState(1);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      const res = await api.post('/api/staff/rooms', { roomTypeId: roomType.id, roomNumber, floor: Number(floor) });
      toast.success(res.data.message);
      onSaved();
    } catch (err) {
      setError(errorMessage(err, 'Could not add the room.'));
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Add a room to ${roomType.name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="add-room-form" className="btn btn-primary" disabled={busy}>{busy ? <Spinner light /> : null} Add room</button>
        </>
      }
    >
      <ErrorNote message={error} />
      <form id="add-room-form" className="form-grid" onSubmit={submit}>
        <div className="field">
          <label htmlFor="ar-num">Room number</label>
          <input id="ar-num" value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} maxLength={12} placeholder="e.g. 305" />
          {errors.roomNumber && <span className="error">{errors.roomNumber}</span>}
        </div>
        <div className="field">
          <label htmlFor="ar-floor">Floor</label>
          <input id="ar-floor" type="number" value={floor} onChange={(e) => setFloor(e.target.value)} />
          {errors.floor && <span className="error">{errors.floor}</span>}
        </div>
        <div className="tiny muted span-2">New rooms start as clean and available. You can put them in maintenance from the room board.</div>
      </form>
    </Modal>
  );
}

function RoomTypesTab() {
  const [roomTypes, setRoomTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null); // {type:'edit'|'create', rt} | {type:'room', rt}

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/staff/room-types');
      setRoomTypes(res.data.roomTypes || []);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not load room types.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <PageLoader label="Loading room types…" />;

  return (
    <>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <span className="tiny muted">Rates are per night before GST. Changing a rate changes future quotes, not existing bookings.</span>
        <button type="button" className="btn btn-primary" onClick={() => setModal({ type: 'create' })}><Plus size={16} /> New room type</button>
      </div>
      <ErrorNote message={error} />
      {roomTypes.length === 0 ? (
        <EmptyState title="No room types yet" text="Create a room type, then add physical rooms to it so guests can book." action={<button type="button" className="btn btn-primary" onClick={() => setModal({ type: 'create' })}>New room type</button>} />
      ) : (
        <div className="stack">
          {roomTypes.map((rt) => (
            <article className="panel" key={rt.id}>
              <div className="row-between" style={{ alignItems: 'flex-start', marginBottom: 8 }}>
                <div>
                  <div className="row" style={{ gap: 8 }}>
                    <h3 style={{ margin: 0, fontSize: '1.15rem' }}>{rt.name}</h3>
                    {rt.active ? <span className="badge badge-green">Active</span> : <span className="badge badge-red">Inactive</span>}
                  </div>
                  <div className="tiny muted" style={{ marginTop: 4 }}>
                    {formatINR(rt.baseRate)} / night + GST · sleeps {rt.maxGuests} · {rt.bedType}{rt.sizeSqft ? ` · ${rt.sizeSqft} sq ft` : ''}
                  </div>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setModal({ type: 'edit', rt })}><Pencil size={14} /> Edit</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModal({ type: 'room', rt })}><Plus size={14} /> Add room</button>
                </div>
              </div>
              {rt.description && <p className="muted" style={{ fontSize: '0.86rem', marginBottom: 8 }}>{rt.description}</p>}
              {(rt.amenities || []).length > 0 && (
                <div className="chip-row" style={{ marginBottom: 10 }}>
                  {rt.amenities.map((a) => <span className="chip" key={a}>{a}</span>)}
                </div>
              )}
              <div className="row" style={{ gap: 6 }}>
                <span className="tiny muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><BedDouble size={13} /> Physical rooms ({(rt.rooms || []).length}):</span>
                {(rt.rooms || []).length === 0 ? (
                  <span className="tiny muted">none yet — add at least one room so this type can be sold.</span>
                ) : (
                  rt.rooms.map((r) => (
                    <span className={`badge ${r.maintenance ? 'badge-red' : r.housekeeping === 'dirty' ? 'badge-amber' : 'badge-green'}`} key={r.id} title={r.maintenance ? 'Maintenance' : r.housekeeping}>
                      {r.roomNumber}{r.maintenance ? ' · maint.' : r.housekeeping === 'dirty' ? ' · dirty' : ''}
                    </span>
                  ))
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {modal && ['edit', 'create'].includes(modal.type) && (
        <RoomTypeModal
          initial={modal.type === 'edit' ? modal.rt : null}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            load();
          }}
        />
      )}
      {modal && modal.type === 'room' && (
        <AddRoomModal
          roomType={modal.rt}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            load();
          }}
        />
      )}
    </>
  );
}

// ── Offers tab ────────────────────────────────────────────────────────────────

function OfferModal({ initial, roomTypes, onClose, onSaved }) {
  const today = todayISTClient();
  const isEdit = !!initial;
  const [form, setForm] = useState({
    name: initial ? initial.name : '',
    code: initial ? initial.code : '',
    description: initial ? initial.description : '',
    percent: initial ? initial.percent : 10,
    minNights: initial ? initial.minNights : 1,
    advanceDays: initial ? initial.advanceDays : 0,
    validFrom: initial ? initial.validFrom : today,
    validTo: initial ? initial.validTo : addDaysISO(today, 60),
    roomTypes: initial ? initial.roomTypes || [] : [],
    active: initial ? initial.active !== false : true,
  });
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const toggleRoomType = (id) => {
    setForm((f) => ({
      ...f,
      roomTypes: f.roomTypes.includes(id) ? f.roomTypes.filter((x) => x !== id) : [...f.roomTypes, id],
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    const payload = {
      name: form.name,
      code: form.code.trim().toUpperCase(),
      description: form.description,
      percent: Number(form.percent),
      minNights: Number(form.minNights),
      advanceDays: Number(form.advanceDays),
      validFrom: form.validFrom,
      validTo: form.validTo,
      roomTypes: form.roomTypes,
      active: !!form.active,
    };
    try {
      const res = isEdit
        ? await api.put(`/api/staff/offers/${initial.id}`, payload)
        : await api.post('/api/staff/offers', payload);
      toast.success(res.data.message);
      onSaved();
    } catch (err) {
      setError(errorMessage(err, 'Could not save the offer.'));
      setErrors(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={isEdit ? `Edit offer ${initial.code}` : 'New offer'}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="offer-form" className="btn btn-primary" disabled={busy}>{busy ? <Spinner light /> : null} Save offer</button>
        </>
      }
    >
      <ErrorNote message={error} />
      <form id="offer-form" className="stack" onSubmit={submit}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="of-name">Offer name</label>
            <input id="of-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100} placeholder="e.g. Monsoon Escape" />
            {errors.name && <span className="error">{errors.name}</span>}
          </div>
          <div className="field">
            <label htmlFor="of-code">Code (letters and numbers)</label>
            <input id="of-code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} maxLength={24} placeholder="MONSOON15" />
            {errors.code && <span className="error">{errors.code}</span>}
          </div>
          <div className="field span-2">
            <label htmlFor="of-desc">Description shown to guests</label>
            <input id="of-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={500} />
          </div>
          <div className="field">
            <label htmlFor="of-percent">Discount (% off nightly rate)</label>
            <input id="of-percent" type="number" min="1" max="50" value={form.percent} onChange={(e) => setForm({ ...form, percent: e.target.value })} />
            {errors.percent && <span className="error">{errors.percent}</span>}
          </div>
          <div className="field">
            <label htmlFor="of-min">Minimum nights</label>
            <input id="of-min" type="number" min="1" max="30" value={form.minNights} onChange={(e) => setForm({ ...form, minNights: e.target.value })} />
            {errors.minNights && <span className="error">{errors.minNights}</span>}
          </div>
          <div className="field">
            <label htmlFor="of-advance">Book at least … days ahead</label>
            <input id="of-advance" type="number" min="0" max="365" value={form.advanceDays} onChange={(e) => setForm({ ...form, advanceDays: e.target.value })} />
            {errors.advanceDays && <span className="error">{errors.advanceDays}</span>}
          </div>
          <div className="field" />
          <div className="field">
            <label htmlFor="of-from">Valid for check-ins from</label>
            <input id="of-from" type="date" value={form.validFrom} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} />
            {errors.validFrom && <span className="error">{errors.validFrom}</span>}
          </div>
          <div className="field">
            <label htmlFor="of-to">Valid for nights up to</label>
            <input id="of-to" type="date" value={form.validTo} onChange={(e) => setForm({ ...form, validTo: e.target.value })} />
            {errors.validTo && <span className="error">{errors.validTo}</span>}
          </div>
          <div className="field span-2">
            <label>Applies to room types</label>
            <div className="row" style={{ gap: 8 }}>
              {roomTypes.map((rt) => (
                <label key={rt.id} className="chip" style={{ cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.roomTypes.includes(rt.id)} onChange={() => toggleRoomType(rt.id)} style={{ accentColor: 'var(--accent)' }} />
                  {rt.name}
                </label>
              ))}
            </div>
            <span className="hint">Leave all unchecked to apply the offer to every room type. GST is charged on the discounted nightly rate.</span>
          </div>
        </div>
        <label className="checkbox-row">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          <span>Active — guests can see and apply this offer</span>
        </label>
      </form>
    </Modal>
  );
}

function OffersTab({ roomTypes }) {
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/staff/offers');
      setOffers(res.data.offers || []);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not load offers.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rtName = (id) => {
    const rt = roomTypes.find((r) => r.id === id);
    return rt ? rt.name : 'Room type';
  };

  if (loading) return <PageLoader label="Loading offers…" />;

  const today = todayISTClient();

  return (
    <>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <span className="tiny muted">Offers are checked on the server for each stay: dates, minimum nights, advance booking and room type.</span>
        <button type="button" className="btn btn-primary" onClick={() => setModal({ type: 'create' })}><Plus size={16} /> New offer</button>
      </div>
      <ErrorNote message={error} />
      {offers.length === 0 ? (
        <EmptyState icon={Tag} title="No offers yet" text="Create a percentage offer with clear conditions. Guests see only the offers that apply to their dates." action={<button type="button" className="btn btn-primary" onClick={() => setModal({ type: 'create' })}>New offer</button>} />
      ) : (
        <div className="stack">
          {offers.map((o) => {
            const expired = o.validTo < today;
            return (
              <article className="panel" key={o.id}>
                <div className="row-between" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{o.name}</h3>
                      <span className="badge badge-accent">{o.percent}% off</span>
                      <span className="badge mono">{o.code}</span>
                      {o.active ? (expired ? <span className="badge badge-amber">Expired</span> : <span className="badge badge-green">Active</span>) : <span className="badge badge-red">Inactive</span>}
                    </div>
                    {o.description && <p className="muted" style={{ fontSize: '0.86rem', margin: '6px 0 4px' }}>{o.description}</p>}
                    <div className="tiny muted">
                      {formatDate(o.validFrom)} → {formatDate(o.validTo)} · min stay {o.minNights} night{o.minNights > 1 ? 's' : ''} · {o.advanceDays > 0 ? `book ${o.advanceDays}+ days ahead` : 'no advance-booking rule'} ·{' '}
                      {o.roomTypes && o.roomTypes.length > 0 ? o.roomTypes.map(rtName).join(', ') : 'all room types'}
                    </div>
                  </div>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setModal({ type: 'edit', offer: o })}><Pencil size={14} /> Edit</button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modal && (
        <OfferModal
          initial={modal.type === 'edit' ? modal.offer : null}
          roomTypes={roomTypes}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            load();
          }}
        />
      )}
    </>
  );
}

export default function RoomsRates() {
  const [tab, setTab] = useState('types');
  const [roomTypes, setRoomTypes] = useState([]);

  useEffect(() => {
    api
      .get('/api/staff/room-types')
      .then((res) => setRoomTypes(res.data.roomTypes || []))
      .catch(() => {});
  }, [tab]);

  return (
    <>
      <div className="staff-topbar">
        <div>
          <div className="eyebrow">Hotel setup</div>
          <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.2rem)', marginBottom: 4 }}>Rooms &amp; rates</h1>
          <p className="muted" style={{ margin: 0 }}>Manage room types, nightly rates, physical rooms and offers for this hotel.</p>
        </div>
      </div>

      <div className="tabs" role="tablist" style={{ marginBottom: 18 }}>
        <button type="button" role="tab" aria-selected={tab === 'types'} className={tab === 'types' ? 'active' : ''} onClick={() => setTab('types')}>Room types &amp; rooms</button>
        <button type="button" role="tab" aria-selected={tab === 'offers'} className={tab === 'offers' ? 'active' : ''} onClick={() => setTab('offers')}>Offers</button>
      </div>

      {tab === 'types' ? <RoomTypesTab /> : <OffersTab roomTypes={roomTypes} />}
    </>
  );
}
