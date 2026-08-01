const express = require('express');
const { createPrediction, getHistory, getPredictionById } = require('../controllers/predictionController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.post('/scan/:scanId', createPrediction);
router.get('/history', getHistory);
router.get('/:id', getPredictionById);

module.exports = router;
