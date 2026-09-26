const { HTTP_STATUS } = require('../config/constants');

/**
 * Check if a value is a valid positive integer ID
 * @param {any} value
 * @returns {boolean}
 */
const isValidIntegerId = (value) => {
  if (value === null || value === undefined) return false;
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) return false;
  const num = Number(str);
  return Number.isSafeInteger(num) && num > 0;
};

/**
 * Check if a value is a valid positive number (> 0)
 * @param {any} value
 * @returns {boolean}
 */
const isValidPositiveNumber = (value) => {
  if (value === null || value === undefined) return false;
  const num = Number(value);
  return !isNaN(num) && isFinite(num) && num > 0;
};

/**
 * Check if a value is a valid non-negative number (>= 0)
 * @param {any} value
 * @returns {boolean}
 */
const isValidNonNegativeNumber = (value) => {
  if (value === null || value === undefined) return false;
  const num = Number(value);
  return !isNaN(num) && isFinite(num) && num >= 0;
};

/**
 * Check if a string is non-empty and not only whitespace
 * @param {any} value
 * @returns {boolean}
 */
const isNonEmptyString = (value) => {
  return typeof value === 'string' && value.trim().length > 0;
};

/**
 * Check if a value is a valid YYYY-MM-DD date string
 * @param {any} value
 * @returns {boolean}
 */
const isValidDate = (value) => {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const d = new Date(`${trimmed}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === trimmed;
};

/**
 * Check if a value is in an allowed enum list
 * @param {any} value
 * @param {Array<string>} allowedValues
 * @returns {boolean}
 */
const isValidEnum = (value, allowedValues) => {
  if (!Array.isArray(allowedValues)) return false;
  return allowedValues.includes(value);
};

/**
 * Parse and validate pagination parameters with safe bounding
 * @param {any} pageInput
 * @param {any} limitInput
 * @param {number} defaultLimit
 * @param {number} maxLimit
 * @returns {{ page: number, limit: number, offset: number }}
 */
const parsePagination = (pageInput, limitInput, defaultLimit = 20, maxLimit = 100) => {
  let page = 1;
  if (pageInput !== undefined && pageInput !== null && String(pageInput).trim() !== '') {
    const parsedPage = Number(pageInput);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      const error = new Error('Page must be a positive integer greater than or equal to 1');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    page = parsedPage;
  }

  let limit = defaultLimit;
  if (limitInput !== undefined && limitInput !== null && String(limitInput).trim() !== '') {
    const parsedLimit = Number(limitInput);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
      const error = new Error('Limit must be a positive integer');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    if (parsedLimit > maxLimit) {
      const error = new Error(`Limit cannot exceed ${maxLimit}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    limit = parsedLimit;
  }

  const offset = (page - 1) * limit;
  return { page, limit, offset };
};

/**
 * Validate an ID route parameter, throwing 400 on invalid input
 * @param {any} id
 * @param {string} resourceName
 * @returns {number}
 */
const validateId = (id, resourceName = 'ID') => {
  if (!isValidIntegerId(id)) {
    const error = new Error(`Invalid ${resourceName}. Must be a positive integer`);
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }
  return Number(id);
};

module.exports = {
  isValidIntegerId,
  isValidPositiveNumber,
  isValidNonNegativeNumber,
  isNonEmptyString,
  isValidDate,
  isValidEnum,
  parsePagination,
  validateId
};
