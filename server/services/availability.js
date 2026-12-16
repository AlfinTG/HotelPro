const Room = require('../models/Room');

/** Mongo filter fragment: room has no holding booking that overlaps [checkIn, checkOut). */
function noOverlapFilter(checkInDate, checkOutDate) {
  return {
    currentBookings: {
      $not: {
        $elemMatch: {
          checkIn: { $lt: checkOutDate },
          checkOut: { $gt: checkInDate },
        },
      },
    },
  };
}

function baseFreeFilter(checkInDate, checkOutDate) {
  return {
    'maintenance.active': false,
    ...noOverlapFilter(checkInDate, checkOutDate),
  };
}

/** Count rooms of a room type that can be sold for the dates. */
async function countAvailableRooms(roomTypeId, checkInDate, checkOutDate) {
  return Room.countDocuments({
    roomType: roomTypeId,
    ...baseFreeFilter(checkInDate, checkOutDate),
  });
}

/** List free rooms of a room type for the dates, sorted by room number. */
async function findAvailableRooms(roomTypeId, checkInDate, checkOutDate) {
  return Room.find({
    roomType: roomTypeId,
    ...baseFreeFilter(checkInDate, checkOutDate),
  }).sort({ roomNumber: 1 });
}

/**
 * Atomically hold a free physical room for a booking.
 * Each candidate room is updated with a single conditional $push. Two requests
 * for the last room cannot both match, because MongoDB applies one update at a time.
 * Returns the locked Room document, or null when no room is free.
 */
async function allocateRoom({ roomTypeId, checkInDate, checkOutDate, bookingId }) {
  const candidates = await findAvailableRooms(roomTypeId, checkInDate, checkOutDate);
  for (const candidate of candidates) {
    // eslint-disable-next-line no-await-in-loop
    const locked = await Room.findOneAndUpdate(
      {
        _id: candidate._id,
        'maintenance.active': false,
        ...noOverlapFilter(checkInDate, checkOutDate),
      },
      {
        $push: {
          currentBookings: {
            bookingId,
            checkIn: checkInDate,
            checkOut: checkOutDate,
          },
        },
      },
      { new: true }
    );
    if (locked) return locked;
  }
  return null;
}

/** Release a booking's hold slot from its room. */
async function releaseRoomSlot(roomId, bookingId) {
  await Room.updateOne(
    { _id: roomId },
    { $pull: { currentBookings: { bookingId } } }
  );
}

module.exports = {
  noOverlapFilter,
  baseFreeFilter,
  countAvailableRooms,
  findAvailableRooms,
  allocateRoom,
  releaseRoomSlot,
};
