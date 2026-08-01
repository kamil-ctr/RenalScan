const express = require('express');
const { body } = require('express-validator');
const { getMyProfile, updateMyProfile } = require('../controllers/patientController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

router.use(protect);

router.get('/me', getMyProfile);

router.put(
  '/me',
  [
    body('dateOfBirth').optional().isISO8601().withMessage('dateOfBirth must be a valid date'),
    body('gender').optional().isIn(['male', 'female', 'other', 'prefer_not_to_say']),
    body('phone').optional().isLength({ max: 20 }),
    body('medicalHistory').optional().isLength({ max: 2000 }),
  ],
  validate,
  updateMyProfile
);

module.exports = router;
