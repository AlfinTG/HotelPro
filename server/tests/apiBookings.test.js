const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let server;
let baseUrl;

describe('Guest booking API', () => {
  let hotel;
  let roomType;
  let room;
  let offers;
  let guestA;
  let guestB;
  let staffA;
  let managerB;
  let hotelB;
  let otherRoomType;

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
    hotel = await h.createHotel({ name: 'Alpha Grand', slug: 'alpha-grand' });
    roomType = await h.createRoomType(hotel, { name: 'Deluxe Room', baseRate: 5000, maxGuests: 2 });
    [room] = await h.createRooms(hotel, roomType, ['101']);
    offers = {
      adv10: await h.createOffer(hotel, { code: 'ADV10', percent: 10 }),
      stay3: await h.createOffer(hotel, { code: 'STAY3', percent: 12, minNights: 3 }),
    };
    guestA = await h.createUser({ name: 'Guest A', email: 'a@test.hotelpro.demo' });
    guestB = await h.createUser({ name: 'Guest B', email: 'b@test.hotelpro.demo' });
    staffA = await h.createUser({ role: 'staff', hotel: hotel._id, name: 'Staff A' });
    hotelB = await h.createHotel({ name: 'Beta Inn', slug: 'beta-inn' });
    otherRoomType = await h.createRoomType(hotelB, { name: 'Standard', baseRate: 2000 });
    await h.createRooms(hotelB, otherRoomType, ['101']);
    managerB = await h.createUser({ role: 'admin', hotel: hotelB._id, name: 'Manager B' });
  });

  function payload(overrides = {}) {
    const d = h.futureDates(5, 2);
    return {
      roomTypeId: String(roomType._id),
      checkIn: d.checkIn,
      checkOut: d.checkOut,
      ...h.guestPayload(),
      paymentMethod: 'demo_online',
      ...overrides,
    };
  }

  test('demo online payment creates a confirmed booking with reference, invoice and server price', async () => {
    const res = await h.api(baseUrl, 'POST', '/api/bookings', { token: guestA.token, body: payload() });
    assert.equal(res.status, 201);
    const b = res.data.booking;
    assert.match(b.reference, /^HP-[A-HJ-NP-Z2-9]{6}$/);
    assert.equal(b.invoiceNumber, `INV-${b.reference}`);
    assert.equal(b.status, 'confirmed');
    assert.equal(b.payment.method, 'demo_online');
    assert.equal(b.payment.status, 'demo_paid');
    assert.match(b.payment.reference, /^SIM-/);
    assert.ok(b.payment.paidAt);
    assert.equal(b.nights, 2);
    assert.equal(b.price.roomSubtotal, 10000);
    assert.equal(b.price.taxTotal, 1200);
    assert.equal(b.price.total, 11200);
    assert.equal(b.room.roomNumber, '101');
    assert.equal(b.hotel.name, 'Alpha Grand');
    assert.equal(b.offer, null);
    assert.equal(b.history.length, 1);

    const stored = await h.models.Booking.findById(b.id).lean();
    assert.equal(stored.room.toString(), String(room._id));
    assert.equal(stored.payment.cardNumber, undefined);
    assert.equal(stored.payment.cvv, undefined);
    assert.equal(stored.cardNumber, undefined);

    const roomAfter = await h.models.Room.findById(room._id);
    assert.equal(roomAfter.currentBookings.length, 1);
    assert.equal(String(roomAfter.currentBookings[0].bookingId), b.id);
  });

  test('pay at hotel creates a pending booking with pending payment', async () => {
    const res = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ paymentMethod: 'pay_at_hotel' }),
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.booking.status, 'pending');
    assert.equal(res.data.booking.payment.method, 'pay_at_hotel');
    assert.equal(res.data.booking.payment.status, 'pending');
    assert.equal(res.data.booking.payment.reference, null);
    // Pending still holds the room
    const roomAfter = await h.models.Room.findById(room._id);
    assert.equal(roomAfter.currentBookings.length, 1);
  });

  test('server ignores client-sent totals and computes its own price', async () => {
    const res = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ price: { total: 1 }, totalAmount: 1, total: 1, nights: 1, status: 'checked_out' }),
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.booking.price.total, 11200);
    assert.equal(res.data.booking.status, 'confirmed');
    assert.equal(res.data.booking.nights, 2);
  });

  test('eligible offer is applied server-side and appears in the booking', async () => {
    const res = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ offerCode: 'adv10' }),
    });
    assert.equal(res.status, 201);
    const b = res.data.booking;
    assert.equal(b.offer.code, 'ADV10');
    assert.equal(b.price.discountTotal, 1000);
    assert.equal(b.price.taxTotal, 1080);
    assert.equal(b.price.total, 10080);
    assert.equal(b.account, undefined);
  });

  test('ineligible or unknown offers are rejected and no room is held', async () => {
    const ineligible = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ offerCode: 'STAY3' }),
    });
    assert.equal(ineligible.status, 400);
    assert.equal(ineligible.data.code, 'OFFER_NOT_ELIGIBLE');

    const unknown = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ offerCode: 'FREE100' }),
    });
    assert.equal(unknown.status, 400);
    assert.equal(unknown.data.code, 'OFFER_INVALID');

    const roomAfter = await h.models.Room.findById(room._id);
    assert.equal(roomAfter.currentBookings.length, 0);
    assert.equal(await h.models.Booking.countDocuments(), 0);
  });

  test('invalid inputs are rejected with 400 and a useful message', async () => {
    const tooMany = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ adults: 2, children: 1 }),
    });
    assert.equal(tooMany.status, 400);
    assert.equal(tooMany.data.code, 'TOO_MANY_GUESTS');

    const past = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ checkIn: h.addDays(h.todayIST(), -1), checkOut: h.addDays(h.todayIST(), 1) }),
    });
    assert.equal(past.status, 400);
    assert.equal(past.data.code, 'DATE_IN_PAST');

    const reversed = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ checkIn: h.addDays(h.todayIST(), 5), checkOut: h.addDays(h.todayIST(), 4) }),
    });
    assert.equal(reversed.status, 400);

    const badPayment = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ paymentMethod: 'card' }),
    });
    assert.equal(badPayment.status, 400);

    const missing = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ guestName: '' }),
    });
    assert.equal(missing.status, 400);
  });

  test('unauthenticated booking creation is rejected', async () => {
    const res = await h.api(baseUrl, 'POST', '/api/bookings', { body: payload() });
    assert.equal(res.status, 401);
  });

  test('6 simultaneous requests for the last room give exactly one success and five 409s', async () => {
    const users = [];
    for (let i = 0; i < 6; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      users.push(await h.createUser({ email: `race${i}@test.hotelpro.demo` }));
    }
    const results = await Promise.all(
      users.map((u) => h.api(baseUrl, 'POST', '/api/bookings', { token: u.token, body: payload() }))
    );
    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);
    assert.equal(successes.length, 1);
    assert.equal(conflicts.length, 5);
    conflicts.forEach((c) => assert.equal(c.data.code, 'ROOM_UNAVAILABLE'));
    assert.equal(await h.models.Booking.countDocuments(), 1);
    const roomAfter = await h.models.Room.findById(room._id);
    assert.equal(roomAfter.currentBookings.length, 1);
  });

  test('second booking for a sold-out room type returns 409', async () => {
    const first = await h.api(baseUrl, 'POST', '/api/bookings', { token: guestA.token, body: payload() });
    assert.equal(first.status, 201);
    const second = await h.api(baseUrl, 'POST', '/api/bookings', { token: guestB.token, body: payload() });
    assert.equal(second.status, 409);
    assert.equal(second.data.code, 'ROOM_UNAVAILABLE');
    assert.match(second.data.message, /available/i);
  });

  test('my bookings returns only the signed-in guest bookings', async () => {
    const d1 = h.futureDates(5, 2);
    const d2 = h.futureDates(10, 1);
    await h.api(baseUrl, 'POST', '/api/bookings', { token: guestA.token, body: payload({ checkIn: d1.checkIn, checkOut: d1.checkOut, guestName: 'Guest A' }) });
    // Move room out of the way by using hotel B room type for guest B
    const resB = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestB.token,
      body: payload({ roomTypeId: String(otherRoomType._id), checkIn: d2.checkIn, checkOut: d2.checkOut, guestName: 'Guest B' }),
    });
    assert.equal(resB.status, 201);

    const mineA = await h.api(baseUrl, 'GET', '/api/bookings/mine', { token: guestA.token });
    assert.equal(mineA.status, 200);
    assert.equal(mineA.data.bookings.length, 1);
    assert.equal(mineA.data.bookings[0].guest.name, 'Guest A');

    const mineB = await h.api(baseUrl, 'GET', '/api/bookings/mine', { token: guestB.token });
    assert.equal(mineB.data.bookings.length, 1);
    assert.equal(mineB.data.bookings[0].guest.name, 'Guest B');
  });

  test('guest can cancel a future booking, which frees the room and marks the demo payment refunded', async () => {
    const created = await h.api(baseUrl, 'POST', '/api/bookings', { token: guestA.token, body: payload() });
    const id = created.data.booking.id;

    const got = await h.api(baseUrl, 'GET', `/api/bookings/${id}`, { token: guestA.token });
    assert.equal(got.status, 200);
    assert.equal(got.data.canCancel, true);

    const cancel = await h.api(baseUrl, 'POST', `/api/bookings/${id}/cancel`, { token: guestA.token, body: { reason: 'Plans changed' } });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.data.booking.status, 'cancelled');
    assert.equal(cancel.data.booking.payment.status, 'refunded_demo');
    assert.equal(cancel.data.booking.cancel.reason, 'Plans changed');

    const roomAfter = await h.models.Room.findById(room._id);
    assert.equal(roomAfter.currentBookings.length, 0);

    const again = await h.api(baseUrl, 'POST', `/api/bookings/${id}/cancel`, { token: guestA.token, body: {} });
    assert.equal(again.status, 409);

    // Room can now be booked again
    const rebook = await h.api(baseUrl, 'POST', '/api/bookings', { token: guestB.token, body: payload() });
    assert.equal(rebook.status, 201);
  });

  test('pay-at-hotel cancellation marks the payment not collected', async () => {
    const created = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ paymentMethod: 'pay_at_hotel' }),
    });
    const cancel = await h.api(baseUrl, 'POST', `/api/bookings/${created.data.booking.id}/cancel`, {
      token: guestA.token,
      body: {},
    });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.data.booking.payment.status, 'not_collected');
  });

  test('a guest cannot view or cancel another guest booking', async () => {
    const created = await h.api(baseUrl, 'POST', '/api/bookings', { token: guestA.token, body: payload() });
    const id = created.data.booking.id;

    const view = await h.api(baseUrl, 'GET', `/api/bookings/${id}`, { token: guestB.token });
    assert.equal(view.status, 403);

    const cancel = await h.api(baseUrl, 'POST', `/api/bookings/${id}/cancel`, { token: guestB.token, body: {} });
    assert.equal(cancel.status, 403);

    const invoice = await h.api(baseUrl, 'GET', `/api/bookings/${id}/invoice`, { token: guestB.token });
    assert.equal(invoice.status, 403);

    const booking = await h.models.Booking.findById(id);
    assert.equal(booking.status, 'confirmed');
  });

  test('online cancellation closes on the check-in day', async () => {
    const today = h.todayIST();
    const created = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ checkIn: today, checkOut: h.addDays(today, 2) }),
    });
    assert.equal(created.status, 201);
    const got = await h.api(baseUrl, 'GET', `/api/bookings/${created.data.booking.id}`, { token: guestA.token });
    assert.equal(got.data.canCancel, false);

    const cancel = await h.api(baseUrl, 'POST', `/api/bookings/${created.data.booking.id}/cancel`, {
      token: guestA.token,
      body: {},
    });
    assert.equal(cancel.status, 409);
    assert.equal(cancel.data.code, 'CANCEL_CLOSED');
  });

  test('hotel staff can cancel the booking of their own hotel', async () => {
    const created = await h.api(baseUrl, 'POST', '/api/bookings', { token: guestA.token, body: payload() });
    const id = created.data.booking.id;

    const cancel = await h.api(baseUrl, 'POST', `/api/staff/bookings/${id}/cancel`, {
      token: staffA.token,
      body: { reason: 'Guest called the desk' },
    });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.data.booking.status, 'cancelled');
    const pdf = await h.models.Room.findById(room._id);
    assert.equal(pdf.currentBookings.length, 0);
  });

  test('invoice is available to the owner and to staff of the hotel only', async () => {
    const created = await h.api(baseUrl, 'POST', '/api/bookings', { token: guestA.token, body: payload({ offerCode: 'ADV10' }) });
    const id = created.data.booking.id;

    const owner = await h.api(baseUrl, 'GET', `/api/bookings/${id}/invoice`, { token: guestA.token });
    assert.equal(owner.status, 200);
    const inv = owner.data.invoice;
    assert.equal(inv.invoiceNumber, `INV-${created.data.booking.reference}`);
    assert.equal(inv.total, 10080);
    assert.equal(inv.lines.length, 2);
    assert.equal(inv.payment.status, 'demo_paid');
    assert.ok(inv.notes.some((n) => /simulated/i.test(n)));
    assert.ok(inv.notes.some((n) => /GST/i.test(n)));

    const staff = await h.api(baseUrl, 'GET', `/api/bookings/${id}/invoice`, { token: staffA.token });
    assert.equal(staff.status, 200);

    const otherHotel = await h.api(baseUrl, 'GET', `/api/bookings/${id}/invoice`, { token: managerB.token });
    assert.equal(otherHotel.status, 403);
  });

  test('public availability updates after a booking and after cancellation', async () => {
    const d = h.futureDates(6, 2);
    const q = `/api/hotels/alpha-grand/availability?checkIn=${d.checkIn}&checkOut=${d.checkOut}&adults=2`;
    const before = await h.api(baseUrl, 'GET', q);
    assert.equal(before.data.roomTypes[0].availableCount, 1);

    const created = await h.api(baseUrl, 'POST', '/api/bookings', {
      token: guestA.token,
      body: payload({ checkIn: d.checkIn, checkOut: d.checkOut }),
    });
    const soldOut = await h.api(baseUrl, 'GET', q);
    assert.equal(soldOut.data.roomTypes[0].availableCount, 0);

    const res = await h.api(baseUrl, 'POST', '/api/bookings', { token: guestB.token, body: payload({ checkIn: d.checkIn, checkOut: d.checkOut }) });
    assert.equal(res.status, 409);

    await h.api(baseUrl, 'POST', `/api/bookings/${created.data.booking.id}/cancel`, { token: guestA.token, body: {} });
    const afterCancel = await h.api(baseUrl, 'GET', q);
    assert.equal(afterCancel.data.roomTypes[0].availableCount, 1);
  });
});
