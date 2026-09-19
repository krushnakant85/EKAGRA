const express = require('express');
const profileController = require('../controllers/profileController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

/**
 * @route   GET /api/profile
 * @desc    Get authenticated user personal profile
 * @access  Private (JWT required)
 */
router.get('/', authMiddleware, profileController.getProfile);

/**
 * @route   PUT /api/profile
 * @desc    Update authenticated user personal profile
 * @access  Private (JWT required)
 */
router.put('/', authMiddleware, profileController.updateProfile);

/**
 * @route   PUT /api/profile/weight
 * @desc    Update authenticated user current weight in daily_metrics for today
 * @access  Private (JWT required)
 */
router.put('/weight', authMiddleware, profileController.updateCurrentWeight);

module.exports = router;


