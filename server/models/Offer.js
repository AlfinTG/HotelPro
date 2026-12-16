const mongoose = require('mongoose');

const offerSchema = new mongoose.Schema(
  {
    hotel: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hotel',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    code: { type: String, required: true, uppercase: true, trim: true, maxlength: 24 },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    percent: { type: Number, required: true, min: 1, max: 50 },
    minNights: { type: Number, default: 1, min: 1, max: 30 },
    advanceDays: { type: Number, default: 0, min: 0, max: 365 },
    // First night must be on or after validFrom; last night on or before validTo.
    validFrom: { type: Date, required: true },
    validTo: { type: Date, required: true },
    // Empty array means the offer applies to all room types of the hotel.
    roomTypes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'RoomType' }],
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

offerSchema.index({ hotel: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('Offer', offerSchema);
