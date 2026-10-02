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

/**
 * Convert UTC Date or ISO string to application timezone (IST / UTC+05:30) representation
 * Fully timezone-independent using UTC component arithmetic on shifted epoch
 * @param {Date|string|number} date
 * @returns {{ dateStr: string, timeStr: string, isoString: string, formatted: string }}
 */
function utcToIst(date) {
  if (!date) return null;
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return null;
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  const ss = String(shifted.getUTCSeconds()).padStart(2, '0');

  const dateStr = `${y}-${m}-${day}`;
  const timeStr = `${hh}:${mm}:${ss}`;
  const isoString = `${dateStr}T${timeStr}+05:30`;
  const formatted = `${dateStr} ${hh}:${mm}`;

  return {
    dateStr,
    timeStr,
    isoString,
    formatted,
    year: y,
    month: m,
    day,
    hours: hh,
    minutes: mm,
    seconds: ss
  };
}

/**
 * Convert an IST calendar date and time to a UTC Date object
 * @param {string} dateStr - YYYY-MM-DD
 * @param {string} [timeStr='00:00:00'] - HH:MM or HH:MM:SS
 * @returns {Date} Date object in UTC
 */
function istToUtc(dateStr, timeStr = '00:00:00') {
  if (!isValidDateString(dateStr)) {
    throw new Error('Invalid date string for istToUtc conversion: ' + dateStr);
  }
  const t = timeStr.trim();
  const fullTime = t.length === 5 ? `${t}:00` : t;
  const d = new Date(`${dateStr}T${fullTime}+05:30`);
  if (isNaN(d.getTime())) {
    throw new Error('Invalid time string for istToUtc conversion: ' + timeStr);
  }
  return d;
}

module.exports = {
  APP_TIMEZONE,
  DB_TIMEZONE,
  IST_OFFSET_MS,
  isValidDateString,
  getAppTodayDateString,
  utcToIst,
  istToUtc
};
