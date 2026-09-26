const { HTTP_STATUS } = require('../config/constants');
const { nodeEnv } = require('../config/environment');

/**
 * Send a standardized success JSON response
 * @param {object} res - Express response object
 * @param {any} data - Response payload data
 * @param {string} message - Human-readable success message
 * @param {number} statusCode - HTTP status code
 */
const sendSuccess = (res, data = null, message = 'Success', statusCode = HTTP_STATUS.OK) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data
  });
};

/**
 * Send a standardized error JSON response
 * @param {object} res - Express response object
 * @param {string} message - Error description
 * @param {number} statusCode - HTTP status code
 * @param {any} error - Optional detailed error or validation errors
 */
const sendError = (res, message = 'An error occurred', statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR, error = null) => {
  const isProduction = (process.env.NODE_ENV || nodeEnv) === 'production';

  let safeMessage = message;
  if (isProduction && statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    safeMessage = 'Internal Server Error';
  }

  const response = {
    success: false,
    message: safeMessage
  };

  // Only expose error details in non-production or for safe client-side validation errors
  if (error !== null) {
    if (!isProduction) {
      response.error = error;
    } else if (statusCode < HTTP_STATUS.INTERNAL_SERVER_ERROR && typeof error === 'object' && !error.stack && !error.sql) {
      response.error = error;
    }
  }

  return res.status(statusCode).json(response);
};

module.exports = {
  sendSuccess,
  sendError
};
