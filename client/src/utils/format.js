const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const inrCompact = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

export function formatINR(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return inr.format(Number(value));
}

export function formatINRCompact(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return inrCompact.format(Number(value));
}

export function formatNumber(value) {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('en-IN').format(Number(value));
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function formatDateShort(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Today's calendar date in India as YYYY-MM-DD (same rule as the server). */
export function todayISTClient() {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

export function addDaysISO(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  const a = new Date(`${checkIn}T00:00:00Z`);
  const b = new Date(`${checkOut}T00:00:00Z`);
  return Math.max(0, Math.round((b - a) / 86400000));
}

export const BOOKING_STATUS_LABELS = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  checked_in: 'Checked in',
  checked_out: 'Checked out',
  cancelled: 'Cancelled',
};

export const BOOKING_STATUS_TONES = {
  pending: 'amber',
  confirmed: 'blue',
  checked_in: 'green',
  checked_out: 'dark',
  cancelled: 'red',
};

export function paymentStatusLabel(status) {
  return (
    {
      pending: 'Payment pending',
      demo_paid: 'Demo paid',
      refunded_demo: 'Demo refunded',
      not_collected: 'Not collected',
    }[status] || status
  );
}

export function paymentMethodLabel(method) {
  return method === 'demo_online' ? 'Demo online payment' : 'Pay at hotel';
}

export const ROOM_STATUS_LABELS = {
  clean: 'Clean',
  dirty: 'Dirty',
  occupied: 'Occupied',
  maintenance: 'Maintenance',
};

export function initials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}
