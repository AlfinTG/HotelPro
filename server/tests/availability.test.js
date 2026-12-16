const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const {
  allocateRoom,
  countAvailableRooms,
  findAvailableRooms,
  releaseRoomSlot,
} = require('../services/availability');

describe('Room inventory and atomic allocation', () => {
  let hotel;
  let roomType;
  let rooms;

  before(async () => {
    await h.connectTestDb();
  });
  after(async () => {
    await h.disconnectTestDb();
  });
  beforeEach(async () => {
    await h.clearTestDb();
    hotel = await h.createHotel();
    roomType = await h.createRoomType(hotel, { baseRate: 5000 });
    rooms = await h.createRooms(hotel, roomType, ['101', '102', '103']);
  });

  test('counts clean, dirty and occupied rooms as sellable unless in maintenance', async () => {
    await h.models.Room.updateOne({ _id: rooms[0]._id }, { housekeeping: 'dirty' });
    await h.models.Room.updateOne({ _id: rooms[1]._id }, { 'maintenance.active': true, 'maintenance.note': 'AC repair' });
    const checkIn = h.parseDateOnly(h.addDays(h.todayIST(), 2));
    const checkOut = h.parseDateOnly(h.addDays(h.todayIST(), 4));
    assert.equal(await countAvailableRooms(roomType._id, checkIn, checkOut), 2);
    const free = await findAvailableRooms(roomType._id, checkIn, checkOut);
    assert.deepEqual(free.map((r) => r.roomNumber), ['101', '103']);
  });

  test('excludes rooms with overlapping holds and allows back-to-back stays', async () => {
    const bookingA = new h.mongoose.Types.ObjectId();
    const checkIn = h.parseDateOnly(h.addDays(h.todayIST(), 5));
    const checkOut = h.parseDateOnly(h.addDays(h.todayIST(), 8));

    const locked = await allocateRoom({ roomTypeId: roomType._id, checkInDate: checkIn, checkOutDate: checkOut, bookingId: bookingA });
    assert.ok(locked);
    assert.equal(await countAvailableRooms(roomType._id, checkIn, checkOut), 2);

    // Overlapping range is unavailable in the locked room
    const overlap = await h.models.Room.find({
      roomType: roomType._id,
      currentBookings: { $elemMatch: { checkIn: { $lt: checkOut }, checkOut: { $gt: checkIn } } },
    });
    assert.equal(overlap.length, 1);

    // A new stay starting on the check-out day does not overlap
    const nextDay = await allocateRoom({
      roomTypeId: roomType._id,
      checkInDate: checkOut,
      checkOutDate: h.parseDateOnly(h.addDays(h.todayIST(), 10)),
      bookingId: new h.mongoose.Types.ObjectId(),
    });
    assert.ok(nextDay);
  });

  test('daily hotel rule: check-out day can be reused by a different guest', async () => {
    const today = h.todayIST();
    const r1 = h.parseDateOnly(h.addDays(today, 10));
    const r2 = h.parseDateOnly(h.addDays(today, 12));
    const r3 = h.parseDateOnly(h.addDays(today, 14));
    // Lock 2 of 3 rooms for [10, 12)
    await allocateRoom({ roomTypeId: roomType._id, checkInDate: r1, checkOutDate: r2, bookingId: new h.mongoose.Types.ObjectId() });
    await allocateRoom({ roomTypeId: roomType._id, checkInDate: r1, checkOutDate: r2, bookingId: new h.mongoose.Types.ObjectId() });
    assert.equal(await countAvailableRooms(roomType._id, r1, r2), 1);
    // For the next interval [12, 14) all 3 rooms are free again
    assert.equal(await countAvailableRooms(roomType._id, r2, r3), 3);
  });

  test('6 simultaneous allocations for one free room produce exactly one winner', async () => {
    await h.createHotel({ name: 'Other' });
    // Make rooms 102 and 103 unavailable for the dates via maintenance
    await h.models.Room.updateMany({ _id: { $in: [rooms[1]._id, rooms[2]._id] } }, { 'maintenance.active': true });
    const checkIn = h.parseDateOnly(h.addDays(h.todayIST(), 20));
    const checkOut = h.parseDateOnly(h.addDays(h.todayIST(), 23));
    const ids = Array.from({ length: 6 }, () => new h.mongoose.Types.ObjectId());
    const results = await Promise.all(
      ids.map((bookingId) => allocateRoom({ roomTypeId: roomType._id, checkInDate: checkIn, checkOutDate: checkOut, bookingId }))
    );
    const winners = results.filter(Boolean);
    assert.equal(winners.length, 1);
    assert.equal(winners[0].roomNumber, '101');

    const room = await h.models.Room.findById(rooms[0]._id);
    assert.equal(room.currentBookings.length, 1);
  });

  test('releasing a slot makes the room available again', async () => {
    const bookingId = new h.mongoose.Types.ObjectId();
    const checkIn = h.parseDateOnly(h.addDays(h.todayIST(), 30));
    const checkOut = h.parseDateOnly(h.addDays(h.todayIST(), 32));
    await h.models.Room.updateMany({ _id: { $in: [rooms[1]._id, rooms[2]._id] } }, { 'maintenance.active': true });
    const locked = await allocateRoom({ roomTypeId: roomType._id, checkInDate: checkIn, checkOutDate: checkOut, bookingId });
    assert.ok(locked);
    assert.equal(await countAvailableRooms(roomType._id, checkIn, checkOut), 0);
    await releaseRoomSlot(locked._id, bookingId);
    assert.equal(await countAvailableRooms(roomType._id, checkIn, checkOut), 1);
  });
});
