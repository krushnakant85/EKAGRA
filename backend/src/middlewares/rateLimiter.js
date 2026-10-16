const { sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

const rateLimitCache = new Map();

/**
 * Lightweight in-memory rate limiter middleware
 * @param {number} windowMs Time window in milliseconds
 * @param {number} maxRequests Maximum requests per window
 * @returns {Function} Express middleware
 */
const rateLimiter = (windowMs = 15 * 60 * 1000, maxRequests = 100) => {
  return (req, res, next) => {
    // Bypass rate limiting during test executions
    if (process.env.NODE_ENV === 'test' || req.headers['x-test-bypass-rate-limit'] === 'true') {
      return next();
    }

    // Get IP or fallback
    const key = req.ip || req.connection.remoteAddress || 'unknown';
    const now = Date.now();

    if (!rateLimitCache.has(key)) {
      rateLimitCache.set(key, { count: 1, resetTime: now + windowMs });
      return next();
    }

    const record = rateLimitCache.get(key);

    // If window expired, reset
    if (now > record.resetTime) {
      record.count = 1;
      record.resetTime = now + windowMs;
      return next();
    }

    // Increment count
    record.count += 1;

    if (record.count > maxRequests) {
      return sendError(
        res,
        'Too many requests, please try again later.',
        HTTP_STATUS.TOO_MANY_REQUESTS || 429
      );
    }

    next();
  };
};

// Periodic cleanup of rate limit cache to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitCache.entries()) {
    if (now > record.resetTime) {
      rateLimitCache.delete(key);
    }
  }
}, 60 * 60 * 1000).unref(); // Clean every hour

// Test-only reset hook to reset the in-memory cache between test suites
rateLimiter.resetRateLimits = () => {
  rateLimitCache.clear();
};

module.exports = rateLimiter;
