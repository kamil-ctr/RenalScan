const express = require('express');
const { uploadScan } = require('../controllers/scanController');
const { protect } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

const router = express.Router();

router.use(protect);

router.post('/upload', upload.single('image'), uploadScan);

module.exports = router;
