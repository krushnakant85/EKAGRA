// Re-export weightCaloriesRepository to satisfy both naming conventions:
// backend/src/repositories/weightRepository.js and backend/src/repositories/weightCaloriesRepository.js
const weightCaloriesRepository = require('./weightCaloriesRepository');

module.exports = weightCaloriesRepository;
