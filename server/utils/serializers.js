const { formatDateOnly } = require('./dates');

function idOf(value) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  return String(value._id || value);
}

function serializeRoomType(rt, extra = {}) {
  const obj = rt.toObject ? rt.toObject() : rt;
  return {
    id: String(obj._id),
    hotel: idOf(obj.hotel),
    name: obj.name,
    description: obj.description || '',
    maxGuests: obj.maxGuests,
    bedType: obj.bedType,
    sizeSqft: obj.sizeSqft || 0,
    baseRate: obj.baseRate,
    amenities: obj.amenities || [],
    photos: obj.photos || [],
    active: obj.active !== false,
    ...extra,
  };
}

function serializeHotel(hotel, extra = {}) {
  const obj = hotel.toObject ? hotel.toObject() : hotel;
  return {
    id: String(obj._id),
    name: obj.name,
    slug: obj.slug,
    area: obj.area,
    address: obj.address,
    description: obj.description,
    amenities: obj.amenities || [],
    photos: obj.photos || [],
    demoRating: obj.demoRating,
    demoReviewCount: obj.demoReviewCount,
    checkInTime: obj.checkInTime,
    checkOutTime: obj.checkOutTime,
    policies: obj.policies || [],
    sources: obj.sources || [],
    featured: !!obj.featured,
    ...extra,
  };
}

function serializeOffer(offer) {
  const obj = offer.toObject ? offer.toObject() : offer;
  return {
    id: String(obj._id),
    hotel: idOf(obj.hotel),
    name: obj.name,
    code: obj.code,
    description: obj.description || '',
    percent: obj.percent,
    minNights: obj.minNights || 1,
    advanceDays: obj.advanceDays || 0,
    validFrom: formatDateOnly(obj.validFrom),
    validTo: formatDateOnly(obj.validTo),
    roomTypes: (obj.roomTypes || []).map(idOf),
    active: obj.active !== false,
  };
}

function serializePrice(price) {
  if (!price) return null;
  return {
    currency: price.currency || 'INR',
    baseRate: price.baseRate,
    lines: (price.lines || []).map((l) => ({
      date: formatDateOnly(l.date),
      baseRate: l.baseRate,
      discount: l.discount,
      taxable: l.taxable,
      gstRate: l.gstRate,
      gstAmount: l.gstAmount,
      total: l.total,
    })),
    roomSubtotal: price.roomSubtotal,
    discountTotal: price.discountTotal || 0,
    taxTotal: price.taxTotal,
    total: price.total,
  };
}

function serializeBooking(booking) {
  const obj = booking.toObject ? booking.toObject() : booking;
  const hotel = obj.hotel && obj.hotel.name ? obj.hotel : null;
  const roomType = obj.roomType && obj.roomType.name ? obj.roomType : null;
  const room = obj.room && obj.room.roomNumber ? obj.room : null;
  return {
    id: String(obj._id),
    reference: obj.reference,
    invoiceNumber: obj.invoiceNumber,
    status: obj.status,
    source: obj.source,
    hotel: hotel
      ? { id: String(hotel._id), name: hotel.name, slug: hotel.slug, area: hotel.area, address: hotel.address }
      : { id: idOf(obj.hotel), name: null, slug: null, area: null, address: null },
    roomType: roomType
      ? { id: String(roomType._id), name: roomType.name }
      : { id: idOf(obj.roomType), name: null },
    room: room
      ? { id: String(room._id), roomNumber: room.roomNumber }
      : obj.room
        ? { id: idOf(obj.room), roomNumber: null }
        : null,
    guest: obj.guest,
    checkIn: formatDateOnly(obj.checkIn),
    checkOut: formatDateOnly(obj.checkOut),
    nights: obj.nights,
    adults: obj.adults,
    children: obj.children || 0,
    price: serializePrice(obj.price),
    offer: obj.offer && obj.offer.code ? obj.offer : null,
    payment: obj.payment,
    cancel: obj.cancel && obj.cancel.at ? obj.cancel : null,
    history: (obj.history || []).map((h) => ({
      status: h.status,
      at: h.at,
      byRole: h.byRole,
      note: h.note,
    })),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

const POPULATE_BOOKING = [
  { path: 'hotel', select: 'name slug area address' },
  { path: 'roomType', select: 'name' },
  { path: 'room', select: 'roomNumber' },
];

module.exports = {
  serializeHotel,
  serializeRoomType,
  serializeOffer,
  serializeBooking,
  serializePrice,
  POPULATE_BOOKING,
};
