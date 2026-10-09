/**
 * Student Life OS - Backup & Restore Routes
 * Module 23: Data Backup, Import & Restore
 */

const express = require('express');
const router = express.Router();
const backupController = require('../controllers/backupController');
const authMiddleware = require('../middlewares/authMiddleware');
const rateLimiter = require('../middlewares/rateLimiter');

// Rate limit: 60 operations per 15 minutes per user
const backupLimiter = rateLimiter(15 * 60 * 1000, 60);

// All backup routes require authentication
router.use(authMiddleware);

router.post('/create', backupLimiter, backupController.createBackup);
router.get('/history', backupLimiter, backupController.getHistory);
router.get('/download/:backupCode', backupLimiter, backupController.downloadBackup);
router.delete('/:backupCode', backupLimiter, backupController.deleteBackup);
router.post('/preview', backupLimiter, backupController.previewImport);
router.post('/restore', backupLimiter, backupController.restoreBackup);

module.exports = router;
