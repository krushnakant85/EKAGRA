// Re-export weightCaloriesService to satisfy both naming conventions:
// backend/src/services/weightCalorieService.js and backend/src/services/weightCaloriesService.js
const weightCaloriesService = require('./weightCaloriesService');

module.exports = weightCaloriesService;
