const mongoose = require('mongoose');
const { z } = require('zod');
const Booking = require('../models/Booking');
const Room = require('../models/Room');
const RoomType = require('../models/RoomType');
const User = require('../models/User');
const Hotel = require('../models/Hotel');
const HousekeepingLog = require('../models/HousekeepingLog');
const { ApiError, asyncHandler } = require('../middleware/error');
const {
  createBookingCore,
  confirmBookingCore,
  cancelBookingCore,
  assignRoomCore,
  checkInBookingCore,
  checkOutBookingCore,
} = require('../services/bookingService');
const { hashPassword } = require('../utils/auth');
const {
  formatDateOnly,
  parseDateOnly,
  todayIST,
} = require('../utils/dates');
const {
  serializeBooking,
  serializeHotel,
  POPULATE_BOOKING,
} = require('../utils/serializers');

function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function populateBooking(id) {
  return Booking.findById(id).populate(POPULATE_BOOKING);
}

async function findHotelBooking(req) {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  const booking = await Booking.findOne({ _id: id, hotel: req.hotelId });
  if (!booking) throw new ApiError(404, 'Booking not found for this hotel.', 'BOOKING_NOT_FOUND');
  return booking;
}

async function roomOptionsForBooking(booking) {
  const rooms = await Room.find({
    hotel: booking.hotel,
    roomType: booking.roomType,
    'maintenance.active': false,
    currentBookings: {
      $not: {
        $elemMatch: {
          bookingId: { $ne: booking._id },
          checkIn: { $lt: booking.checkOut },
          checkOut: { $gt: booking.checkIn },
        },
      },
    },
  })
    .select('roomNumber floor housekeeping')
    .sort({ roomNumber: 1 })
    .lean();
  return rooms.map((r) => ({
    id: String(r._id),
    roomNumber: r.roomNumber,
    floor: r.floor,
    housekeeping: r.housekeeping,
  }));
}

/** GET /api/staff/dashboard/today — front desk view. */
const getToday = asyncHandler(async (req, res) => {
  const today = todayIST();
  const todayDate = parseDateOnly(today);
  const hotel = await Hotel.findById(req.hotelId).lean();
  if (!hotel) throw new ApiError(404, 'Hotel not found.', 'HOTEL_NOT_FOUND');

  const [arrivalsDocs, departuresDocs, inHouseDocs, pendingDocs, rooms] = await Promise.all([
    Booking.find({ hotel: req.hotelId, status: 'confirmed', checkIn: { $lte: todayDate } })
      .populate(POPULATE_BOOKING)
      .sort({ checkIn: 1 }),
    Booking.find({ hotel: req.hotelId, status: 'checked_in', checkOut: { $lte: todayDate } })
      .populate(POPULATE_BOOKING)
      .sort({ checkOut: 1 }),
    Booking.find({ hotel: req.hotelId, status: 'checked_in' })
      .populate(POPULATE_BOOKING)
      .sort({ checkOut: 1 }),
    Booking.find({ hotel: req.hotelId, status: 'pending', checkOut: { $gt: todayDate } })
      .populate(POPULATE_BOOKING)
      .sort({ checkIn: 1 }),
    Room.find({ hotel: req.hotelId }).select('roomType housekeeping maintenance.active currentBookings').lean(),
  ]);

  const occupiedRooms = inHouseDocs.length;
  const sellableRooms = rooms.filter((r) => !r.maintenance.active);
  const freeCleanRooms = rooms.filter((r) => {
    if (r.maintenance.active || r.housekeeping !== 'clean') return false;
    return !r.currentBookings.some(
      (slot) => slot.checkIn <= todayDate && slot.checkOut > todayDate
    );
  }).length;

  res.json({
    today,
    hotel: serializeHotel(hotel),
    arrivals: arrivalsDocs.map(serializeBooking),
    departures: departuresDocs.map(serializeBooking),
    inHouse: inHouseDocs.map(serializeBooking),
    pending: pendingDocs.map(serializeBooking),
    summary: {
      totalRooms: rooms.length,
      occupiedRooms,
      sellableRooms: sellableRooms.length,
      freeCleanRooms,
      occupancyRate: rooms.length ? Math.round((occupiedRooms / rooms.length) * 100) : 0,
    },
  });
});

const listQuerySchema = z.object({
  status: z.enum(['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', '']).optional().default(''),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  q: z.string().trim().max(80).optional().default(''),
});

/** GET /api/staff/bookings */
const listBookings = asyncHandler(async (req, res) => {
  const { status, from, to, q } = res.locals.query;
  const filter = { hotel: req.hotelId };
  if (status) filter.status = status;
  if (from) {
    const d = parseDateOnly(from);
    if (!d) throw new ApiError(400, 'Invalid start date.', 'BAD_DATES');
    filter.checkIn = { ...(filter.checkIn || {}), $gte: d };
  }
  if (to) {
    const d = parseDateOnly(to);
    if (!d) throw new ApiError(400, 'Invalid end date.', 'BAD_DATES');
    filter.checkIn = { ...(filter.checkIn || {}), $lte: d };
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ reference: rx }, { 'guest.name': rx }, { 'guest.email': rx }, { 'guest.phone': rx }];
  }
  const bookings = await Booking.find(filter)
    .populate(POPULATE_BOOKING)
    .sort({ checkIn: -1, createdAt: -1 })
    .limit(300);
  res.json({ bookings: bookings.map(serializeBooking), total: bookings.length });
});

/** GET /api/staff/bookings/:id */
const getBookingDetail = asyncHandler(async (req, res) => {
  const booking = await findHotelBooking(req);
  const canAssign = ['pending', 'confirmed'].includes(booking.status);
  const roomOptions = canAssign ? await roomOptionsForBooking(booking) : [];
  const populated = await populateBooking(booking._id);
  res.json({ booking: serializeBooking(populated), roomOptions });
});

/** POST /api/staff/bookings — walk-in booking. */
const walkInSchema = z.object({
  roomTypeId: z.string().min(1, 'Choose a room type.'),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid check-in date.'),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid check-out date.'),
  adults: z.coerce.number().int().min(1, 'At least one adult is required.').max(8),
  children: z.coerce.number().int().min(0).max(8).optional().default(0),
  guestName: z.string().trim().min(2, 'Guest name is required.').max(100),
  guestEmail: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  guestPhone: z.string().trim().regex(/^[0-9+\-\s]{7,20}$/, 'Enter a valid phone number.'),
  offerCode: z.string().trim().max(24).optional().nullable().or(z.literal('')),
  paymentMethod: z.enum(['demo_online', 'pay_at_hotel']),
  checkInNow: z.boolean().optional().default(false),
});

const createWalkIn = asyncHandler(async (req, res) => {
  const b = req.body;
  if (!mongoose.Types.ObjectId.isValid(b.roomTypeId)) {
    throw new ApiError(400, 'Choose a room type.', 'BAD_ROOM_TYPE');
  }
  const roomType = await RoomType.findOne({ _id: b.roomTypeId, hotel: req.hotelId });
  if (!roomType || !roomType.active) {
    throw new ApiError(404, 'Room type not found for this hotel.', 'ROOM_TYPE_NOT_FOUND');
  }
  if (b.checkInNow && b.paymentMethod !== 'demo_online') {
    throw new ApiError(400, 'Record the demo payment to check the guest in now.', 'PAYMENT_NEEDED');
  }
  const booking = await createBookingCore({
    roomTypeId: b.roomTypeId,
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    adults: b.adults,
    children: b.children,
    guest: { name: b.guestName, email: b.guestEmail, phone: b.guestPhone },
    offerCode: b.offerCode || null,
    paymentMethod: b.paymentMethod,
    source: 'walk_in',
    user: null,
    actor: req.user,
    hotelId: req.hotelId,
  });

  let checkInError = null;
  if (b.checkInNow) {
    try {
      await checkInBookingCore(booking, req.user, {});
    } catch (err) {
      if (err instanceof ApiError) checkInError = err.message;
      else throw err;
    }
  }

  const populated = await populateBooking(booking._id);
  res.status(201).json({
    message: checkInError
      ? 'Walk-in booking created, but check-in could not be completed.'
      : 'Walk-in booking created.',
    checkInError,
    booking: serializeBooking(populated),
  });
});

async function respondWithBooking(res, bookingId, message) {
  const populated = await populateBooking(bookingId);
  res.json({ message, booking: serializeBooking(populated) });
}

/** POST /api/staff/bookings/:id/confirm */
const confirmBooking = asyncHandler(async (req, res) => {
  const booking = await findHotelBooking(req);
  await confirmBookingCore(booking, req.user);
  await respondWithBooking(res, booking._id, 'Booking confirmed and demo payment recorded.');
});

/** POST /api/staff/bookings/:id/cancel */
const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await findHotelBooking(req);
  await cancelBookingCore(booking, req.user, {
    reason: (req.body && req.body.reason) || '',
    asStaff: true,
  });
  await respondWithBooking(res, booking._id, 'Booking cancelled.');
});

/** POST /api/staff/bookings/:id/assign-room */
const assignRoom = asyncHandler(async (req, res) => {
  const booking = await findHotelBooking(req);
  await assignRoomCore(booking, req.body.roomId, req.user);
  await respondWithBooking(res, booking._id, 'Room changed.');
});

/** POST /api/staff/bookings/:id/check-in */
const checkIn = asyncHandler(async (req, res) => {
  const booking = await findHotelBooking(req);
  await checkInBookingCore(booking, req.user, { roomId: req.body.roomId || null });
  await respondWithBooking(res, booking._id, 'Guest checked in.');
});

/** POST /api/staff/bookings/:id/check-out */
const checkOut = asyncHandler(async (req, res) => {
  const booking = await findHotelBooking(req);
  await checkOutBookingCore(booking, req.user);
  await respondWithBooking(res, booking._id, 'Guest checked out. Room is marked dirty.');
});

// ── Rooms and housekeeping ────────────────────────────────────────────────────

async function boardRoom(room, occupiedByRoom) {
  const occ = occupiedByRoom.get(String(room._id));
  let boardStatus = 'clean';
  if (room.maintenance.active) boardStatus = 'maintenance';
  else if (occ) boardStatus = 'occupied';
  else if (room.housekeeping === 'dirty') boardStatus = 'dirty';
  return {
    id: String(room._id),
    roomNumber: room.roomNumber,
    floor: room.floor,
    roomType: room.roomType && room.roomType.name ? { id: String(room.roomType._id), name: room.roomType.name } : { id: String(room.roomType), name: null },
    housekeeping: room.housekeeping,
    maintenance: {
      active: room.maintenance.active,
      note: room.maintenance.note || '',
      since: room.maintenance.since,
    },
    occupied: !!occ,
    guest: occ ? { name: occ.guest.name, checkOut: formatDateOnly(occ.checkOut), reference: occ.reference } : null,
    boardStatus,
  };
}

async function occupiedMapForHotel(hotelId) {
  const inHouse = await Booking.find({ hotel: hotelId, status: 'checked_in' })
    .select('room guest.name checkOut reference')
    .lean();
  return new Map(inHouse.map((b) => [String(b.room), b]));
}

/** GET /api/staff/rooms/board */
const getRoomBoard = asyncHandler(async (req, res) => {
  const hotel = await Hotel.findById(req.hotelId).lean();
  const rooms = await Room.find({ hotel: req.hotelId }).populate('roomType', 'name').sort({ floor: 1, roomNumber: 1 });
  const occupied = await occupiedMapForHotel(req.hotelId);
  const items = [];
  for (const room of rooms) {
    // eslint-disable-next-line no-await-in-loop
    items.push(await boardRoom(room, occupied));
  }
  const counts = { clean: 0, dirty: 0, occupied: 0, maintenance: 0 };
  items.forEach((r) => {
    counts[r.boardStatus] += 1;
  });
  res.json({ today: todayIST(), hotel: serializeHotel(hotel), rooms: items, counts });
});

async function findHotelRoom(req) {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  const room = await Room.findOne({ _id: id, hotel: req.hotelId }).populate('roomType', 'name');
  if (!room) throw new ApiError(404, 'Room not found for this hotel.', 'ROOM_NOT_FOUND');
  return room;
}

const housekeepingSchema = z.object({
  status: z.enum(['clean', 'dirty']),
  note: z.string().trim().max(300).optional().default(''),
});

/** PATCH /api/staff/rooms/:id/housekeeping */
const updateHousekeeping = asyncHandler(async (req, res) => {
  const room = await findHotelRoom(req);
  const { status, note } = req.body;
  if (room.maintenance.active) {
    throw new ApiError(409, `Room ${room.roomNumber} is under maintenance. Clear maintenance first.`, 'ROOM_MAINTENANCE');
  }
  const occupied = await Booking.exists({ hotel: req.hotelId, room: room._id, status: 'checked_in' });
  if (occupied) {
    throw new ApiError(409, `Room ${room.roomNumber} is occupied. Housekeeping status can change after check-out.`, 'ROOM_OCCUPIED');
  }
  const previous = room.housekeeping;
  if (previous !== status) {
    room.housekeeping = status;
    await room.save();
    await HousekeepingLog.create({
      hotel: req.hotelId,
      room: room._id,
      action: 'housekeeping',
      fromStatus: previous,
      toStatus: status,
      note,
      by: req.user._id,
    });
  }
  const occupiedMap = new Map();
  res.json({
    message: `Room ${room.roomNumber} marked ${status}.`,
    room: await boardRoom(room, occupiedMap),
  });
});

const maintenanceSchema = z.object({
  active: z.boolean(),
  note: z.string().trim().max(300).optional().default(''),
});

/** PATCH /api/staff/rooms/:id/maintenance */
const updateMaintenance = asyncHandler(async (req, res) => {
  const room = await findHotelRoom(req);
  const { active, note } = req.body;
  const today = todayIST();
  const todayDate = parseDateOnly(today);

  if (active) {
    const occupied = await Booking.exists({ hotel: req.hotelId, room: room._id, status: 'checked_in' });
    if (occupied) {
      throw new ApiError(409, `Room ${room.roomNumber} is occupied. Check the guest out first.`, 'ROOM_OCCUPIED');
    }
    const upcoming = (room.currentBookings || []).some((slot) => slot.checkOut > todayDate);
    if (upcoming) {
      throw new ApiError(
        409,
        `Room ${room.roomNumber} has current or upcoming bookings. Move or cancel them before maintenance.`,
        'ROOM_HAS_BOOKINGS'
      );
    }
    room.maintenance = { active: true, note: note || 'Under maintenance', since: new Date() };
  } else {
    room.maintenance = { active: false, note: '', since: null };
  }
  await room.save();
  await HousekeepingLog.create({
    hotel: req.hotelId,
    room: room._id,
    action: 'maintenance',
    fromStatus: room.maintenance.active ? 'clear' : 'active',
    toStatus: room.maintenance.active ? 'active' : 'clear',
    note,
    by: req.user._id,
  });
  const occupied = await occupiedMapForHotel(req.hotelId);
  res.json({
    message: active ? `Room ${room.roomNumber} set to maintenance.` : `Room ${room.roomNumber} is back in service.`,
    room: await boardRoom(room, occupied),
  });
});

// ── Guest records ─────────────────────────────────────────────────────────────

/** GET /api/staff/guests — guests who have stayed or booked at this hotel. */
const listGuests = asyncHandler(async (req, res) => {
  const q = (req.query.q || '').toString().trim();
  const rows = await Booking.aggregate([
    { $match: { hotel: new mongoose.Types.ObjectId(String(req.hotelId)) } },
    {
      $group: {
        _id: '$guest.email',
        name: { $last: '$guest.name' },
        phone: { $last: '$guest.phone' },
        bookings: { $sum: 1 },
        stays: { $sum: { $cond: [{ $eq: ['$status', 'checked_out'] }, 1, 0] } },
        active: {
          $sum: { $cond: [{ $in: ['$status', ['pending', 'confirmed', 'checked_in']] }, 1, 0] },
        },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        totalSpend: {
          $sum: {
            $cond: [{ $in: ['$status', ['confirmed', 'checked_in', 'checked_out']] }, '$price.total', 0],
          },
        },
        lastCheckIn: { $max: '$checkIn' },
      },
    },
    { $sort: { lastCheckIn: -1 } },
  ]);
  const emails = rows.map((r) => r._id);
  const accounts = await User.find({ email: { $in: emails }, role: 'guest' }).select('email').lean();
  const accountSet = new Set(accounts.map((a) => a.email));
  let guests = rows.map((r) => ({
    email: r._id,
    name: r.name,
    phone: r.phone,
    bookings: r.bookings,
    stays: r.stays,
    active: r.active,
    cancelled: r.cancelled,
    totalSpend: Math.round(r.totalSpend * 100) / 100,
    lastCheckIn: formatDateOnly(r.lastCheckIn),
    hasAccount: accountSet.has(r._id),
  }));
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    guests = guests.filter((g) => rx.test(g.name) || rx.test(g.email) || rx.test(g.phone));
  }
  res.json({ guests, total: guests.length });
});

/** GET /api/staff/guests/detail?email=... */
const getGuestDetail = asyncHandler(async (req, res) => {
  const email = String(req.query.email || '').trim().toLowerCase();
  if (!email) throw new ApiError(400, 'Guest email is required.', 'BAD_EMAIL');
  const bookings = await Booking.find({ hotel: req.hotelId, 'guest.email': email })
    .populate(POPULATE_BOOKING)
    .sort({ checkIn: -1 });
  if (bookings.length === 0) throw new ApiError(404, 'Guest not found for this hotel.', 'GUEST_NOT_FOUND');
  const account = await User.findOne({ email, role: 'guest' }).select('name email phone createdAt').lean();
  res.json({
    guest: {
      email,
      name: bookings[0].guest.name,
      phone: bookings[0].guest.phone,
      hasAccount: !!account,
      memberSince: account ? account.createdAt : null,
    },
    bookings: bookings.map(serializeBooking),
  });
});

// ── Staff accounts (hotel admin only) ─────────────────────────────────────────

/** GET /api/staff/users */
const listStaff = asyncHandler(async (req, res) => {
  const users = await User.find({ hotel: req.hotelId, role: { $in: ['staff', 'admin'] } })
    .select('-passwordHash -__v')
    .sort({ role: 1, name: 1 });
  res.json({ users });
});

const createStaffSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  phone: z.string().trim().regex(/^[0-9+\-\s]{7,20}$/, 'Enter a valid phone number.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(72, 'Password is too long.'),
  role: z.enum(['staff', 'admin']),
});

/** POST /api/staff/users */
const createStaff = asyncHandler(async (req, res) => {
  const { name, email, phone, password, role } = req.body;
  const existing = await User.findOne({ email });
  if (existing) throw new ApiError(409, 'An account with this email already exists.', 'EMAIL_TAKEN');
  const user = await User.create({
    name,
    email,
    phone,
    passwordHash: await hashPassword(password),
    role,
    hotel: req.hotelId,
  });
  res.status(201).json({ message: 'Staff account created.', user: user.toSafeObject() });
});

const updateStaffSchema = z.object({
  role: z.enum(['staff', 'admin']).optional(),
  active: z.boolean().optional(),
});

/** PUT /api/staff/users/:id */
const updateStaff = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Staff account not found.', 'USER_NOT_FOUND');
  const target = await User.findOne({ _id: id, hotel: req.hotelId, role: { $in: ['staff', 'admin'] } });
  if (!target) throw new ApiError(404, 'Staff account not found for this hotel.', 'USER_NOT_FOUND');

  const isSelf = String(target._id) === String(req.user._id);
  const nextRole = req.body.role !== undefined ? req.body.role : target.role;
  const nextActive = req.body.active !== undefined ? req.body.active : target.active;

  if (isSelf && (nextRole !== 'admin' || nextActive === false)) {
    throw new ApiError(400, 'You cannot demote or deactivate your own admin account.', 'SELF_CHANGE');
  }

  const losesAdmin = target.role === 'admin' && target.active && (nextRole !== 'admin' || nextActive === false);
  if (losesAdmin) {
    const activeAdmins = await User.countDocuments({ hotel: req.hotelId, role: 'admin', active: true });
    if (activeAdmins <= 1) {
      throw new ApiError(400, 'At least one active hotel admin is required.', 'LAST_ADMIN');
    }
  }

  target.role = nextRole;
  target.active = nextActive;
  await target.save();
  res.json({ message: 'Staff account updated.', user: target.toSafeObject() });
});

module.exports = {
  getToday,
  listBookings,
  getBookingDetail,
  createWalkIn,
  confirmBooking,
  cancelBooking,
  assignRoom,
  checkIn,
  checkOut,
  getRoomBoard,
  updateHousekeeping,
  updateMaintenance,
  listGuests,
  getGuestDetail,
  listStaff,
  createStaff,
  updateStaff,
  schemas: {
    listQuerySchema,
    walkInSchema,
    housekeepingSchema,
    maintenanceSchema,
    createStaffSchema,
    updateStaffSchema,
  },
};
