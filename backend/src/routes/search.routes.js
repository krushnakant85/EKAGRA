const express = require('express');
const searchController = require('../controllers/searchController');
const authMiddleware = require('../middlewares/authMiddleware');
const rateLimiter = require('../middlewares/rateLimiter');

const router = express.Router();

const searchLimiter = rateLimiter(1 * 60 * 1000, 60); // 60 requests per minute

// Require JWT authentication for all search endpoints
router.use(authMiddleware);

/**
 * @route   GET /api/search
 * @desc    Global multi-entity or type-filtered search
 * @access  Private
 */
router.get('/', searchLimiter, searchController.search);

module.exports = router;
