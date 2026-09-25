const express = require('express');
const weightCaloriesController = require('../controllers/weightCaloriesController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// Require JWT authentication for all weight endpoints
router.use(authMiddleware);

// Static routes MUST be declared before parameterized /:date route
router.get('/summary', (req, res) => weightCaloriesController.getWeightSummary(req, res));
router.get('/trend', (req, res) => weightCaloriesController.getWeightTrend(req, res));

// Base collection routes
router.post('/', (req, res) => weightCaloriesController.logWeight(req, res));
router.get('/', (req, res) => weightCaloriesController.getWeightHistory(req, res));

// Parameterized date routes
router.get('/:date', (req, res) => weightCaloriesController.getWeightByDate(req, res));
router.put('/:date', (req, res) => weightCaloriesController.updateWeight(req, res));
router.delete('/:date', (req, res) => weightCaloriesController.deleteWeight(req, res));

module.exports = router;
