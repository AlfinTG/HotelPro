const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { computeHotelReport } = require('../services/reports');
const { computeQuote } = require('../utils/pricing');
const { generateBookingReference, generatePaymentReference, invoiceNumberFor } = require('../utils/references');

let server;
let baseUrl;

async function makeStay({ hotel, roomType, room, status, checkIn, checkOut, offer, guestName = 'Report Guest' }) {
  const quote = computeQuote({ baseRate: roomType.baseRate, checkIn, checkOut, offer });
  const reference = generateBookingReference();
  return h.models.Booking.create({
    reference,
    invoiceNumber: invoiceNumberFor(reference),
    hotel: hotel._id,
    roomType: roomType._id,
    room: room._id,
    guest: { name: guestName, email: 'report.guest@test.hotelpro.demo', phone: '9000001234' },
    checkIn: h.parseDateOnly(checkIn),
    checkOut: h.parseDateOnly(checkOut),
    nights: quote.nightCount,
    adults: 2,
    children: 0,
    price: {
      currency: 'INR',
      baseRate: roomType.baseRate,
      lines: quote.lines.map((l) => ({ ...l, date: h.parseDateOnly(l.date) })),
      roomSubtotal: quote.roomSubtotal,
      discountTotal: quote.discountTotal,
      taxTotal: quote.taxTotal,
      total: quote.total,
    },
    offer: offer ? { offerId: null, code: offer.code, name: offer.name, percent: offer.percent } : undefined,
    status,
    source: 'online',
    payment: { method: 'demo_online', status: 'demo_paid', reference: generatePaymentReference(), paidAt: new Date() },
    history: [{ status, at: new Date(), byRole: 'staff', note: 'Report fixture' }],
  });
}

describe('Hotel reports', () => {
  let hotel;
  let roomTypeA;
  let roomTypeB;
  let roomsA;
  let roomsB;
  let staffUser;

  before(async () => {
    await h.connectTestDb();
    ({ server, baseUrl } = await h.startHttp());
  });
  after(async () => {
    await h.stopHttp(server);
    await h.disconnectTestDb();
  });

  beforeEach(async () => {
    await h.clearTestDb();
    hotel = await h.createHotel({ name: 'Report Hotel', slug: 'report-hotel' });
    roomTypeA = await h.createRoomType(hotel, { name: 'Deluxe Room', baseRate: 5000, maxGuests: 2 });
    roomTypeB = await h.createRoomType(hotel, { name: 'Suite', baseRate: 9000, maxGuests: 3 });
    roomsA = await h.createRooms(hotel, roomTypeA, ['101', '102']);
    roomsB = await h.createRooms(hotel, roomTypeB, ['201']);
    staffUser = await h.createUser({ role: 'staff', hotel: hotel._id });

    const offer = { code: 'ADV10', name: 'Advance Saver', percent: 10 };
    // Counted: 2 nights Deluxe @5000 (12% GST)
    await makeStay({ hotel, roomType: roomTypeA, room: roomsA[0], status: 'checked_out', checkIn: '2026-03-10', checkOut: '2026-03-12' });
    // Counted: 2 nights Suite @9000 with 10% offer -> taxable 8100, GST 18% = 1458
    await makeStay({ hotel, roomType: roomTypeB, room: roomsB[0], status: 'confirmed', checkIn: '2026-03-12', checkOut: '2026-03-14', offer });
    // Counted: stay crosses month boundary; only 2026-03-01 falls in March (Summit? Suite @9000, 12% GST)
    await makeStay({ hotel, roomType: roomTypeB, room: roomsB[0], status: 'checked_out', checkIn: '2026-02-27', checkOut: '2026-03-02' });
    // Excluded: cancelled
    await makeStay({ hotel, roomType: roomTypeA, room: roomsA[0], status: 'cancelled', checkIn: '2026-03-20', checkOut: '2026-03-22' });
    // Excluded: pending
    await makeStay({ hotel, roomType: roomTypeA, room: roomsA[0], status: 'pending', checkIn: '2026-03-25', checkOut: '2026-03-27' });
  });

  test('summary counts only confirmed, checked-in and checked-out room-nights inside the range', async () => {
    const report = await computeHotelReport({
      hotelId: new h.mongoose.Types.ObjectId(String(hotel._id)),
      from: '2026-03-01',
      to: '2026-03-31',
    });
    const s = report.summary;
    assert.equal(s.totalRooms, 3);
    assert.equal(s.totalNights, 31);
    assert.equal(s.availableRoomNights, 93);
    assert.equal(s.soldRoomNights, 5); // 2 + 2 + 1
    assert.equal(s.occupancyRate, 5.38); // 5 / 93 * 100 rounded to 2 decimals
    assert.equal(s.roomRevenue, 35200); // 10000 + 16200 + 9000
    assert.equal(s.taxCollected, 5736); // 1200 + 2916 + 1620 (Suite 9000 is in the 18% slab)
    assert.equal(s.totalBilled, 40936);
    assert.equal(s.adr, 7040); // 35200 / 5
  });

  test('monthly series fills every month in the range and calculates occupancy and ADR', async () => {
    const report = await computeHotelReport({
      hotelId: new h.mongoose.Types.ObjectId(String(hotel._id)),
      from: '2026-02-01',
      to: '2026-03-31',
    });
    assert.deepEqual(report.monthly.map((m) => m.month), ['2026-02', '2026-03']);
    const feb = report.monthly[0];
    const mar = report.monthly[1];
    assert.equal(feb.label, 'Feb 2026');
    assert.equal(feb.soldRoomNights, 2); // 27 and 28 Feb
    assert.equal(feb.availableRoomNights, 3 * 28);
    assert.equal(feb.roomRevenue, 18000);
    assert.equal(feb.taxCollected, 3240);
    assert.equal(feb.adr, 9000);
    assert.equal(mar.soldRoomNights, 5);
    assert.equal(mar.availability, undefined);
    assert.equal(mar.availableRoomNights, 93);
    assert.equal(mar.roomRevenue, 35200);
  });

  test('revenue by room type is grouped and sorted by room revenue', async () => {
    const report = await computeHotelReport({
      hotelId: new h.mongoose.Types.ObjectId(String(hotel._id)),
      from: '2026-03-01',
      to: '2026-03-31',
    });
    assert.equal(report.byRoomType.length, 2);
    assert.equal(report.byRoomType[0].name, 'Suite');
    assert.equal(report.byRoomType[0].roomRevenue, 25200);
    assert.equal(report.byRoomType[0].soldRoomNights, 3);
    assert.equal(report.byRoomType[0].adr, 8400);
    assert.equal(report.byRoomType[1].name, 'Deluxe Room');
    assert.equal(report.byRoomType[1].roomRevenue, 10000);
    assert.equal(report.byRoomType[1].soldRoomNights, 2);
    assert.equal(report.byRoomType[1].adr, 5000);
  });

  test('a range with no stays returns zeros, not NaN', async () => {
    const report = await computeHotelReport({
      hotelId: new h.mongoose.Types.ObjectId(String(hotel._id)),
      from: '2025-01-01',
      to: '2025-01-31',
    });
    assert.equal(report.summary.soldRoomNights, 0);
    assert.equal(report.summary.occupancyRate, 0);
    assert.equal(report.summary.adr, 0);
    assert.equal(report.summary.roomRevenue, 0);
    assert.equal(report.monthly.length, 1);
    assert.equal(report.byRoomType.length, 0);
  });

  test('reports API returns the same numbers for the hotel staff', async () => {
    const res = await h.api(baseUrl, 'GET', '/api/staff/reports?from=2026-03-01&to=2026-03-31', {
      token: staffUser.token,
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.summary.soldRoomNights, 5);
    assert.equal(res.data.summary.roomRevenue, 35200);
    assert.equal(res.data.byRoomType[0].name, 'Suite');
    assert.equal(res.data.hotel.name, 'Report Hotel');

    const invalid = await h.api(baseUrl, 'GET', '/api/staff/reports?from=bad&to=2026-03-31', {
      token: staffUser.token,
    });
    assert.equal(invalid.status, 400);
  });
});
