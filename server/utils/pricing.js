/**
 * Server-side pricing for a hotel stay.
 * The client never calculates totals; it displays the quote returned by the API.
 *
 * Rules (documented in DOCUMENTS/PRD.md):
 *  - Nightly rate comes from the room type base rate (INR).
 *  - An eligible offer takes a percentage off the nightly rate, per night.
 *  - GST is applied per night on the discounted rate:
 *      12% when the nightly taxable value is up to and including ₹7,500
 *      18% when it is above ₹7,500
 *  - All amounts are rounded to 2 decimals.
 */

const { eachNight } = require('./dates');

const MAX_NIGHTS = 30;
const GST_LOW_SLAB_LIMIT = 7500;
const GST_LOW_RATE = 0.12;
const GST_HIGH_RATE = 0.18;

function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function gstRateFor(taxable) {
  return taxable <= GST_LOW_SLAB_LIMIT ? GST_LOW_RATE : GST_HIGH_RATE;
}

/**
 * Check whether an offer may be used for a stay.
 * @returns {{ eligible: boolean, reason: string | null }}
 */
function checkOfferEligibility(offer, { checkIn, checkOut, today, roomTypeId }) {
  if (!offer || offer.active === false) {
    return { eligible: false, reason: 'This offer is not available.' };
  }
  const validFrom = offer.validFrom ? new Date(offer.validFrom).toISOString().slice(0, 10) : null;
  const validTo = offer.validTo ? new Date(offer.validTo).toISOString().slice(0, 10) : null;
  const lastNight = new Date(new Date(`${checkOut}T00:00:00.000Z`).getTime() - 86400000)
    .toISOString()
    .slice(0, 10);

  if (validFrom && checkIn < validFrom) {
    return { eligible: false, reason: 'This offer does not apply to the selected dates.' };
  }
  if (validTo && lastNight > validTo) {
    return { eligible: false, reason: 'This offer does not apply to the selected dates.' };
  }

  const nights = Math.round(
    (new Date(`${checkOut}T00:00:00.000Z`) - new Date(`${checkIn}T00:00:00.000Z`)) / 86400000
  );
  if (offer.minNights && nights < offer.minNights) {
    return {
      eligible: false,
      reason: `This offer needs a stay of at least ${offer.minNights} night${offer.minNights > 1 ? 's' : ''}.`,
    };
  }

  if (offer.advanceDays && offer.advanceDays > 0) {
    const daysAhead = Math.round(
      (new Date(`${checkIn}T00:00:00.000Z`) - new Date(`${today}T00:00:00.000Z`)) / 86400000
    );
    if (daysAhead < offer.advanceDays) {
      return {
        eligible: false,
        reason: `This offer needs a booking at least ${offer.advanceDays} days before check-in.`,
      };
    }
  }

  if (Array.isArray(offer.roomTypes) && offer.roomTypes.length > 0 && roomTypeId) {
    const applies = offer.roomTypes.some((id) => String(id) === String(roomTypeId));
    if (!applies) {
      return { eligible: false, reason: 'This offer does not apply to this room type.' };
    }
  }

  return { eligible: true, reason: null };
}

/**
 * Build the price breakdown for a stay.
 * @param {object} params
 * @param {number} params.baseRate - nightly room rate in INR
 * @param {string} params.checkIn - "YYYY-MM-DD"
 * @param {string} params.checkOut - "YYYY-MM-DD"
 * @param {object|null} params.offer - offer document with percent, code, name
 */
function computeQuote({ baseRate, checkIn, checkOut, offer = null }) {
  const nights = eachNight(checkIn, checkOut);
  const percent = offer ? Number(offer.percent) || 0 : 0;

  const lines = nights.map((date) => {
    const rate = round2(Number(baseRate));
    const discount = round2((rate * percent) / 100);
    const taxable = round2(rate - discount);
    const gstRate = gstRateFor(taxable);
    const gstAmount = round2(taxable * gstRate);
    return {
      date,
      baseRate: rate,
      discount,
      taxable,
      gstRate,
      gstAmount,
      total: round2(taxable + gstAmount),
    };
  });

  const roomSubtotal = round2(lines.reduce((s, l) => s + l.baseRate, 0));
  const discountTotal = round2(lines.reduce((s, l) => s + l.discount, 0));
  const taxableTotal = round2(lines.reduce((s, l) => s + l.taxable, 0));
  const taxTotal = round2(lines.reduce((s, l) => s + l.gstAmount, 0));
  const total = round2(lines.reduce((s, l) => s + l.total, 0));

  return {
    lines,
    nightCount: lines.length,
    roomSubtotal,
    discountTotal,
    taxableTotal,
    taxTotal,
    total,
    offerApplied: offer
      ? { code: offer.code, name: offer.name, percent }
      : null,
  };
}

module.exports = {
  MAX_NIGHTS,
  GST_LOW_SLAB_LIMIT,
  GST_LOW_RATE,
  GST_HIGH_RATE,
  round2,
  gstRateFor,
  checkOfferEligibility,
  computeQuote,
};
