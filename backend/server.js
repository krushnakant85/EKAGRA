const app = require('./app');
const { port, nodeEnv } = require('./src/config/environment');

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`=================================================`);
  console.log(` EKAGRA API Server`);
  console.log(` Environment: ${nodeEnv}`);
  console.log(` Listening on: http://localhost:${port}`);
  console.log(` Health Check: http://localhost:${port}/api/test`);
  console.log(` DB Status:    http://localhost:${port}/api/test/database`);
  console.log(`=================================================`);
});

const reminderService = require('./src/services/reminderService');

let isReminderProcessing = false;
// Lightweight periodic in-app reminder processor (every 30s)
const reminderInterval = setInterval(async () => {
  if (isReminderProcessing) return;
  isReminderProcessing = true;
  try {
    await reminderService.processDueReminders();
  } catch (err) {
    console.error('[REMINDER PROCESSOR ERROR]', err.message);
  } finally {
    isReminderProcessing = false;
  }
}, 30000);
if (reminderInterval && typeof reminderInterval.unref === 'function') {
  reminderInterval.unref();
}

const demoSeedService = require('./src/services/demoSeedService');

// Nightly demo seed reset (every 24 hours)
const NIGHTLY_RESET_INTERVAL_MS = 24 * 60 * 60 * 1000;
const demoResetInterval = setInterval(async () => {
  try {
    const demoUser = await demoSeedService.ensureDemoUserRecord();
    await demoSeedService.resetDemoUserData(demoUser.id);
    await demoSeedService.seedDemoUserData(demoUser.id);
    console.log('[DEMO RESET] Nightly demo user seed restored successfully.');
  } catch (err) {
    console.error('[DEMO RESET ERROR] Failed nightly demo reset:', err.message);
  }
}, NIGHTLY_RESET_INTERVAL_MS);
if (demoResetInterval && typeof demoResetInterval.unref === 'function') {
  demoResetInterval.unref();
}

const pool = require('./src/config/database');

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  clearInterval(reminderInterval);
  clearInterval(demoResetInterval);
  server.close(async () => {
    console.log('HTTP server closed');
    try {
      await pool.end();
      console.log('MySQL connection pool closed');
    } catch (err) {
      console.error('Error closing MySQL pool', err);
    }
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  clearInterval(reminderInterval);
  clearInterval(demoResetInterval);
  server.close(async () => {
    console.log('HTTP server closed');
    try {
      await pool.end();
      console.log('MySQL connection pool closed');
    } catch (err) {
      console.error('Error closing MySQL pool', err);
    }
    process.exit(0);
  });
});
