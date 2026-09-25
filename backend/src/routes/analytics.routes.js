const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All analytics endpoints strictly require JWT authentication
router.use(authMiddleware);

// Aggregated summary and multi-domain trends
router.get('/summary', (req, res) => analyticsController.getSummary(req, res));
router.get('/trends', (req, res) => analyticsController.getTrends(req, res));
router.get('/time-distribution', (req, res) => analyticsController.getTimeDistribution(req, res));

// Domain-specific analytics
router.get('/learning', (req, res) => analyticsController.getLearningAnalytics(req, res));
router.get('/coding', (req, res) => analyticsController.getCodingAnalytics(req, res));
router.get('/productivity', (req, res) => analyticsController.getProductivityAnalytics(req, res));
router.get('/fitness', (req, res) => analyticsController.getFitnessAnalytics(req, res));
router.get('/nutrition', (req, res) => analyticsController.getNutritionAnalytics(req, res));
router.get('/weight', (req, res) => analyticsController.getWeightAnalytics(req, res));
router.get('/goals', (req, res) => analyticsController.getGoalAnalytics(req, res));

// Comparisons and Reports
router.get('/comparison/weekly', (req, res) => analyticsController.getWeeklyComparison(req, res));
router.get('/reports/weekly', (req, res) => analyticsController.getWeeklyReport(req, res));
router.get('/reports/monthly', (req, res) => analyticsController.getMonthlyReport(req, res));

// Factual Insights
router.get('/insights', (req, res) => analyticsController.getInsights(req, res));

// Snapshots (Cached / Refreshable layer)
router.get('/snapshots/:date', (req, res) => analyticsController.getDailySnapshot(req, res));
router.post('/snapshots/:date/refresh', (req, res) => analyticsController.refreshDailySnapshot(req, res));

// CSV Export
router.get('/export/csv', (req, res) => analyticsController.exportCsv(req, res));

module.exports = router;
