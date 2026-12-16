const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const {
  computeQuote,
  checkOfferEligibility,
  gstRateFor,
  round2,
} = require('../utils/pricing');
const {
  eachNight,
  addDays,
  diffDays,
  todayIST,
  parseDateOnly,
  formatDateOnly,
} = require('../utils/dates');

describe('Date helpers', () => {
  test('eachNight lists every night and excludes check-out day', () => {
    assert.deepEqual(eachNight('2026-12-10', '2026-12-13'), ['2026-12-10', '2026-12-11', '2026-12-12']);
  });

  test('addDays crosses month and year boundaries', () => {
    assert.equal(addDays('2026-12-30', 3), '2027-01-02');
    assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  });

  test('diffDays returns whole days and supports negative values', () => {
    assert.equal(diffDays('2026-12-10', '2026-12-15'), 5);
    assert.equal(diffDays('2026-12-15', '2026-12-10'), -5);
  });

  test('parseDateOnly rejects impossible dates and bad formats', () => {
    assert.equal(parseDateOnly('2026-02-30'), null);
    assert.equal(parseDateOnly('16-12-2026'), null);
    assert.equal(parseDateOnly('2026-12-16').getTime(), parseDateOnly('2026-12-16').getTime());
    assert.equal(formatDateOnly(parseDateOnly('2026-12-16')), '2026-12-16');
  });

  test('todayIST uses the India calendar date (UTC+5:30)', () => {
    // 2026-12-16 20:00 UTC is 2026-12-17 01:30 in India
    assert.equal(todayIST(new Date('2026-12-16T20:00:00Z')), '2026-12-17');
    // 2026-12-16 18:00 UTC is 2026-12-16 23:30 in India
    assert.equal(todayIST(new Date('2026-12-16T18:00:00Z')), '2026-12-16');
  });
});

describe('GST slab and rounding', () => {
  test('12% up to and including ₹7,500 and 18% above ₹7,500', () => {
    assert.equal(gstRateFor(7500), 0.12);
    assert.equal(gstRateFor(7500.01), 0.18);
    assert.equal(gstRateFor(1), 0.12);
  });

  test('round2 rounds to paise', () => {
    assert.equal(round2(2365.435), 2365.44);
    assert.equal(round2(123.456), 123.46);
    assert.equal(round2(100), 100);
  });
});

describe('computeQuote', () => {
  test('2 nights at ₹5,000 with no offer: 12% GST each night', () => {
    const q = computeQuote({ baseRate: 5000, checkIn: '2026-12-10', checkOut: '2026-12-12' });
    assert.equal(q.nightCount, 2);
    assert.equal(q.roomSubtotal, 10000);
    assert.equal(q.discountTotal, 0);
    assert.equal(q.taxTotal, 1200);
    assert.equal(q.total, 11200);
    assert.equal(q.offerApplied, null);
    assert.deepEqual(q.lines.map((n) => n.date), ['2026-12-10', '2026-12-11']);
    assert.equal(q.lines[0].gstRate, 0.12);
    assert.equal(q.lines[0].gstAmount, 600);
  });

  test('slab boundary: ₹7,500 is taxed at 12% and ₹7,501 at 18%', () => {
    const low = computeQuote({ baseRate: 7500, checkIn: '2026-12-10', checkOut: '2026-12-11' });
    assert.equal(low.taxTotal, 900);
    assert.equal(low.total, 8400);

    const high = computeQuote({ baseRate: 7501, checkIn: '2026-12-10', checkOut: '2026-12-11' });
    assert.equal(high.taxTotal, round2(7501 * 0.18));
    assert.equal(high.taxTotal, 1350.18);
    assert.equal(high.total, 8851.18);
  });

  test('high-rate room uses 18% GST', () => {
    const q = computeQuote({ baseRate: 16000, checkIn: '2026-12-10', checkOut: '2026-12-12' });
    assert.equal(q.roomSubtotal, 32000);
    assert.equal(q.taxTotal, 5760);
    assert.equal(q.total, 37760);
  });

  test('offer discount can move a night into the lower GST slab', () => {
    const offer = { code: 'ADV10', name: 'Advance Saver', percent: 10, active: true };
    const q = computeQuote({ baseRate: 8000, checkIn: '2026-12-10', checkOut: '2026-12-12', offer });
    assert.equal(q.nightCount, 2);
    // 8000 - 800 = 7200 taxable -> 12% GST
    assert.equal(q.lines[0].discount, 800);
    assert.equal(q.lines[0].taxable, 7200);
    assert.equal(q.lines[0].gstAmount, 864);
    assert.equal(q.lines[0].total, 8064);
    assert.equal(q.discountTotal, 1600);
    assert.equal(q.roomSubtotal, 16000);
    assert.equal(q.taxTotal, 1728);
    assert.equal(q.total, 16128);
    assert.deepEqual(q.offerApplied, { code: 'ADV10', name: 'Advance Saver', percent: 10 });
  });

  test('fractional paise totals round correctly with 12% offer', () => {
    const offer = { code: 'STAY3', name: 'Long Stay', percent: 12, active: true };
    const q = computeQuote({ baseRate: 2400, checkIn: '2026-12-10', checkOut: '2026-12-13', offer });
    // 2400 * 0.12 = 288 discount -> taxable 2112 -> GST 253.44 -> night total 2365.44
    assert.equal(q.lines[0].discount, 288);
    assert.equal(q.lines[0].taxable, 2112);
    assert.equal(q.lines[0].gstAmount, 253.44);
    assert.equal(q.lines[0].total, 2365.44);
    assert.equal(q.total, 7096.32);
    assert.equal(q.nightCount, 3);
  });

  test('single night stay is supported', () => {
    const q = computeQuote({ baseRate: 2400, checkIn: '2026-12-10', checkOut: '2026-12-11' });
    assert.equal(q.nightCount, 1);
    assert.equal(q.total, 2688);
  });

  test('quote lines always sum to displayed totals', () => {
    const offer = { code: 'X', name: 'X', percent: 13, active: true };
    const q = computeQuote({ baseRate: 6789, checkIn: '2026-12-10', checkOut: '2026-12-16', offer });
    const sum = (key) => round2(q.lines.reduce((s, n) => s + n[key], 0));
    assert.equal(sum('baseRate'), q.roomSubtotal);
    assert.equal(sum('discount'), q.discountTotal);
    assert.equal(sum('gstAmount'), q.taxTotal);
    assert.equal(sum('total'), q.total);
    assert.equal(round2(q.roomSubtotal - q.discountTotal + q.taxTotal), q.total);
  });
});

describe('checkOfferEligibility', () => {
  const baseOffer = {
    active: true,
    percent: 10,
    minNights: 1,
    advanceDays: 0,
    validFrom: parseDateOnly('2026-12-01'),
    validTo: parseDateOnly('2026-12-31'),
    roomTypes: [],
  };
  const stay = { checkIn: '2026-12-10', checkOut: '2026-12-12', today: '2026-12-01' };

  test('eligible inside the offer window', () => {
    assert.deepEqual(checkOfferEligibility(baseOffer, stay), { eligible: true, reason: null });
  });

  test('rejects inactive offers', () => {
    assert.equal(checkOfferEligibility({ ...baseOffer, active: false }, stay).eligible, false);
  });

  test('rejects stays starting before validFrom or ending after validTo', () => {
    assert.equal(checkOfferEligibility(baseOffer, { ...stay, checkIn: '2026-11-30', checkOut: '2026-12-02' }).eligible, false);
    // Last night is 2026-12-31 -> allowed
    assert.equal(checkOfferEligibility(baseOffer, { ...stay, checkIn: '2026-12-30', checkOut: '2027-01-01' }).eligible, true);
    // Last night is 2027-01-01 -> not allowed
    assert.equal(checkOfferEligibility(baseOffer, { ...stay, checkIn: '2026-12-31', checkOut: '2027-01-02' }).eligible, false);
  });

  test('enforces minNights', () => {
    const offer = { ...baseOffer, minNights: 3 };
    const oneNight = checkOfferEligibility(offer, { ...stay, checkOut: '2026-12-11' });
    assert.equal(oneNight.eligible, false);
    assert.match(oneNight.reason, /at least 3 nights/);
    assert.equal(checkOfferEligibility(offer, { ...stay, checkOut: '2026-12-13' }).eligible, true);
  });

  test('enforces advanceDays against today', () => {
    const offer = { ...baseOffer, advanceDays: 21 };
    const soon = checkOfferEligibility(offer, stay);
    assert.equal(soon.eligible, false);
    assert.match(soon.reason, /21 days before check-in/);
    // 2026-12-10 is 22 days after 2026-11-18
    assert.equal(checkOfferEligibility(offer, { ...stay, today: '2026-11-18' }).eligible, true);
  });

  test('enforces room-type restriction when set', () => {
    const offer = { ...baseOffer, roomTypes: ['aaaaaaaaaaaaaaaaaaaaaaaa'] };
    const withType = { ...stay, roomTypeId: 'aaaaaaaaaaaaaaaaaaaaaaaa' };
    assert.equal(checkOfferEligibility(offer, withType).eligible, true);
    assert.equal(checkOfferEligibility(offer, { ...stay, roomTypeId: 'bbbbbbbbbbbbbbbbbbbbbbbb' }).eligible, false);
  });

  test('allows offer with no room-type restriction', () => {
    assert.equal(checkOfferEligibility(baseOffer, { ...stay, roomTypeId: 'anything' }).eligible, true);
  });
});
