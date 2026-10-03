const express = require('express');
const router = express.Router();
const exportController = require('../controllers/exportController');
const authMiddleware = require('../middlewares/authMiddleware');
const rateLimiter = require('../middlewares/rateLimiter');

const exportLimiter = rateLimiter(60 * 60 * 1000, 10); // 10 exports per hour

// All export routes require authentication
router.use(authMiddleware);

router.get('/json', exportLimiter, exportController.exportJson);
router.get('/:dataset.csv', exportLimiter, exportController.exportCsv);

module.exports = router;
