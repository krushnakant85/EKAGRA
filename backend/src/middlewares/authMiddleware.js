const { verifyToken } = require('../utils/jwt.util');
const { sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Middleware to authenticate requests via JWT Bearer token
 */
const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      return sendError(
        res,
        'Authentication required. Please provide a valid Bearer token.',
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    const token = authHeader.slice(7).trim();

    if (!token) {
      return sendError(
        res,
        'Authentication token is missing',
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    const decoded = verifyToken(token);

    if (
      !decoded ||
      typeof decoded !== 'object' ||
      decoded.userId === undefined ||
      decoded.userId === null ||
      !Number.isInteger(Number(decoded.userId)) ||
      Number(decoded.userId) <= 0
    ) {
      return sendError(
        res,
        'Invalid authentication token payload',
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    const demoSeedService = require('../services/demoSeedService');
    const isDemo = Boolean(decoded.isDemo) || (await demoSeedService.isDemoUser(Number(decoded.userId)));

    // Attach authenticated user information to request
    req.user = {
      id: Number(decoded.userId),
      isDemo
    };

    // Requirement: Demo user cannot change email or delete data
    if (isDemo) {
      if (req.method === 'DELETE') {
        return sendError(
          res,
          'Demo user cannot delete data',
          HTTP_STATUS.FORBIDDEN
        );
      }

      if (req.body && typeof req.body === 'object' && 'email' in req.body) {
        const submittedEmail = String(req.body.email).trim().toLowerCase();
        if (submittedEmail !== demoSeedService.DEMO_EMAIL) {
          return sendError(
            res,
            'Demo user cannot change email',
            HTTP_STATUS.FORBIDDEN
          );
        }
      }
    }

    next();
  } catch (error) {
    let message = 'Invalid or expired authentication token';
    if (error.name === 'TokenExpiredError') {
      message = 'Authentication token has expired. Please log in again.';
    } else if (error.name === 'JsonWebTokenError') {
      message = 'Malformed authentication token';
    }

    return sendError(res, message, HTTP_STATUS.UNAUTHORIZED);
  }
};

module.exports = authMiddleware;
