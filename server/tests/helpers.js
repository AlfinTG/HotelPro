process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-hotelpro-tests';
const MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/hotelpro_test';
process.env.MONGO_URI = MONGO_URI;

const mongoose = require('mongoose');
const app = require('../index');
const Hotel = require('../models/Hotel');
const RoomType = require('../models/RoomType');
const Room = require('../models/Room');
const Offer = require('../models/Offer');
const User = require('../models/User');
const Booking = require('../models/Booking');
const { addDays, todayIST, parseDateOnly } = require('../utils/dates');
const { hashPassword, signToken } = require('../utils/auth');

const ALL_COLLECTIONS = ['users', 'hotels', 'roomtypes', 'rooms', 'offers', 'bookings', 'housekeepinglogs'];

async function connectTestDb() {
  await mongoose.connect(MONGO_URI);
}

async function clearTestDb() {
  for (const name of ALL_COLLECTIONS) {
    // eslint-disable-next-line no-await-in-loop
    await mongoose.connection.collection(name).deleteMany({});
  }
}

async function disconnectTestDb() {
  await mongoose.disconnect();
}

function startHttp() {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

function stopHttp(server) {
  return new Promise((resolve) => server.close(resolve));
}

async function api(baseUrl, method, path, { token, body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

let userCounter = 0;
async function createUser(overrides = {}) {
  userCounter += 1;
  const password = overrides.password || 'Password@123';
  const user = await User.create({
    name: overrides.name || `Test User ${userCounter}`,
    email: overrides.email || `user${userCounter}.${Date.now()}@test.hotelpro.demo`,
    phone: overrides.phone || '9000009999',
    passwordHash: overrides.passwordHash || (await hashPassword(password)),
    role: overrides.role || 'guest',
    hotel: overrides.hotel || null,
    active: overrides.active !== undefined ? overrides.active : true,
  });
  return { user, password, token: tokenFor(user) };
}

function tokenFor(user) {
  return signToken({ userId: user._id, role: user.role, hotel: user.hotel || null });
}

async function createHotel(overrides = {}) {
  return Hotel.create({
    name: overrides.name || 'Test Heritage Hotel',
    slug: overrides.slug || `test-hotel-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    area: overrides.area || 'Vijay Nagar',
    address: overrides.address || '1 Test Road, Indore',
    description: 'A test hotel used only by automated tests.',
    amenities: overrides.amenities || ['Free Wi-Fi', 'Restaurant', 'Parking'],
    photos: overrides.photos || ['https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800'],
    demoRating: overrides.demoRating !== undefined ? overrides.demoRating : 4.5,
    demoReviewCount: overrides.demoReviewCount || 100,
    featured: overrides.featured || false,
    published: overrides.published !== undefined ? overrides.published : true,
    sources: overrides.sources || ['https://example.com/source'],
  });
}

async function createRoomType(hotel, overrides = {}) {
  return RoomType.create({
    hotel: hotel._id,
    name: overrides.name || 'Deluxe Room',
    description: overrides.description || 'Test room type.',
    maxGuests: overrides.maxGuests || 2,
    bedType: overrides.bedType || 'King bed',
    sizeSqft: overrides.sizeSqft || 300,
    baseRate: overrides.baseRate || 5000,
    amenities: overrides.amenities || ['Free Wi-Fi'],
    photos: overrides.photos || ['https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=800'],
    active: overrides.active !== undefined ? overrides.active : true,
  });
}

async function createRooms(hotel, roomType, roomNumbers = ['101'], overrides = {}) {
  const rooms = [];
  for (const roomNumber of roomNumbers) {
    // eslint-disable-next-line no-await-in-loop
    const room = await Room.create({
      hotel: hotel._id,
      roomType: roomType._id,
      roomNumber,
      floor: overrides.floor || 1,
      housekeeping: overrides.housekeeping || 'clean',
      maintenance: overrides.maintenance || { active: false, note: '', since: null },
    });
    rooms.push(room);
  }
  return rooms;
}

async function createOffer(hotel, overrides = {}) {
  const today = todayIST();
  return Offer.create({
    hotel: hotel._id,
    name: overrides.name || 'Advance Saver',
    code: overrides.code || 'ADV10',
    description: overrides.description || 'Save 10% when booking ahead.',
    percent: overrides.percent !== undefined ? overrides.percent : 10,
    minNights: overrides.minNights || 1,
    advanceDays: overrides.advanceDays !== undefined ? overrides.advanceDays : 0,
    validFrom: parseDateOnly(overrides.validFrom || addDays(today, -5)),
    validTo: parseDateOnly(overrides.validTo || addDays(today, 120)),
    roomTypes: overrides.roomTypes || [],
    active: overrides.active !== undefined ? overrides.active : true,
  });
}

/** Fresh future dates for tests, relative to today in India. */
function futureDates(startOffset = 5, nights = 2) {
  const today = todayIST();
  return { checkIn: addDays(today, startOffset), checkOut: addDays(today, startOffset + nights) };
}

function guestPayload(overrides = {}) {
  return {
    guestName: 'Test Guest',
    guestEmail: 'test.guest@hotelpro.demo',
    guestPhone: '9000007777',
    adults: 2,
    children: 0,
    ...overrides,
  };
}

module.exports = {
  app,
  mongoose,
  models: { Hotel, RoomType, Room, Offer, User, Booking },
  connectTestDb,
  clearTestDb,
  disconnectTestDb,
  startHttp,
  stopHttp,
  api,
  createUser,
  createHotel,
  createRoomType,
  createRooms,
  createOffer,
  tokenFor,
  futureDates,
  guestPayload,
  todayIST,
  addDays,
  parseDateOnly,
};
