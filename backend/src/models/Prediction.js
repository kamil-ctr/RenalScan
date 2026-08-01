const mongoose = require('mongoose');

const predictionSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    scan: { type: mongoose.Schema.Types.ObjectId, ref: 'Scan', required: true },
    predictedClass: { type: String, required: true, enum: ['Normal', 'Cyst', 'Tumor', 'Stone'] },
    confidence: { type: Number, required: true, min: 0, max: 1 },
    probabilities: {
      Normal: Number,
      Cyst: Number,
      Tumor: Number,
      Stone: Number,
    },
    modelName: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Prediction', predictionSchema);
