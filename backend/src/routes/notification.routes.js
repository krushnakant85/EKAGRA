const express = require('express');
const notificationController = require('../controllers/notificationController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// Require JWT authentication for all notification routes
router.use(authMiddleware);

// Static routes MUST be declared before parameterized /:id routes
router.get('/unread-count', (req, res) => notificationController.getUnreadCount(req, res));
router.patch('/read-all', (req, res) => notificationController.markAllAsRead(req, res));

// Base collection routes
router.get('/', (req, res) => notificationController.getNotifications(req, res));

// Parameterized /:id routes
router.patch('/:id/read', (req, res) => notificationController.markAsRead(req, res));
router.delete('/:id', (req, res) => notificationController.deleteNotification(req, res));

module.exports = router;
