const express = require('express');
const cors = require('cors');
const apiRoutes = require('./src/routes');
const { HTTP_STATUS } = require('./src/config/constants');
const { cors: corsConfig, nodeEnv } = require('./src/config/environment');

const app = express();

// Security: Disable Express fingerprinting
app.disable('x-powered-by');

// Security: Standard lightweight HTTP security headers (no external dependency)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

// Configurable, Restrictive CORS middleware
const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (server-to-server, curl, development tools)
    if (!origin) {
      return callback(null, true);
    }
    const normalizedOrigin = origin.replace(/\/+$/, '');
    if (corsConfig.allowedOrigins && corsConfig.allowedOrigins.includes(normalizedOrigin)) {
      return callback(null, true);
    }
    const corsError = new Error('CORS origin not allowed');
    corsError.status = HTTP_STATUS.FORBIDDEN;
    return callback(corsError);
  }
};

// Middlewares with conservative request body size limits
app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Mount API router
app.use('/api', apiRoutes);

// Root health check endpoint
app.get('/', (req, res) => {
  return res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Welcome to Student Life OS API. Access endpoints under /api'
  });
});

// 404 Not Found Handler
app.use((req, res, next) => {
  return res.status(HTTP_STATUS.NOT_FOUND).json({
    success: false,
    message: `Resource not found: ${req.method} ${req.originalUrl}`
  });
});

// Global Error Handler - Environment-aware sanitization
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
  const isProduction = (process.env.NODE_ENV || nodeEnv) === 'production';

  if (status >= 500) {
    console.error('Unhandled Server Error:', err);
  } else {
    console.warn(`Client Error (${status}):`, err.message);
  }

  // Handle entity too large (status 413)
  let message;
  if (status === 413 || err.type === 'entity.too.large') {
    message = 'Request payload too large';
  } else if (isProduction && status === HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    message = 'Internal Server Error';
  } else {
    message = err.message || 'Internal Server Error';
  }

  return res.status(status).json({
    success: false,
    message
  });
});

module.exports = app;
