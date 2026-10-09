/**
 * Student Life OS - Backup Controller
 * Module 23: Data Backup, Import & Restore
 *
 * Handles HTTP requests for creating backups, retrieving backup history,
 * downloading snapshots, deleting snapshots, previewing imports, and restoring.
 */

const backupService = require('../services/backupService');
const { HTTP_STATUS } = require('../config/constants');

class BackupController {
  /**
   * POST /api/backup/create
   * Create a user-scoped backup snapshot.
   */
  createBackup = async (req, res) => {
    try {
      const userId = req.user.id;
      const result = await backupService.createBackup(userId);

      return res.status(HTTP_STATUS.CREATED).json({
        success: true,
        data: {
          snapshot: result.snapshot,
          backupPayload: result.backupPayload,
          filename: result.filename
        },
        message: 'Backup snapshot successfully generated and saved to history.'
      });
    } catch (err) {
      console.error('Error creating backup:', err);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
        success: false,
        error: { message: err.message || 'Failed to create backup' }
      });
    }
  };

  /**
   * GET /api/backup/history
   * Retrieve list of user's persistent backup snapshots.
   */
  getHistory = async (req, res) => {
    try {
      const userId = req.user.id;
      const snapshots = await backupService.getBackupHistory(userId);

      return res.status(HTTP_STATUS.OK).json({
        success: true,
        data: snapshots
      });
    } catch (err) {
      console.error('Error retrieving backup history:', err);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
        success: false,
        error: { message: err.message || 'Failed to retrieve backup history' }
      });
    }
  };

  /**
   * GET /api/backup/download/:backupCode
   * Download a specific backup snapshot as JSON file.
   */
  downloadBackup = async (req, res) => {
    try {
      const userId = req.user.id;
      const backupCode = req.params.backupCode;

      const backup = await backupService.getBackupDownload(userId, backupCode);
      if (!backup) {
        return res.status(HTTP_STATUS.NOT_FOUND).json({
          success: false,
          error: { message: 'Backup snapshot not found' }
        });
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${backup.filename}"`);
      return res.status(HTTP_STATUS.OK).send(backup.backupData);
    } catch (err) {
      console.error('Error downloading backup:', err);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
        success: false,
        error: { message: err.message || 'Failed to download backup' }
      });
    }
  };

  /**
   * DELETE /api/backup/:backupCode
   * Delete a backup snapshot from history.
   */
  deleteBackup = async (req, res) => {
    try {
      const userId = req.user.id;
      const backupCode = req.params.backupCode;

      const deleted = await backupService.deleteBackup(userId, backupCode);
      if (!deleted) {
        return res.status(HTTP_STATUS.NOT_FOUND).json({
          success: false,
          error: { message: 'Backup snapshot not found or already deleted' }
        });
      }

      return res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Backup snapshot removed from history'
      });
    } catch (err) {
      console.error('Error deleting backup snapshot:', err);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
        success: false,
        error: { message: err.message || 'Failed to delete backup snapshot' }
      });
    }
  };

  /**
   * POST /api/backup/preview
   * Upload / send backup data for preview and validation without modifying database.
   */
  previewImport = async (req, res) => {
    try {
      const userId = req.user.id;
      const { fileContent, csvContent, backupData, filename, formatHint } = req.body;

      let rawContent = fileContent;
      if (!rawContent && typeof csvContent === 'string') rawContent = csvContent;
      if (!rawContent && backupData) {
        rawContent = typeof backupData === 'string' ? backupData : JSON.stringify(backupData);
      }

      if (!rawContent) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json({
          success: false,
          error: { message: 'Missing file content in request body (fileContent, backupData, or csvContent required)' }
        });
      }

      const preview = await backupService.previewImport(userId, {
        fileContent: rawContent,
        filename,
        formatHint
      });

      return res.status(HTTP_STATUS.OK).json({
        success: true,
        data: preview
      });
    } catch (err) {
      console.error('Error previewing backup:', err);
      const status = err.statusCode || HTTP_STATUS.BAD_REQUEST;
      return res.status(status).json({
        success: false,
        error: { message: err.message || 'Failed to preview backup' }
      });
    }
  };

  /**
   * POST /api/backup/restore
   * Execute atomic restore operation (merge or replace).
   */
  restoreBackup = async (req, res) => {
    try {
      const userId = req.user.id;
      const { strategy = 'merge', payload, backupData, csvContent, idempotencyKey } = req.body;

      const rawPayload = payload !== undefined ? payload : (backupData !== undefined ? backupData : csvContent);

      if (!rawPayload) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json({
          success: false,
          error: { message: 'Missing payload for restore operation (payload, backupData, or csvContent required)' }
        });
      }

      const result = await backupService.restoreBackup(userId, {
        strategy,
        payload: rawPayload,
        idempotencyKey
      });

      return res.status(HTTP_STATUS.OK).json({
        success: true,
        data: result
      });
    } catch (err) {
      console.error('Error restoring backup:', err);
      const status = err.statusCode || HTTP_STATUS.BAD_REQUEST;
      return res.status(status).json({
        success: false,
        error: { message: err.message || 'Failed to execute restore' }
      });
    }
  };
}

module.exports = new BackupController();
