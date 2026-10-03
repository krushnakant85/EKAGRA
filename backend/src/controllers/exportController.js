const exportService = require('../services/exportService');

class ExportController {
  _getIstDateString() {
    const date = new Date();
    // Offset by +5:30 (19800000 ms)
    const istTime = date.getTime() + 19800000;
    const istDate = new Date(istTime);
    return istDate.toISOString().split('T')[0];
  }

  exportJson = async (req, res) => {
    try {
      const userId = req.user.id;
      const data = await exportService.getFullJsonExport(userId);
      
      const filenameDate = this._getIstDateString();
      const filename = `student-life-os-backup-${filenameDate}.json`;

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      
      res.status(200).send(JSON.stringify(data, null, 2));
    } catch (error) {
      console.error('Error generating JSON export:', error);
      res.status(500).json({ success: false, message: 'Failed to generate JSON export', error: error.message });
    }
  }

  exportCsv = async (req, res) => {
    try {
      const userId = req.user.id;
      const datasetName = req.params.dataset;
      
      const csvData = await exportService.getCsvExport(userId, datasetName);
      
      if (csvData === null) {
        return res.status(400).json({ success: false, message: 'Invalid dataset requested for export' });
      }

      const filenameDate = this._getIstDateString();
      const filename = `student-life-os-${datasetName}-${filenameDate}.csv`;

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      
      res.status(200).send('\uFEFF' + csvData);
    } catch (error) {
      console.error(`Error generating CSV export for ${req.params.dataset}:`, error);
      res.status(500).json({ success: false, message: 'Failed to generate CSV export' });
    }
  }
}

module.exports = new ExportController();
