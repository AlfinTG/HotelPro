const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { seed } = require('../scripts/seed');
const { computeHotelReport } = require('../services/reports');

let server;
let baseUrl;

describe('Demo seed', () => {
  let firstSummary;

  before(async () => {
    await h.connectTestDb();
    await h.clearTestDb();
    ({ server, baseUrl } = await h.startHttp());
    firstSummary = await seed();
  });

  after(async () => {
    await h.stopHttp(server);
    await h.disconnectTestDb();
  });

  test('seeds real Indore hotel names and areas with public sources', async () => {
    const hotels = await h.models.Hotel.find().sort({ name: 1 });
    assert.equal(hotels.length, 11);
    const names = hotels.map((hotel) => hotel.name);
    assert.ok(names.includes('Sayaji Indore'));
    assert.ok(names.includes('Indore Marriott Hotel'));
    assert.ok(names.includes('Lemon Tree Hotel, Indore'));
    for (const hotel of hotels) {
      assert.ok(hotel.area && hotel.area.length > 1, `${hotel.name} needs an area`);
      assert.ok(Array.isArray(hotel.sources) && hotel.sources.length >= 1, `${hotel.name} needs a public source`);
      assert.ok(hotel.photos.length >= 2);
      assert.match(hotel.description, /Sample|demo/i);
    }
    const areas = new Set(hotels.map((hotel) => hotel.area));
    assert.ok(areas.size >= 6);
  });

  test('seeds sample room types, rooms, offers and six months of bookings', async () => {
    const roomTypes = await h.models.RoomType.countDocuments();
    const rooms = await h.models.Room.countDocuments();
    const offers = await h.models.Offer.countDocuments();
    const bookings = await h.models.Booking.countDocuments();
    assert.ok(roomTypes >= 30);
    assert.ok(rooms >= 40);
    assert.ok(offers >= 20);
    assert.ok(bookings > 1500);
    assert.equal(firstSummary.hotels, 11);
    assert.equal(firstSummary.bookings, bookings);

    const statuses = await h.models.Booking.distinct('status');
    assert.deepEqual(statuses.sort(), ['cancelled', 'checked_in', 'checked_out', 'confirmed', 'pending']);

    // Sample physical room holds never overlap for the same room
    const allRooms = await h.models.Room.find().lean();
    for (const room of allRooms) {
      const slots = room.currentBookings || [];
      const sorted = [...slots].sort((a, b) => new Date(a.checkIn) - new Date(b.checkIn));
      for (let i = 1; i < sorted.length; i += 1) {
        assert.ok(new Date(sorted[i].checkIn) >= new Date(sorted[i - 1].checkOut), `overlapping holds in room ${room.roomNumber}`);
      }
    }

    // No raw card fields exist in bookings
    const sampleBooking = await h.models.Booking.findOne().lean();
    const keys = JSON.stringify(sampleBooking).toLowerCase();
    assert.equal(keys.includes('cardnumber'), false);
    assert.equal(keys.includes('cvv'), false);
  });

  test('demo staff account can sign in and use the operations API', async () => {
    const login = await h.api(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'manager@hotelpro.demo', password: 'Manager@1234' },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.role, 'admin');
    assert.equal(login.data.user.name, 'Aarav Mehta');
    const token = login.data.token;

    const today = await h.api(baseUrl, 'GET', '/api/staff/dashboard/today', { token });
    assert.equal(today.status, 200);
    assert.equal(today.data.hotel.name, 'Sayaji Indore');
    assert.ok(today.data.arrivals.length >= 1, 'flagship hotel has an arrival today');
    assert.ok(today.data.departures.length >= 1, 'flagship hotel has a departure today');
    assert.ok(today.data.inHouse.length >= 1, 'flagship hotel has in-house guests');
    assert.ok(today.data.pending.length >= 1, 'flagship hotel has a pending hold');

    const staffLogin = await h.api(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'staff@hotelpro.demo', password: 'Staff@1234' },
    });
    assert.equal(staffLogin.status, 200);
    assert.equal(staffLogin.data.user.role, 'staff');
  });

  test('demo guest account has history and upcoming stays', async () => {
    const login = await h.api(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'guest@hotelpro.demo', password: 'Guest@1234' },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.role, 'guest');
    assert.equal(login.data.user.name, 'Riya Sharma');
    const token = login.data.token;

    const mine = await h.api(baseUrl, 'GET', '/api/bookings/mine', { token });
    assert.equal(mine.status, 200);
    assert.ok(mine.data.bookings.length >= 5);
    const today = h.todayIST();
    assert.ok(mine.data.bookings.some((b) => b.status === 'checked_out' && b.checkOut < today), 'past stay exists');
    assert.ok(mine.data.bookings.some((b) => ['confirmed', 'pending'].includes(b.status) && b.checkIn >= today), 'upcoming stay exists');

    const one = mine.data.bookings[0];
    const invoice = await h.api(baseUrl, 'GET', `/api/bookings/${one.id}/invoice`, { token });
    assert.equal(invoice.status, 200);
    assert.equal(invoice.data.invoice.invoiceNumber, one.invoiceNumber);
  });

  test('reports show real numbers from the seeded history', async () => {
    const hotel = await h.models.Hotel.findOne({ slug: 'sayaji-indore' });
    const today = h.todayIST();
    const to = today;
    const from = h.addDays(today, -160);
    const report = await computeHotelReport({
      hotelId: new h.mongoose.Types.ObjectId(String(hotel._id)),
      from,
      to,
    });
    assert.ok(report.summary.soldRoomNights > 100);
    assert.ok(report.summary.occupancyRate > 20);
    assert.ok(report.summary.occupancyRate < 95);
    assert.ok(report.summary.roomRevenue > 100000);
    assert.ok(report.summary.adr > 5000);
    assert.ok(report.monthly.length >= 5);
    assert.ok(report.byRoomType.length >= 2);
  });

  test('public site lists the seeded hotels and live availability', async () => {
    const hotels = await h.api(baseUrl, 'GET', '/api/hotels');
    assert.equal(hotels.status, 200);
    assert.equal(hotels.data.total, 11);

    const sayaji = await h.api(baseUrl, 'GET', '/api/hotels/sayaji-indore');
    assert.equal(sayaji.status, 200);
    assert.equal(sayaji.data.hotel.area, 'Vijay Nagar');
    assert.equal(sayaji.data.roomTypes.length, 3);
    assert.ok(sayaji.data.offers.length >= 2);

    const d = h.futureDates(30, 2);
    const real = await h.api(
      baseUrl,
      'GET',
      `/api/hotels/sayaji-indore/availability?checkIn=${d.checkIn}&checkOut=${d.checkOut}&adults=2`
    );
    assert.equal(real.status, 200);
    assert.equal(real.data.roomTypes.length, 3);
    for (const rt of real.data.roomTypes) {
      assert.ok(rt.availableCount >= 0);
      assert.ok(rt.quote.total > 0);
    }
  });

  test('seed can be run again and resets demo data to the same shape', async () => {
    const second = await seed();
    assert.equal(second.hotels, firstSummary.hotels);
    assert.equal(second.rooms, firstSummary.rooms);
    assert.equal(second.bookings, firstSummary.bookings);
    assert.equal(await h.models.Hotel.countDocuments(), 11);
    assert.equal(await h.models.Booking.countDocuments(), firstSummary.bookings);
  });
});
