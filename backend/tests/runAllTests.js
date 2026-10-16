#!/usr/bin/env node
/**
 * =============================================================================
 * EKAGRA - Master Test Runner
 * =============================================================================
 * Executes all automated test suites sequentially and reports consolidated results.
 * Usage:
 *   npm test
 *   node backend/tests/runAllTests.js
 * =============================================================================
 */

process.env.NODE_ENV = 'test';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const TESTS_DIR = __dirname;
const CURRENT_FILE = path.basename(__filename);

const http = require('http');

function resetRateLimits() {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: 'localhost',
      port: 5001,
      path: '/api/test/reset-rate-limit',
      method: 'POST'
    }, (res) => {
      res.resume();
      resolve();
    });
    req.on('error', () => resolve());
    req.end();
  });
}

function setMockEmailMode(enableMock) {
  return new Promise((resolve) => {
    const payload = JSON.stringify({ enableMock: Boolean(enableMock) });
    const req = http.request({
      hostname: 'localhost',
      port: 5001,
      path: '/api/test/mock-email-mode',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, (res) => {
      res.resume();
      resolve();
    });
    req.on('error', () => resolve());
    req.write(payload);
    req.end();
  });
}

function getTestFiles() {
  return fs
    .readdirSync(TESTS_DIR)
    .filter((file) => file.endsWith('.test.js') && file !== CURRENT_FILE)
    .sort();
}

async function runAll() {
  const testFiles = getTestFiles();
  console.log('====================================================');
  console.log(` RUNNING ALL ${testFiles.length} AUTOMATED TEST SUITES`);
  console.log('====================================================\n');

  let passedSuites = 0;
  let failedSuites = 0;
  const failedList = [];

  let sharedServer = null;
  const isServerRunning = await new Promise((resolve) => {
    const req = http.request({ hostname: 'localhost', port: 5001, path: '/api/test', method: 'GET' }, () => resolve(true));
    req.on('error', () => resolve(false));
    req.end();
  });

  if (!isServerRunning) {
    const { fork } = require('child_process');
    sharedServer = fork(path.resolve(__dirname, '../server.js'), [], {
      env: { ...process.env, NODE_ENV: 'test' },
      stdio: 'ignore'
    });
    for (let retry = 0; retry < 30; retry++) {
      await new Promise(r => setTimeout(r, 200));
      const up = await new Promise(res => {
        const req = http.request({ hostname: 'localhost', port: 5001, path: '/api/test', method: 'GET' }, () => res(true));
        req.on('error', () => res(false));
        req.end();
      });
      if (up) break;
    }
  }

  const startTime = Date.now();

  try {
    await setMockEmailMode(true);
    for (let i = 0; i < testFiles.length; i++) {
      const file = testFiles[i];
      const testPath = path.join(TESTS_DIR, file);
      await resetRateLimits();
      await setMockEmailMode(true);
      process.stdout.write(`[${i + 1}/${testFiles.length}] Running ${file}... `);

      const child = spawnSync(process.execPath, [testPath], {
        cwd: path.resolve(__dirname, '..'),
        stdio: 'pipe',
        encoding: 'utf8',
        env: { ...process.env, NODE_ENV: 'test' }
      });

      if (child.status === 0) {
        console.log('PASSED');
        passedSuites++;
      } else {
        console.log('FAILED');
        failedSuites++;
        failedList.push({ file, output: child.stdout + '\n' + child.stderr });
      }
    }
  } finally {
    await setMockEmailMode(false);
    if (sharedServer) {
      sharedServer.kill('SIGINT');
    }
  }

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log('\n====================================================');
  console.log(` TEST EXECUTION SUMMARY (${durationSec}s)`);
  console.log('====================================================');
  console.log(`Total Suites:  ${testFiles.length}`);
  console.log(`Passed Suites: ${passedSuites}`);
  console.log(`Failed Suites: ${failedSuites}`);
  console.log('====================================================');

  if (failedSuites > 0) {
    console.error('\nFAILURE DETAILS:');
    for (const fail of failedList) {
      console.error(`\n--- [${fail.file}] ---`);
      console.error(fail.output);
    }
    process.exit(1);
  } else {
    console.log('\nALL TEST SUITES PASSED CLEANLY!\n');
    process.exit(0);
  }
}

runAll();
