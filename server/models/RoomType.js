const mongoose = require('mongoose');

const roomTypeSchema = new mongoose.Schema(
  {
    hotel: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hotel',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', trim: true, maxlength: 1200 },
    maxGuests: { type: Number, required: true, min: 1, max: 8 },
    bedType: { type: String, required: true, trim: true },
    sizeSqft: { type: Number, min: 0, default: 0 },
    baseRate: { type: Number, required: true, min: 1 },
    amenities: { type: [String], default: [] },
    photos: { type: [String], default: [] },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

roomTypeSchema.index({ hotel: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('RoomType', roomTypeSchema);
