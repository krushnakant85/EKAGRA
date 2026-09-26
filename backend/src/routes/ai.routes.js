const express = require('express');
const aiController = require('../controllers/aiController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All AI assistant endpoints strictly require JWT authentication
router.use(authMiddleware);

// Chat & Summaries
router.post('/chat', (req, res) => aiController.chat(req, res));
router.post('/summary/daily', (req, res) => aiController.getDailySummary(req, res));
router.post('/summary/weekly', (req, res) => aiController.getWeeklySummary(req, res));

// Conversation management
router.get('/conversations', (req, res) => aiController.getConversations(req, res));
router.get('/conversations/:id', (req, res) => aiController.getConversation(req, res));
router.delete('/conversations/:id', (req, res) => aiController.deleteConversation(req, res));

module.exports = router;
