const express = require('express');
const historyController = require('../controllers/historyController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware);

// Sub-routes before parameterized routes
router.get('/export', (req, res) => historyController.exportHistory(req, res));
router.post('/bulk-delete', (req, res) => historyController.bulkDelete(req, res));

// Base route
router.get('/', (req, res) => historyController.getHistory(req, res));

// Parameterized single item routes
router.get('/:id', (req, res) => historyController.getActivityDetails(req, res));
router.delete('/:id', (req, res) => historyController.deleteActivity(req, res));

module.exports = router;
