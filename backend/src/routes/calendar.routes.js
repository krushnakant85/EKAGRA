const express = require('express');
const router = express.Router();
const calendarController = require('../controllers/calendarController');
const authMiddleware = require('../middlewares/authMiddleware');

// All calendar routes require authentication
router.use(authMiddleware);

/**
 * @route   GET /api/calendar
 * @desc    Get aggregated calendar events for the user
 * @access  Private
 */
router.get('/', calendarController.getEvents);

module.exports = router;
