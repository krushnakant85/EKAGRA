/**
 * EKAGRA - AI Coach Routes
 * Module 26: DHRUV AI Coach
 */

const express = require('express');
const coachController = require('../controllers/coachController');
const authMiddleware = require('../middlewares/authMiddleware');
const coachRateLimiter = require('../middlewares/coachRateLimiter');

const router = express.Router();

// All AI Coach routes strictly require authenticated user
router.use(authMiddleware);

// Status endpoint
router.get('/', (req, res) => coachController.getStatus(req, res));
router.get('/status', (req, res) => coachController.getStatus(req, res));

// Interactive chat endpoint with per-user rate limiting
router.post('/chat', coachRateLimiter(), (req, res) => coachController.chat(req, res));

module.exports = router;
