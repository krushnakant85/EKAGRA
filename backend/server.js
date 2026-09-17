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

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
});
