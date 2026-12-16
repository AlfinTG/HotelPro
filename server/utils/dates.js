/**
 * Date helpers for hotel stays.
 * Stay dates are calendar dates without a time: stored as UTC midnight and
 * passed through the API as "YYYY-MM-DD" strings.
 * "Today" for hotel logic is the India Standard Time (UTC+5:30) calendar date.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Parse "YYYY-MM-DD" into a UTC-midnight Date. Returns null for bad input. */
function parseDateOnly(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return null;
  const d = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return null;
  if (d.toISOString().slice(0, 10) !== value) return null;
  return d;
}

/** Format a Date (or date string) as "YYYY-MM-DD". */
function formatDateOnly(value) {
  const d = value instanceof Date ? value : parseDateOnly(value);
  if (!d || Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/** Today's calendar date in India as "YYYY-MM-DD". */
function todayIST(now = new Date()) {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Add a number of days to a "YYYY-MM-DD" string. */
function addDays(dateStr, days) {
  const d = parseDateOnly(dateStr);
  if (!d) throw new Error(`Invalid date: ${dateStr}`);
  d.setUTCDate(d.getUTCDate() + days);
  return formatDateOnly(d);
}

/** Whole days from dateA to dateB (can be negative). */
function diffDays(dateA, dateB) {
  const a = parseDateOnly(dateA);
  const b = parseDateOnly(dateB);
  if (!a || !b) throw new Error('Invalid date for diffDays');
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

/** Count nights between check-in and check-out dates. */
function nightsBetween(checkIn, checkOut) {
  return diffDays(checkIn, checkOut);
}

/** Array of night dates ("YYYY-MM-DD") for a stay. Check-out day is not included. */
function eachNight(checkIn, checkOut) {
  const nights = nightsBetween(checkIn, checkOut);
  const out = [];
  for (let i = 0; i < nights; i += 1) out.push(addDays(checkIn, i));
  return out;
}

/** Convert a "YYYY-MM-DD" string to UTC-midnight Date for storage. */
function toUtcDate(dateStr) {
  return parseDateOnly(dateStr);
}

/** Month key "YYYY-MM" from a date string or Date. */
function monthKey(value) {
  const d = value instanceof Date ? value : parseDateOnly(value);
  return d.toISOString().slice(0, 7);
}

module.exports = {
  parseDateOnly,
  formatDateOnly,
  todayIST,
  addDays,
  diffDays,
  nightsBetween,
  eachNight,
  toUtcDate,
  monthKey,
};
