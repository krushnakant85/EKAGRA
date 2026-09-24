const express = require('express');
const goalController = require('../controllers/goalController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All goal routes require authentication
router.use(authMiddleware);

// Collection, Summary & Analytics routes
router.post('/', (req, res, next) => goalController.createGoal(req, res, next));
router.get('/', (req, res, next) => goalController.getGoals(req, res, next));
router.get('/summary', (req, res, next) => goalController.getSummary(req, res, next));
router.get('/analytics', (req, res, next) => goalController.getAnalytics(req, res, next));

// Single Goal routes
router.get('/:id', (req, res, next) => goalController.getGoalById(req, res, next));
router.get('/:id/progress', (req, res, next) => goalController.getGoalProgress(req, res, next));
router.put('/:id', (req, res, next) => goalController.updateGoal(req, res, next));
router.put('/:id/progress', (req, res, next) => goalController.updateManualProgress(req, res, next));
router.delete('/:id', (req, res, next) => goalController.deleteGoal(req, res, next));

// Status transition routes
router.post('/:id/complete', (req, res, next) => goalController.completeGoal(req, res, next));
router.post('/:id/cancel', (req, res, next) => goalController.cancelGoal(req, res, next));
router.post('/:id/reopen', (req, res, next) => goalController.reopenGoal(req, res, next));

module.exports = router;
