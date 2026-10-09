/**
 * Student Life OS - Progress Reports Routes
 * Module 25: Progress Reports & Period Comparisons
 */

const express = require('express');
const reportsController = require('../controllers/reportsController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All reporting endpoints strictly require authenticated user
router.use(authMiddleware);

// Main progress report endpoint
router.get('/', (req, res) => reportsController.getProgressReport(req, res));
router.get('/progress', (req, res) => reportsController.getProgressReport(req, res));

// CSV export endpoint
router.get('/export/csv', (req, res) => reportsController.exportCsv(req, res));

module.exports = router;
