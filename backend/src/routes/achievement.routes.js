/**
 * Achievement Routes
 * Express router for Module 21: Achievements, Streaks & Milestones
 */

const express = require('express');
const achievementController = require('../controllers/achievementController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// Require authentication for all achievement endpoints
router.use(authMiddleware);

// Get achievements list with progress
router.get('/', (req, res, next) => achievementController.getAchievements(req, res, next));

// Get achievement summary and active streaks
router.get('/summary', (req, res, next) => achievementController.getSummary(req, res, next));

// Get all domain streaks
router.get('/streaks', (req, res, next) => achievementController.getStreaks(req, res, next));

// Trigger user-scoped achievement reconciliation
router.post('/reconcile', (req, res, next) => achievementController.reconcile(req, res, next));

module.exports = router;
