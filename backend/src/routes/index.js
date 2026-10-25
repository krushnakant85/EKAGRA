const express = require('express');
const pool = require('../config/database');
const { HTTP_STATUS } = require('../config/constants');
const { db, nodeEnv, javaEngine } = require('../config/environment');
const rateLimiter = require('../middlewares/rateLimiter');
const authRoutes = require('./auth.routes');
const dashboardRoutes = require('./dashboard.routes');
const profileRoutes = require('./profile.routes');
const calorieRoutes = require('./calorie.routes');
const learningRoutes = require('./learning.routes');
const codingRoutes = require('./coding.routes');
const taskRoutes = require('./task.routes');
const habitRoutes = require('./habit.routes');
const goalRoutes = require('./goal.routes');
const fitnessRoutes = require('./fitness.routes');
const nutritionRoutes = require('./nutrition.routes');
const weightRoutes = require('./weight.routes');
const weightCaloriesRoutes = require('./weightCalories.routes');
const analyticsRoutes = require('./analytics.routes');
const timelineRoutes = require('./timeline.routes');
const notificationRoutes = require('./notification.routes');
const reminderRoutes = require('./reminder.routes');
const searchRoutes = require('./search.routes');
const exportRoutes = require('./export.routes');
const calendarRoutes = require('./calendar.routes');
const settingsRoutes = require('./settings.routes');
const insightsRoutes = require('./insights.routes');
const plannerRoutes = require('./planner.routes');
const achievementRoutes = require('./achievement.routes');
const historyRoutes = require('./history.routes');
const dataQualityRoutes = require('./dataQuality.routes');
const backupRoutes = require('./backup.routes');
const reportsRoutes = require('./reports.routes');
const coachRoutes = require('./coach.routes');
const coachRateLimiter = require('../middlewares/coachRateLimiter');

const router = express.Router();

// Mount API endpoints
router.use('/auth', authRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/profile', profileRoutes);
router.use('/calories', calorieRoutes);
router.use('/learning', learningRoutes);
router.use('/coding', codingRoutes);
router.use('/tasks', taskRoutes);
router.use('/habits', habitRoutes);
router.use('/goals', goalRoutes);
router.use('/fitness', fitnessRoutes);
router.use('/nutrition', nutritionRoutes);
router.use('/weight', weightRoutes);
router.use('/weight-calories', weightCaloriesRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/timeline', timelineRoutes);
router.use('/notifications', notificationRoutes);
router.use('/reminders', reminderRoutes);
router.use('/search', searchRoutes);
router.use('/export', exportRoutes);
router.use('/calendar', calendarRoutes);
router.use('/settings', settingsRoutes);
router.use('/insights', insightsRoutes);
router.use('/planner', plannerRoutes);
router.use('/achievements', achievementRoutes);
router.use('/activity-history', historyRoutes);
router.use('/data-quality', dataQualityRoutes);
router.use('/backup', backupRoutes);
router.use('/reports', reportsRoutes);
router.use('/coach', coachRoutes);




/**
 * @route   GET /api/test
 * @desc    Test whether the EKAGRA API is running
 * @access  Public
 */
/**
 * @route   GET /api/health
 * @desc    API Health check endpoint
 * @access  Public
 */
router.get('/health', (req, res) => {
  return res.status(HTTP_STATUS.OK).json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});

/**
 * @route   GET /api/health/deep
 * @desc    Deep health check verifying DB connection and Java calculation daemon ping
 * @access  Public
 */
router.get('/health/deep', async (req, res) => {
  let dbStatus = 'healthy';
  let engineStatus = 'healthy';

  // 1. Check DB connection
  try {
    const [rows] = await pool.query('SELECT 1 AS connected;');
    if (!rows || rows.length === 0 || rows[0].connected !== 1) {
      dbStatus = 'unhealthy';
    }
  } catch (dbErr) {
    dbStatus = 'unhealthy';
  }

  // 2. Ping Java Engine with short timeout (2s abort signal)
  let timeoutId = null;
  try {
    const controller = new AbortController();
    timeoutId = setTimeout(() => controller.abort(), 2000);

    const engineRes = await fetch(`${javaEngine.url}/health`, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        ...(javaEngine.secret ? { 'X-Engine-Secret': javaEngine.secret } : {})
      }
    });
    clearTimeout(timeoutId);

    if (!engineRes.ok) {
      engineStatus = 'unhealthy';
    } else {
      const body = await engineRes.json().catch(() => null);
      if (!body || body.status !== 'healthy') {
        engineStatus = 'unhealthy';
      }
    }
  } catch (engineErr) {
    if (timeoutId) clearTimeout(timeoutId);
    engineStatus = 'unhealthy';
  }

  const isAllHealthy = dbStatus === 'healthy' && engineStatus === 'healthy';
  const isDegraded = dbStatus === 'healthy' && engineStatus !== 'healthy';
  const overallStatus = isAllHealthy ? 'healthy' : (isDegraded ? 'degraded' : 'unhealthy');

  const httpStatus = dbStatus === 'healthy' ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE;

  // Requirement: returns only {status, db, engine, timestamp} and nothing else
  return res.status(httpStatus).json({
    status: overallStatus,
    db: dbStatus,
    engine: engineStatus,
    timestamp: new Date().toISOString()
  });
});


router.get('/test', (req, res) => {
  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'EKAGRA API is running'
  });
});

/**
 * @route   POST /api/test/reset-rate-limit
 * @desc    Test-only endpoint to reset in-memory rate limiter cache between automated test suites
 * @access  Non-production only
 */
router.post('/test/reset-rate-limit', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(HTTP_STATUS.NOT_FOUND).json({ success: false, message: 'Not found' });
  }
  rateLimiter.resetRateLimits();
  if (coachRateLimiter && typeof coachRateLimiter.resetRateLimits === 'function') {
    coachRateLimiter.resetRateLimits();
  }
  const authService = require('../services/authService');
  if (typeof authService.resetAuthRateLimits === 'function') {
    authService.resetAuthRateLimits();
  }
  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Rate limits reset successfully'
  });
});

/**
 * @route   GET /api/test/last-email
 * @desc    Test-only endpoint to inspect most recently sent mock email
 * @access  Non-production only
 */
router.get('/test/last-email', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(HTTP_STATUS.NOT_FOUND).json({ success: false, message: 'Not found' });
  }
  const emailService = require('../services/emailService');
  return res.status(HTTP_STATUS.OK).json({
    success: true,
    email: emailService.getLastSentEmail()
  });
});

/**
 * @route   POST /api/test/mock-email-failure
 * @desc    Test-only endpoint to configure mock email delivery failure
 * @access  Non-production only
 */
router.post('/test/mock-email-failure', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(HTTP_STATUS.NOT_FOUND).json({ success: false, message: 'Not found' });
  }
  const emailService = require('../services/emailService');
  emailService.setMockDeliveryFailure(Boolean(req.body?.shouldFail));
  return res.status(HTTP_STATUS.OK).json({
    success: true,
    shouldFail: Boolean(req.body?.shouldFail)
  });
});

/**
 * @route   POST /api/test/clear-mock-emails
 * @desc    Test-only endpoint to clear mock sent email history
 * @access  Non-production only
 */
router.post('/test/clear-mock-emails', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(HTTP_STATUS.NOT_FOUND).json({ success: false, message: 'Not found' });
  }
  const emailService = require('../services/emailService');
  emailService.clearMockEmails();
  return res.status(HTTP_STATUS.OK).json({
    success: true
  });
});

/**
 * @route   POST /api/test/mock-email-mode
 * @desc    Test-only endpoint to toggle mock email mode
 * @access  Non-production only
 */
router.post('/test/mock-email-mode', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(HTTP_STATUS.NOT_FOUND).json({ success: false, message: 'Not found' });
  }
  const emailService = require('../services/emailService');
  emailService.setMockMode(req.body?.enableMock !== false);
  return res.status(HTTP_STATUS.OK).json({
    success: true,
    mockMode: emailService.isMockEnabled()
  });
});

/**
 * @route   GET /api/test/smtp-call-count
 * @desc    Test-only endpoint to inspect how many real SMTP sends occurred
 * @access  Non-production only
 */
router.get('/test/smtp-call-count', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(HTTP_STATUS.NOT_FOUND).json({ success: false, message: 'Not found' });
  }
  const emailService = require('../services/emailService');
  return res.status(HTTP_STATUS.OK).json({
    success: true,
    count: emailService.getRealSmtpCallCount()
  });
});

/**
 * @route   POST /api/test/reset-smtp-call-count
 * @desc    Test-only endpoint to reset the real SMTP send counter
 * @access  Non-production only
 */
router.post('/test/reset-smtp-call-count', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(HTTP_STATUS.NOT_FOUND).json({ success: false, message: 'Not found' });
  }
  const emailService = require('../services/emailService');
  emailService.resetRealSmtpCallCount();
  return res.status(HTTP_STATUS.OK).json({
    success: true,
    count: 0
  });
});


/**
 * @route   GET /api/test/database
 * @desc    Test whether the MySQL database connection works
 * @access  Public
 */
router.get('/test/database', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT 1 AS connected;');
    const isConnected = rows && rows.length > 0 && rows[0].connected === 1;

    if (isConnected) {
      const isProduction = (process.env.NODE_ENV || nodeEnv) === 'production';
      const responseData = {
        connected: 1
      };
      if (!isProduction) {
        responseData.database = db.database;
        responseData.host = db.host;
        responseData.port = db.port;
      }

      return res.status(HTTP_STATUS.OK).json({
        success: true,
        message: 'Database connection successful',
        data: responseData
      });
    }

    return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Unexpected response from database query'
    });
  } catch (error) {
    console.error('Database connection test failed:', error.message);
    return res.status(HTTP_STATUS.SERVICE_UNAVAILABLE).json({
      success: false,
      message: 'Database connection failed'
    });
  }
});

module.exports = router;
