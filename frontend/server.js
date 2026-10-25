/**
 * EKAGRA — Frontend Development Server
 *
 * Serves static assets and provides clean URL routing for the Vanilla JS frontend.
 * Runs on port 3000, completely independent of the backend API (port 5001).
 */

const path = require('path');
const fs = require('fs');

// Resolve Express from local or parent backend node_modules
const express = (() => {
  try {
    return require('express');
  } catch (err) {
    return require(path.resolve(__dirname, '../backend/node_modules/express'));
  }
})();

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const FRONTEND_DIR = path.resolve(__dirname);

// Disable technology footprint
app.disable('x-powered-by');

// Clean route definitions mapping path to corresponding HTML file
const cleanRoutes = {
  '/': 'landing.html',
  '/landing': 'landing.html',
  '/dashboard': 'index.html',
  '/index': 'index.html',
  '/login': 'login.html',
  '/register': 'register.html',
  '/profile': 'profile.html',
  '/learning': 'learning.html',
  '/coding': 'coding.html',
  '/tasks-habits': 'tasks-habits.html',
  '/goals': 'goals.html',
  '/fitness': 'fitness.html',
  '/fitness-analytics': 'fitness-analytics.html',
  '/nutrition': 'nutrition.html',
  '/weight-calories': 'weight-calories.html',
  '/analytics': 'analytics.html',
  '/timeline': 'timeline.html',
  '/export': 'export.html',
  '/calendar': 'calendar.html',
  '/settings': 'settings.html',
  '/insights': 'insights.html',
  '/planner': 'planner.html',
  '/achievements': 'achievements.html',
  '/history': 'history.html',
  '/data-quality': 'data-quality.html',
  '/backup': 'backup.html',
  '/backup-restore': 'backup.html',
  '/search': 'search.html',
  '/reports': 'reports.html',
  '/progress-reports': 'reports.html',
  '/coach': 'coach.html',
  '/verify-otp': 'verify-otp.html',
  '/verify-email': 'verify-otp.html',
  '/set-password': 'set-password.html'
};

// Register explicit clean route handlers
for (const [routePath, htmlFile] of Object.entries(cleanRoutes)) {
  const filePath = path.join(FRONTEND_DIR, htmlFile);
  app.get(routePath, (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=UTF-8');
    res.sendFile(filePath);
  });
}

// Serve static assets (/css, /js, etc.) and direct .html files safely from frontend directory
app.use(express.static(FRONTEND_DIR, {
  extensions: ['html'],
  index: false,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Content-Type', 'text/html; charset=UTF-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else if (filePath.endsWith('.js')) {
      res.setHeader('Content-Type', 'application/javascript; charset=UTF-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else if (filePath.endsWith('.css')) {
      res.setHeader('Content-Type', 'text/css; charset=UTF-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else if (filePath.match(/\.(png|jpg|jpeg|gif|svg|ico)$/i)) {
      // Images / icons: short cache
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }
  },
  dotfiles: 'ignore'
}));

// Fallback 404 handler for unknown routes
app.use((req, res) => {
  res.status(404).set('Content-Type', 'text/html; charset=UTF-8').send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>404 Not Found - EKAGRA</title>
      <link rel="icon" type="image/svg+xml" href="/assets/brand/favicon.svg">
      <link rel="icon" type="image/png" sizes="32x32" href="/assets/brand/favicon-32x32.png">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0f172a; color: #f8fafc; text-align: center; }
        .card { padding: 2.5rem; background: #1e293b; border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); max-width: 400px; }
        h1 { margin-top: 0; font-size: 2rem; color: #38bdf8; }
        p { color: #94a3b8; font-size: 1rem; line-height: 1.5; }
        a { display: inline-block; margin-top: 1.5rem; padding: 0.6rem 1.2rem; background: #2563eb; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 500; }
        a:hover { background: #1d4ed8; }
      </style>
    </head>
    <body>
      <div class="card">
        <h1>404</h1>
        <p>The page <code>${req.path}</code> could not be found on EKAGRA.</p>
        <a href="/">Return to Dashboard</a>
      </div>
    </body>
    </html>
  `);
});

// Start listening if executed directly
if (require.main === module) {
  app.listen(PORT, () => {
    console.log('====================================================');
    console.log(` EKAGRA Frontend Server`);
    console.log(` Running at: http://localhost:${PORT}`);
    console.log(` Target API: http://localhost:5001/api`);
    console.log('====================================================');
  });
}

module.exports = app;
