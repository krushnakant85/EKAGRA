const express = require('express');
const searchController = require('../controllers/searchController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// Require JWT authentication for all search endpoints
router.use(authMiddleware);

/**
 * @route   GET /api/search
 * @desc    Global multi-entity or type-filtered search
 * @access  Private
 */
router.get('/', searchController.search);

module.exports = router;
