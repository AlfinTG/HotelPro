const mongoose = require('mongoose');
const { z } = require('zod');
const RoomType = require('../models/RoomType');
const Room = require('../models/Room');
const Offer = require('../models/Offer');
const Hotel = require('../models/Hotel');
const { ApiError, asyncHandler } = require('../middleware/error');
const { parseDateOnly, todayIST, addDays } = require('../utils/dates');
const { computeHotelReport } = require('../services/reports');
const { serializeRoomType, serializeOffer, serializeHotel } = require('../utils/serializers');

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the YYYY-MM-DD date format.')
  .refine((v) => parseDateOnly(v) !== null, 'Enter a valid date.');

// ── Room types ────────────────────────────────────────────────────────────────

const roomTypeSchema = z.object({
  name: z.string().trim().min(2, 'Room type name is required.').max(80),
  description: z.string().trim().max(1200).optional().default(''),
  maxGuests: z.coerce.number().int().min(1).max(8),
  bedType: z.string().trim().min(2, 'Bed type is required.').max(40),
  sizeSqft: z.coerce.number().min(0).max(10000).optional().default(0),
  baseRate: z.coerce.number().min(500, 'Rate must be at least ₹500.').max(500000),
  amenities: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
  photos: z.array(z.string().trim().url('Photo links must be valid URLs.')).max(8).optional().default([]),
  active: z.boolean().optional().default(true),
});

/** GET /api/staff/room-types */
const listRoomTypes = asyncHandler(async (req, res) => {
  const roomTypes = await RoomType.find({ hotel: req.hotelId }).sort({ baseRate: 1 });
  const rooms = await Room.find({ hotel: req.hotelId })
    .select('roomType roomNumber floor housekeeping maintenance.active')
    .sort({ roomNumber: 1 })
    .lean();
  const items = roomTypes.map((rt) =>
    serializeRoomType(rt, {
      rooms: rooms
        .filter((r) => String(r.roomType) === String(rt._id))
        .map((r) => ({
          id: String(r._id),
          roomNumber: r.roomNumber,
          floor: r.floor,
          housekeeping: r.housekeeping,
          maintenance: !!r.maintenance.active,
        })),
    })
  );
  res.json({ roomTypes: items });
});

/** POST /api/staff/room-types */
const createRoomType = asyncHandler(async (req, res) => {
  const existing = await RoomType.findOne({ hotel: req.hotelId, name: req.body.name });
  if (existing) throw new ApiError(409, 'A room type with this name already exists.', 'DUPLICATE');
  const roomType = await RoomType.create({ ...req.body, hotel: req.hotelId });
  res.status(201).json({ message: 'Room type created.', roomType: serializeRoomType(roomType, { rooms: [] }) });
});

const updateRoomTypeSchema = roomTypeSchema.partial();

/** PUT /api/staff/room-types/:id */
const updateRoomType = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError(404, 'Room type not found.', 'ROOM_TYPE_NOT_FOUND');
  }
  const roomType = await RoomType.findOne({ _id: req.params.id, hotel: req.hotelId });
  if (!roomType) throw new ApiError(404, 'Room type not found for this hotel.', 'ROOM_TYPE_NOT_FOUND');
  if (req.body.name && req.body.name !== roomType.name) {
    const existing = await RoomType.findOne({ hotel: req.hotelId, name: req.body.name });
    if (existing) throw new ApiError(409, 'A room type with this name already exists.', 'DUPLICATE');
  }
  Object.assign(roomType, req.body);
  await roomType.save();
  res.json({ message: 'Room type updated.', roomType: serializeRoomType(roomType) });
});

// ── Physical rooms ────────────────────────────────────────────────────────────

const createRoomSchema = z.object({
  roomTypeId: z.string().min(1, 'Choose a room type.'),
  roomNumber: z.string().trim().min(1, 'Room number is required.').max(12),
  floor: z.coerce.number().int().min(-5).max(100).optional().default(0),
});

/** POST /api/staff/rooms */
const createRoom = asyncHandler(async (req, res) => {
  const { roomTypeId, roomNumber, floor } = req.body;
  if (!mongoose.Types.ObjectId.isValid(roomTypeId)) throw new ApiError(400, 'Choose a room type.', 'BAD_ROOM_TYPE');
  const roomType = await RoomType.findOne({ _id: roomTypeId, hotel: req.hotelId });
  if (!roomType) throw new ApiError(404, 'Room type not found for this hotel.', 'ROOM_TYPE_NOT_FOUND');
  const existing = await Room.findOne({ hotel: req.hotelId, roomNumber });
  if (existing) throw new ApiError(409, `Room ${roomNumber} already exists in this hotel.`, 'DUPLICATE');
  const room = await Room.create({
    hotel: req.hotelId,
    roomType: roomType._id,
    roomNumber,
    floor,
  });
  res.status(201).json({
    message: `Room ${room.roomNumber} added.`,
    room: { id: String(room._id), roomNumber: room.roomNumber, floor: room.floor, roomTypeId: String(room.roomType), housekeeping: room.housekeeping, maintenance: false },
  });
});

const updateRoomSchema = z.object({
  roomNumber: z.string().trim().min(1).max(12).optional(),
  floor: z.coerce.number().int().min(-5).max(100).optional(),
  roomTypeId: z.string().optional(),
});

/** PUT /api/staff/rooms/:id */
const updateRoom = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  const room = await Room.findOne({ _id: id, hotel: req.hotelId });
  if (!room) throw new ApiError(404, 'Room not found for this hotel.', 'ROOM_NOT_FOUND');

  if (req.body.roomNumber && req.body.roomNumber !== room.roomNumber) {
    const existing = await Room.findOne({ hotel: req.hotelId, roomNumber: req.body.roomNumber });
    if (existing) throw new ApiError(409, `Room ${req.body.roomNumber} already exists in this hotel.`, 'DUPLICATE');
    room.roomNumber = req.body.roomNumber;
  }
  if (req.body.floor !== undefined) room.floor = req.body.floor;
  if (req.body.roomTypeId && String(req.body.roomTypeId) !== String(room.roomType)) {
    if (!mongoose.Types.ObjectId.isValid(req.body.roomTypeId)) throw new ApiError(400, 'Choose a room type.', 'BAD_ROOM_TYPE');
    const roomType = await RoomType.findOne({ _id: req.body.roomTypeId, hotel: req.hotelId });
    if (!roomType) throw new ApiError(404, 'Room type not found for this hotel.', 'ROOM_TYPE_NOT_FOUND');
    const todayDate = parseDateOnly(todayIST());
    const hasCurrent = (room.currentBookings || []).some((slot) => slot.checkOut > todayDate);
    if (hasCurrent) {
      throw new ApiError(409, 'This room has current or upcoming bookings. Change its type after they finish.', 'ROOM_HAS_BOOKINGS');
    }
    room.roomType = roomType._id;
  }
  await room.save();
  res.json({
    message: `Room ${room.roomNumber} updated.`,
    room: { id: String(room._id), roomNumber: room.roomNumber, floor: room.floor, roomTypeId: String(room.roomType), housekeeping: room.housekeeping, maintenance: !!room.maintenance.active },
  });
});

// ── Offers ────────────────────────────────────────────────────────────────────

const offerSchema = z.object({
  name: z.string().trim().min(2, 'Offer name is required.').max(100),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{3,24}$/, 'Offer code must be 3–24 letters or numbers.'),
  description: z.string().trim().max(500).optional().default(''),
  percent: z.coerce.number().min(1, 'Discount must be at least 1%.').max(50, 'Discount cannot exceed 50%.'),
  minNights: z.coerce.number().int().min(1).max(30).optional().default(1),
  advanceDays: z.coerce.number().int().min(0).max(365).optional().default(0),
  validFrom: dateString,
  validTo: dateString,
  roomTypes: z.array(z.string()).optional().default([]),
  active: z.boolean().optional().default(true),
});

async function validateOfferRoomTypes(roomTypeIds, hotelId) {
  if (!roomTypeIds || roomTypeIds.length === 0) return [];
  for (const id of roomTypeIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid room type in offer.', 'BAD_ROOM_TYPE');
  }
  const count = await RoomType.countDocuments({ _id: { $in: roomTypeIds }, hotel: hotelId });
  if (count !== new Set(roomTypeIds).size) {
    throw new ApiError(400, 'Offer room types must belong to this hotel.', 'ROOM_MISMATCH');
  }
  return roomTypeIds;
}

/** GET /api/staff/offers */
const listOffers = asyncHandler(async (req, res) => {
  const offers = await Offer.find({ hotel: req.hotelId }).sort({ createdAt: -1 });
  res.json({ offers: offers.map(serializeOffer), today: todayIST() });
});

/** POST /api/staff/offers */
const createOffer = asyncHandler(async (req, res) => {
  const b = req.body;
  if (b.validTo < b.validFrom) throw new ApiError(400, 'Offer end date must be after its start date.', 'BAD_DATES');
  const existing = await Offer.findOne({ hotel: req.hotelId, code: b.code });
  if (existing) throw new ApiError(409, 'An offer with this code already exists.', 'DUPLICATE');
  const roomTypes = await validateOfferRoomTypes(b.roomTypes, req.hotelId);
  const offer = await Offer.create({
    ...b,
    roomTypes,
    hotel: req.hotelId,
    validFrom: parseDateOnly(b.validFrom),
    validTo: parseDateOnly(b.validTo),
  });
  res.status(201).json({ message: 'Offer created.', offer: serializeOffer(offer) });
});

const updateOfferSchema = offerSchema.partial();

/** PUT /api/staff/offers/:id */
const updateOffer = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new ApiError(404, 'Offer not found.', 'OFFER_NOT_FOUND');
  const offer = await Offer.findOne({ _id: req.params.id, hotel: req.hotelId });
  if (!offer) throw new ApiError(404, 'Offer not found for this hotel.', 'OFFER_NOT_FOUND');
  const b = { ...req.body };
  if (b.code && b.code !== offer.code) {
    const existing = await Offer.findOne({ hotel: req.hotelId, code: b.code });
    if (existing) throw new ApiError(409, 'An offer with this code already exists.', 'DUPLICATE');
  }
  const nextFrom = b.validFrom || offer.validFrom.toISOString().slice(0, 10);
  const nextTo = b.validTo || offer.validTo.toISOString().slice(0, 10);
  if (nextTo < nextFrom) throw new ApiError(400, 'Offer end date must be after its start date.', 'BAD_DATES');
  if (b.validFrom) b.validFrom = parseDateOnly(b.validFrom);
  if (b.validTo) b.validTo = parseDateOnly(b.validTo);
  if (b.roomTypes !== undefined) b.roomTypes = await validateOfferRoomTypes(b.roomTypes, req.hotelId);
  Object.assign(offer, b);
  await offer.save();
  res.json({ message: 'Offer updated.', offer: serializeOffer(offer) });
});

// ── Reports ───────────────────────────────────────────────────────────────────

/** GET /api/staff/reports?from=&to= */
const getReports = asyncHandler(async (req, res) => {
  const today = todayIST();
  const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : today;
  let from = typeof req.query.from === 'string' && req.query.from ? req.query.from : null;
  if (!from) {
    const [y, m] = today.split('-').map(Number);
    from = new Date(Date.UTC(y, m - 6, 1)).toISOString().slice(0, 10);
  }
  if (!parseDateOnly(from) || !parseDateOnly(to)) {
    throw new ApiError(400, 'Enter valid report dates (YYYY-MM-DD).', 'BAD_DATES');
  }
  if (from > to) throw new ApiError(400, 'Report start date must be before the end date.', 'BAD_DATES');
  const days = Math.round((parseDateOnly(to) - parseDateOnly(from)) / 86400000) + 1;
  if (days > 366) throw new ApiError(400, 'Reports can cover at most 366 days.', 'RANGE_TOO_LONG');

  const hotel = await Hotel.findById(req.hotelId).lean();
  const report = await computeHotelReport({ hotelId: new mongoose.Types.ObjectId(String(req.hotelId)), from, to });
  res.json({ ...report, hotel: serializeHotel(hotel), generatedAt: new Date().toISOString() });
});

module.exports = {
  listRoomTypes,
  createRoomType,
  updateRoomType,
  createRoom,
  updateRoom,
  listOffers,
  createOffer,
  updateOffer,
  getReports,
  schemas: {
    roomTypeSchema,
    updateRoomTypeSchema,
    createRoomSchema,
    updateRoomSchema,
    offerSchema,
    updateOfferSchema,
  },
};
