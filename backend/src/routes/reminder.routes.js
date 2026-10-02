const express = require('express');
const reminderController = require('../controllers/reminderController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// Require JWT authentication for all reminder routes
router.use(authMiddleware);

// Static/action routes MUST be declared before parameterized /:id routes
router.post('/process', (req, res) => reminderController.processDueReminders(req, res));

// Base collection routes
router.get('/', (req, res) => reminderController.getReminders(req, res));
router.post('/', (req, res) => reminderController.createReminder(req, res));

// Parameterized /:id routes
router.get('/:id', (req, res) => reminderController.getReminderById(req, res));
router.patch('/:id', (req, res) => reminderController.updateReminder(req, res));
router.delete('/:id', (req, res) => reminderController.deleteReminder(req, res));
router.patch('/:id/toggle', (req, res) => reminderController.toggleReminder(req, res));

module.exports = router;
