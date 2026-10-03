const exportRepository = require('../repositories/exportRepository');

class ExportService {
  async getFullJsonExport(userId) {
    const rawData = await exportRepository.getFullExport(userId);
    
    // Construct canonical JSON export format
    const exportData = {
      exportVersion: "1.0",
      application: "Student Life OS",
      exportedAt: new Date().toISOString(), // UTC timestamp
      timezone: "Asia/Kolkata",
      ...rawData // Include user, learning, coding, tasks, habits, goals, etc.
    };

    return exportData;
  }

  async getCsvExport(userId, datasetName) {
    const data = await exportRepository.getDataset(userId, datasetName);
    if (!data) {
      return null; // Invalid dataset
    }

    if (data.length === 0) {
      return ''; // Return empty string for empty datasets
    }

    // Convert array of objects to CSV
    // Extract headers from the first object
    const headers = Object.keys(data[0]);
    
    const csvRows = [];
    
    // Add header row
    csvRows.push(headers.map(this._escapeCsvValue).join(','));

    // Add data rows
    for (const row of data) {
      const values = headers.map(header => {
        const value = row[header];
        return this._escapeCsvValue(value);
      });
      csvRows.push(values.join(','));
    }

    return csvRows.join('\n');
  }

  _escapeCsvValue(value) {
    if (value === null || value === undefined) {
      return '';
    }
    
    let stringValue = '';
    
    if (value instanceof Date) {
      stringValue = value.toISOString();
    } else if (typeof value === 'object') {
      stringValue = JSON.stringify(value);
    } else {
      stringValue = String(value);
    }

    // Escape quotes and wrap in quotes if string contains comma, quote, or newline
    if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n') || stringValue.includes('\r')) {
      stringValue = '"' + stringValue.replace(/"/g, '""') + '"';
    }

    return stringValue;
  }
}

module.exports = new ExportService();
