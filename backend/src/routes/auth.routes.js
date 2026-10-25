const express = require('express');
const authController = require('../controllers/authController');
const authMiddleware = require('../middlewares/authMiddleware');
const rateLimiter = require('../middlewares/rateLimiter');

const router = express.Router();

const authLimiter = rateLimiter(15 * 60 * 1000, 20); // 20 requests per 15 minutes
const otpSendLimiter = rateLimiter(60 * 1000, 5); // 5 OTP dispatch requests per minute per IP
const demoLimiter = rateLimiter(15 * 60 * 1000, 30); // 30 demo logins per 15 minutes

/**
 * @route   POST /api/auth/register
 * @desc    Register a new student account
 * @access  Public
 */
router.post('/register', authLimiter, otpSendLimiter, authController.register);

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate user and return JWT
 * @access  Public
 */
router.post('/login', authLimiter, authController.login);

/**
 * @route   POST /api/auth/demo
 * @desc    Authenticate as demo user with 3-week realistic seed data
 * @access  Public
 */
router.post('/demo', demoLimiter, authController.demoLogin);


/**
 * @route   GET /api/auth/me
 * @desc    Get current authenticated user profile
 * @access  Private (Bearer token required)
 */
router.get('/me', authMiddleware, authController.getMe);

/**
 * @route   POST /api/auth/verify-email
 * @desc    Verify user email via token or OTP
 * @access  Public
 */
router.post('/verify-email', authLimiter, authController.verifyEmail);
router.get('/verify-email', authController.verifyEmail);

/**
 * @route   POST /api/auth/verify-otp
 * @desc    Verify 6-digit email OTP
 * @access  Public
 */
router.post('/verify-otp', authLimiter, authController.verifyOtp);

/**
 * @route   POST /api/auth/resend-verification
 * @desc    Resend verification email
 * @access  Public
 */
router.post('/resend-verification', authLimiter, authController.resendVerification);

/**
 * @route   POST /api/auth/resend-otp
 * @desc    Resend 6-digit email OTP
 * @access  Public
 */
router.post('/resend-otp', authLimiter, otpSendLimiter, authController.resendOtp);

/**
 * @route   POST /api/auth/complete-registration
 * @desc    Complete registration by setting password with verified setup token
 * @access  Public
 */
router.post('/complete-registration', authLimiter, authController.completeRegistration);

/**
 * @route   GET /api/auth/smtp-status
 * @desc    Check email provider / SMTP status
 * @access  Public
 */
router.get('/smtp-status', authController.getSmtpStatus);

module.exports = router;
