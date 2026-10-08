/**
 * Planner Routes
 * Express router for Smart Daily Planner endpoints
 */

const express = require('express');
const plannerController = require('../controllers/plannerController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// Require authentication for all planner endpoints
router.use(authMiddleware);

// Daily Plan endpoints
router.get('/today', (req, res, next) => plannerController.getTodayPlan(req, res, next));
router.get('/', (req, res, next) => plannerController.getPlan(req, res, next));

// Item completion toggles
router.post('/items/:id/complete', (req, res, next) => plannerController.completeItem(req, res, next));
router.post('/items/:id/reopen', (req, res, next) => plannerController.reopenItem(req, res, next));

module.exports = router;
