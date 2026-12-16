/**
 * HotelPro demo seed.
 *
 * WARNING: this script RESETS the demo database. It deletes all hotels,
 * room types, rooms, offers, bookings, housekeeping logs and users in the
 * database pointed to by MONGO_URI, then inserts fresh demo data.
 * Never run it against a database that holds real data.
 *
 * Usage:  npm run seed   (from server/, with MONGO_URI set)
 */
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config();

const connectDB = require('../config/db');
const Hotel = require('../models/Hotel');
const RoomType = require('../models/RoomType');
const Room = require('../models/Room');
const Offer = require('../models/Offer');
const Booking = require('../models/Booking');
const User = require('../models/User');
const HousekeepingLog = require('../models/HousekeepingLog');
const { HOTELS, GUEST_ACCOUNTS, WALK_IN_GUESTS, DEMO_STAFF, photo } = require('./seedDataset');
const { addDays, parseDateOnly, todayIST, formatDateOnly } = require('../utils/dates');
const { computeQuote, checkOfferEligibility } = require('../utils/pricing');
const { hashPassword } = require('../utils/auth');
const { generateBookingReference, generatePaymentReference, invoiceNumberFor } = require('../utils/references');

const SEED = 20261216;
const HISTORY_DAYS = 183;
const FUTURE_DAYS = 21;

/** Small deterministic PRNG so the demo data is repeatable. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let rand = mulberry32(SEED);
const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const pick = (list) => list[Math.floor(rand() * list.length)];
const chance = (p) => rand() < p;

function utcDate(dateStr) {
  return parseDateOnly(dateStr);
}

function istTimeOn(dateStr, hourIST, minuteIST = 0) {
  const base = parseDateOnly(dateStr).getTime();
  return new Date(base + (hourIST * 60 + minuteIST - 330) * 60 * 1000);
}

const BASE_PROB = {
  'sayaji-indore': 0.44,
  'indore-marriott-hotel': 0.4,
  'radisson-blu-hotel-indore': 0.4,
  'fairfield-by-marriott-indore': 0.4,
  'wow-crest-indore': 0.38,
  'papaya-tree-hotel': 0.36,
  'lemon-tree-hotel-indore': 0.38,
  'hotel-crown-palace': 0.36,
  'hotel-apna-avenue': 0.36,
  'essentia-luxury-hotel': 0.36,
  'aceotel-select-tulsi': 0.36,
};

async function seed({ log = () => {} } = {}) {
  // Reset the generator so every seed run produces the same demo data.
  rand = mulberry32(SEED);
  const started = Date.now();
  const today = todayIST();
  const horizonStart = addDays(today, -HISTORY_DAYS);
  const horizonEnd = addDays(today, FUTURE_DAYS);

  await Promise.all([
    HousekeepingLog.deleteMany({}),
    Booking.deleteMany({}),
    Offer.deleteMany({}),
    Room.deleteMany({}),
    RoomType.deleteMany({}),
    Hotel.deleteMany({}),
    User.deleteMany({}),
  ]);

  // ── Users ──────────────────────────────────────────────────────────────────
  const guestPassword = process.env.SEED_GUEST_PASSWORD || 'Guest@1234';
  const guestHash = await hashPassword(guestPassword);
  const managerHash = await hashPassword(DEMO_STAFF.manager.password);
  const staffHash = await hashPassword(DEMO_STAFF.staff.password);

  const guestDocs = await User.insertMany(
    GUEST_ACCOUNTS.map((g) => ({
      name: g.name,
      email: g.email,
      phone: g.phone,
      passwordHash: guestHash,
      role: 'guest',
    }))
  );
  log(`Users: ${guestDocs.length} demo guest accounts`);

  const offerFrom = addDays(today, -30);
  const offerTo = addDays(today, 210);
  const referenceSet = new Set();
  let totalBookings = 0;
  let totalRooms = 0;
  const perHotelStats = [];
  let staffUserId = null;

  for (const def of HOTELS) {
    const hotel = await Hotel.create({
      name: def.name,
      slug: def.slug,
      area: def.area,
      address: def.address,
      description: def.description,
      amenities: def.amenities,
      photos: def.photos.map(photo),
      demoRating: def.demoRating,
      demoReviewCount: def.demoReviewCount,
      checkInTime: def.checkInTime || '14:00',
      checkOutTime: def.checkOutTime || '11:00',
      policies: def.policies || [],
      sources: def.sources,
      featured: !!def.featured,
      published: true,
    });

    // Room types + physical rooms
    const roomTypeDocs = [];
    const roomDocs = [];
    const maintenanceRoomNumber = def.opsHotel ? def.roomTypes[def.roomTypes.length - 1].roomNumbers.slice(-1)[0] : null;

    for (let ti = 0; ti < def.roomTypes.length; ti += 1) {
      const rtDef = def.roomTypes[ti];
      const rt = await RoomType.create({
        hotel: hotel._id,
        name: rtDef.name,
        description: rtDef.description,
        maxGuests: rtDef.maxGuests,
        bedType: rtDef.bedType,
        sizeSqft: rtDef.sizeSqft,
        baseRate: rtDef.baseRate,
        amenities: rtDef.amenities,
        photos: rtDef.photos.map(photo),
        active: true,
      });
      roomTypeDocs.push({ doc: rt, def: rtDef });
      for (const roomNumber of rtDef.roomNumbers) {
        const isMaintenance = roomNumber === maintenanceRoomNumber;
        roomDocs.push({
          _id: new mongoose.Types.ObjectId(),
          hotel: hotel._id,
          roomType: rt._id,
          roomNumber,
          floor: rtDef.floor,
          housekeeping: 'clean',
          maintenance: isMaintenance
            ? { active: true, note: 'Bathroom tile repair (sample maintenance)', since: istTimeOn(today, 9) }
            : { active: false, note: '', since: null },
          currentBookings: [],
          _maintenance: isMaintenance,
        });
      }
    }

    // Offers
    const offerDocs = [];
    for (const o of def.offers) {
      const appliesTo = o.topRoomTypeOnly ? [roomTypeDocs[roomTypeDocs.length - 1].doc._id] : [];
      const offer = await Offer.create({
        hotel: hotel._id,
        name: o.name,
        code: o.code,
        description: o.description,
        percent: o.percent,
        minNights: o.minNights,
        advanceDays: o.advanceDays,
        validFrom: utcDate(offerFrom),
        validTo: utcDate(offerTo),
        roomTypes: appliesTo,
        active: true,
      });
      offerDocs.push(offer);
    }

    // ── Demo stays for every room ─────────────────────────────────────────────
    const hotelBookings = [];
    const baseProb = BASE_PROB[def.slug] || 0.24;
    const isOps = !!def.opsHotel;

    for (const room of roomDocs) {
      if (room._maintenance) continue;
      const rtEntry = roomTypeDocs.find((e) => String(e.doc._id) === String(room.roomType));
      const rt = rtEntry.doc;
      let cursor = horizonStart;

      while (cursor <= horizonEnd) {
        const dow = parseDateOnly(cursor).getUTCDay();
        const weekend = dow === 5 || dow === 6;
        let p = baseProb + (weekend ? 0.1 : 0);
        if (cursor > today) p *= 0.95;
        if (!chance(p)) {
          cursor = addDays(cursor, 1);
          continue;
        }

        const lenRoll = rand();
        const len = lenRoll < 0.25 ? 1 : lenRoll < 0.65 ? 2 : lenRoll < 0.87 ? 3 : 4;
        const checkIn = cursor;
        const checkOut = addDays(checkIn, len);
        if (checkOut > addDays(horizonEnd, 1)) break;

        const cancelled = chance(0.08);
        const createdDate = addDays(checkIn, -randInt(1, 24));
        const createdAt = istTimeOn(createdDate < horizonStart ? horizonStart : createdDate, randInt(9, 20), randInt(0, 59));
        const sourceOnline = chance(0.7);

        // Guest
        let guest;
        let userId = null;
        let source;
        if (sourceOnline) {
          const account = pick(guestDocs);
          guest = { name: account.name, email: account.email, phone: account.phone };
          userId = account._id;
          source = 'online';
        } else {
          guest = pick(WALK_IN_GUESTS);
          source = 'walk_in';
        }

        // Guests in the room
        const adults = rt.maxGuests >= 3 && chance(0.1) ? 3 : chance(0.3) ? 1 : 2;
        const children = rt.maxGuests >= adults + 1 && chance(0.08) ? 1 : 0;
        if (adults + children > rt.maxGuests) continue;

        // Status + payment
        let status;
        let payment;
        let checkInAt = null;
        let checkOutAt = null;
        let cancelAt = null;

        if (cancelled) {
          status = 'cancelled';
          const online = chance(0.7);
          payment = {
            method: online ? 'demo_online' : 'pay_at_hotel',
            status: online ? 'refunded_demo' : 'not_collected',
            reference: online ? generatePaymentReference() : null,
            paidAt: online ? createdAt : null,
          };
          cancelAt = istTimeOn(addDays(createdDate, randInt(1, Math.max(1, Math.min(4, Math.max(1, len))))), randInt(9, 20));
          if (cancelAt > istTimeOn(today, 0)) cancelAt = istTimeOn(today, 8);
        } else if (checkIn > today) {
          if (chance(0.15)) {
            status = 'pending';
            payment = { method: 'pay_at_hotel', status: 'pending', reference: null, paidAt: null };
          } else {
            status = 'confirmed';
            payment = {
              method: 'demo_online',
              status: 'demo_paid',
              reference: generatePaymentReference(),
              paidAt: createdAt,
            };
          }
        } else if (checkIn === today) {
          if (chance(0.12)) {
            status = 'pending';
            payment = { method: 'pay_at_hotel', status: 'pending', reference: null, paidAt: null };
          } else {
            status = 'confirmed';
            payment = {
              method: 'demo_online',
              status: 'demo_paid',
              reference: generatePaymentReference(),
              paidAt: createdAt,
            };
          }
        } else if (checkOut < today) {
          status = 'checked_out';
          payment = {
            method: 'demo_online',
            status: 'demo_paid',
            reference: generatePaymentReference(),
            paidAt: createdAt,
          };
          checkInAt = istTimeOn(checkIn, 14, randInt(0, 45));
          checkOutAt = istTimeOn(checkOut, 11, randInt(0, 40));
        } else {
          // In-house guest, including departures due today
          status = 'checked_in';
          payment = {
            method: 'demo_online',
            status: 'demo_paid',
            reference: generatePaymentReference(),
            paidAt: createdAt,
          };
          checkInAt = istTimeOn(checkIn, 14, randInt(0, 45));
        }

        // Offer for stays inside the offer window
        let offer = null;
        if (!cancelled && checkIn >= offerFrom && checkIn <= offerTo && chance(0.28)) {
          const candidate = pick(offerDocs);
          const check = checkOfferEligibility(candidate, {
            checkIn,
            checkOut,
            today: checkIn > today ? today : formatDateOnly(createdAt),
            roomTypeId: rt._id,
          });
          if (check.eligible) offer = candidate;
        }

        const quote = computeQuote({ baseRate: rt.baseRate, checkIn, checkOut, offer });
        const nights = quote.nightCount;

        // Booking reference
        let reference;
        do {
          reference = generateBookingReference();
        } while (referenceSet.has(reference));
        referenceSet.add(reference);

        const history = [
          {
            status: status === 'pending' ? 'pending' : 'confirmed',
            at: createdAt,
            by: null,
            byRole: userId ? 'guest' : 'staff',
            note:
              payment.method === 'pay_at_hotel'
                ? 'Booking held; payment due at the hotel'
                : 'Booking confirmed with demo online payment',
          },
        ];
        if (cancelAt) {
          history.push({
            status: 'cancelled',
            at: cancelAt,
            by: null,
            byRole: 'guest',
            note: 'Cancelled by guest (demo history)',
          });
        }
        if (status === 'checked_in' || status === 'checked_out') {
          history.push({
            status: 'checked_in',
            at: checkInAt,
            by: null,
            byRole: 'staff',
            note: `Checked in to room ${room.roomNumber}`,
          });
        }
        if (status === 'checked_out') {
          history.push({ status: 'checked_out', at: checkOutAt, by: null, byRole: 'staff', note: 'Checked out' });
        }

        const bookingDoc = {
          _id: new mongoose.Types.ObjectId(),
          reference,
          invoiceNumber: invoiceNumberFor(reference),
          hotel: hotel._id,
          roomType: rt._id,
          room: room._id,
          user: userId,
          guest,
          checkIn: utcDate(checkIn),
          checkOut: utcDate(checkOut),
          nights,
          adults,
          children,
          price: {
            currency: 'INR',
            baseRate: rt.baseRate,
            lines: quote.lines.map((l) => ({
              date: utcDate(l.date),
              baseRate: l.baseRate,
              discount: l.discount,
              taxable: l.taxable,
              gstRate: l.gstRate,
              gstAmount: l.gstAmount,
              total: l.total,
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
          cancel: cancelAt
            ? { at: cancelAt, by: null, reason: 'Guest changed travel plans (demo history)' }
            : { at: null, by: null, reason: '' },
          history,
          createdBy: null,
          createdAt,
          updatedAt: status === 'checked_out' && checkOutAt ? checkOutAt : createdAt,
        };
        hotelBookings.push(bookingDoc);

        // Hold slots for active inventory
        if (['pending', 'confirmed', 'checked_in'].includes(status)) {
          room.currentBookings.push({
            bookingId: bookingDoc._id,
            checkIn: utcDate(checkIn),
            checkOut: utcDate(checkOut),
          });
        }

        // Next date for this room (cancelled stays do not block the room)
        cursor = cancelled ? addDays(cursor, 1) : checkOut;
      }
    }

    // Guarantee the flagship demo hotel always has an arrival today and a
    // pending pay-at-hotel booking for a later date, so the front desk demo
    // has something to show on any calendar day.
    if (isOps) {
      const hasArrivalToday = hotelBookings.some(
        (b) => b.status === 'confirmed' && formatDateOnly(b.checkIn) === today
      );
      const hasFuturePending = hotelBookings.some((b) => b.status === 'pending');
      const findFreeRoom = (checkIn, checkOut) =>
        roomDocs.find((room) => {
          if (room._maintenance) return false;
          return !(room.currentBookings || []).some(
            (slot) => formatDateOnly(slot.checkIn) < checkOut && formatDateOnly(slot.checkOut) > checkIn
          );
        });

      const anchors = [];
      if (!hasArrivalToday) {
        anchors.push({
          checkIn: today,
          checkOut: addDays(today, 2),
          status: 'confirmed',
          paymentMethod: 'demo_online',
          account: guestDocs[0],
        });
      }
      if (!hasFuturePending) {
        anchors.push({
          checkIn: addDays(today, 4),
          checkOut: addDays(today, 6),
          status: 'pending',
          paymentMethod: 'pay_at_hotel',
          account: guestDocs[1],
        });
      }
      for (const anchor of anchors) {
        const room = findFreeRoom(anchor.checkIn, anchor.checkOut);
        if (!room) continue;
        const rtEntry = roomTypeDocs.find((e) => String(e.doc._id) === String(room.roomType));
        const rt = rtEntry.doc;
        const quote = computeQuote({ baseRate: rt.baseRate, checkIn: anchor.checkIn, checkOut: anchor.checkOut, offer: null });
        const createdAt = istTimeOn(addDays(today, anchor.status === 'pending' ? -1 : 0), 10, 15);
        let reference;
        do {
          reference = generateBookingReference();
        } while (referenceSet.has(reference));
        referenceSet.add(reference);
        const online = anchor.paymentMethod === 'demo_online';
        const doc = {
          _id: new mongoose.Types.ObjectId(),
          reference,
          invoiceNumber: invoiceNumberFor(reference),
          hotel: hotel._id,
          roomType: rt._id,
          room: room._id,
          user: anchor.account._id,
          guest: { name: anchor.account.name, email: anchor.account.email, phone: anchor.account.phone },
          checkIn: utcDate(anchor.checkIn),
          checkOut: utcDate(anchor.checkOut),
          nights: quote.nightCount,
          adults: 2,
          children: 0,
          price: {
            currency: 'INR',
            baseRate: rt.baseRate,
            lines: quote.lines.map((l) => ({
              date: utcDate(l.date),
              baseRate: l.baseRate,
              discount: l.discount,
              taxable: l.taxable,
              gstRate: l.gstRate,
              gstAmount: l.gstAmount,
              total: l.total,
            })),
            roomSubtotal: quote.roomSubtotal,
            discountTotal: quote.discountTotal,
            taxTotal: quote.taxTotal,
            total: quote.total,
          },
          offer: { offerId: null, code: null, name: null, percent: 0 },
          status: anchor.status,
          source: 'online',
          payment: {
            method: anchor.paymentMethod,
            status: online ? 'demo_paid' : 'pending',
            reference: online ? generatePaymentReference() : null,
            paidAt: online ? createdAt : null,
          },
          cancel: { at: null, by: null, reason: '' },
          history: [
            {
              status: anchor.status,
              at: createdAt,
              by: null,
              byRole: 'guest',
              note: online ? 'Booking confirmed with demo online payment' : 'Booking held; payment due at the hotel',
            },
          ],
          createdBy: null,
          createdAt,
          updatedAt: createdAt,
        };
        hotelBookings.push(doc);
        room.currentBookings.push({
          bookingId: doc._id,
          checkIn: utcDate(anchor.checkIn),
          checkOut: utcDate(anchor.checkOut),
        });
      }
    }

    // Insert rooms and bookings for this hotel
    await Room.insertMany(roomDocs.map(({ _maintenance, ...rest }) => rest));
    await Booking.insertMany(hotelBookings);
    totalBookings += hotelBookings.length;
    totalRooms += roomDocs.length;

    // Housekeeping: some vacant rooms are dirty for the board demo.
    const inHouseRoomIds = new Set(
      hotelBookings.filter((b) => b.status === 'checked_in').map((b) => String(b.room))
    );
    // Keep today's arrival rooms clean so the front desk can check them in straight away.
    const arrivalRoomIds = new Set(
      hotelBookings
        .filter((b) => b.status === 'confirmed' && b.checkIn instanceof Date && formatDateOnly(b.checkIn) <= today)
        .map((b) => String(b.room))
    );
    const vacant = roomDocs.filter((r) => !r._maintenance && !inHouseRoomIds.has(String(r._id)));
    const leftoverVacant = vacant.filter((r) => !arrivalRoomIds.has(String(r._id)));
    const dirtyTarget = Math.max(1, Math.round(leftoverVacant.length * 0.3));
    const dirtyIds = leftoverVacant.slice(0, dirtyTarget).map((r) => r._id);
    if (dirtyIds.length > 0) {
      await Room.updateMany({ _id: { $in: dirtyIds } }, { $set: { housekeeping: 'dirty' } });
    }

    // Staff and admin accounts belong to the flagship demo hotel.
    if (isOps && !staffUserId) {
      const manager = await User.create({
        name: DEMO_STAFF.manager.name,
        email: DEMO_STAFF.manager.email,
        phone: DEMO_STAFF.manager.phone,
        passwordHash: managerHash,
        role: 'admin',
        hotel: hotel._id,
      });
      const staff = await User.create({
        name: DEMO_STAFF.staff.name,
        email: DEMO_STAFF.staff.email,
        phone: DEMO_STAFF.staff.phone,
        passwordHash: staffHash,
        role: 'staff',
        hotel: hotel._id,
      });
      staffUserId = staff._id;
      log(`Staff: admin ${manager.email}, staff ${staff.email} at ${def.name}`);

      // Housekeeping log entries for the maintenance room and dirty rooms
      const maintenanceRoom = roomDocs.find((r) => r._maintenance);
      if (maintenanceRoom) {
        await HousekeepingLog.create({
          hotel: hotel._id,
          room: maintenanceRoom._id,
          action: 'maintenance',
          fromStatus: 'clear',
          toStatus: 'active',
          note: 'Bathroom tile repair (sample maintenance)',
          by: manager._id,
        });
      }
    }

    const hotelStats = {
      hotel: def.name,
      rooms: roomDocs.length,
      roomTypes: roomTypeDocs.length,
      bookings: hotelBookings.length,
      checkedOut: hotelBookings.filter((b) => b.status === 'checked_out').length,
      checkedIn: hotelBookings.filter((b) => b.status === 'checked_in').length,
      arrivalsToday: hotelBookings.filter((b) => b.status === 'confirmed' && formatDateOnly(b.checkIn) === today).length,
      departuresToday: hotelBookings.filter((b) => b.status === 'checked_in' && formatDateOnly(b.checkOut) === today).length,
      pending: hotelBookings.filter((b) => b.status === 'pending').length,
      cancelled: hotelBookings.filter((b) => b.status === 'cancelled').length,
      futureConfirmed: hotelBookings.filter((b) => b.status === 'confirmed' && formatDateOnly(b.checkIn) > today).length,
    };
    perHotelStats.push(hotelStats);
    log(
      `Hotel: ${def.name} — ${roomDocs.length} sample rooms, ${hotelBookings.length} bookings ` +
        `(in-house ${hotelStats.checkedIn}, arrivals today ${hotelStats.arrivalsToday}, departures today ${hotelStats.departuresToday}, pending ${hotelStats.pending})`
    );
  }

  const summary = {
    hotels: HOTELS.length,
    rooms: totalRooms,
    bookings: totalBookings,
    guestAccounts: guestDocs.length,
    today,
    perHotelStats,
    durationMs: Date.now() - started,
  };
  log(`Seed done: ${summary.hotels} hotels, ${summary.rooms} rooms, ${summary.bookings} bookings in ${summary.durationMs} ms`);
  return summary;
}

if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      await seed({ log: (msg) => console.log(`[Seed] ${msg}`) });
      await mongoose.disconnect();
      process.exit(0);
    } catch (err) {
      console.error('[Seed] Failed:', err.message);
      try {
        await mongoose.disconnect();
      } catch {
        // ignore
      }
      process.exit(1);
    }
  })();
}

module.exports = { seed };
