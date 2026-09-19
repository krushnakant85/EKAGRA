const express = require('express');
const calorieController = require('../controllers/calorieController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

/**
 * @route   GET /api/calories/estimate
 * @desc    Calculate BMR, TDEE, and calorie target estimates for the authenticated user
 * @access  Private (JWT required)
 */
router.get('/estimate', authMiddleware, calorieController.getCalorieEstimate);

module.exports = router;
