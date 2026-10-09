const express = require('express');
const dataQualityController = require('../controllers/dataQualityController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware);

router.get('/', (req, res) => dataQualityController.getDataQuality(req, res));

module.exports = router;
