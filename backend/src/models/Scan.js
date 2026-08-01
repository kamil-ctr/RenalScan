const mongoose = require('mongoose');

const scanSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    filename: { type: String, required: true },
    storedPath: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Scan', scanSchema);
