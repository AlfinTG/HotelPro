import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api, { errorMessage } from '../../utils/api';
import { EmptyState, ErrorNote, PageLoader } from '../../components/ui';
import { formatINR, formatINRCompact, formatNumber, todayISTClient } from '../../utils/format';

function defaultRange() {
  const today = todayISTClient();
  const [y, m] = today.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 6, 1)).toISOString().slice(0, 10);
  return { from: start, to: today };
}

function monthStart(today) {
  return `${today.slice(0, 8)}01`;
}

function Stat({ label, value, sub }) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

function ChartTip({ active, payload, label, money }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div style={{ background: 'var(--ink)', color: '#fff', padding: '9px 12px', borderRadius: 9, fontSize: '0.8rem', boxShadow: 'var(--shadow-md)' }}>
      <strong>{label}</strong>
      {payload.map((p) => (
        <div key={p.dataKey}>
          {p.name}: {money ? formatINR(p.value) : `${p.value}%`}
        </div>
      ))}
    </div>
  );
}

export default function Reports() {
  const today = todayISTClient();
  const def = defaultRange();
  const [from, setFrom] = useState(def.from);
  const [to, setTo] = useState(def.to);
  const [applied, setApplied] = useState(def);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/api/staff/reports', { params: applied });
      setData(res.data);
    } catch (err) {
      setError(errorMessage(err, 'Could not load the report.'));
    } finally {
      setLoading(false);
    }
  }, [applied]);

  useEffect(() => {
    load();
  }, [load]);

  const apply = (e) => {
    e.preventDefault();
    if (!from || !to) {
      setError('Choose both dates.');
      return;
    }
    if (from > to) {
      setError('The start date must be on or before the end date.');
      return;
    }
    setError('');
    setApplied({ from, to });
  };

  const preset = (range) => {
    setFrom(range.from);
    setTo(range.to);
    setError('');
    setApplied(range);
  };

  const monthly = (data && data.monthly) || [];
  const byRoomType = (data && data.byRoomType) || [];
  const summary = data && data.summary;

  return (
    <>
      <div className="staff-topbar">
        <div>
          <div className="eyebrow">Performance</div>
          <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.2rem)', marginBottom: 4 }}>Reports</h1>
          <p className="muted" style={{ margin: 0 }}>Occupancy, room revenue and ADR for {data ? data.hotel.name : 'this hotel'}, calculated from real booking records in the demo database.</p>
        </div>
      </div>

      <form className="panel" onSubmit={apply} style={{ marginBottom: 16 }}>
        <div className="row report-filters" style={{ alignItems: 'flex-end' }}>
          <div className="field" style={{ minWidth: 140, flex: 1 }}>
            <label htmlFor="rep-from">From (night of)</label>
            <input id="rep-from" type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="field" style={{ minWidth: 140, flex: 1 }}>
            <label htmlFor="rep-to">To (night of)</label>
            <input id="rep-to" type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary" style={{ height: 42 }}>Run report</button>
          <div className="row" style={{ gap: 6, marginLeft: 'auto' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => preset(defaultRange())}>Last 6 months</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => preset({ from: monthStart(today), to: today })}>This month</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => preset({ from: shiftDays(today, -29), to: today })}>Last 30 nights</button>
          </div>
        </div>
        <div className="tiny muted" style={{ marginTop: 8 }}>
          Range covers nights from {applied.from} to {applied.to} inclusive (max 366 nights).
        </div>
      </form>

      <ErrorNote message={error} />

      {loading && !data ? (
        <PageLoader label="Crunching report numbers…" />
      ) : !data ? null : (
        <div className="stack-lg">
          <div className="stat-grid">
            <Stat label="Occupancy" value={`${summary.occupancyRate}%`} sub={`${formatNumber(summary.soldRoomNights)} of ${formatNumber(summary.availableRoomNights)} room-nights`} />
            <Stat label="Room revenue" value={formatINRCompact(summary.roomRevenue)} sub={`${formatINR(summary.roomRevenue)} excl. GST`} />
            <Stat label="ADR" value={formatINR(summary.adr)} sub="Room revenue ÷ sold room-nights" />
            <Stat label="GST collected (demo)" value={formatINRCompact(summary.taxCollected)} sub="12% / 18% per night" />
            <Stat label="Total billed" value={formatINRCompact(summary.totalBilled)} sub="Room revenue + GST" />
            <Stat label="Rooms / nights" value={`${summary.totalRooms} · ${summary.totalNights}`} sub="All physical rooms count for occupancy" />
          </div>

          <div className="grid-2">
            <section className="panel">
              <div className="panel-head">
                <h3>Room revenue by month</h3>
                <span className="tiny muted">Excluding GST</span>
              </div>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthly} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#66736c' }} tickLine={false} axisLine={{ stroke: '#e6dfd3' }} />
                    <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#66736c' }} tickLine={false} axisLine={false} width={62} />
                    <Tooltip content={<ChartTip money />} cursor={{ fill: 'rgba(20,38,31,0.05)' }} />
                    <Bar dataKey="roomRevenue" name="Room revenue" fill="#c4552b" radius={[6, 6, 0, 0]} maxBarSize={46} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h3>Occupancy by month</h3>
                <span className="tiny muted">Sold room-nights ÷ available</span>
              </div>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthly} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#66736c' }} tickLine={false} axisLine={{ stroke: '#e6dfd3' }} />
                    <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: '#66736c' }} tickLine={false} axisLine={false} width={46} />
                    <Tooltip content={<ChartTip />} />
                    <Line type="monotone" dataKey="occupancyRate" name="Occupancy" stroke="#1f6f4a" strokeWidth={2.5} dot={{ r: 3.5, fill: '#1f6f4a' }} activeDot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="panel-head">
              <h3>Month by month</h3>
              <span className="tiny muted">Months are clipped to the selected range</span>
            </div>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th style={{ textAlign: 'right' }}>Sold room-nights</th>
                    <th style={{ textAlign: 'right' }}>Available</th>
                    <th style={{ textAlign: 'right' }}>Occupancy</th>
                    <th style={{ textAlign: 'right' }}>Room revenue</th>
                    <th style={{ textAlign: 'right' }}>ADR</th>
                    <th style={{ textAlign: 'right' }}>GST</th>
                    <th style={{ textAlign: 'right' }}>Total billed</th>
                  </tr>
                </thead>
                <tbody>
                  {monthly.map((m) => (
                    <tr key={m.month}>
                      <td data-label="Month"><strong>{m.label}</strong></td>
                      <td data-label="Sold nights" style={{ textAlign: 'right' }}>{formatNumber(m.soldRoomNights)}</td>
                      <td data-label="Available" style={{ textAlign: 'right' }}>{formatNumber(m.availableRoomNights)}</td>
                      <td data-label="Occupancy" style={{ textAlign: 'right' }}>{m.occupancyRate}%</td>
                      <td data-label="Room revenue" style={{ textAlign: 'right' }}>{formatINR(m.roomRevenue)}</td>
                      <td data-label="ADR" style={{ textAlign: 'right' }}>{formatINR(m.adr)}</td>
                      <td data-label="GST" style={{ textAlign: 'right' }}>{formatINR(m.taxCollected)}</td>
                      <td data-label="Total billed" style={{ textAlign: 'right' }}>{formatINR(m.totalBilled)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h3>By room type</h3>
              <span className="tiny muted">Room revenue excluding GST</span>
            </div>
            {byRoomType.length === 0 ? (
              <EmptyState title="No counted stays in this range" text="Confirmed, checked-in and checked-out bookings with nights inside the range will appear here." />
            ) : (
              <>
                <div className="chart-box" style={{ height: 220, marginBottom: 14 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={byRoomType} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd3" horizontal={false} />
                      <XAxis type="number" tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#66736c' }} tickLine={false} axisLine={false} />
                      <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 11, fill: '#31453c' }} tickLine={false} axisLine={false} />
                      <Tooltip content={<ChartTip money />} cursor={{ fill: 'rgba(20,38,31,0.05)' }} />
                      <Bar dataKey="roomRevenue" name="Room revenue" fill="#b8862f" radius={[0, 6, 6, 0]} maxBarSize={26} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="table-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th>Room type</th>
                        <th style={{ textAlign: 'right' }}>Sold room-nights</th>
                        <th style={{ textAlign: 'right' }}>Room revenue</th>
                        <th style={{ textAlign: 'right' }}>ADR</th>
                        <th style={{ textAlign: 'right' }}>GST</th>
                        <th style={{ textAlign: 'right' }}>Total billed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {byRoomType.map((t) => (
                        <tr key={t.roomTypeId}>
                          <td data-label="Room type"><strong>{t.name}</strong></td>
                          <td data-label="Sold room-nights" style={{ textAlign: 'right' }}>{formatNumber(t.soldRoomNights)}</td>
                          <td data-label="Room revenue" style={{ textAlign: 'right' }}>{formatINR(t.roomRevenue)}</td>
                          <td data-label="ADR" style={{ textAlign: 'right' }}>{formatINR(t.adr)}</td>
                          <td data-label="GST" style={{ textAlign: 'right' }}>{formatINR(t.taxCollected)}</td>
                          <td data-label="Total billed" style={{ textAlign: 'right' }}>{formatINR(t.totalBilled)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section className="panel report-notes">
            <strong style={{ color: 'var(--ink)' }}>How these numbers are defined</strong>
            <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
              <li>Counted bookings: confirmed, checked-in and checked-out. Pending and cancelled bookings are left out.</li>
              <li>Sold room-nights: one for each night of a counted stay that falls inside the range.</li>
              <li>Room revenue excludes GST. ADR = room revenue ÷ sold room-nights.</li>
              <li>Occupancy = sold room-nights ÷ (all physical rooms × nights in range). Rooms in maintenance still count as rooms in the denominator.</li>
              <li>All figures come from the demo database and include seeded sample history.</li>
            </ul>
          </section>
        </div>
      )}
    </>
  );
}

function shiftDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
