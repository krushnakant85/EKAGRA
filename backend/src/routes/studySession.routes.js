const express = require('express');
const studySessionController = require('../controllers/studySessionController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All study session routes require JWT authentication
router.use(authMiddleware);

/**
 * @route   POST /api/learning/study-sessions
 * @desc    Create a new study session
 * @access  Private
 */
router.post('/', (req, res, next) => studySessionController.createSession(req, res, next));

/**
 * @route   GET /api/learning/study-sessions
 * @desc    Get study sessions for authenticated user with optional filtering
 * @access  Private
 */
router.get('/', (req, res, next) => studySessionController.getSessions(req, res, next));

/**
 * @route   GET /api/learning/study-sessions/:id
 * @desc    Get study session by ID
 * @access  Private
 */
router.get('/:id', (req, res, next) => studySessionController.getSessionById(req, res, next));

/**
 * @route   PUT /api/learning/study-sessions/:id
 * @desc    Update study session by ID
 * @access  Private
 */
router.put('/:id', (req, res, next) => studySessionController.updateSession(req, res, next));

/**
 * @route   DELETE /api/learning/study-sessions/:id
 * @desc    Delete study session by ID
 * @access  Private
 */
router.delete('/:id', (req, res, next) => studySessionController.deleteSession(req, res, next));

module.exports = router;
