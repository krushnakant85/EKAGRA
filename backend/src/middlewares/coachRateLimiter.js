/**
 * EKAGRA - AI Coach Per-User Rate Limiter
 * Module 26: DHRUV AI Coach
 *
 * Enforces per-user rate limiting for AI Coach interactions:
 * 20 requests per minute per user/IP.
 * Keys primarily on verified req.user.id from authMiddleware.
 */

const { sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');
const { aiCoach } = require('../config/environment');

const coachLimitCache = new Map();

// Default: 20 requests per 1 minute (60,000 ms)
const DEFAULT_WINDOW_MS = 60 * 1000;
const DEFAULT_MAX_REQUESTS = 20;

/**
 * AI Coach Rate Limiter Middleware
 * @param {number} [customWindowMs]
 * @param {number} [customMaxRequests]
 * @returns {Function} Express middleware
 */
const coachRateLimiter = (
  customWindowMs = (aiCoach && aiCoach.rateLimitWindowMs) || DEFAULT_WINDOW_MS,
  customMaxRequests = (aiCoach && aiCoach.rateLimitMaxRequests) || DEFAULT_MAX_REQUESTS
) => {
  return (req, res, next) => {
    // Primary key is verified authenticated user ID, fallback to IP
    const userId = req.user && req.user.id ? req.user.id : null;
    const ip = req.ip || req.connection?.remoteAddress || 'unknown';
    const key = userId ? `user_${userId}` : `ip_${ip}`;
    const now = Date.now();
    const windowMs = customWindowMs;
    const maxRequests = customMaxRequests;

    if (!coachLimitCache.has(key)) {
      coachLimitCache.set(key, { count: 1, resetTime: now + windowMs });
      return next();
    }

    const record = coachLimitCache.get(key);

    if (now > record.resetTime) {
      record.count = 1;
      record.resetTime = now + windowMs;
      return next();
    }

    record.count += 1;

    if (record.count > maxRequests) {
      res.setHeader('Retry-After', Math.ceil(Math.max(0, record.resetTime - now) / 1000));
      return sendError(
        res,
        'Too many coach requests. You are limited to 20 requests per minute. Please wait a moment before sending another message.',
        HTTP_STATUS.TOO_MANY_REQUESTS || 429,
        { retryAfterMs: Math.max(0, record.resetTime - now) }
      );
    }

    next();
  };
};

// Periodic cache cleanup
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, record] of coachLimitCache.entries()) {
    if (now > record.resetTime) {
      coachLimitCache.delete(key);
    }
  }
}, 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

// Test hook
coachRateLimiter.resetRateLimits = () => {
  coachLimitCache.clear();
};

coachRateLimiter.getLimitRecord = (key) => {
  return coachLimitCache.get(key);
};

module.exports = coachRateLimiter;
