const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let server;
let baseUrl;

describe('Public discovery API', () => {
  let alpha;
  let beta;
  let alphaDeluxe;
  let alphaSuite;
  let betaStandard;
  let hidden;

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
    alpha = await h.createHotel({
      name: 'Alpha Grand',
      slug: 'alpha-grand',
      area: 'Vijay Nagar',
      amenities: ['Free Wi-Fi', 'Swimming pool', 'Parking'],
      demoRating: 4.8,
      featured: true,
    });
    beta = await h.createHotel({
      name: 'Beta Inn',
      slug: 'beta-inn',
      area: 'AB Road',
      amenities: ['Free Wi-Fi', 'Parking'],
      demoRating: 4.0,
    });
    hidden = await h.createHotel({ name: 'Hidden Stay', slug: 'hidden-stay', published: false });

    alphaDeluxe = await h.createRoomType(alpha, { name: 'Deluxe Room', baseRate: 5000, maxGuests: 2 });
    alphaSuite = await h.createRoomType(alpha, { name: 'Suite', baseRate: 9000, maxGuests: 4 });
    betaStandard = await h.createRoomType(beta, { name: 'Standard Room', baseRate: 2000, maxGuests: 2 });
    await h.createRooms(alpha, alphaDeluxe, ['101', '102']);
    await h.createRooms(alpha, alphaSuite, ['201']);
    await h.createRooms(beta, betaStandard, ['101']);

    await h.createOffer(alpha, { code: 'ADV10', name: 'Advance Saver', percent: 10, advanceDays: 0 });
    await h.createOffer(alpha, { code: 'STAY3', name: 'Long Stay', percent: 12, minNights: 3 });
    await h.createOffer(beta, { code: 'BETA5', name: 'Beta Five', percent: 5 });
  });

  test('lists published hotels only, featured first, with priceFrom', async () => {
    const res = await h.api(baseUrl, 'GET', '/api/hotels');
    assert.equal(res.status, 200);
    assert.equal(res.data.total, 2);
    assert.deepEqual(res.data.hotels.map((x) => x.slug), ['alpha-grand', 'beta-inn']);
    assert.equal(res.data.hotels[0].priceFrom, 5000);
    assert.equal(res.data.hotels[1].priceFrom, 2000);
    assert.equal(res.data.hotels[0].roomTypeNames, undefined);
  });

  test('filters by area, price, room type, amenities and rating', async () => {
    const area = await h.api(baseUrl, 'GET', '/api/hotels?area=AB%20Road');
    assert.deepEqual(area.data.hotels.map((x) => x.slug), ['beta-inn']);

    const maxPrice = await h.api(baseUrl, 'GET', '/api/hotels?maxPrice=3000');
    assert.deepEqual(maxPrice.data.hotels.map((x) => x.slug), ['beta-inn']);

    const minPrice = await h.api(baseUrl, 'GET', '/api/hotels?minPrice=3000');
    assert.deepEqual(minPrice.data.hotels.map((x) => x.slug), ['alpha-grand']);

    const roomType = await h.api(baseUrl, 'GET', '/api/hotels?roomType=Suite');
    assert.deepEqual(roomType.data.hotels.map((x) => x.slug), ['alpha-grand']);

    const amen = await h.api(baseUrl, 'GET', `/api/hotels?amenities=${encodeURIComponent('Swimming pool,Parking')}`);
    assert.deepEqual(amen.data.hotels.map((x) => x.slug), ['alpha-grand']);

    const rating = await h.api(baseUrl, 'GET', '/api/hotels?minRating=4.5');
    assert.deepEqual(rating.data.hotels.map((x) => x.slug), ['alpha-grand']);
  });

  test('sorts by price and rating', async () => {
    const low = await h.api(baseUrl, 'GET', '/api/hotels?sort=price_low');
    assert.deepEqual(low.data.hotels.map((x) => x.slug), ['beta-inn', 'alpha-grand']);
    const high = await h.api(baseUrl, 'GET', '/api/hotels?sort=price_high');
    assert.deepEqual(high.data.hotels.map((x) => x.slug), ['alpha-grand', 'beta-inn']);
    const rated = await h.api(baseUrl, 'GET', '/api/hotels?sort=rating');
    assert.deepEqual(rated.data.hotels.map((x) => x.slug), ['alpha-grand', 'beta-inn']);
  });

  test('meta returns filter options and a demo notice', async () => {
    const res = await h.api(baseUrl, 'GET', '/api/hotels/meta');
    assert.equal(res.status, 200);
    assert.deepEqual(res.data.areas, ['AB Road', 'Vijay Nagar']);
    assert.deepEqual(res.data.roomTypes, ['Deluxe Room', 'Standard Room', 'Suite']);
    assert.deepEqual(res.data.priceRange, { min: 2000, max: 9000 });
    assert.match(res.data.demoNotice, /Sample data/i);
  });

  test('hotel detail returns room types and live offers; hidden and unknown hotels are 404', async () => {
    const res = await h.api(baseUrl, 'GET', '/api/hotels/alpha-grand');
    assert.equal(res.status, 200);
    assert.equal(res.data.hotel.name, 'Alpha Grand');
    assert.equal(res.data.roomTypes.length, 2);
    assert.equal(res.data.offers.length, 2);
    assert.equal(res.data.hotel.priceFrom, 5000);

    assert.equal((await h.api(baseUrl, 'GET', '/api/hotels/hidden-stay')).status, 404);
    assert.equal((await h.api(baseUrl, 'GET', '/api/hotels/not-here')).status, 404);
  });

  test('availability returns counts, server quote and eligible offers for the stay', async () => {
    const d = h.futureDates(5, 2);
    const res = await h.api(
      baseUrl,
      'GET',
      `/api/hotels/alpha-grand/availability?checkIn=${d.checkIn}&checkOut=${d.checkOut}&adults=2`
    );
    assert.equal(res.status, 200);
    assert.equal(res.data.nights, 2);
    const deluxe = res.data.roomTypes.find((r) => r.name === 'Deluxe Room');
    const suite = res.data.roomTypes.find((r) => r.name === 'Suite');
    assert.equal(deluxe.availableCount, 2);
    assert.equal(deluxe.guestsFit, true);
    assert.equal(deluxe.quote.total, 11200); // 2 nights x 5000 + 12% GST
    assert.equal(deluxe.quote.roomSubtotal, 10000);
    assert.equal(deluxe.quote.taxTotal, 1200);
    assert.deepEqual(deluxe.eligibleOffers.map((o) => o.code), ['ADV10']);
    assert.equal(deluxe.eligibleOffers[0].total, 10080);
    assert.equal(suite.availableCount, 1);
    assert.equal(suite.quote.taxTotal, 3240); // 9000 * 18% * 2 nights
  });

  test('capacity flag reflects guest count', async () => {
    const d = h.futureDates(5, 2);
    const res = await h.api(
      baseUrl,
      'GET',
      `/api/hotels/alpha-grand/availability?checkIn=${d.checkIn}&checkOut=${d.checkOut}&adults=3`
    );
    const deluxe = res.data.roomTypes.find((r) => r.name === 'Deluxe Room');
    const suite = res.data.roomTypes.find((r) => r.name === 'Suite');
    assert.equal(deluxe.guestsFit, false);
    assert.equal(suite.guestsFit, true);
  });

  test('availability excludes rooms with holds and rooms in maintenance', async () => {
    const d = h.futureDates(8, 2);
    const checkIn = h.parseDateOnly(d.checkIn);
    const checkOut = h.parseDateOnly(d.checkOut);
    const { allocateRoom } = require('../services/availability');

    // Sell both Deluxe rooms
    await allocateRoom({ roomTypeId: alphaDeluxe._id, checkInDate: checkIn, checkOutDate: checkOut, bookingId: new h.mongoose.Types.ObjectId() });
    await allocateRoom({ roomTypeId: alphaDeluxe._id, checkInDate: checkIn, checkOutDate: checkOut, bookingId: new h.mongoose.Types.ObjectId() });
    // Put the Suite room in maintenance
    await h.models.Room.updateMany({ roomType: alphaSuite._id }, { 'maintenance.active': true });

    const res = await h.api(
      baseUrl,
      'GET',
      `/api/hotels/alpha-grand/availability?checkIn=${d.checkIn}&checkOut=${d.checkOut}&adults=2`
    );
    const deluxe = res.data.roomTypes.find((r) => r.name === 'Deluxe Room');
    const suite = res.data.roomTypes.find((r) => r.name === 'Suite');
    assert.equal(deluxe.availableCount, 0);
    assert.equal(suite.availableCount, 0);
  });

  test('availability rejects bad dates, past dates and long stays', async () => {
    const d = h.futureDates(5, 2);
    const past = await h.api(
      baseUrl,
      'GET',
      `/api/hotels/alpha-grand/availability?checkIn=${h.addDays(h.todayIST(), -2)}&checkOut=${d.checkOut}&adults=2`
    );
    assert.equal(past.status, 400);
    assert.equal(past.data.code, 'DATE_IN_PAST');

    const reversed = await h.api(
      baseUrl,
      'GET',
      `/api/hotels/alpha-grand/availability?checkIn=${d.checkOut}&checkOut=${d.checkIn}&adults=2`
    );
    assert.equal(reversed.status, 400);

    const longStay = await h.api(
      baseUrl,
      'GET',
      `/api/hotels/alpha-grand/availability?checkIn=${d.checkIn}&checkOut=${h.addDays(d.checkIn, 31)}&adults=2`
    );
    assert.equal(longStay.status, 400);
    assert.equal(longStay.data.code, 'STAY_TOO_LONG');

    const missing = await h.api(baseUrl, 'GET', `/api/hotels/alpha-grand/availability?checkIn=${d.checkIn}`);
    assert.equal(missing.status, 400);
  });

  test('room type quote applies an eligible offer on the server', async () => {
    const d = h.futureDates(5, 2);
    const res = await h.api(
      baseUrl,
      'GET',
      `/api/room-types/${alphaDeluxe._id}?checkIn=${d.checkIn}&checkOut=${d.checkOut}&adults=2&offer=adv10`
    );
    assert.equal(res.status, 200);
    assert.equal(res.data.quote.offerApplied.code, 'ADV10');
    // 5000 - 10% = 4500 taxable, 12% GST = 540, night total 5040, 2 nights = 10080
    assert.equal(res.data.quote.discountTotal, 1000);
    assert.equal(res.data.quote.taxTotal, 1080);
    assert.equal(res.data.quote.total, 10080);
    assert.equal(res.data.availableCount, 2);
    assert.equal(res.data.quote.lines.length, 2);
  });

  test('room type quote rejects an ineligible or unknown offer, and hides offers from other hotels', async () => {
    const d = h.futureDates(5, 2);
    const minNights = await h.api(
      baseUrl,
      'GET',
      `/api/room-types/${alphaDeluxe._id}?checkIn=${d.checkIn}&checkOut=${d.checkOut}&adults=2&offer=STAY3`
    );
    assert.equal(minNights.status, 400);
    assert.equal(minNights.data.code, 'OFFER_NOT_ELIGIBLE');

    const unknown = await h.api(
      baseUrl,
      'GET',
      `/api/room-types/${alphaDeluxe._id}?checkIn=${d.checkIn}&checkOut=${d.checkOut}&adults=2&offer=NOPE`
    );
    assert.equal(unknown.status, 400);
    assert.equal(unknown.data.code, 'OFFER_INVALID');

    const otherHotel = await h.api(
      baseUrl,
      'GET',
      `/api/room-types/${alphaDeluxe._id}?checkIn=${d.checkIn}&checkOut=${d.checkOut}&adults=2&offer=BETA5`
    );
    assert.equal(otherHotel.status, 400);
  });

  test('room type detail works without dates and returns 404 for unknown ids', async () => {
    const res = await h.api(baseUrl, 'GET', `/api/room-types/${alphaDeluxe._id}`);
    assert.equal(res.status, 200);
    assert.equal(res.data.roomType.name, 'Deluxe Room');
    assert.equal(res.data.quote, null);
    assert.equal(res.data.availableCount, null);

    const missing = await h.api(baseUrl, 'GET', '/api/room-types/aaaaaaaaaaaaaaaaaaaaaaaa');
    assert.equal(missing.status, 404);
  });
});
