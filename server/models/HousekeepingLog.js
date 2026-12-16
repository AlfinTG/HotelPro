const mongoose = require('mongoose');

const housekeepingLogSchema = new mongoose.Schema(
  {
    hotel: { type: mongoose.Schema.Types.ObjectId, ref: 'Hotel', required: true, index: true },
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    action: {
      type: String,
      enum: ['housekeeping', 'maintenance', 'auto_checkout'],
      required: true,
    },
    fromStatus: { type: String, default: '' },
    toStatus: { type: String, default: '' },
    note: { type: String, default: '', maxlength: 300 },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('HousekeepingLog', housekeepingLogSchema);
