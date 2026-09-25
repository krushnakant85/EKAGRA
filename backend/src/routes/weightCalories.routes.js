const express = require('express');
const weightCaloriesController = require('../controllers/weightCaloriesController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All endpoints require JWT authentication
router.use(authMiddleware);

// Calorie Estimation & Targets
router.get('/estimate', (req, res) => weightCaloriesController.getCalorieEstimate(req, res));
router.get('/targets', (req, res) => weightCaloriesController.getCalorieTargets(req, res));
router.put('/target', (req, res) => weightCaloriesController.updateCalorieTarget(req, res));

// Nutrition Integration & History
router.get('/daily-summary', (req, res) => weightCaloriesController.getDailyCalorieSummary(req, res));
router.get('/history', (req, res) => weightCaloriesController.getCalorieHistory(req, res));
router.get('/analytics', (req, res) => weightCaloriesController.getAnalytics(req, res));

// Weight routes under /api/weight-calories/weight
router.get('/weight/summary', (req, res) => weightCaloriesController.getWeightSummary(req, res));
router.get('/weight/trend', (req, res) => weightCaloriesController.getWeightTrend(req, res));
router.post('/weight', (req, res) => weightCaloriesController.logWeight(req, res));
router.get('/weight', (req, res) => weightCaloriesController.getWeightHistory(req, res));
router.get('/weight/:date', (req, res) => weightCaloriesController.getWeightByDate(req, res));
router.put('/weight/:date', (req, res) => weightCaloriesController.updateWeight(req, res));
router.delete('/weight/:date', (req, res) => weightCaloriesController.deleteWeight(req, res));

module.exports = router;
