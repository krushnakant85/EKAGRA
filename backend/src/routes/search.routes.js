const express = require('express');
const searchController = require('../controllers/searchController');
const authMiddleware = require('../middlewares/authMiddleware');
const rateLimiter = require('../middlewares/rateLimiter');

const router = express.Router();

const searchLimiter = rateLimiter(1 * 60 * 1000, 60); // 60 requests per minute
const savedViewsLimiter = rateLimiter(1 * 60 * 1000, 60);

// Require JWT authentication for all search & saved-views endpoints
router.use(authMiddleware);

/**
 * Saved Views routes (Module 24)
 */
router.get('/saved-views', savedViewsLimiter, searchController.listSavedViews);
router.post('/saved-views', savedViewsLimiter, searchController.createSavedView);
router.get('/saved-views/:id', savedViewsLimiter, searchController.getSavedView);
router.put('/saved-views/:id', savedViewsLimiter, searchController.updateSavedView);
router.delete('/saved-views/:id', savedViewsLimiter, searchController.deleteSavedView);
router.post('/saved-views/:id/apply', savedViewsLimiter, searchController.applySavedView);

/**
 * Global & Advanced Search route
 * @route   GET /api/search
 * @desc    Global multi-entity or type-filtered search with advanced filters
 * @access  Private
 */
router.get('/', searchLimiter, searchController.search);

module.exports = router;
