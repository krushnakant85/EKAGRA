const express = require('express');
const cors = require('cors');
const apiRoutes = require('./src/routes');
const { HTTP_STATUS } = require('./src/config/constants');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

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

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  const status = err.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
  return res.status(status).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

module.exports = app;
