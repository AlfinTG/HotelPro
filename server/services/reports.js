const Booking = require('../models/Booking');
const Room = require('../models/Room');
const { parseDateOnly, diffDays, addDays, monthKey } = require('../utils/dates');
const { round2 } = require('../utils/pricing');

const REVENUE_STATUSES = ['confirmed', 'checked_in', 'checked_out'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Hotel performance report for a date range (inclusive night dates).
 *
 * Definitions:
 *  - Counted bookings: confirmed, checked_in and checked_out (not cancelled, not pending).
 *  - Sold room-nights: one per night of a counted booking that falls inside the range.
 *  - Room revenue: sum of nightly taxable room value (base rate minus offer discount), excluding GST.
 *  - GST collected: sum of nightly GST.
 *  - Total billed: room revenue + GST.
 *  - Occupancy rate: sold room-nights / (all physical rooms in the hotel x nights in range).
 *  - Average nightly rate (ADR): room revenue / sold room-nights.
 */
async function computeHotelReport({ hotelId, from, to }) {
  const fromDate = parseDateOnly(from);
  const toDate = parseDateOnly(to);
  if (!fromDate || !toDate) throw new Error('Invalid report dates');
  if (toDate < fromDate) throw new Error('Report end date must be on or after start date');

  const totalNights = diffDays(from, to) + 1;
  const totalRooms = await Room.countDocuments({ hotel: hotelId });

  const rows = await Booking.aggregate([
    {
      $match: {
        hotel: hotelId,
        status: { $in: REVENUE_STATUSES },
        checkIn: { $lte: toDate },
        checkOut: { $gt: fromDate },
      },
    },
    { $unwind: '$price.lines' },
    { $match: { 'price.lines.date': { $gte: fromDate, $lte: toDate } } },
    {
      $group: {
        _id: {
          roomType: '$roomType',
          month: { $dateToString: { format: '%Y-%m', date: '$price.lines.date' } },
        },
        roomRevenue: { $sum: '$price.lines.taxable' },
        taxCollected: { $sum: '$price.lines.gstAmount' },
        totalBilled: { $sum: '$price.lines.total' },
        soldRoomNights: { $sum: 1 },
      },
    },
  ]);

  const roomTypes = await require('../models/RoomType')
    .find({ hotel: hotelId })
    .select('name')
    .lean();
  const roomTypeNames = new Map(roomTypes.map((rt) => [String(rt._id), rt.name]));

  // Months covered by the range
  const months = [];
  const daysInMonthInRange = new Map();
  for (let i = 0; i < totalNights; i += 1) {
    const key = monthKey(addDays(from, i));
    if (!daysInMonthInRange.has(key)) {
      daysInMonthInRange.set(key, 0);
      months.push(key);
    }
    daysInMonthInRange.set(key, daysInMonthInRange.get(key) + 1);
  }

  const monthStats = new Map(
    months.map((key) => [
      key,
      {
        month: key,
        roomRevenue: 0,
        taxCollected: 0,
        totalBilled: 0,
        soldRoomNights: 0,
      },
    ])
  );
  const typeStats = new Map();

  for (const row of rows) {
    const m = monthStats.get(row._id.month);
    if (m) {
      m.roomRevenue += row.roomRevenue;
      m.taxCollected += row.taxCollected;
      m.totalBilled += row.totalBilled;
      m.soldRoomNights += row.soldRoomNights;
    }
    const typeId = String(row._id.roomType);
    if (!typeStats.has(typeId)) {
      typeStats.set(typeId, {
        roomTypeId: typeId,
        name: roomTypeNames.get(typeId) || 'Room type',
        roomRevenue: 0,
        taxCollected: 0,
        totalBilled: 0,
        soldRoomNights: 0,
      });
    }
    const t = typeStats.get(typeId);
    t.roomRevenue += row.roomRevenue;
    t.taxCollected += row.taxCollected;
    t.totalBilled += row.totalBilled;
    t.soldRoomNights += row.soldRoomNights;
  }

  const monthly = months.map((key) => {
    const m = monthStats.get(key);
    const availableNights = totalRooms * daysInMonthInRange.get(key);
    const monthIndex = Number(key.slice(5, 7)) - 1;
    return {
      month: key,
      label: `${MONTH_NAMES[monthIndex]} ${key.slice(0, 4)}`,
      roomRevenue: round2(m.roomRevenue),
      taxCollected: round2(m.taxCollected),
      totalBilled: round2(m.totalBilled),
      soldRoomNights: m.soldRoomNights,
      availableRoomNights: availableNights,
      occupancyRate: availableNights > 0 ? round2((m.soldRoomNights / availableNights) * 100) : 0,
      adr: m.soldRoomNights > 0 ? round2(m.roomRevenue / m.soldRoomNights) : 0,
    };
  });

  const byRoomType = [...typeStats.values()]
    .map((t) => ({
      ...t,
      roomRevenue: round2(t.roomRevenue),
      taxCollected: round2(t.taxCollected),
      totalBilled: round2(t.totalBilled),
      adr: t.soldRoomNights > 0 ? round2(t.roomRevenue / t.soldRoomNights) : 0,
    }))
    .sort((a, b) => b.roomRevenue - a.roomRevenue);

  const roomRevenue = round2(monthly.reduce((s, m) => s + m.roomRevenue, 0));
  const taxCollected = round2(monthly.reduce((s, m) => s + m.taxCollected, 0));
  const totalBilled = round2(monthly.reduce((s, m) => s + m.totalBilled, 0));
  const soldRoomNights = monthly.reduce((s, m) => s + m.soldRoomNights, 0);
  const availableRoomNights = totalRooms * totalNights;

  return {
    from,
    to,
    summary: {
      totalNights,
      totalRooms,
      availableRoomNights,
      soldRoomNights,
      occupancyRate: availableRoomNights > 0 ? round2((soldRoomNights / availableRoomNights) * 100) : 0,
      roomRevenue,
      taxCollected,
      totalBilled,
      adr: soldRoomNights > 0 ? round2(roomRevenue / soldRoomNights) : 0,
    },
    monthly,
    byRoomType,
  };
}

module.exports = { computeHotelReport, REVENUE_STATUSES };
