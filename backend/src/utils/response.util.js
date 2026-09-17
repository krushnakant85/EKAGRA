const { HTTP_STATUS } = require('../config/constants');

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
  const response = {
    success: false,
    message
  };

  if (error !== null) {
    response.error = error;
  }

  return res.status(statusCode).json(response);
};

module.exports = {
  sendSuccess,
  sendError
};
