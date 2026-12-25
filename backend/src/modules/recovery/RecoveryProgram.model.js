const mongoose = require('mongoose');

const schema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, maxlength: 160 },
    service: {
      type: String,
      required: true,
      enum: ['housing', 'livelihood', 'psychological', 'medical', 'financial', 'education', 'legal']
    },
    district: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
  },
  { timestamps: true }
);
schema.index({ name: 1, service: 1, district: 1 }, { unique: true });

module.exports = mongoose.model('RecoveryProgram', schema);
