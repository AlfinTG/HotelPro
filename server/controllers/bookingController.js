const mongoose = require('mongoose');
const { z } = require('zod');
const Booking = require('../models/Booking');
const { ApiError, asyncHandler } = require('../middleware/error');
const {
  createBookingCore,
  cancelBookingCore,
} = require('../services/bookingService');
const { parseDateOnly, formatDateOnly, todayIST } = require('../utils/dates');
const { serializeBooking, POPULATE_BOOKING } = require('../utils/serializers');

const createBookingSchema = z.object({
  roomTypeId: z.string().min(1, 'Choose a room type.'),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid check-in date.'),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid check-out date.'),
  adults: z.coerce.number().int().min(1, 'At least one adult is required.').max(8),
  children: z.coerce.number().int().min(0).max(8).optional().default(0),
  guestName: z.string().trim().min(2, 'Guest name is required.').max(100),
  guestEmail: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  guestPhone: z.string().trim().regex(/^[0-9+\-\s]{7,20}$/, 'Enter a valid phone number.'),
  offerCode: z.string().trim().max(24).optional().nullable().or(z.literal('')),
  paymentMethod: z.enum(['demo_online', 'pay_at_hotel'], {
    errorMap: () => ({ message: 'Choose a payment option.' }),
  }),
});

async function loadOwnedBooking(req) {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');
  const booking = await Booking.findById(id)
    .populate(POPULATE_BOOKING);
  if (!booking) throw new ApiError(404, 'Booking not found.', 'BOOKING_NOT_FOUND');

  const isOwner = booking.user && String(booking.user) === String(req.user._id);
  const isStaffOfHotel =
    ['staff', 'admin'].includes(req.user.role) &&
    req.user.hotel &&
    String(booking.hotel._id) === String(req.user.hotel);
  if (!isOwner && !isStaffOfHotel) {
    throw new ApiError(403, 'You can only view your own bookings.', 'FORBIDDEN');
  }
  return booking;
}

function canGuestCancel(booking) {
  return (
    ['pending', 'confirmed'].includes(booking.status) &&
    todayIST() < formatDateOnly(booking.checkIn)
  );
}

/** POST /api/bookings — guest creates a booking with demo payment or pay at hotel. */
const createBooking = asyncHandler(async (req, res) => {
  const b = req.body;
  const booking = await createBookingCore({
    roomTypeId: b.roomTypeId,
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    adults: b.adults,
    children: b.children,
    guest: { name: b.guestName, email: b.guestEmail, phone: b.guestPhone },
    offerCode: b.offerCode || null,
    paymentMethod: b.paymentMethod,
    source: 'online',
    user: req.user,
    actor: req.user,
  });
  const populated = await Booking.findById(booking._id).populate(POPULATE_BOOKING);
  res.status(201).json({
    message:
      booking.status === 'confirmed'
        ? 'Booking confirmed with demo payment.'
        : 'Booking held. Pay at the hotel to confirm it.',
    booking: serializeBooking(populated),
  });
});

/** GET /api/bookings/mine */
const getMyBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ user: req.user._id })
    .populate(POPULATE_BOOKING)
    .sort({ checkIn: -1 });
  res.json({
    bookings: bookings.map((b) => serializeBooking(b)),
  });
});

/** GET /api/bookings/:id */
const getBooking = asyncHandler(async (req, res) => {
  const booking = await loadOwnedBooking(req);
  res.json({
    booking: serializeBooking(booking),
    canCancel: canGuestCancel(booking),
  });
});

/** POST /api/bookings/:id/cancel — guest cancels before the check-in day. */
const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await loadOwnedBooking(req);
  if (!booking.user || String(booking.user) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the guest who made this booking can cancel it here.', 'FORBIDDEN');
  }
  await cancelBookingCore(booking, req.user, { reason: (req.body && req.body.reason) || '', asStaff: false });
  const populated = await Booking.findById(booking._id).populate(POPULATE_BOOKING);
  res.json({ message: 'Booking cancelled.', booking: serializeBooking(populated) });
});

/** GET /api/bookings/:id/invoice — invoice data for the guest or the hotel staff. */
const getInvoice = asyncHandler(async (req, res) => {
  const booking = await loadOwnedBooking(req);
  const b = serializeBooking(booking);
  res.json({
    invoice: {
      invoiceNumber: b.invoiceNumber,
      issuedAt: b.createdAt,
      bookingReference: b.reference,
      bookingStatus: b.status,
      source: b.source,
      hotel: b.hotel,
      guest: b.guest,
      stay: {
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        nights: b.nights,
        adults: b.adults,
        children: b.children,
        roomType: b.roomType.name,
        roomNumber: b.room ? b.room.roomNumber : null,
      },
      lines: b.price.lines,
      currency: b.price.currency,
      roomSubtotal: b.price.roomSubtotal,
      discountTotal: b.price.discountTotal,
      taxTotal: b.price.taxTotal,
      total: b.price.total,
      offer: b.offer,
      payment: b.payment,
      notes: [
        'Demo invoice. Payment is simulated; no real money was collected.',
        'GST is calculated with this project\'s demo rules: 12% up to ₹7,500 per night, 18% above ₹7,500.',
      ],
    },
  });
});

module.exports = {
  createBooking,
  getMyBookings,
  getBooking,
  cancelBooking,
  getInvoice,
  canGuestCancel,
  schemas: { createBookingSchema },
};
