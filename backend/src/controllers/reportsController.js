/**
 * Student Life OS - Progress Reports Controller
 * Module 25: Progress Reports & Period Comparisons
 */

const reportsService = require('../services/reportsService');
const { HTTP_STATUS } = require('../config/constants');

class ReportsController {
  /**
   * GET /api/reports/progress
   * Fetch comprehensive progress report with period-over-period comparisons
   */
  async getProgressReport(req, res) {
    try {
      const userId = req.user.id;
      const data = await reportsService.getProgressReport(userId, req.query);
      return res.status(HTTP_STATUS.OK).json({
        success: true,
        data
      });
    } catch (err) {
      const statusCode = err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return res.status(statusCode).json({
        success: false,
        message: err.message || 'Failed to generate progress report'
      });
    }
  }

  /**
   * GET /api/reports/export/csv
   * Export progress report with formulas neutralized
   */
  async exportCsv(req, res) {
    try {
      const userId = req.user.id;
      const { filename, csv } = await reportsService.exportCsvReport(userId, req.query);

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.status(HTTP_STATUS.OK).send(csv);
    } catch (err) {
      const statusCode = err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return res.status(statusCode).json({
        success: false,
        message: err.message || 'Failed to export report CSV'
      });
    }
  }
}

module.exports = new ReportsController();
