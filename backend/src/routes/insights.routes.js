const express = require('express');
const insightsController = require('../controllers/insightsController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware);

/**
 * @route   GET /api/insights
 * @desc    Get deterministic personal activity insights and metrics
 * @access  Private
 */
router.get('/', insightsController.getInsights);

module.exports = router;
