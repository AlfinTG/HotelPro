const mongoose = require('mongoose');

const BOOKING_STATUSES = ['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled'];
const HOLDING_STATUSES = ['pending', 'confirmed', 'checked_in'];

const bookingSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    invoiceNumber: { type: String, required: true },
    hotel: { type: mongoose.Schema.Types.ObjectId, ref: 'Hotel', required: true, index: true },
    roomType: { type: mongoose.Schema.Types.ObjectId, ref: 'RoomType', required: true },
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    // Registered guest account, when the booking was made online.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    guest: {
      name: { type: String, required: true, trim: true, maxlength: 100 },
      email: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
      phone: { type: String, required: true, trim: true, maxlength: 20 },
    },
    checkIn: { type: Date, required: true },
    checkOut: { type: Date, required: true },
    nights: { type: Number, required: true, min: 1 },
    adults: { type: Number, required: true, min: 1 },
    children: { type: Number, default: 0, min: 0 },
    // Price snapshot calculated on the server at booking time.
    price: {
      currency: { type: String, default: 'INR' },
      baseRate: { type: Number, required: true },
      lines: [
        {
          _id: false,
          date: { type: Date, required: true },
          baseRate: { type: Number, required: true },
          discount: { type: Number, required: true },
          taxable: { type: Number, required: true },
          gstRate: { type: Number, required: true },
          gstAmount: { type: Number, required: true },
          total: { type: Number, required: true },
        },
      ],
      roomSubtotal: { type: Number, required: true },
      discountTotal: { type: Number, default: 0 },
      taxTotal: { type: Number, required: true },
      total: { type: Number, required: true },
    },
    offer: {
      offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', default: null },
      code: { type: String, default: null },
      name: { type: String, default: null },
      percent: { type: Number, default: 0 },
    },
    status: { type: String, enum: BOOKING_STATUSES, default: 'pending', required: true },
    source: { type: String, enum: ['online', 'walk_in'], default: 'online', required: true },
    // Demo payment record only. No card data is ever accepted or stored.
    payment: {
      method: { type: String, enum: ['demo_online', 'pay_at_hotel'], required: true },
      status: {
        type: String,
        enum: ['pending', 'demo_paid', 'refunded_demo', 'not_collected'],
        required: true,
      },
      reference: { type: String, default: null },
      paidAt: { type: Date, default: null },
    },
    cancel: {
      at: { type: Date, default: null },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reason: { type: String, default: '' },
    },
    history: [
      {
        _id: false,
        status: { type: String, enum: BOOKING_STATUSES, required: true },
        at: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        byRole: { type: String, default: 'system' },
        note: { type: String, default: '' },
      },
    ],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

bookingSchema.index({ hotel: 1, status: 1, checkIn: 1 });
bookingSchema.index({ room: 1, status: 1, checkIn: 1, checkOut: 1 });
bookingSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
module.exports.BOOKING_STATUSES = BOOKING_STATUSES;
module.exports.HOLDING_STATUSES = HOLDING_STATUSES;
