const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');
const FormData = require('form-data');
const Scan = require('../models/Scan');
const Patient = require('../models/Patient');
const Prediction = require('../models/Prediction');
const asyncHandler = require('../utils/asyncHandler');
const { ApiError } = require('../middleware/errorHandler');

const BACKEND_ROOT = path.join(__dirname, '..', '..');

const createPrediction = asyncHandler(async (req, res) => {
  const { scanId } = req.params;

  const patient = await Patient.findOne({ user: req.user._id });
  if (!patient) {
    throw new ApiError(404, 'Patient profile not found');
  }

  const scan = await Scan.findOne({ _id: scanId, patient: patient._id });
  if (!scan) {
    throw new ApiError(404, 'Scan not found');
  }

  const absolutePath = path.join(BACKEND_ROOT, scan.storedPath);
  if (!fs.existsSync(absolutePath)) {
    throw new ApiError(410, 'Scan image file is no longer available on disk');
  }

  const form = new FormData();
  form.append('file', fs.createReadStream(absolutePath), {
    filename: scan.filename,
    contentType: scan.mimeType,
  });

  const inferenceUrl = `${process.env.INFERENCE_SERVICE_URL}/predict`;
  let inferenceResponse;
  try {
    inferenceResponse = await fetch(inferenceUrl, { method: 'POST', body: form });
  } catch (err) {
    throw new ApiError(502, 'Prediction service is unreachable');
  }

  if (!inferenceResponse.ok) {
    const detail = await inferenceResponse.text();
    throw new ApiError(502, `Prediction service error: ${detail}`);
  }

  const result = await inferenceResponse.json();

  const prediction = await Prediction.create({
    patient: patient._id,
    scan: scan._id,
    predictedClass: result.predicted_class,
    confidence: result.confidence,
    probabilities: result.probabilities,
    modelName: result.model_name,
  });

  res.status(201).json({ success: true, prediction });
});

const getHistory = asyncHandler(async (req, res) => {
  const patient = await Patient.findOne({ user: req.user._id });
  if (!patient) {
    throw new ApiError(404, 'Patient profile not found');
  }

  const predictions = await Prediction.find({ patient: patient._id })
    .sort({ createdAt: -1 })
    .populate('scan', 'filename storedPath createdAt');

  res.json({ success: true, predictions });
});

const getPredictionById = asyncHandler(async (req, res) => {
  const patient = await Patient.findOne({ user: req.user._id });
  if (!patient) {
    throw new ApiError(404, 'Patient profile not found');
  }

  const prediction = await Prediction.findOne({ _id: req.params.id, patient: patient._id }).populate(
    'scan',
    'filename storedPath createdAt'
  );

  if (!prediction) {
    throw new ApiError(404, 'Prediction not found');
  }

  res.json({ success: true, prediction });
});

module.exports = { createPrediction, getHistory, getPredictionById };
