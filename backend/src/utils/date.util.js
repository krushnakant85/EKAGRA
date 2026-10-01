/**
 * Centralized Date & Timezone Utilities
 * 
 * Application Explicit Timezone: IST (UTC+05:30)
 * Database Stored Timezone: UTC (+00:00)
 */

const APP_TIMEZONE = '+05:30';
const DB_TIMEZONE = '+00:00';
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/**
 * Validate YYYY-MM-DD date format and calendar validity
 * @param {string} dateStr - Date string to validate
 * @returns {boolean} True if date is valid YYYY-MM-DD
 */
function isValidDateString(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateStr)) return false;
  const d = new Date(`${dateStr}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dateStr;
}

/**
 * Get current calendar date string (YYYY-MM-DD) in application timezone (IST / UTC+05:30)
 * @param {Date} [referenceDate] - Optional reference Date (defaults to current time)
 * @returns {string} Date string in YYYY-MM-DD format
 */
function getAppTodayDateString(referenceDate = new Date()) {
  const d = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const istTime = new Date(d.getTime() + IST_OFFSET_MS);
  return istTime.toISOString().slice(0, 10);
}

module.exports = {
  APP_TIMEZONE,
  DB_TIMEZONE,
  IST_OFFSET_MS,
  isValidDateString,
  getAppTodayDateString
};
