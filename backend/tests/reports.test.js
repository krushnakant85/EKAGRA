/**
 * EKAGRA - Progress Reports & Period Comparisons Test Suite
 * Module 25: Automated Tests for Backend, Calculations, Export & Security
 */

const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');
const reportsService = require('../src/services/reportsService');

function requestJson(url, method, payload = null, token = null) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const headers = {};
    let data = null;

    if (payload !== null) {
      data = JSON.stringify(payload);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(data);
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method,
        headers
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            resolve({ statusCode: res.statusCode, headers: res.headers, data: JSON.parse(body) });
          } catch {
            resolve({ statusCode: res.statusCode, headers: res.headers, data: body });
          }
        });
      }
    );

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runReportsTestSuite() {
  console.log('====================================================');
  console.log(' MODULE 25: PROGRESS REPORTS & COMPARISONS TEST SUITE');
  console.log('====================================================\n');

  let serverInstance = null;
  let testPort = 5001;

  try {
    await requestJson(`http://localhost:${testPort}/api/test`, 'GET');
  } catch {
    console.log(`Starting ephemeral test server on port ${testPort}...`);
    serverInstance = app.listen(testPort);
    await new Promise((r) => setTimeout(r, 500));
  }

  let passed = 0;
  let failed = 0;
  const failedTests = [];

  function recordResult(testNumber, testName, condition, details = '') {
    if (condition) {
      console.log(`[PASS] Test ${testNumber}: ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${testNumber}: ${testName} - ${details}`);
      failed++;
      failedTests.push({ testNumber, testName, details });
    }
  }

  try {
    // 1. Authenticate / Seed User 1 & User 2
    let token1 = null;
    let user1 = null;
    let token2 = null;
    let user2 = null;

    // Login or register user 1
    const login1 = await requestJson(`http://localhost:${testPort}/api/auth/login`, 'POST', {
      email: 'student_reports1@uni.edu',
      password: 'Password123!'
    });
    if (login1.statusCode === 200) {
      token1 = login1.data?.data?.token;
      user1 = login1.data?.data?.user;
    } else {
      const reg1 = await requestJson(`http://localhost:${testPort}/api/auth/register`, 'POST', {
        email: 'student_reports1@uni.edu',
        password: 'Password123!',
        full_name: 'Reports Student One'
      });
      token1 = reg1.data?.data?.token;
      user1 = reg1.data?.data?.user;
    }

    // Login or register user 2
    const login2 = await requestJson(`http://localhost:${testPort}/api/auth/login`, 'POST', {
      email: 'student_reports2@uni.edu',
      password: 'Password123!'
    });
    if (login2.statusCode === 200) {
      token2 = login2.data?.data?.token;
      user2 = login2.data?.data?.user;
    } else {
      const reg2 = await requestJson(`http://localhost:${testPort}/api/auth/register`, 'POST', {
        email: 'student_reports2@uni.edu',
        password: 'Password123!',
        full_name: 'Reports Student Two'
      });
      token2 = reg2.data?.data?.token;
      user2 = reg2.data?.data?.user;
    }

    // -------------------------------------------------------------
    // UNIT / SERVICE CALCULATIONS TESTS
    // -------------------------------------------------------------

    // Test 1: Period resolution - Last 7 Days
    const p7 = reportsService.resolveComparisonPeriods('last_7_days');
    recordResult(
      1,
      'resolveComparisonPeriods handles last_7_days with equal duration in days',
      p7.current.days === 7 && p7.previous.days === 7 && p7.current.start_date > p7.previous.end_date,
      `Current: ${JSON.stringify(p7.current)}, Prev: ${JSON.stringify(p7.previous)}`
    );

    // Test 2: Period resolution - This Week
    const pThisWeek = reportsService.resolveComparisonPeriods('this_week');
    recordResult(
      2,
      'resolveComparisonPeriods handles this_week matching previous week equivalent day count',
      pThisWeek.current.days === pThisWeek.previous.days && pThisWeek.current.days >= 1 && pThisWeek.current.days <= 7,
      `Days: cur=${pThisWeek.current.days}, prev=${pThisWeek.previous.days}`
    );

    // Test 3: Period resolution - Last Week (7 days Monday-Sunday)
    const pLastWeek = reportsService.resolveComparisonPeriods('last_week');
    recordResult(
      3,
      'resolveComparisonPeriods handles last_week with 7 days and prior 7 days',
      pLastWeek.current.days === 7 && pLastWeek.previous.days === 7,
      `Current: ${pLastWeek.current.start_date} to ${pLastWeek.current.end_date}`
    );

    // Test 4: Period resolution - Custom Range
    const pCustom = reportsService.resolveComparisonPeriods('custom', '2026-03-01', '2026-03-10');
    recordResult(
      4,
      'resolveComparisonPeriods handles custom range (10 days) with immediately preceding 10 days',
      pCustom.current.days === 10 &&
        pCustom.previous.days === 10 &&
        pCustom.previous.end_date === '2026-02-28' &&
        pCustom.previous.start_date === '2026-02-19',
      `Prev start: ${pCustom.previous.start_date}, Prev end: ${pCustom.previous.end_date}`
    );

    // Test 5: Period resolution - Leap Year handling (2024 leap year)
    const pLeap = reportsService.resolveComparisonPeriods('custom', '2024-03-01', '2024-03-05');
    recordResult(
      5,
      'resolveComparisonPeriods handles leap year boundaries correctly (Feb 29)',
      pLeap.previous.end_date === '2024-02-29' && pLeap.previous.days === 5,
      `Prev end: ${pLeap.previous.end_date}, days: ${pLeap.previous.days}`
    );

    // Test 6: Period resolution rejects start_date > end_date
    let rejectedInverted = false;
    try {
      reportsService.resolveComparisonPeriods('custom', '2026-05-10', '2026-05-01');
    } catch (err) {
      rejectedInverted = err.statusCode === 400;
    }
    recordResult(
      6,
      'resolveComparisonPeriods throws 400 when start_date > end_date',
      rejectedInverted
    );

    // Test 7: Period resolution rejects range > 366 days
    let rejectedOversize = false;
    try {
      reportsService.resolveComparisonPeriods('custom', '2024-01-01', '2025-02-01');
    } catch (err) {
      rejectedOversize = err.statusCode === 400;
    }
    recordResult(
      7,
      'resolveComparisonPeriods throws 400 when range exceeds 366 days',
      rejectedOversize
    );

    // Test 8: calculateMetricComparison - Normal positive improvement
    const compImprove = reportsService.calculateMetricComparison(120, 100, 'mins', true);
    recordResult(
      8,
      'calculateMetricComparison computes positive percentage and improved status (+20%)',
      compImprove.absolute_change === 20 && compImprove.percentage_change === 20 && compImprove.status === 'improved'
    );

    // Test 9: calculateMetricComparison - Decline
    const compDecline = reportsService.calculateMetricComparison(80, 100, 'mins', true);
    recordResult(
      9,
      'calculateMetricComparison computes decline (-20%)',
      compDecline.absolute_change === -20 && compDecline.percentage_change === -20 && compDecline.status === 'declined'
    );

    // Test 10: calculateMetricComparison - Zero previous, positive current (no infinite percentage)
    const compZeroPrev = reportsService.calculateMetricComparison(50, 0, 'mins', true);
    recordResult(
      10,
      'calculateMetricComparison handles zero previous gracefully with is_new: true and null percentage',
      compZeroPrev.is_new === true && compZeroPrev.percentage_change === null && compZeroPrev.status === 'improved'
    );

    // Test 11: calculateMetricComparison - Both zero
    const compBothZero = reportsService.calculateMetricComparison(0, 0, 'mins', true);
    recordResult(
      11,
      'calculateMetricComparison handles both zero with 0% change and neutral status',
      compBothZero.absolute_change === 0 && compBothZero.percentage_change === 0 && compBothZero.status === 'neutral'
    );

    // Test 12: calculateMetricComparison - Inverted metric (lower is better, e.g. pending tasks)
    const compLowerBetter = reportsService.calculateMetricComparison(2, 5, 'tasks', false);
    recordResult(
      12,
      'calculateMetricComparison respects lowerIsBetter flag (declining pending tasks is improvement)',
      compLowerBetter.status === 'improved' && compLowerBetter.absolute_change === -3
    );

    // -------------------------------------------------------------
    // API ENDPOINT & AUTHENTICATION TESTS
    // -------------------------------------------------------------

    // Test 13: GET /api/reports/progress requires auth
    const resUnauth = await requestJson(`http://localhost:${testPort}/api/reports/progress`, 'GET');
    recordResult(
      13,
      'GET /api/reports/progress returns 401 Unauthorized without token',
      resUnauth.statusCode === 401
    );

    // Test 14: GET /api/reports/progress returns 200 with valid token
    const resAuth = await requestJson(`http://localhost:${testPort}/api/reports/progress?period=last_7_days`, 'GET', null, token1);
    recordResult(
      14,
      'GET /api/reports/progress returns 200 with complete report payload',
      resAuth.statusCode === 200 &&
        resAuth.data?.success === true &&
        resAuth.data?.data?.period?.days === 7 &&
        Boolean(resAuth.data?.data?.metrics) &&
        Boolean(resAuth.data?.data?.scorecard)
    );

    // Test 15: Check all supported domains are represented in metrics object
    const metrics = resAuth.data?.data?.metrics;
    const hasAllDomains =
      Boolean(metrics?.learning?.study_hours) &&
      Boolean(metrics?.coding?.coding_hours) &&
      Boolean(metrics?.tasks_habits?.tasks_completed) &&
      Boolean(metrics?.goals_achievements?.goals_completed) &&
      Boolean(metrics?.fitness?.workouts) &&
      Boolean(metrics?.nutrition?.calories_consumed) &&
      Boolean(metrics?.weight);
    recordResult(
      15,
      'Report metrics include all 6 core tracking domains with explicit definitions',
      hasAllDomains
    );

    // Test 16: Check transparent scorecard structure
    const scorecard = resAuth.data?.data?.scorecard;
    const validScorecard =
      ['high', 'moderate', 'low'].includes(scorecard?.confidence) &&
      Array.isArray(scorecard?.improvements) &&
      Array.isArray(scorecard?.declines) &&
      Array.isArray(scorecard?.targets) &&
      Array.isArray(scorecard?.tracking_gaps);
    recordResult(
      16,
      'Scorecard provides transparent confidence rating and factual categorical observations',
      validScorecard
    );

    // Test 17: Custom date range via API
    const resCustomApi = await requestJson(
      `http://localhost:${testPort}/api/reports/progress?start_date=2026-10-01&end_date=2026-10-05`,
      'GET',
      null,
      token1
    );
    recordResult(
      17,
      'GET /api/reports/progress supports explicit start_date and end_date query params',
      resCustomApi.statusCode === 200 && resCustomApi.data?.data?.period?.days === 5
    );

    // Test 18: Malformed date validation via API
    const resBadDate = await requestJson(
      `http://localhost:${testPort}/api/reports/progress?start_date=invalid-date&end_date=2026-10-05`,
      'GET',
      null,
      token1
    );
    recordResult(
      18,
      'GET /api/reports/progress returns 400 Bad Request for malformed date inputs',
      resBadDate.statusCode === 400
    );

    // Test 19: SQL Injection resistance on query params
    const sqliAttack = "2026-10-01' OR '1'='1";
    const resSqli = await requestJson(
      `http://localhost:${testPort}/api/reports/progress?start_date=${encodeURIComponent(sqliAttack)}&end_date=2026-10-05`,
      'GET',
      null,
      token1
    );
    recordResult(
      19,
      'GET /api/reports/progress safely rejects SQL injection in date parameters',
      resSqli.statusCode === 400
    );

    // -------------------------------------------------------------
    // CROSS-USER DATA ISOLATION TESTS
    // -------------------------------------------------------------

    // Seed private study session for User 1
    const today = new Date().toISOString().slice(0, 10);
    await pool.query(
      `INSERT INTO study_sessions (user_id, subject_id, start_time, end_time, duration_minutes, notes, status)
       VALUES (?, NULL, NOW(), NOW() + INTERVAL 1 HOUR, 60, 'Secret Study U1', 'completed')`,
      [user1.id]
    );

    const reportUser1 = await requestJson(
      `http://localhost:${testPort}/api/reports/progress?period=today`,
      'GET',
      null,
      token1
    );
    const reportUser2 = await requestJson(
      `http://localhost:${testPort}/api/reports/progress?period=today`,
      'GET',
      null,
      token2
    );

    const u1StudyMins = reportUser1.data?.data?.metrics?.learning?.study_minutes?.current || 0;
    const u2StudyMins = reportUser2.data?.data?.metrics?.learning?.study_minutes?.current || 0;

    recordResult(
      20,
      'Cross-user data isolation: User 1 tracking data is strictly invisible to User 2',
      u1StudyMins >= 60 && u2StudyMins === 0,
      `User 1: ${u1StudyMins}m, User 2: ${u2StudyMins}m`
    );

    // -------------------------------------------------------------
    // CSV EXPORT & FORMULA INJECTION DEFENSE TESTS
    // -------------------------------------------------------------

    // Test 21: GET /api/reports/export/csv requires authentication
    const resExportUnauth = await requestJson(`http://localhost:${testPort}/api/reports/export/csv`, 'GET');
    recordResult(
      21,
      'GET /api/reports/export/csv returns 401 Unauthorized without token',
      resExportUnauth.statusCode === 401
    );

    // Test 22: GET /api/reports/export/csv returns valid CSV
    const resExportAuth = await requestJson(
      `http://localhost:${testPort}/api/reports/export/csv?period=last_7_days`,
      'GET',
      null,
      token1
    );
    const isCsvContentType = resExportAuth.headers['content-type']?.includes('text/csv');
    const hasCsvHeaders = typeof resExportAuth.data === 'string' && resExportAuth.data.includes('EKAGRA');
    recordResult(
      22,
      'GET /api/reports/export/csv delivers formatted CSV spreadsheet with text/csv header',
      resExportAuth.statusCode === 200 && isCsvContentType && hasCsvHeaders
    );

    // Test 23: CSV Neutralizes Formula Injection (=, +, -, @)
    // Seed goal with formula injection title
    const [maliciousGoal] = await pool.query(
      `INSERT INTO goals (user_id, title, category, tracking_type, metric_source, target_value, unit, start_date, end_date, status, updated_at)
       VALUES (?, '=cmd|\\' /C calc\\'!A0', 'academic', 'automatic', 'study_hours_total', 10, 'hours', CURDATE(), CURDATE(), 'completed', NOW())`,
      [user1.id]
    );

    const resExportAttack = await requestJson(
      `http://localhost:${testPort}/api/reports/export/csv?period=today`,
      'GET',
      null,
      token1
    );

    const csvText = String(resExportAttack.data || '');
    const containsEscapedFormula = csvText.includes(`"'=cmd`);
    const containsRawFormula = csvText.includes(`"=cmd`);

    recordResult(
      23,
      'CSV export sanitizes spreadsheet formula injection (prefixes formulas with single quote)',
      containsEscapedFormula && !containsRawFormula,
      `CSV Snippet: ${csvText.slice(0, 300)}`
    );

    // Cleanup malicious goal
    if (maliciousGoal?.insertId) {
      await pool.query('DELETE FROM goals WHERE id = ?', [maliciousGoal.insertId]);
    }

    // Test 24: last_month calendar resolution with non-leap February (28 days vs 31 days)
    const pLastMonthMar = reportsService.resolveComparisonPeriods('last_month', null, null, '2026-03-15');
    recordResult(
      24,
      'resolveComparisonPeriods handles last_month full calendar month (Feb 1-28) vs two months ago (Jan 1-31)',
      pLastMonthMar.current.start_date === '2026-02-01' &&
        pLastMonthMar.current.end_date === '2026-02-28' &&
        pLastMonthMar.current.days === 28 &&
        pLastMonthMar.previous.start_date === '2026-01-01' &&
        pLastMonthMar.previous.end_date === '2026-01-31' &&
        pLastMonthMar.previous.days === 31,
      `Current: ${JSON.stringify(pLastMonthMar.current)}, Previous: ${JSON.stringify(pLastMonthMar.previous)}`
    );

    // Test 25: last_month year rollback boundary (January 15 rolls back to Dec & Nov of previous year)
    const pLastMonthJan = reportsService.resolveComparisonPeriods('last_month', null, null, '2026-01-15');
    recordResult(
      25,
      'resolveComparisonPeriods rolls back across year boundary for last_month (Dec 1-31, 2025 vs Nov 1-30, 2025)',
      pLastMonthJan.current.start_date === '2025-12-01' &&
        pLastMonthJan.current.end_date === '2025-12-31' &&
        pLastMonthJan.previous.start_date === '2025-11-01' &&
        pLastMonthJan.previous.end_date === '2025-11-30',
      `Current: ${JSON.stringify(pLastMonthJan.current)}, Previous: ${JSON.stringify(pLastMonthJan.previous)}`
    );

    // Test 26: this_month on first day of month (duration 1 day vs 1 day of prior month)
    const pFirstDay = reportsService.resolveComparisonPeriods('this_month', null, null, '2026-05-01');
    recordResult(
      26,
      'resolveComparisonPeriods handles first day of month boundary (May 1 = 1 day vs Apr 1 = 1 day)',
      pFirstDay.current.days === 1 &&
        pFirstDay.current.start_date === '2026-05-01' &&
        pFirstDay.current.end_date === '2026-05-01' &&
        pFirstDay.previous.days === 1 &&
        pFirstDay.previous.start_date === '2026-04-01' &&
        pFirstDay.previous.end_date === '2026-04-01',
      `Current: ${JSON.stringify(pFirstDay.current)}, Previous: ${JSON.stringify(pFirstDay.previous)}`
    );

    // Test 27: Task completion rate population and coherent denominator handling
    const compTasksAllZero = reportsService.calculateMetricComparison(0, 0, '%', true);
    const compTasksImproved = reportsService.calculateMetricComparison(75, 50, '%', true);
    const compPendingDrop = reportsService.calculateMetricComparison(2, 6, 'tasks', false);
    recordResult(
      27,
      'Task metric comparisons maintain coherent denominator and lowerIsBetter pending semantics',
      compTasksAllZero.percentage_change === 0 &&
        compTasksAllZero.status === 'neutral' &&
        compTasksImproved.status === 'improved' &&
        compPendingDrop.status === 'improved' &&
        compPendingDrop.absolute_change === -4,
      `compTasksAllZero: ${JSON.stringify(compTasksAllZero)}, compPendingDrop: ${JSON.stringify(compPendingDrop)}`
    );

  } catch (err) {
    console.error('Unexpected test error in reports test suite:', err);
    failed++;
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED (TOTAL ${passed + failed})`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('ALL MODULE 25 PROGRESS REPORTS TESTS PASSED CLEANLY! ÃƒÂ°Ã…Â¸Ã…Â½Ã¢â‚¬Â°\n');
  }
}

if (require.main === module) {
  runReportsTestSuite().then(() => process.exit(0)).catch((err) => {
    console.error('Fatal test error:', err);
    process.exit(1);
  });
}

module.exports = { runReportsTestSuite };
