const mongoose = require('mongoose');

const hotelSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    area: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    amenities: { type: [String], default: [] },
    photos: { type: [String], default: [] },
    // Demo-only rating values. Not real review scores.
    demoRating: { type: Number, min: 0, max: 5, default: 4.0 },
    demoReviewCount: { type: Number, min: 0, default: 0 },
    checkInTime: { type: String, default: '14:00' },
    checkOutTime: { type: String, default: '11:00' },
    policies: { type: [String], default: [] },
    // Public pages used to confirm the hotel name and area.
    sources: { type: [String], default: [] },
    featured: { type: Boolean, default: false },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);

hotelSchema.index({ area: 1 });

module.exports = mongoose.model('Hotel', hotelSchema);
