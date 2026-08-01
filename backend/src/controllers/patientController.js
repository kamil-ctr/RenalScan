const Patient = require('../models/Patient');
const asyncHandler = require('../utils/asyncHandler');
const { ApiError } = require('../middleware/errorHandler');

const getMyProfile = asyncHandler(async (req, res) => {
  const patient = await Patient.findOne({ user: req.user._id }).populate('user', 'name email');
  if (!patient) {
    throw new ApiError(404, 'Patient profile not found');
  }
  res.json({ success: true, patient });
});

const updateMyProfile = asyncHandler(async (req, res) => {
  const { dateOfBirth, gender, phone, medicalHistory } = req.body;

  const patient = await Patient.findOneAndUpdate(
    { user: req.user._id },
    { dateOfBirth, gender, phone, medicalHistory },
    { new: true, runValidators: true }
  ).populate('user', 'name email');

  if (!patient) {
    throw new ApiError(404, 'Patient profile not found');
  }

  res.json({ success: true, patient });
});

module.exports = { getMyProfile, updateMyProfile };
