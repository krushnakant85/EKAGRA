const express = require('express');
const taskController = require('../controllers/taskController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All task routes require authentication
router.use(authMiddleware);

// Task Collection & Summary Routes
router.post('/', taskController.createTask);
router.get('/', taskController.getTasks);
router.get('/summary', taskController.getSummary);

// Single Task Routes
router.get('/:id', taskController.getTaskById);
router.put('/:id', taskController.updateTask);
router.delete('/:id', taskController.deleteTask);
router.post('/:id/complete', taskController.completeTask);
router.post('/:id/reopen', taskController.reopenTask);

module.exports = router;
