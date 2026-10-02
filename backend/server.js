const app = require('./app');
const { port, nodeEnv } = require('./src/config/environment');

const server = app.listen(port, () => {
  console.log(`=================================================`);
  console.log(` Student Life OS API Server`);
  console.log(` Environment: ${nodeEnv}`);
  console.log(` Listening on: http://localhost:${port}`);
  console.log(` Health Check: http://localhost:${port}/api/test`);
  console.log(` DB Status:    http://localhost:${port}/api/test/database`);
  console.log(`=================================================`);
});

const reminderService = require('./src/services/reminderService');

// Lightweight periodic in-app reminder processor (every 30s)
const reminderInterval = setInterval(async () => {
  try {
    await reminderService.processDueReminders();
  } catch (err) {
    console.error('[REMINDER PROCESSOR ERROR]', err.message);
  }
}, 30000);
if (reminderInterval && typeof reminderInterval.unref === 'function') {
  reminderInterval.unref();
}

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  clearInterval(reminderInterval);
  server.close(() => {
    console.log('HTTP server closed');
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  clearInterval(reminderInterval);
  server.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
});
