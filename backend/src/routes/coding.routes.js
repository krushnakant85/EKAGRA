const express = require('express');
const codingController = require('../controllers/codingController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All Coding Tracker routes require JWT authentication
router.use(authMiddleware);

/**
 * @route   GET /api/coding/stats
 * @desc    Get aggregated coding statistics (today, week, month, all_time)
 * @access  Private
 */
router.get('/stats', (req, res, next) => codingController.getStats(req, res, next));

/**
 * @route   GET /api/coding/trends
 * @desc    Get daily coding trends (period=7d, 30d, 90d)
 * @access  Private
 */
router.get('/trends', (req, res, next) => codingController.getTrends(req, res, next));

/**
 * @route   GET /api/coding/topics
 * @desc    Get topic-wise problem count and duration breakdown
 * @access  Private
 */
router.get('/topics', (req, res, next) => codingController.getTopics(req, res, next));

/**
 * @route   GET /api/coding/platforms
 * @desc    Get platform-wise problem count and duration breakdown
 * @access  Private
 */
router.get('/platforms', (req, res, next) => codingController.getPlatforms(req, res, next));

/**
 * @route   GET /api/coding/streak
 * @desc    Get current and longest coding streaks
 * @access  Private
 */
router.get('/streak', (req, res, next) => codingController.getStreak(req, res, next));

/**
 * @route   POST /api/coding/logs
 * @desc    Create a new coding log
 * @access  Private
 */
router.post('/logs', (req, res, next) => codingController.createLog(req, res, next));

/**
 * @route   GET /api/coding/logs
 * @desc    Get coding logs with optional filtering (platform, topic, start_date, end_date)
 * @access  Private
 */
router.get('/logs', (req, res, next) => codingController.getLogs(req, res, next));

/**
 * @route   GET /api/coding/logs/:id
 * @desc    Get single coding log by ID
 * @access  Private
 */
router.get('/logs/:id', (req, res, next) => codingController.getLogById(req, res, next));

/**
 * @route   PUT /api/coding/logs/:id
 * @desc    Update a coding log by ID
 * @access  Private
 */
router.put('/logs/:id', (req, res, next) => codingController.updateLog(req, res, next));

/**
 * @route   DELETE /api/coding/logs/:id
 * @desc    Delete a coding log by ID
 * @access  Private
 */
router.delete('/logs/:id', (req, res, next) => codingController.deleteLog(req, res, next));

module.exports = router;
