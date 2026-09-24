const express = require('express');
const habitController = require('../controllers/habitController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All habit routes require authentication
router.use(authMiddleware);

// Habit Collection & Summary Routes
router.post('/', habitController.createHabit);
router.get('/', habitController.getHabits);
router.get('/summary', habitController.getHabitSummary);

// Single Habit Routes
router.get('/:id', habitController.getHabitById);
router.put('/:id', habitController.updateHabit);
router.delete('/:id', habitController.deleteHabit);

// Archive / Unarchive
router.post('/:id/archive', habitController.archiveHabit);
router.post('/:id/unarchive', habitController.unarchiveHabit);

// Log / Unlog Daily Habit Completion
router.post('/:id/log', habitController.logHabit);
router.post('/:id/unlog', habitController.unlogHabit);

// Streak & Weekly Progress
router.get('/:id/streak', habitController.getStreak);
router.get('/:id/progress', habitController.getProgress);

module.exports = router;
