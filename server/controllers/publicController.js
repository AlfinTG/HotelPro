const mongoose = require('mongoose');
const { z } = require('zod');
const Hotel = require('../models/Hotel');
const RoomType = require('../models/RoomType');
const Offer = require('../models/Offer');
const { ApiError, asyncHandler } = require('../middleware/error');
const { parseDateOnly, todayIST } = require('../utils/dates');
const { MAX_NIGHTS, computeQuote, checkOfferEligibility } = require('../utils/pricing');
const { countAvailableRooms } = require('../services/availability');
const { serializeHotel, serializeRoomType, serializeOffer } = require('../utils/serializers');

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Dates must use the YYYY-MM-DD format.')
  .refine((v) => parseDateOnly(v) !== null, 'Enter a valid date.');

const availabilityQuerySchema = z.object({
  checkIn: dateString,
  checkOut: dateString,
  adults: z.coerce.number().int().min(1, 'At least one adult is required.').max(8, 'Too many guests.'),
  children: z.coerce.number().int().min(0).max(8).optional().default(0),
  offer: z.string().trim().max(24).optional().or(z.literal('')),
});

const roomTypeQuerySchema = z.object({
  checkIn: dateString.optional().or(z.literal('')),
  checkOut: dateString.optional().or(z.literal('')),
  adults: z.coerce.number().int().min(1).max(8).optional().default(1),
  children: z.coerce.number().int().min(0).max(8).optional().default(0),
  offer: z.string().trim().max(24).optional().or(z.literal('')),
});

function assertStayDates(checkIn, checkOut) {
  const start = parseDateOnly(checkIn);
  const end = parseDateOnly(checkOut);
  if (!start || !end) throw new ApiError(400, 'Enter valid check-in and check-out dates.', 'BAD_DATES');
  const nights = Math.round((end - start) / 86400000);
  if (nights < 1) throw new ApiError(400, 'Check-out must be after check-in.', 'BAD_DATES');
  if (nights > MAX_NIGHTS) {
    throw new ApiError(400, `Stays longer than ${MAX_NIGHTS} nights cannot be booked online.`, 'STAY_TOO_LONG');
  }
  if (checkIn < todayIST()) throw new ApiError(400, 'Check-in date cannot be in the past.', 'DATE_IN_PAST');
  return { checkInDate: checkIn, checkOutDate: checkOut, nights };
}

async function attachPriceFrom(hotels) {
  const ids = hotels.map((h) => h._id);
  const roomTypes = await RoomType.find({ hotel: { $in: ids }, active: true }).select('hotel baseRate name').lean();
  const map = new Map();
  for (const rt of roomTypes) {
    const key = String(rt.hotel);
    if (!map.has(key)) map.set(key, { priceFrom: Infinity, roomTypeNames: [] });
    const entry = map.get(key);
    entry.priceFrom = Math.min(entry.priceFrom, rt.baseRate);
    entry.roomTypeNames.push(rt.name);
  }
  return hotels.map((h) => {
    const entry = map.get(String(h._id)) || { priceFrom: 0, roomTypeNames: [] };
    return serializeHotel(h, {
      priceFrom: Number.isFinite(entry.priceFrom) ? entry.priceFrom : 0,
      roomTypeNames: entry.roomTypeNames,
    });
  });
}

/** GET /api/offers — active offers across published hotels (for the home page). */
const listPublicOffers = asyncHandler(async (req, res) => {
  const hotels = await Hotel.find({ published: true }).select('_id name slug area').lean();
  const map = new Map(hotels.map((h) => [String(h._id), h]));
  const today = todayIST();
  const offers = await Offer.find({
    hotel: { $in: hotels.map((h) => h._id) },
    active: true,
    validTo: { $gte: parseDateOnly(today) },
  })
    .sort({ percent: -1 })
    .limit(9)
    .lean();
  res.json({
    today,
    offers: offers.map((o) => {
      const h = map.get(String(o.hotel));
      return {
        ...serializeOffer(o),
        hotel: h ? { name: h.name, slug: h.slug, area: h.area } : null,
      };
    }),
  });
});

/** GET /api/hotels/meta — filter options for the hotel list. */
const getMeta = asyncHandler(async (req, res) => {
  const hotels = await Hotel.find({ published: true }).lean();
  const hotelIds = hotels.map((h) => h._id);
  const roomTypes = await RoomType.find({ hotel: { $in: hotelIds }, active: true }).select('hotel baseRate name').lean();
  const areas = [...new Set(hotels.map((h) => h.area))].sort();
  const amenitySet = new Set();
  hotels.forEach((h) => (h.amenities || []).forEach((a) => amenitySet.add(a)));
  const roomTypeNames = [...new Set(roomTypes.map((rt) => rt.name))].sort();
  const rates = roomTypes.map((rt) => rt.baseRate);
  res.json({
    areas,
    amenities: [...amenitySet].sort(),
    roomTypes: roomTypeNames,
    priceRange: {
      min: rates.length ? Math.min(...rates) : 0,
      max: rates.length ? Math.max(...rates) : 0,
    },
    demoNotice:
      'Sample data: hotel names and areas come from public sources. Rooms, prices, photos, ratings and availability are demo data.',
  });
});

/** GET /api/hotels — list published hotels with filters. */
const listHotels = asyncHandler(async (req, res) => {
  const { area, minPrice, maxPrice, roomType, amenities, minRating, sort } = req.query;
  const hotels = await Hotel.find({ published: true }).lean();
  let items = await attachPriceFrom(hotels);

  if (area) items = items.filter((h) => h.area.toLowerCase() === String(area).toLowerCase());
  if (minPrice !== undefined && minPrice !== '' && !Number.isNaN(Number(minPrice))) {
    items = items.filter((h) => h.priceFrom >= Number(minPrice));
  }
  if (maxPrice !== undefined && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
    items = items.filter((h) => h.priceFrom <= Number(maxPrice));
  }
  if (roomType) {
    const needle = String(roomType).toLowerCase();
    items = items.filter((h) => h.roomTypeNames.some((name) => name.toLowerCase().includes(needle)));
  }
  if (amenities) {
    const wanted = String(amenities)
      .split(',')
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean);
    items = items.filter((h) => {
      const have = h.amenities.map((a) => a.toLowerCase());
      return wanted.every((w) => have.includes(w));
    });
  }
  if (minRating) items = items.filter((h) => h.demoRating >= Number(minRating));

  if (sort === 'price_low') items.sort((a, b) => a.priceFrom - b.priceFrom);
  else if (sort === 'price_high') items.sort((a, b) => b.priceFrom - a.priceFrom);
  else if (sort === 'rating') items.sort((a, b) => b.demoRating - a.demoRating);
  else items.sort((a, b) => Number(b.featured) - Number(a.featured) || b.demoRating - a.demoRating);

  // roomTypeNames is only useful for filtering
  const publicItems = items.map(({ roomTypeNames, ...rest }) => rest);
  res.json({ hotels: publicItems, total: publicItems.length });
});

/** GET /api/hotels/:slug — hotel detail with room types and active offers. */
const getHotel = asyncHandler(async (req, res) => {
  const hotel = await Hotel.findOne({ slug: req.params.slug, published: true });
  if (!hotel) throw new ApiError(404, 'Hotel not found.', 'HOTEL_NOT_FOUND');
  const roomTypes = await RoomType.find({ hotel: hotel._id, active: true }).sort({ baseRate: 1 }).lean();
  const today = todayIST();
  const offers = await Offer.find({
    hotel: hotel._id,
    active: true,
    validTo: { $gte: parseDateOnly(today) },
  }).lean();
  const priceFrom = roomTypes.length ? Math.min(...roomTypes.map((rt) => rt.baseRate)) : 0;
  res.json({
    hotel: serializeHotel(hotel, { priceFrom }),
    roomTypes: roomTypes.map((rt) => serializeRoomType(rt)),
    offers: offers.map(serializeOffer),
  });
});

/** GET /api/hotels/:slug/availability — live room availability and totals for dates. */
const getHotelAvailability = asyncHandler(async (req, res) => {
  const q = res.locals.query;
  const hotel = await Hotel.findOne({ slug: req.params.slug, published: true });
  if (!hotel) throw new ApiError(404, 'Hotel not found.', 'HOTEL_NOT_FOUND');
  const { checkInDate, checkOutDate } = assertStayDates(q.checkIn, q.checkOut);
  const start = parseDateOnly(checkInDate);
  const end = parseDateOnly(checkOutDate);
  const today = todayIST();

  const roomTypes = await RoomType.find({ hotel: hotel._id, active: true }).sort({ baseRate: 1 });
  const offers = await Offer.find({
    hotel: hotel._id,
    active: true,
    validTo: { $gte: start },
  });

  const results = [];
  for (const rt of roomTypes) {
    // eslint-disable-next-line no-await-in-loop
    const availableCount = await countAvailableRooms(rt._id, start, end);
    const guestsFit = q.adults + q.children <= rt.maxGuests;
    const quote = computeQuote({ baseRate: rt.baseRate, checkIn: checkInDate, checkOut: checkOutDate });
    const eligibleOffers = offers
      .filter((offer) => checkOfferEligibility(offer, { checkIn: checkInDate, checkOut: checkOutDate, today, roomTypeId: rt._id }).eligible)
      .map((offer) => {
        const offered = computeQuote({ baseRate: rt.baseRate, checkIn: checkInDate, checkOut: checkOutDate, offer });
        return {
          ...serializeOffer(offer),
          total: offered.total,
          discountTotal: offered.discountTotal,
          taxTotal: offered.taxTotal,
        };
      });
    results.push(
      serializeRoomType(rt, {
        availableCount,
        guestsFit,
        quote: { ...quote, lines: undefined },
        eligibleOffers,
      })
    );
  }

  res.json({
    hotel: { id: String(hotel._id), name: hotel.name, slug: hotel.slug, area: hotel.area },
    checkIn: checkInDate,
    checkOut: checkOutDate,
    adults: q.adults,
    children: q.children,
    nights: Math.round((end - start) / 86400000),
    roomTypes: results,
  });
});

/** GET /api/room-types/:id — room detail with optional live quote. */
const getRoomType = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError(404, 'Room type not found.', 'ROOM_TYPE_NOT_FOUND');
  }
  const q = res.locals.query;
  const rt = await RoomType.findById(req.params.id);
  if (!rt || !rt.active) throw new ApiError(404, 'Room type not found.', 'ROOM_TYPE_NOT_FOUND');
  const hotel = await Hotel.findById(rt.hotel);
  if (!hotel || !hotel.published) throw new ApiError(404, 'Hotel not found.', 'HOTEL_NOT_FOUND');

  const today = todayIST();
  const offers = await Offer.find({ hotel: hotel._id, active: true, validTo: { $gte: parseDateOnly(today) } });
  const base = {
    roomType: serializeRoomType(rt),
    hotel: serializeHotel(hotel),
    offers: offers.map(serializeOffer),
  };

  if (!q.checkIn || !q.checkOut) {
    return res.json({ ...base, quote: null, availableCount: null });
  }

  const { checkInDate, checkOutDate } = assertStayDates(q.checkIn, q.checkOut);
  const start = parseDateOnly(checkInDate);
  const end = parseDateOnly(checkOutDate);
  const availableCount = await countAvailableRooms(rt._id, start, end);

  let selectedOffer = null;
  if (q.offer) {
    selectedOffer = offers.find((o) => o.code === String(q.offer).toUpperCase()) || null;
    if (!selectedOffer) {
      throw new ApiError(400, 'This offer code is not valid for this hotel.', 'OFFER_INVALID');
    }
    const check = checkOfferEligibility(selectedOffer, {
      checkIn: checkInDate,
      checkOut: checkOutDate,
      today,
      roomTypeId: rt._id,
    });
    if (!check.eligible) throw new ApiError(400, check.reason, 'OFFER_NOT_ELIGIBLE');
  }

  const quote = computeQuote({ baseRate: rt.baseRate, checkIn: checkInDate, checkOut: checkOutDate, offer: selectedOffer });
  const eligibleOffers = [];
  for (const offer of offers) {
    const check = checkOfferEligibility(offer, { checkIn: checkInDate, checkOut: checkOutDate, today, roomTypeId: rt._id });
    if (check.eligible) {
      const offered = computeQuote({ baseRate: rt.baseRate, checkIn: checkInDate, checkOut: checkOutDate, offer });
      eligibleOffers.push({
        ...serializeOffer(offer),
        total: offered.total,
        discountTotal: offered.discountTotal,
      });
    }
  }

  res.json({
    ...base,
    checkIn: checkInDate,
    checkOut: checkOutDate,
    adults: q.adults,
    children: q.children,
    nights: quote.nightCount,
    availableCount,
    guestsFit: q.adults + q.children <= rt.maxGuests,
    quote,
    eligibleOffers,
  });
});

module.exports = {
  listPublicOffers,
  getMeta,
  listHotels,
  getHotel,
  getHotelAvailability,
  getRoomType,
  schemas: { availabilityQuerySchema, roomTypeQuerySchema },
};
