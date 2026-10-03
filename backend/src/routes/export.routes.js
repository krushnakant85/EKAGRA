const express = require('express');
const router = express.Router();
const exportController = require('../controllers/exportController');
const authMiddleware = require('../middlewares/authMiddleware');

// All export routes require authentication
router.use(authMiddleware);

router.get('/json', exportController.exportJson);
router.get('/:dataset.csv', exportController.exportCsv);

module.exports = router;
