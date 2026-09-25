// Re-export weightCaloriesController to satisfy both naming conventions:
// backend/src/controllers/weightController.js and backend/src/controllers/weightCaloriesController.js
const weightCaloriesController = require('./weightCaloriesController');

module.exports = weightCaloriesController;
