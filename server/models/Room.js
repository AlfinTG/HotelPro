const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema(
  {
    hotel: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hotel',
      required: true,
      index: true,
    },
    roomType: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RoomType',
      required: true,
      index: true,
    },
    roomNumber: { type: String, required: true, trim: true, maxlength: 12 },
    floor: { type: Number, default: 0 },
    housekeeping: {
      type: String,
      enum: ['clean', 'dirty'],
      default: 'clean',
    },
    maintenance: {
      active: { type: Boolean, default: false },
      note: { type: String, default: '', trim: true, maxlength: 300 },
      since: { type: Date, default: null },
    },
    // Atomic hold slots for bookings that still occupy inventory
    // (pending, confirmed, checked_in). Keeping the lock on one physical room
    // document lets MongoDB stop double bookings with a single-document update.
    currentBookings: [
      {
        _id: false,
        bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
        checkIn: { type: Date, required: true },
        checkOut: { type: Date, required: true },
      },
    ],
  },
  { timestamps: true }
);

roomSchema.index({ hotel: 1, roomNumber: 1 }, { unique: true });
roomSchema.index({ hotel: 1, roomType: 1 });

roomSchema.methods.toSafeObject = function toSafeObject() {
  const obj = this.toObject();
  delete obj.__v;
  delete obj.currentBookings;
  return obj;
};

module.exports = mongoose.model('Room', roomSchema);
