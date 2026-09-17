const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

/**
 * @route   GET /api/dashboard/summary
 * @desc    Get today's summary metrics for the currently authenticated user
 * @access  Private (JWT required)
 */
router.get('/summary', authMiddleware, dashboardController.getSummary);

module.exports = router;
