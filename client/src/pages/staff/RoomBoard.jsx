import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Wrench } from 'lucide-react';
import api, { errorMessage } from '../../utils/api';
import { useToast } from '../../context/ToastContext';
import { EmptyState, ErrorNote, Modal, PageLoader, Spinner } from '../../components/ui';
import { formatDate } from '../../utils/format';

const COLUMNS = [
  { key: 'clean', title: 'Clean & free', badge: 'badge-green' },
  { key: 'dirty', title: 'Needs cleaning', badge: 'badge-amber' },
  { key: 'occupied', title: 'Occupied', badge: 'badge-blue' },
  { key: 'maintenance', title: 'Maintenance', badge: 'badge-red' },
];

export default function RoomBoard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [maintRoom, setMaintRoom] = useState(null);
  const [maintNote, setMaintNote] = useState('');
  const [maintBusy, setMaintBusy] = useState(false);
  const [maintError, setMaintError] = useState('');
  const toast = useToast();

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/api/staff/rooms/board');
      setData(res.data);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not load the room board.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setHousekeeping = async (room, status) => {
    setBusyId(room.id);
    try {
      const res = await api.patch(`/api/staff/rooms/${room.id}/housekeeping`, { status });
      toast.success(res.data.message);
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const clearMaintenance = async (room) => {
    setBusyId(room.id);
    try {
      const res = await api.patch(`/api/staff/rooms/${room.id}/maintenance`, { active: false });
      toast.success(res.data.message);
      await load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const submitMaintenance = async (e) => {
    e.preventDefault();
    setMaintBusy(true);
    setMaintError('');
    try {
      const res = await api.patch(`/api/staff/rooms/${maintRoom.id}/maintenance`, { active: true, note: maintNote });
      toast.success(res.data.message);
      setMaintRoom(null);
      setMaintNote('');
      await load(true);
    } catch (err) {
      setMaintError(errorMessage(err));
    } finally {
      setMaintBusy(false);
    }
  };

  if (loading) return <PageLoader label="Loading room board…" />;
  if (error && !data) return <ErrorNote message={error} />;

  const { rooms, counts, today, hotel } = data;

  return (
    <>
      <div className="staff-topbar">
        <div>
          <div className="eyebrow">Housekeeping · {formatDate(today)}</div>
          <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.2rem)', marginBottom: 4 }}>Room board</h1>
          <p className="muted" style={{ margin: 0 }}>
            Live status for {hotel.name}. Occupied rooms are controlled from the front desk: check the guest out, then the room becomes dirty.
          </p>
        </div>
        <Link to="/staff" className="btn btn-outline">Front desk</Link>
      </div>

      <ErrorNote message={error} />

      <div className="stat-grid" style={{ marginBottom: 20 }}>
        <div className="stat-card"><div className="stat-label">Clean &amp; free</div><div className="stat-value">{counts.clean}</div></div>
        <div className="stat-card"><div className="stat-label">Needs cleaning</div><div className="stat-value">{counts.dirty}</div></div>
        <div className="stat-card"><div className="stat-label">Occupied</div><div className="stat-value">{counts.occupied}</div></div>
        <div className="stat-card"><div className="stat-label">Maintenance</div><div className="stat-value">{counts.maintenance}</div></div>
      </div>

      {rooms.length === 0 ? (
        <EmptyState title="No rooms yet" text="Add rooms and room types from Rooms & rates." action={<Link to="/staff/rooms" className="btn btn-primary">Go to Rooms &amp; rates</Link>} />
      ) : (
        <div className="board-grid">
          {COLUMNS.map((col) => {
            const items = rooms.filter((r) => r.boardStatus === col.key);
            return (
              <div className="board-col" key={col.key}>
                <div className="board-col-head">
                  <span>{col.title}</span>
                  <span className={`badge ${col.badge}`}>{items.length}</span>
                </div>
                {items.length === 0 && <div className="tiny muted" style={{ padding: '6px 2px' }}>No rooms</div>}
                {items.map((room) => (
                  <div className="room-tile" key={room.id}>
                    <div className="room-tile-head">
                      <span className="room-tile-num">Room {room.roomNumber}</span>
                      <span className="tiny muted">Floor {room.floor}</span>
                    </div>
                    <div className="tiny muted">{room.roomType.name}</div>
                    {room.occupied && room.guest && (
                      <div style={{ marginTop: 6 }}>
                        <div className="guest-name">{room.guest.name}</div>
                        <div className="tiny muted">Until {formatDate(room.guest.checkOut)} · {room.guest.reference}</div>
                      </div>
                    )}
                    {room.maintenance.active && (
                      <div className="tiny muted" style={{ marginTop: 6 }}>
                        {room.maintenance.note || 'Under maintenance'}
                      </div>
                    )}
                    <div className="room-tile-actions">
                      {!room.occupied && !room.maintenance.active && room.housekeeping === 'dirty' && (
                        <button type="button" className="btn btn-primary btn-sm" disabled={busyId === room.id} onClick={() => setHousekeeping(room, 'clean')}>
                          {busyId === room.id ? <Spinner light /> : <Sparkles size={14} />} Mark clean
                        </button>
                      )}
                      {!room.occupied && !room.maintenance.active && room.housekeeping === 'clean' && (
                        <button type="button" className="btn btn-outline btn-sm" disabled={busyId === room.id} onClick={() => setHousekeeping(room, 'dirty')}>
                          {busyId === room.id ? <Spinner /> : <Sparkles size={14} />} Mark dirty
                        </button>
                      )}
                      {!room.occupied && !room.maintenance.active && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={busyId === room.id}
                          onClick={() => {
                            setMaintRoom(room);
                            setMaintNote('');
                            setMaintError('');
                          }}
                        >
                          <Wrench size={14} /> Maintenance
                        </button>
                      )}
                      {room.maintenance.active && (
                        <button type="button" className="btn btn-outline btn-sm" disabled={busyId === room.id} onClick={() => clearMaintenance(room)}>
                          {busyId === room.id ? <Spinner /> : <Wrench size={14} />} End maintenance
                        </button>
                      )}
                      {room.occupied && (
                        <span className="tiny muted">Check-out happens at the front desk.</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {maintRoom && (
        <Modal
          title={`Put room ${maintRoom.roomNumber} in maintenance?`}
          onClose={() => setMaintRoom(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setMaintRoom(null)}>Cancel</button>
              <button type="submit" form="maint-form" className="btn btn-danger" disabled={maintBusy}>
                {maintBusy ? <Spinner light /> : <Wrench size={15} />} Start maintenance
              </button>
            </>
          }
        >
          <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
            The room stays out of sale until maintenance is ended. Rooms with current or upcoming bookings cannot go into maintenance — move or cancel those bookings first.
          </p>
          <ErrorNote message={maintError} />
          <form id="maint-form" className="field" onSubmit={submitMaintenance}>
            <label htmlFor="maint-note">Note for the team (optional)</label>
            <input id="maint-note" value={maintNote} onChange={(e) => setMaintNote(e.target.value)} maxLength={300} placeholder="e.g. AC repair, bathroom leak" />
          </form>
        </Modal>
      )}
    </>
  );
}
