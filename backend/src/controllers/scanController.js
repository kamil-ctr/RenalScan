const path = require('path');
const Scan = require('../models/Scan');
const Patient = require('../models/Patient');
const asyncHandler = require('../utils/asyncHandler');
const { ApiError } = require('../middleware/errorHandler');

const uploadScan = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'No image file uploaded');
  }

  const patient = await Patient.findOne({ user: req.user._id });
  if (!patient) {
    throw new ApiError(404, 'Patient profile not found');
  }

  const scan = await Scan.create({
    patient: patient._id,
    filename: req.file.originalname,
    storedPath: path.join('uploads', 'scans', req.file.filename),
    mimeType: req.file.mimetype,
    sizeBytes: req.file.size,
  });

  res.status(201).json({ success: true, scan });
});

module.exports = { uploadScan };
