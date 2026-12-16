const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const { HOLDING_STATUSES } = require('../models/Booking');
const Hotel = require('../models/Hotel');
const RoomType = require('../models/RoomType');
const Room = require('../models/Room');
const Offer = require('../models/Offer');
const HousekeepingLog = require('../models/HousekeepingLog');
const { ApiError } = require('../middleware/error');
const { parseDateOnly, formatDateOnly, todayIST } = require('../utils/dates');
const {
  MAX_NIGHTS,
  computeQuote,
  checkOfferEligibility,
} = require('../utils/pricing');
const {
  generateBookingReference,
  generatePaymentReference,
  invoiceNumberFor,
} = require('../utils/references');
const { allocateRoom, releaseRoomSlot, noOverlapFilter } = require('./availability');

function parseStayDates(checkInRaw, checkOutRaw) {
  const checkIn = parseDateOnly(checkInRaw);
  const checkOut = parseDateOnly(checkOutRaw);
  if (!checkIn || !checkOut) {
    throw new ApiError(400, 'Check-in and check-out must be valid dates (YYYY-MM-DD).', 'BAD_DATES');
  }
  const checkInDate = formatDateOnly(checkIn);
  const checkOutDate = formatDateOnly(checkOut);
  const nights = Math.round((checkOut - checkIn) / 86400000);
  if (nights < 1) {
    throw new ApiError(400, 'Check-out date must be after check-in date.', 'BAD_DATES');
  }
  if (nights > MAX_NIGHTS) {
    throw new ApiError(400, `Stays longer than ${MAX_NIGHTS} nights cannot be booked online.`, 'STAY_TOO_LONG');
  }
  return { checkIn, checkOut, checkInDate, checkOutDate, nights };
}

/**
 * Create a booking for an online guest or a walk-in guest.
 * Server validates dates, capacity, offer, computes the price and holds a room atomically.
 */
async function createBookingCore(params) {
  const {
    roomTypeId,
    checkIn: checkInRaw,
    checkOut: checkOutRaw,
    adults,
    children = 0,
    guest,
    offerCode = null,
    paymentMethod,
    source = 'online',
    user = null,
    actor = null,
    hotelId = null,
  } = params;

  if (!['demo_online', 'pay_at_hotel'].includes(paymentMethod)) {
    throw new ApiError(400, 'Choose a payment option.', 'BAD_PAYMENT_METHOD');
  }
  if (!mongoose.Types.ObjectId.isValid(String(roomTypeId))) {
    throw new ApiError(400, 'Invalid room type.', 'BAD_ROOM_TYPE');
  }

  const { checkIn, checkOut, checkInDate, checkOutDate, nights } = parseStayDates(checkInRaw, checkOutRaw);
  const today = todayIST();
  if (checkInDate < today) {
    throw new ApiError(400, 'Check-in date cannot be in the past.', 'DATE_IN_PAST');
  }

  const roomType = await RoomType.findById(roomTypeId);
  if (!roomType || !roomType.active) {
    throw new ApiError(404, 'Room type not found.', 'ROOM_TYPE_NOT_FOUND');
  }
  if (hotelId && String(roomType.hotel) !== String(hotelId)) {
    throw new ApiError(403, 'This room type belongs to another hotel.', 'FORBIDDEN');
  }
  const hotel = await Hotel.findById(roomType.hotel);
  if (!hotel) throw new ApiError(404, 'Hotel not found.', 'HOTEL_NOT_FOUND');
  if (source === 'online' && !hotel.published) {
    throw new ApiError(404, 'This hotel is not open for online booking.', 'HOTEL_UNPUBLISHED');
  }

  const adultsNum = Number(adults);
  const childrenNum = Number(children) || 0;
  if (!Number.isInteger(adultsNum) || adultsNum < 1) {
    throw new ApiError(400, 'At least one adult is required.', 'BAD_GUESTS');
  }
  if (!Number.isInteger(childrenNum) || childrenNum < 0) {
    throw new ApiError(400, 'Children count is not valid.', 'BAD_GUESTS');
  }
  if (adultsNum + childrenNum > roomType.maxGuests) {
    throw new ApiError(
      400,
      `${roomType.name} allows up to ${roomType.maxGuests} guests.`,
      'TOO_MANY_GUESTS'
    );
  }

  let offer = null;
  if (offerCode) {
    offer = await Offer.findOne({ hotel: hotel._id, code: String(offerCode).toUpperCase(), active: true });
    if (!offer) {
      throw new ApiError(400, 'This offer code is not valid for this hotel.', 'OFFER_INVALID');
    }
    const check = checkOfferEligibility(offer, {
      checkIn: checkInDate,
      checkOut: checkOutDate,
      today,
      roomTypeId: roomType._id,
    });
    if (!check.eligible) {
      throw new ApiError(400, check.reason, 'OFFER_NOT_ELIGIBLE');
    }
  }

  const quote = computeQuote({
    baseRate: roomType.baseRate,
    checkIn: checkInDate,
    checkOut: checkOutDate,
    offer,
  });

  const now = new Date();
  const onlinePaid = paymentMethod === 'demo_online';
  const status = onlinePaid ? 'confirmed' : 'pending';
  const payment = {
    method: paymentMethod,
    status: onlinePaid ? 'demo_paid' : 'pending',
    reference: onlinePaid ? generatePaymentReference() : null,
    paidAt: onlinePaid ? now : null,
  };

  const bookingId = new mongoose.Types.ObjectId();
  const lockedRoom = await allocateRoom({
    roomTypeId: roomType._id,
    checkInDate: checkIn,
    checkOutDate: checkOut,
    bookingId,
  });
  if (!lockedRoom) {
    throw new ApiError(
      409,
      'No rooms of this type are available for the selected dates.',
      'ROOM_UNAVAILABLE'
    );
  }

  try {
    let saved = null;
    let lastErr = null;
    for (let attempt = 0; attempt < 5 && !saved; attempt += 1) {
      const reference = generateBookingReference();
      const booking = new Booking({
        _id: bookingId,
        reference,
        invoiceNumber: invoiceNumberFor(reference),
        hotel: hotel._id,
        roomType: roomType._id,
        room: lockedRoom._id,
        user: user ? user._id : null,
        guest: {
          name: guest.name.trim(),
          email: guest.email.trim().toLowerCase(),
          phone: guest.phone.trim(),
        },
        checkIn,
        checkOut,
        nights,
        adults: adultsNum,
        children: childrenNum,
        price: {
          currency: 'INR',
          baseRate: roomType.baseRate,
          lines: quote.lines.map((line) => ({
            date: parseDateOnly(line.date),
            baseRate: line.baseRate,
            discount: line.discount,
            taxable: line.taxable,
            gstRate: line.gstRate,
            gstAmount: line.gstAmount,
            total: line.total,
          })),
          roomSubtotal: quote.roomSubtotal,
          discountTotal: quote.discountTotal,
          taxTotal: quote.taxTotal,
          total: quote.total,
        },
        offer: offer
          ? { offerId: offer._id, code: offer.code, name: offer.name, percent: offer.percent }
          : { offerId: null, code: null, name: null, percent: 0 },
        status,
        source,
        payment,
        history: [
          {
            status,
            at: now,
            by: actor ? actor._id : null,
            byRole: actor ? actor.role : 'guest',
            note: onlinePaid
              ? source === 'walk_in'
                ? 'Walk-in booking created and paid (demo payment)'
                : 'Booking confirmed with demo online payment'
              : 'Booking held; payment due at the hotel',
          },
        ],
        createdBy: actor ? actor._id : null,
      });
      try {
        // eslint-disable-next-line no-await-in-loop
        saved = await booking.save();
      } catch (err) {
        lastErr = err;
        if (err && err.code === 11000 && err.keyPattern && err.keyPattern.reference) {
          continue; // reference collision: try another code
        }
        throw err;
      }
    }
    if (!saved) throw lastErr || new Error('Could not generate a booking reference');
    return saved;
  } catch (err) {
    await releaseRoomSlot(lockedRoom._id, bookingId);
    throw err;
  }
}

function pushHistory(booking, status, actor, note) {
  booking.history.push({
    status,
    at: new Date(),
    by: actor ? actor._id : null,
    byRole: actor ? actor.role : 'system',
    note: note || '',
  });
}

/** Staff confirms a pending booking and records the demo payment. */
async function confirmBookingCore(booking, actor) {
  if (booking.status !== 'pending') {
    throw new ApiError(409, `Only pending bookings can be confirmed. This booking is ${booking.status}.`, 'BAD_STATUS');
  }
  booking.status = 'confirmed';
  if (booking.payment.status === 'pending') {
    booking.payment.status = 'demo_paid';
    booking.payment.reference = booking.payment.reference || generatePaymentReference();
    booking.payment.paidAt = new Date();
  }
  pushHistory(booking, 'confirmed', actor, 'Booking confirmed at the hotel; demo payment recorded');
  await booking.save();
  return booking;
}

/** Cancel a pending or confirmed booking and release its room. */
async function cancelBookingCore(booking, actor, { reason = '', asStaff = false } = {}) {
  if (!['pending', 'confirmed'].includes(booking.status)) {
    if (booking.status === 'checked_in') {
      throw new ApiError(409, 'This guest is checked in. Check the guest out instead.', 'BAD_STATUS');
    }
    throw new ApiError(409, `This booking cannot be cancelled because it is ${booking.status}.`, 'BAD_STATUS');
  }
  const today = todayIST();
  const checkInDate = formatDateOnly(booking.checkIn);
  if (!asStaff) {
    if (today >= checkInDate) {
      throw new ApiError(
        409,
        'Online cancellation closes on the check-in day. Please contact the hotel front desk.',
        'CANCEL_CLOSED'
      );
    }
  }

  booking.status = 'cancelled';
  booking.cancel = {
    at: new Date(),
    by: actor ? actor._id : null,
    reason: String(reason || '').trim().slice(0, 300),
  };
  if (booking.payment.status === 'demo_paid') {
    booking.payment.status = 'refunded_demo';
  } else if (booking.payment.status === 'pending') {
    booking.payment.status = 'not_collected';
  }
  pushHistory(
    booking,
    'cancelled',
    actor,
    asStaff ? 'Cancelled by hotel staff' : 'Cancelled by guest'
  );
  await booking.save();
  await releaseRoomSlot(booking.room, booking._id);
  return booking;
}

/** Move a pending or confirmed booking to another free room of the same room type. */
async function assignRoomCore(booking, newRoomId, actor) {
  if (!['pending', 'confirmed'].includes(booking.status)) {
    throw new ApiError(409, 'The room can only be changed before check-in.', 'BAD_STATUS');
  }
  if (!mongoose.Types.ObjectId.isValid(String(newRoomId))) {
    throw new ApiError(400, 'Invalid room.', 'BAD_ROOM');
  }
  if (String(newRoomId) === String(booking.room)) return booking;

  const newRoom = await Room.findById(newRoomId);
  if (!newRoom) throw new ApiError(404, 'Room not found.', 'ROOM_NOT_FOUND');
  if (String(newRoom.hotel) !== String(booking.hotel) || String(newRoom.roomType) !== String(booking.roomType)) {
    throw new ApiError(400, 'Choose a room of the same room type in this hotel.', 'ROOM_MISMATCH');
  }
  if (newRoom.maintenance.active) {
    throw new ApiError(409, `Room ${newRoom.roomNumber} is under maintenance.`, 'ROOM_MAINTENANCE');
  }

  // Lock the new room first, then release the old one.
  const locked = await Room.findOneAndUpdate(
    { _id: newRoom._id, 'maintenance.active': false, ...noOverlapFilter(booking.checkIn, booking.checkOut) },
    { $push: { currentBookings: { bookingId: booking._id, checkIn: booking.checkIn, checkOut: booking.checkOut } } },
    { new: true }
  );
  if (!locked) {
    throw new ApiError(409, `Room ${newRoom.roomNumber} is not free for these dates.`, 'ROOM_UNAVAILABLE');
  }

  const oldRoomId = booking.room;
  booking.room = newRoom._id;
  pushHistory(booking, booking.status, actor, `Room changed to ${newRoom.roomNumber}`);
  await booking.save();
  await releaseRoomSlot(oldRoomId, booking._id);
  return booking;
}

/** Check in a confirmed booking. The assigned room must be clean and not in maintenance. */
async function checkInBookingCore(booking, actor, { roomId = null } = {}) {
  if (booking.status !== 'confirmed') {
    const msg =
      booking.status === 'pending'
        ? 'Confirm the booking and record the demo payment before check-in.'
        : `Only confirmed bookings can check in. This booking is ${booking.status}.`;
    throw new ApiError(409, msg, 'BAD_STATUS');
  }
  const today = todayIST();
  const checkInDate = formatDateOnly(booking.checkIn);
  const checkOutDate = formatDateOnly(booking.checkOut);
  if (today < checkInDate) {
    throw new ApiError(409, `Check-in opens on ${checkInDate}.`, 'CHECKIN_TOO_EARLY');
  }
  if (today >= checkOutDate) {
    throw new ApiError(409, 'The stay dates have already passed.', 'STAY_PASSED');
  }

  if (roomId && String(roomId) !== String(booking.room)) {
    await assignRoomCore(booking, roomId, actor);
  }

  const room = await Room.findById(booking.room);
  if (!room) throw new ApiError(404, 'Assigned room not found.', 'ROOM_NOT_FOUND');
  if (room.maintenance.active) {
    throw new ApiError(409, `Room ${room.roomNumber} is under maintenance. Move the booking to another room first.`, 'ROOM_MAINTENANCE');
  }
  if (room.housekeeping !== 'clean') {
    throw new ApiError(
      409,
      `Room ${room.roomNumber} is marked dirty. Mark it clean before check-in.`,
      'ROOM_DIRTY'
    );
  }

  booking.status = 'checked_in';
  pushHistory(booking, 'checked_in', actor, `Checked in to room ${room.roomNumber}`);
  await booking.save();
  return booking;
}

/** Check out a checked-in booking. The room becomes dirty. */
async function checkOutBookingCore(booking, actor) {
  if (booking.status !== 'checked_in') {
    throw new ApiError(409, `Only checked-in bookings can check out. This booking is ${booking.status}.`, 'BAD_STATUS');
  }
  const room = await Room.findById(booking.room);
  booking.status = 'checked_out';
  pushHistory(booking, 'checked_out', actor, 'Checked out');
  await booking.save();

  if (room) {
    await releaseRoomSlot(room._id, booking._id);
    if (!room.maintenance.active) {
      room.housekeeping = 'dirty';
      await room.save();
      await HousekeepingLog.create({
        hotel: booking.hotel,
        room: room._id,
        action: 'auto_checkout',
        fromStatus: 'clean',
        toStatus: 'dirty',
        note: `Auto-set dirty after check-out of ${booking.reference}`,
        by: actor ? actor._id : null,
      });
    }
  }
  return booking;
}

/** Return rooms that can receive this booking at check-in (same type, free, clean). */
async function findCheckInRoomOptions(booking) {
  return Room.find({
    hotel: booking.hotel,
    roomType: booking.roomType,
    'maintenance.active': false,
    housekeeping: 'clean',
    currentBookings: {
      $not: {
        $elemMatch: {
          bookingId: { $ne: booking._id },
          checkIn: { $lt: booking.checkOut },
          checkOut: { $gt: booking.checkIn },
        },
      },
    },
  }).sort({ roomNumber: 1 });
}

module.exports = {
  HOLDING_STATUSES,
  createBookingCore,
  confirmBookingCore,
  cancelBookingCore,
  assignRoomCore,
  checkInBookingCore,
  checkOutBookingCore,
  findCheckInRoomOptions,
  pushHistory,
};
