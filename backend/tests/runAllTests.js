#!/usr/bin/env node
/**
 * =============================================================================
 * Student Life OS - Master Test Runner
 * =============================================================================
 * Executes all automated test suites sequentially and reports consolidated results.
 * Usage:
 *   npm test
 *   node backend/tests/runAllTests.js
 * =============================================================================
 */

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

  const startTime = Date.now();

  for (let i = 0; i < testFiles.length; i++) {
    const file = testFiles[i];
    const testPath = path.join(TESTS_DIR, file);
    await resetRateLimits();
    process.stdout.write(`[${i + 1}/${testFiles.length}] Running ${file}... `);

    const child = spawnSync(process.execPath, [testPath], {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'pipe',
      encoding: 'utf8'
    });

    if (child.status === 0) {
      console.log('✓ PASSED');
      passedSuites++;
    } else {
      console.log('✗ FAILED');
      failedSuites++;
      failedList.push({ file, output: child.stdout + '\n' + child.stderr });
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
    console.log('\nALL TEST SUITES PASSED CLEANLY! 🎉\n');
    process.exit(0);
  }
}

runAll();
