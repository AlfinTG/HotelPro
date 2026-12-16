const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { computeQuote } = require('../utils/pricing');
const { generateBookingReference, generatePaymentReference, invoiceNumberFor } = require('../utils/references');

let server;
let baseUrl;

describe('Hotel staff operations API', () => {
  let hotelA;
  let deluxe;
  let suite;
  let roomsA;
  let hotelB;
  let roomTypeB;
  let roomB;
  let staffA;
  let adminA;
  let adminB;
  let guest;
  let guest2;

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
    hotelA = await h.createHotel({ name: 'Alpha Grand', slug: 'alpha-grand' });
    deluxe = await h.createRoomType(hotelA, { name: 'Deluxe Room', baseRate: 5000, maxGuests: 2 });
    suite = await h.createRoomType(hotelA, { name: 'Suite', baseRate: 9000, maxGuests: 4 });
    roomsA = await h.createRooms(hotelA, deluxe, ['101', '102']);
    const suiteRooms = await h.createRooms(hotelA, suite, ['201', '202']);
    await h.models.Room.updateOne({ _id: suiteRooms[1]._id }, { 'maintenance.active': true, 'maintenance.note': 'Plumbing' });
    roomsA.push(...suiteRooms);

    hotelB = await h.createHotel({ name: 'Beta Inn', slug: 'beta-inn' });
    roomTypeB = await h.createRoomType(hotelB, { name: 'Standard Room', baseRate: 2000, maxGuests: 2 });
    [roomB] = await h.createRooms(hotelB, roomTypeB, ['101']);

    staffA = await h.createUser({ role: 'staff', hotel: hotelA._id, name: 'Neha Staff' });
    adminA = await h.createUser({ role: 'admin', hotel: hotelA._id, name: 'Aarav Admin' });
    adminB = await h.createUser({ role: 'admin', hotel: hotelB._id, name: 'Beta Admin' });
    guest = await h.createUser({ name: 'Riya Guest', email: 'riya@test.hotelpro.demo' });
    guest2 = await h.createUser({ name: 'Arjun Guest', email: 'arjun@test.hotelpro.demo' });
    await h.createOffer(hotelA, { code: 'ADV10', percent: 10 });
  });

  async function book({ token = guest.token, roomTypeId = deluxe._id, checkIn, checkOut, paymentMethod = 'demo_online', guestName = 'Riya Guest', guestEmail = guest.user.email, guestPhone = '9000001111', offerCode } = {}) {
    const d = h.futureDates(5, 2);
    const body = {
      roomTypeId: String(roomTypeId),
      checkIn: checkIn || d.checkIn,
      checkOut: checkOut || d.checkOut,
      ...h.guestPayload({ guestName, guestEmail, guestPhone }),
      paymentMethod,
    };
    if (offerCode) body.offerCode = offerCode;
    return h.api(baseUrl, 'POST', '/api/bookings', { token, body });
  }

  async function insertBooking({ room, roomType = deluxe, status = 'checked_in', checkIn, checkOut, name = 'In-house Guest', email = 'inhouse@test.hotelpro.demo' }) {
    const quote = computeQuote({ baseRate: roomType.baseRate, checkIn, checkOut });
    const reference = generateBookingReference();
    const doc = await h.models.Booking.create({
      reference,
      invoiceNumber: invoiceNumberFor(reference),
      hotel: hotelA._id,
      roomType: roomType._id,
      room: room._id,
      user: guest.user._id,
      guest: { name, email, phone: '9000003333' },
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
      status,
      source: 'online',
      payment: { method: 'demo_online', status: 'demo_paid', reference: generatePaymentReference(), paidAt: new Date() },
      history: [{ status, at: new Date(), byRole: 'staff', note: 'Test fixture' }],
    });
    if (['pending', 'confirmed', 'checked_in'].includes(status)) {
      await h.models.Room.updateOne(
        { _id: room._id },
        { $push: { currentBookings: { bookingId: doc._id, checkIn: doc.checkIn, checkOut: doc.checkOut } } }
      );
    }
    return doc;
  }

  test('access control: guests are blocked, staff only see their own hotel, admins manage users', async () => {
    const noToken = await h.api(baseUrl, 'GET', '/api/staff/dashboard/today');
    assert.equal(noToken.status, 401);

    const asGuest = await h.api(baseUrl, 'GET', '/api/staff/dashboard/today', { token: guest.token });
    assert.equal(asGuest.status, 403);

    const today = await h.api(baseUrl, 'GET', '/api/staff/dashboard/today', { token: staffA.token });
    assert.equal(today.status, 200);
    assert.equal(today.data.hotel.name, 'Alpha Grand');

    const bBooking = await book({
      token: guest2.token,
      roomTypeId: roomTypeB._id,
      guestName: 'Other Hotel Guest',
      guestEmail: guest2.user.email,
    });
    assert.equal(bBooking.status, 201);
    const crossView = await h.api(baseUrl, 'GET', `/api/staff/bookings/${bBooking.data.booking.id}`, { token: staffA.token });
    assert.equal(crossView.status, 404);
    const crossCancel = await h.api(baseUrl, 'POST', `/api/staff/bookings/${bBooking.data.booking.id}/cancel`, { token: staffA.token, body: {} });
    assert.equal(crossCancel.status, 404);

    const staffListAsStaff = await h.api(baseUrl, 'GET', '/api/staff/users', { token: staffA.token });
    assert.equal(staffListAsStaff.status, 403);
    const staffListAsAdmin = await h.api(baseUrl, 'GET', '/api/staff/users', { token: adminA.token });
    assert.equal(staffListAsAdmin.status, 200);
    const emails = staffListAsAdmin.data.users.map((u) => u.email).sort();
    assert.deepEqual(emails, [staffA.user.email, adminA.user.email].sort());
  });

  test('front desk today lists arrivals, departures, in-house guests and pending holds', async () => {
    const today = h.todayIST();
    const arrival = await book({ checkIn: today, checkOut: h.addDays(today, 2), guestName: 'Arrival Guest' });
    assert.equal(arrival.status, 201);
    const pending = await book({
      checkIn: h.addDays(today, 6),
      checkOut: h.addDays(today, 8),
      paymentMethod: 'pay_at_hotel',
      guestName: 'Pending Guest',
    });
    assert.equal(pending.status, 201);
    const departure = await insertBooking({
      room: roomsA[2], // suite 201
      roomType: suite,
      checkIn: h.addDays(today, -2),
      checkOut: today,
      name: 'Departing Guest',
    });

    const res = await h.api(baseUrl, 'GET', '/api/staff/dashboard/today', { token: staffA.token });
    assert.equal(res.status, 200);
    assert.equal(res.data.today, today);
    assert.ok(res.data.arrivals.some((b) => b.reference === arrival.data.booking.reference));
    assert.ok(res.data.pending.some((b) => b.reference === pending.data.booking.reference));
    assert.ok(res.data.departures.some((b) => b.reference === departure.reference));
    assert.ok(res.data.inHouse.some((b) => b.reference === departure.reference));
    assert.equal(res.data.summary.totalRooms, 4);
    assert.equal(res.data.summary.occupiedRooms, 1);
    assert.equal(res.data.summary.sellableRooms, 3);
  });

  test('pending booking can be confirmed by staff, which records the demo payment', async () => {
    const today = h.todayIST();
    const created = await book({
      checkIn: h.addDays(today, 6),
      checkOut: h.addDays(today, 8),
      paymentMethod: 'pay_at_hotel',
    });
    const id = created.data.booking.id;
    assert.equal(created.data.booking.status, 'pending');

    const guestAttempt = await h.api(baseUrl, 'POST', `/api/staff/bookings/${id}/confirm`, { token: guest.token });
    assert.equal(guestAttempt.status, 403);

    const confirmed = await h.api(baseUrl, 'POST', `/api/staff/bookings/${id}/confirm`, { token: staffA.token });
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.data.booking.status, 'confirmed');
    assert.equal(confirmed.data.booking.payment.status, 'demo_paid');
    assert.match(confirmed.data.booking.payment.reference, /^SIM-/);
    assert.ok(confirmed.data.booking.payment.paidAt);

    const again = await h.api(baseUrl, 'POST', `/api/staff/bookings/${id}/confirm`, { token: staffA.token });
    assert.equal(again.status, 409);

    const detail = await h.api(baseUrl, 'GET', `/api/staff/bookings/${id}`, { token: staffA.token });
    assert.equal(detail.status, 200);
    assert.equal(detail.data.booking.reference, created.data.booking.reference);
    assert.ok(detail.data.roomOptions.length >= 1);
  });

  test('check-in requires a clean room and a confirmed booking, then blocks repeat check-in', async () => {
    const today = h.todayIST();
    const created = await book({ checkIn: today, checkOut: h.addDays(today, 2), guestName: 'Asha Arrival' });
    const id = created.data.booking.id;
    assert.equal(created.data.booking.room.roomNumber, '101');

    // Pending pay-at-hotel cannot check in directly
    const pending = await book({
      checkIn: h.addDays(today, 5),
      checkOut: h.addDays(today, 7),
      paymentMethod: 'pay_at_hotel',
    });
    // Force its check-in attempt to be about dates: it is future, so expect 409
    const pendingCheckIn = await h.api(baseUrl, 'POST', `/api/staff/bookings/${pending.data.booking.id}/check-in`, {
      token: staffA.token,
      body: {},
    });
    assert.equal(pendingCheckIn.status, 409);

    // Room 101 becomes dirty
    const dirty = await h.api(baseUrl, 'PATCH', `/api/staff/rooms/${roomsA[0]._id}/housekeeping`, {
      token: staffA.token,
      body: { status: 'dirty' },
    });
    assert.equal(dirty.status, 200);
    assert.equal(dirty.data.room.housekeeping, 'dirty');

    const blocked = await h.api(baseUrl, 'POST', `/api/staff/bookings/${id}/check-in`, { token: staffA.token, body: {} });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.data.code, 'ROOM_DIRTY');
    assert.match(blocked.data.message, /dirty/i);

    const clean = await h.api(baseUrl, 'PATCH', `/api/staff/rooms/${roomsA[0]._id}/housekeeping`, {
      token: staffA.token,
      body: { status: 'clean', note: 'Fresh linen' },
    });
    assert.equal(clean.status, 200);

    const checkedIn = await h.api(baseUrl, 'POST', `/api/staff/bookings/${id}/check-in`, { token: staffA.token, body: {} });
    assert.equal(checkedIn.status, 200);
    assert.equal(checkedIn.data.booking.status, 'checked_in');
    assert.equal(checkedIn.data.booking.history.at(-1).status, 'checked_in');

    const repeat = await h.api(baseUrl, 'POST', `/api/staff/bookings/${id}/check-in`, { token: staffA.token, body: {} });
    assert.equal(repeat.status, 409);

    const dash = await h.api(baseUrl, 'GET', '/api/staff/dashboard/today', { token: staffA.token });
    assert.ok(dash.data.inHouse.some((b) => b.id === id));
    assert.ok(!dash.data.arrivals.some((b) => b.id === id));

    const board = await h.api(baseUrl, 'GET', '/api/staff/rooms/board', { token: staffA.token });
    const room101 = board.data.rooms.find((r) => r.roomNumber === '101');
    assert.equal(room101.boardStatus, 'occupied');
    assert.equal(room101.guest.name, 'Asha Arrival');
    assert.equal(board.data.counts.occupied, 1);
    assert.equal(board.data.counts.maintenance, 1);
  });

  test('check-in is refused before the check-in date', async () => {
    const today = h.todayIST();
    const created = await book({ checkIn: h.addDays(today, 3), checkOut: h.addDays(today, 5) });
    const res = await h.api(baseUrl, 'POST', `/api/staff/bookings/${created.data.booking.id}/check-in`, {
      token: staffA.token,
      body: {},
    });
    assert.equal(res.status, 409);
    assert.equal(res.data.code, 'CHECKIN_TOO_EARLY');

    const cancel = await h.api(baseUrl, 'POST', `/api/staff/bookings/${created.data.booking.id}/cancel`, {
      token: staffA.token,
      body: { reason: 'Test cancel' },
    });
    assert.equal(cancel.status, 200);

    const pendingCheckIn = await h.api(baseUrl, 'POST', `/api/staff/bookings/${created.data.booking.id}/check-in`, {
      token: staffA.token,
      body: {},
    });
    assert.equal(pendingCheckIn.status, 409);
  });

  test('check-in can move the guest to another free clean room of the same type', async () => {
    const today = h.todayIST();
    const created = await book({ checkIn: today, checkOut: h.addDays(today, 2) });
    const id = created.data.booking.id;
    assert.equal(created.data.booking.room.roomNumber, '101');

    // Dirty room 101, move guest to clean room 102 at check-in
    await h.api(baseUrl, 'PATCH', `/api/staff/rooms/${roomsA[0]._id}/housekeeping`, {
      token: staffA.token,
      body: { status: 'dirty' },
    });
    const res = await h.api(baseUrl, 'POST', `/api/staff/bookings/${id}/check-in`, {
      token: staffA.token,
      body: { roomId: String(roomsA[1]._id) },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.booking.status, 'checked_in');
    assert.equal(res.data.booking.room.roomNumber, '102');

    const oldRoom = await h.models.Room.findById(roomsA[0]._id);
    assert.equal(oldRoom.currentBookings.length, 0);
    const newRoom = await h.models.Room.findById(roomsA[1]._id);
    assert.equal(newRoom.currentBookings.length, 1);
  });

  test('check-out marks the booking checked out and the room dirty', async () => {
    const today = h.todayIST();
    const booking = await insertBooking({
      room: roomsA[2],
      roomType: suite,
      checkIn: h.addDays(today, -1),
      checkOut: h.addDays(today, 1),
    });
    const res = await h.api(baseUrl, 'POST', `/api/staff/bookings/${booking._id}/check-out`, { token: staffA.token, body: {} });
    assert.equal(res.status, 200);
    assert.equal(res.data.booking.status, 'checked_out');

    const room = await h.models.Room.findById(roomsA[2]._id);
    assert.equal(room.housekeeping, 'dirty');
    assert.equal(room.currentBookings.length, 0);

    const log = await h.models.Booking.db.collection('housekeepinglogs').findOne({ room: roomsA[2]._id, action: 'auto_checkout' });
    assert.ok(log);

    const again = await h.api(baseUrl, 'POST', `/api/staff/bookings/${booking._id}/check-out`, { token: staffA.token, body: {} });
    assert.equal(again.status, 409);
  });

  test('assign room validates room type, availability and maintenance', async () => {
    const d = h.futureDates(6, 2);
    const first = await book({ checkIn: d.checkIn, checkOut: d.checkOut });
    const second = await book({ token: guest2.token, checkIn: d.checkIn, checkOut: d.checkOut, guestName: 'Guest 2', guestEmail: guest2.user.email });
    assert.equal(first.data.booking.room.roomNumber, '101');
    assert.equal(second.data.booking.room.roomNumber, '102');

    const secondId = second.data.booking.id;
    const conflict = await h.api(baseUrl, 'POST', `/api/staff/bookings/${secondId}/assign-room`, {
      token: staffA.token,
      body: { roomId: String(roomsA[0]._id) },
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.data.code, 'ROOM_UNAVAILABLE');

    const wrongType = await h.api(baseUrl, 'POST', `/api/staff/bookings/${secondId}/assign-room`, {
      token: staffA.token,
      body: { roomId: String(roomsA[2]._id) },
    });
    assert.equal(wrongType.status, 400);
    assert.equal(wrongType.data.code, 'ROOM_MISMATCH');

    // Suite booking is auto-assigned to 201 because 202 is in maintenance; moving to 202 fails
    const suiteBooking = await book({ token: guest2.token, roomTypeId: suite._id, checkIn: d.checkIn, checkOut: d.checkOut, guestName: 'Suite Guest', guestEmail: guest2.user.email });
    assert.equal(suiteBooking.status, 201);
    assert.equal(suiteBooking.data.booking.room.roomNumber, '201');
    const toMaintenance = await h.api(baseUrl, 'POST', `/api/staff/bookings/${suiteBooking.data.booking.id}/assign-room`, {
      token: staffA.token,
      body: { roomId: String(roomsA[3]._id) },
    });
    assert.equal(toMaintenance.status, 409);
    assert.equal(toMaintenance.data.code, 'ROOM_MAINTENANCE');

    // Cancel first booking, then move second to room 101
    await h.api(baseUrl, 'POST', `/api/staff/bookings/${first.data.booking.id}/cancel`, { token: staffA.token, body: {} });
    const moved = await h.api(baseUrl, 'POST', `/api/staff/bookings/${secondId}/assign-room`, {
      token: staffA.token,
      body: { roomId: String(roomsA[0]._id) },
    });
    assert.equal(moved.status, 200);
    assert.equal(moved.data.booking.room.roomNumber, '101');
    const oldRoom = await h.models.Room.findById(roomsA[1]._id);
    assert.equal(oldRoom.currentBookings.length, 0);
  });

  test('housekeeping and maintenance rules protect occupied rooms and rooms with bookings', async () => {
    const today = h.todayIST();

    // A future booking blocks maintenance of the room it holds
    const future = h.futureDates(9, 2);
    const futureBooking = await book({ token: guest2.token, checkIn: future.checkIn, checkOut: future.checkOut, guestName: 'Future Guest', guestEmail: guest2.user.email });
    assert.equal(futureBooking.status, 201);
    const maintenanceBooked = await h.api(baseUrl, 'PATCH', `/api/staff/rooms/${futureBooking.data.booking.room.id}/maintenance`, {
      token: staffA.token,
      body: { active: true, note: 'Paint work' },
    });
    assert.equal(maintenanceBooked.status, 409);
    assert.equal(maintenanceBooked.data.code, 'ROOM_HAS_BOOKINGS');

    // Cancel the future hold, then check a guest in today
    await h.api(baseUrl, 'POST', `/api/staff/bookings/${futureBooking.data.booking.id}/cancel`, { token: staffA.token, body: {} });
    const arrival = await book({ checkIn: today, checkOut: h.addDays(today, 2) });
    assert.equal(arrival.status, 201);
    const checkedIn = await h.api(baseUrl, 'POST', `/api/staff/bookings/${arrival.data.booking.id}/check-in`, {
      token: staffA.token,
      body: {},
    });
    assert.equal(checkedIn.status, 200);
    const occupiedRoomId = arrival.data.booking.room.id;

    const housekeepingOccupied = await h.api(baseUrl, 'PATCH', `/api/staff/rooms/${occupiedRoomId}/housekeeping`, {
      token: staffA.token,
      body: { status: 'dirty' },
    });
    assert.equal(housekeepingOccupied.status, 409);
    assert.equal(housekeepingOccupied.data.code, 'ROOM_OCCUPIED');

    const maintenanceOccupied = await h.api(baseUrl, 'PATCH', `/api/staff/rooms/${occupiedRoomId}/maintenance`, {
      token: staffA.token,
      body: { active: true, note: 'Fan repair' },
    });
    assert.equal(maintenanceOccupied.status, 409);
    assert.equal(maintenanceOccupied.data.code, 'ROOM_OCCUPIED');

    // Maintenance room cannot be cleaned or used
    const cleanMaintenance = await h.api(baseUrl, 'PATCH', `/api/staff/rooms/${roomsA[3]._id}/housekeeping`, {
      token: staffA.token,
      body: { status: 'clean' },
    });
    assert.equal(cleanMaintenance.status, 409);
    assert.equal(cleanMaintenance.data.code, 'ROOM_MAINTENANCE');

    // Clearing maintenance works on the maintenance room
    const cleared = await h.api(baseUrl, 'PATCH', `/api/staff/rooms/${roomsA[3]._id}/maintenance`, {
      token: staffA.token,
      body: { active: false },
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.data.room.boardStatus, 'clean');

    const board = await h.api(baseUrl, 'GET', '/api/staff/rooms/board', { token: staffA.token });
    const total = Object.values(board.data.counts).reduce((a, b) => a + b, 0);
    assert.equal(total, 4);
  });

  test('walk-in booking can check the guest in immediately or report why not', async () => {
    const today = h.todayIST();
    const base = {
      roomTypeId: String(deluxe._id),
      checkIn: today,
      checkOut: h.addDays(today, 1),
      ...h.guestPayload({ guestName: 'Walk-in Guest', guestEmail: 'walkin.guest@hotelpro.demo', guestPhone: '9000005555' }),
      paymentMethod: 'demo_online',
      checkInNow: true,
    };

    const paymentNeeded = await h.api(baseUrl, 'POST', '/api/staff/bookings', {
      token: staffA.token,
      body: { ...base, paymentMethod: 'pay_at_hotel' },
    });
    assert.equal(paymentNeeded.status, 400);
    assert.equal(paymentNeeded.data.code, 'PAYMENT_NEEDED');

    const first = await h.api(baseUrl, 'POST', '/api/staff/bookings', { token: staffA.token, body: base });
    assert.equal(first.status, 201);
    assert.equal(first.data.checkInError, null);
    assert.equal(first.data.booking.status, 'checked_in');
    assert.equal(first.data.booking.source, 'walk_in');
    assert.equal(first.data.booking.room.roomNumber, '101');
    assert.equal(first.data.booking.guest.name, 'Walk-in Guest');

    // Make the only remaining Deluxe room dirty, then try another walk-in with instant check-in
    await h.api(baseUrl, 'PATCH', `/api/staff/rooms/${roomsA[1]._id}/housekeeping`, {
      token: staffA.token,
      body: { status: 'dirty' },
    });
    const second = await h.api(baseUrl, 'POST', '/api/staff/bookings', {
      token: staffA.token,
      body: { ...base, guestName: 'Second Walk-in', guestEmail: 'walkin2.guest@hotelpro.demo' },
    });
    assert.equal(second.status, 201);
    assert.equal(second.data.booking.status, 'confirmed');
    assert.match(second.data.checkInError, /dirty/i);
    assert.equal(second.data.booking.room.roomNumber, '102');

    const tooMany = await h.api(baseUrl, 'POST', '/api/staff/bookings', {
      token: staffA.token,
      body: { ...base, adults: 3, checkInNow: false },
    });
    assert.equal(tooMany.status, 400);
  });

  test('guest records list and detail are scoped to the hotel', async () => {
    await book({ guestName: 'Riya Guest', guestEmail: guest.user.email, guestPhone: '9000001111' });
    await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guest2.token,
      body: {
        roomTypeId: String(roomTypeB._id),
        checkIn: h.futureDates(7, 1).checkIn,
        checkOut: h.futureDates(7, 1).checkOut,
        ...h.guestPayload({ guestName: 'Hotel B Guest', guestEmail: 'bguest@test.hotelpro.demo' }),
        paymentMethod: 'demo_online',
      },
    });

    const list = await h.api(baseUrl, 'GET', '/api/staff/guests', { token: staffA.token });
    assert.equal(list.status, 200);
    assert.equal(list.data.total, 1);
    assert.equal(list.data.guests[0].email, guest.user.email);
    assert.equal(list.data.guests[0].bookings, 1);
    assert.equal(list.data.guests[0].hasAccount, true);
    assert.ok(list.data.guests[0].totalSpend > 0);

    const detail = await h.api(baseUrl, 'GET', `/api/staff/guests/detail?email=${encodeURIComponent(guest.user.email)}`, { token: staffA.token });
    assert.equal(detail.status, 200);
    assert.equal(detail.data.bookings.length, 1);

    const otherHotelGuest = await h.api(baseUrl, 'GET', '/api/staff/guests/detail?email=bguest@test.hotelpro.demo', { token: staffA.token });
    assert.equal(otherHotelGuest.status, 404);

    const missing = await h.api(baseUrl, 'GET', '/api/staff/guests/detail?email=nobody@test.hotelpro.demo', { token: staffA.token });
    assert.equal(missing.status, 404);
  });

  test('room types, rooms and offers can be managed with validation', async () => {
    const newType = await h.api(baseUrl, 'POST', '/api/staff/room-types', {
      token: staffA.token,
      body: {
        name: 'Garden Room',
        description: 'Overlooks the courtyard.',
        maxGuests: 2,
        bedType: 'Queen bed',
        sizeSqft: 280,
        baseRate: 3500,
        amenities: ['Free Wi-Fi'],
        photos: [],
      },
    });
    assert.equal(newType.status, 201);
    assert.equal(newType.data.roomType.baseRate, 3500);

    const duplicate = await h.api(baseUrl, 'POST', '/api/staff/room-types', {
      token: staffA.token,
      body: { name: 'Garden Room', maxGuests: 2, bedType: 'Queen bed', baseRate: 3600 },
    });
    assert.equal(duplicate.status, 409);

    const invalidRate = await h.api(baseUrl, 'POST', '/api/staff/room-types', {
      token: staffA.token,
      body: { name: 'Cheap Room', maxGuests: 2, bedType: 'Queen bed', baseRate: 100 },
    });
    assert.equal(invalidRate.status, 400);

    const updatedType = await h.api(baseUrl, 'PUT', `/api/staff/room-types/${newType.data.roomType.id}`, {
      token: staffA.token,
      body: { baseRate: 3800 },
    });
    assert.equal(updatedType.status, 200);
    assert.equal(updatedType.data.roomType.baseRate, 3800);

    const listTypes = await h.api(baseUrl, 'GET', '/api/staff/room-types', { token: staffA.token });
    assert.equal(listTypes.status, 200);
    assert.equal(listTypes.data.roomTypes.length, 3);
    const deluxeRow = listTypes.data.roomTypes.find((rt) => rt.name === 'Deluxe Room');
    assert.deepEqual(deluxeRow.rooms.map((r) => r.roomNumber), ['101', '102']);

    const newRoom = await h.api(baseUrl, 'POST', '/api/staff/rooms', {
      token: staffA.token,
      body: { roomTypeId: newType.data.roomType.id, roomNumber: '401', floor: 4 },
    });
    assert.equal(newRoom.status, 201);
    const dupRoom = await h.api(baseUrl, 'POST', '/api/staff/rooms', {
      token: staffA.token,
      body: { roomTypeId: newType.data.roomType.id, roomNumber: '101', floor: 1 },
    });
    assert.equal(dupRoom.status, 409);

    const updRoom = await h.api(baseUrl, 'PUT', `/api/staff/rooms/${newRoom.data.room.id}`, {
      token: staffA.token,
      body: { roomNumber: '403', floor: 5 },
    });
    assert.equal(updRoom.status, 200);
    assert.equal(updRoom.data.room.roomNumber, '403');

    const today = h.todayIST();
    const offer = await h.api(baseUrl, 'POST', '/api/staff/offers', {
      token: adminA.token,
      body: {
        name: 'Winter Escape',
        code: 'WINTER15',
        description: '15% off for winter stays.',
        percent: 15,
        minNights: 1,
        advanceDays: 0,
        validFrom: today,
        validTo: h.addDays(today, 60),
        roomTypes: [],
      },
    });
    assert.equal(offer.status, 201);
    assert.equal(offer.data.offer.code, 'WINTER15');

    const dupCode = await h.api(baseUrl, 'POST', '/api/staff/offers', {
      token: adminA.token,
      body: {
        name: 'Another Winter',
        code: 'WINTER15',
        percent: 10,
        validFrom: today,
        validTo: h.addDays(today, 60),
      },
    });
    assert.equal(dupCode.status, 409);

    const badType = await h.api(baseUrl, 'POST', '/api/staff/offers', {
      token: adminA.token,
      body: {
        name: 'Wrong Hotel Offer',
        code: 'BETAOFFER',
        percent: 10,
        validFrom: today,
        validTo: h.addDays(today, 60),
        roomTypes: [String(roomTypeB._id)],
      },
    });
    assert.equal(badType.status, 400);
    assert.equal(badType.data.code, 'ROOM_MISMATCH');

    // Offer applies before it is deactivated
    const withOffer = await book({ offerCode: 'WINTER15' });
    assert.equal(withOffer.status, 201);
    assert.equal(withOffer.data.booking.price.discountTotal, 1500); // 2 nights x 15% of 5000

    const deactivate = await h.api(baseUrl, 'PUT', `/api/staff/offers/${offer.data.offer.id}`, {
      token: adminA.token,
      body: { active: false },
    });
    assert.equal(deactivate.status, 200);
    assert.equal(deactivate.data.offer.active, false);

    const afterDeactivate = await book({ token: guest2.token, offerCode: 'WINTER15', checkIn: h.futureDates(12, 2).checkIn, checkOut: h.futureDates(12, 2).checkOut, guestName: 'Late Guest', guestEmail: guest2.user.email });
    assert.equal(afterDeactivate.status, 400);
    assert.equal(afterDeactivate.data.code, 'OFFER_INVALID');
  });

  test('hotel admin can add staff and safeguards the last admin', async () => {
    const created = await h.api(baseUrl, 'POST', '/api/staff/users', {
      token: adminA.token,
      body: { name: 'Front Desk New', email: 'desk.new@test.hotelpro.demo', phone: '9000004444', password: 'DeskPass@123', role: 'staff' },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.user.role, 'staff');
    assert.equal(created.data.user.hotel, String(hotelA._id));
    assert.equal(created.data.user.passwordHash, undefined);

    const login = await h.api(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'desk.new@test.hotelpro.demo', password: 'DeskPass@123' },
    });
    assert.equal(login.status, 200);

    const forbidden = await h.api(baseUrl, 'POST', '/api/staff/users', {
      token: staffA.token,
      body: { name: 'Nope', email: 'nope@test.hotelpro.demo', phone: '9000004445', password: 'NopePass@123', role: 'staff' },
    });
    assert.equal(forbidden.status, 403);

    const selfDemote = await h.api(baseUrl, 'PUT', `/api/staff/users/${adminA.user._id}`, {
      token: adminA.token,
      body: { role: 'staff' },
    });
    assert.equal(selfDemote.status, 400);
    assert.equal(selfDemote.data.code, 'SELF_CHANGE');

    const selfDeactivate = await h.api(baseUrl, 'PUT', `/api/staff/users/${adminA.user._id}`, {
      token: adminA.token,
      body: { active: false },
    });
    assert.equal(selfDeactivate.status, 400);

    // Cross-hotel update is blocked
    const cross = await h.api(baseUrl, 'PUT', `/api/staff/users/${adminB.user._id}`, {
      token: adminA.token,
      body: { active: false },
    });
    assert.equal(cross.status, 404);

    // A second admin can be demoted while one active admin remains
    const secondAdmin = await h.api(baseUrl, 'POST', '/api/staff/users', {
      token: adminA.token,
      body: { name: 'Second Admin', email: 'admin.two@test.hotelpro.demo', phone: '9000004446', password: 'AdminPass@123', role: 'admin' },
    });
    assert.equal(secondAdmin.status, 201);
    const demote = await h.api(baseUrl, 'PUT', `/api/staff/users/${secondAdmin.data.user.id}`, {
      token: adminA.token,
      body: { role: 'staff' },
    });
    assert.equal(demote.status, 200);
    assert.equal(demote.data.user.role, 'staff');

    // Deactivated staff can no longer log in
    const deactivate = await h.api(baseUrl, 'PUT', `/api/staff/users/${created.data.user.id}`, {
      token: adminA.token,
      body: { active: false },
    });
    assert.equal(deactivate.status, 200);
    const loginAgain = await h.api(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'desk.new@test.hotelpro.demo', password: 'DeskPass@123' },
    });
    assert.equal(loginAgain.status, 403);
  });

  test('reports endpoint validates the range and returns summary, monthly and room-type data', async () => {
    const bad = await h.api(baseUrl, 'GET', '/api/staff/reports?from=2026-12-10&to=2026-12-01', { token: staffA.token });
    assert.equal(bad.status, 400);
    const tooLong = await h.api(baseUrl, 'GET', '/api/staff/reports?from=2025-01-01&to=2026-12-31', { token: staffA.token });
    assert.equal(tooLong.status, 400);
    assert.equal(tooLong.data.code, 'RANGE_TOO_LONG');

    const ok = await h.api(baseUrl, 'GET', `/api/staff/reports?from=${h.todayIST()}&to=${h.todayIST()}`, { token: staffA.token });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.hotel.name, 'Alpha Grand');
    assert.equal(ok.data.summary.totalRooms, 4);
    assert.equal(ok.data.summary.totalNights, 1);
    assert.ok(Array.isArray(ok.data.monthly));
    assert.ok(Array.isArray(ok.data.byRoomType));

    const guestAttempt = await h.api(baseUrl, 'GET', '/api/staff/reports', { token: guest.token });
    assert.equal(guestAttempt.status, 403);
  });
});
