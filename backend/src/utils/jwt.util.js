const jwt = require('jsonwebtoken');
const { jwt: jwtConfig } = require('../config/environment');

/**
 * Generate a signed JWT token
 * @param {object} payload - Token payload (e.g. { userId })
 * @returns {string} - Signed JWT string
 */
const generateToken = (payload) => {
  return jwt.sign(payload, jwtConfig.secret, {
    expiresIn: jwtConfig.expiresIn
  });
};

/**
 * Verify a JWT token
 * @param {string} token - Signed JWT string
 * @returns {object} - Decoded payload
 */
const verifyToken = (token) => {
  return jwt.verify(token, jwtConfig.secret);
};

module.exports = {
  generateToken,
  verifyToken
};
