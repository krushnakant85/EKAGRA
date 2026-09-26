/**
 * Frontend Server Routing Test Suite
 * Validates clean route resolution, direct .html fallback, static asset delivery, and 404 handling.
 */

const http = require('http');
const path = require('path');
const app = require('../../frontend/server');

function makeRequest(server, path) {
  return new Promise((resolve, reject) => {
    const port = server.address().port;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method: 'GET'
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body
          });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function runTests() {
  console.log('====================================================');
  console.log(' FRONTEND SERVER ROUTING TEST SUITE');
  console.log('====================================================\n');

  const server = app.listen(0);
  let passed = 0;
  let failed = 0;

  function assert(name, condition, details = '') {
    if (condition) {
      console.log(`[PASS] ${name}`);
      passed++;
    } else {
      console.error(`[FAIL] ${name} ${details}`);
      failed++;
    }
  }

  try {
    const cleanRoutes = [
      { path: '/', titleSnippet: 'Dashboard' },
      { path: '/login', titleSnippet: 'Login' },
      { path: '/register', titleSnippet: 'Register' },
      { path: '/profile', titleSnippet: 'Profile' },
      { path: '/learning', titleSnippet: 'Learning' },
      { path: '/coding', titleSnippet: 'Coding' },
      { path: '/tasks-habits', titleSnippet: 'Tasks' },
      { path: '/goals', titleSnippet: 'Goals' },
      { path: '/fitness', titleSnippet: 'Fitness' },
      { path: '/nutrition', titleSnippet: 'Nutrition' },
      { path: '/weight-calories', titleSnippet: 'Weight' },
      { path: '/analytics', titleSnippet: 'Analytics' },
      { path: '/timeline', titleSnippet: 'Timeline' },
      { path: '/ai-assistant', titleSnippet: 'AI' }
    ];

    // 1. Verify clean routes return 200 with HTML content
    for (const route of cleanRoutes) {
      const res = await makeRequest(server, route.path);
      assert(
        `Clean route ${route.path} returns 200 with HTML content`,
        res.statusCode === 200 &&
          res.headers['content-type'].includes('text/html') &&
          res.body.toLowerCase().includes(route.titleSnippet.toLowerCase()),
        `(Status: ${res.statusCode})`
      );
    }

    // 2. Verify direct .html access works
    const htmlRes = await makeRequest(server, '/profile.html');
    assert(
      'Direct .html route /profile.html returns 200',
      htmlRes.statusCode === 200 && htmlRes.headers['content-type'].includes('text/html'),
      `(Status: ${htmlRes.statusCode})`
    );

    const codingHtmlRes = await makeRequest(server, '/coding.html');
    assert(
      'Direct .html route /coding.html returns 200',
      codingHtmlRes.statusCode === 200 && codingHtmlRes.headers['content-type'].includes('text/html'),
      `(Status: ${codingHtmlRes.statusCode})`
    );

    // 3. Verify static assets return 200 with correct Content-Type
    const jsRes = await makeRequest(server, '/js/core/config.js');
    assert(
      'Static asset /js/core/config.js returns 200 with javascript MIME',
      jsRes.statusCode === 200 &&
        (jsRes.headers['content-type'].includes('javascript') || jsRes.headers['content-type'].includes('text/javascript')) &&
        jsRes.body.includes('API_BASE_URL'),
      `(Status: ${jsRes.statusCode})`
    );

    const cssRes = await makeRequest(server, '/css/main.css');
    assert(
      'Static asset /css/main.css returns 200 with css MIME',
      cssRes.statusCode === 200 && cssRes.headers['content-type'].includes('text/css'),
      `(Status: ${cssRes.statusCode})`
    );

    const pageCssRes = await makeRequest(server, '/css/pages/profile.css');
    assert(
      'Static asset /css/pages/profile.css returns 200 with css MIME',
      pageCssRes.statusCode === 200 && pageCssRes.headers['content-type'].includes('text/css'),
      `(Status: ${pageCssRes.statusCode})`
    );

    // 4. Verify non-existent route returns 404
    const notFoundRes = await makeRequest(server, '/non-existent-route-xyz');
    assert(
      'Non-existent route /non-existent-route-xyz returns 404',
      notFoundRes.statusCode === 404 && notFoundRes.body.includes('404'),
      `(Status: ${notFoundRes.statusCode})`
    );

    // 5. Verify security: parent directory files and dotfiles are blocked
    const dotfileRes = await makeRequest(server, '/.env');
    assert(
      'Access to /.env returns 404',
      dotfileRes.statusCode === 404,
      `(Status: ${dotfileRes.statusCode})`
    );

    const traversalRes = await makeRequest(server, '/../backend/app.js');
    assert(
      'Directory traversal attempt returns 404',
      traversalRes.statusCode === 404,
      `(Status: ${traversalRes.statusCode})`
    );

  } catch (err) {
    console.error('Unexpected test error:', err);
    failed++;
  } finally {
    server.close();
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('All frontend server routing tests passed successfully!');
    process.exit(0);
  }
}

runTests();
