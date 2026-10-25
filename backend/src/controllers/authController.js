const authService = require('../services/authService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Handle user registration
 * POST /api/auth/register
 */
const register = async (req, res, next) => {
  try {
    const result = await authService.registerUser(req.body);
    return sendSuccess(
      res,
      result,
      'User registered successfully',
      HTTP_STATUS.CREATED
    );
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * Handle user login
 * POST /api/auth/login
 */
const login = async (req, res, next) => {
  try {
    const result = await authService.loginUser(req.body);
    return sendSuccess(
      res,
      result,
      'Login successful',
      HTTP_STATUS.OK
    );
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * Handle fetching authenticated user profile
 * GET /api/auth/me
 */
const getMe = async (req, res, next) => {
  try {
    const userProfile = await authService.getCurrentUser(req.user.id);
    return sendSuccess(
      res,
      userProfile,
      'User profile retrieved successfully',
      HTTP_STATUS.OK
    );
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

const verifyEmail = async (req, res, next) => {
  try {
    if (req.body?.otp && req.body?.email) {
      const result = await authService.verifyOtp(req.body);
      return sendSuccess(res, result, result.message, HTTP_STATUS.OK);
    }
    const token = req.body?.token || req.query?.token;
    const result = await authService.verifyEmail(token);
    return sendSuccess(res, result, result.message, HTTP_STATUS.OK);
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

const resendVerification = async (req, res, next) => {
  try {
    const { email } = req.body;
    const result = await authService.resendVerification(email);
    return sendSuccess(res, result, result.message, HTTP_STATUS.OK);
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * Handle OTP verification
 * POST /api/auth/verify-otp
 */
const verifyOtp = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    const result = await authService.verifyOtp({ email, otp });
    return sendSuccess(res, result, result.message, HTTP_STATUS.OK);
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * Handle OTP resend request
 * POST /api/auth/resend-otp
 */
const resendOtp = async (req, res, next) => {
  try {
    const { email } = req.body;
    const result = await authService.resendOtp(email);
    return sendSuccess(res, result, result.message, HTTP_STATUS.OK);
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * Handle password setup to complete registration
 * POST /api/auth/complete-registration
 */
const completeRegistration = async (req, res, next) => {
  try {
    const result = await authService.completeRegistration(req.body);
    return sendSuccess(res, result, result.message, HTTP_STATUS.CREATED);
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

/**
 * Get current SMTP configuration and delivery status
 * GET /api/auth/smtp-status
 */
const getSmtpStatus = async (req, res, next) => {
  try {
    const emailService = require('../services/emailService');
    const status = emailService.getSmtpStatus();
    if (req.query?.verify === 'true') {
      const conn = await emailService.verifyConnection();
      status.connected = conn.connected;
      if (!conn.connected) {
        status.connectionErrorType = conn.errorType;
        status.connectionError = conn.error;
      }
    }
    return sendSuccess(res, status, 'SMTP configuration status', HTTP_STATUS.OK);
  } catch (error) {
    next(error);
  }
};

/**
 * Handle demo account authentication & scoped seed reset
 * POST /api/auth/demo
 */
const demoLogin = async (req, res, next) => {
  try {
    const demoSeedService = require('../services/demoSeedService');
    const result = await demoSeedService.authenticateDemoUser();
    return sendSuccess(
      res,
      result,
      'Demo session initialized successfully',
      HTTP_STATUS.OK
    );
  } catch (error) {
    if (error.statusCode) {
      return sendError(res, error.message, error.statusCode);
    }
    next(error);
  }
};

module.exports = {
  register,
  login,
  demoLogin,
  getMe,
  verifyEmail,
  resendVerification,
  verifyOtp,
  resendOtp,
  completeRegistration,
  getSmtpStatus
};
