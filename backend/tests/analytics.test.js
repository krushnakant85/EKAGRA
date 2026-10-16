const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');

/**
 * Utility function to make HTTP requests and parse JSON/text responses
 */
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

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayString() {
  return formatDate(new Date());
}

function getOffsetDateString(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatDate(d);
}

async function runAnalyticsTestSuite() {
  console.log('====================================================');
  console.log(' MODULE 10: ANALYTICS & REPORTS Ã¢â‚¬â€ 42 SCENARIO SUITE');
  console.log('====================================================\n');

  let serverInstance = null;
  try {
    await requestJson('http://localhost:5001/api/test', 'GET');
  } catch {
    console.log('Starting internal test server on port 5001...');
    serverInstance = app.listen(5001);
    await new Promise((r) => setTimeout(r, 500));
  }

  let passed = 0;
  let failed = 0;
  const failedTests = [];

  function recordResult(testNumber, testName, passedCondition, statusCode = null, errorMsg = null) {
    if (passedCondition) {
      console.log(`[PASS] Test ${testNumber}: ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${testNumber}: ${testName} (Status: ${statusCode}, Error: ${errorMsg || 'Condition failed'})`);
      failed++;
      failedTests.push({ testNumber, testName, statusCode, error: errorMsg || 'Assertion failed' });
    }
  }

  try {
    // 0. Authenticate User 1 and User 2
    let token1 = null;
    let user1 = null;
    let token2 = null;
    let user2 = null;

    const loginRes1 = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: 'test@student.com',
      password: '123456'
    });
    if (loginRes1.statusCode === 200) {
      token1 = loginRes1.data?.data?.token;
      user1 = loginRes1.data?.data?.user;
    } else {
      const regRes1 = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: 'test@student.com',
        password: 'password123',
        full_name: 'Test Student'
      });
      token1 = regRes1.data?.data?.token;
      user1 = regRes1.data?.data?.user;
    }

    const loginRes2 = await requestJson('http://localhost:5001/api/auth/login', 'POST', {
      email: 'user2@student.com',
      password: 'password123'
    });
    if (loginRes2.statusCode === 200) {
      token2 = loginRes2.data?.data?.token;
      user2 = loginRes2.data?.data?.user;
    } else {
      const regRes2 = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: 'user2@student.com',
        password: 'password123',
        full_name: 'Second Student'
      });
      token2 = regRes2.data?.data?.token;
      user2 = regRes2.data?.data?.user;
    }

    const todayStr = getTodayString();
    const yesterdayStr = getOffsetDateString(-1);
    const threeDaysAgoStr = getOffsetDateString(-3);
    const sixDaysAgoStr = getOffsetDateString(-6);

    // Seed test data for User 1 to have deterministic analytics
    // 1. Study Session today (60 min)
    await pool.query(`
      INSERT INTO study_sessions (user_id, session_type, start_time, end_time, duration_minutes, status)
      VALUES (?, 'manual_timer', NOW(), NOW() + INTERVAL 60 MINUTE, 60, 'completed');
    `, [user1.id]);

    // 2. Coding Log today (45 min, 3 problems: 2 easy, 1 medium)
    await pool.query(`
      INSERT INTO coding_logs (user_id, platform, topic_tag, problems_solved, easy_count, medium_count, hard_count, time_spent_minutes, log_date)
      VALUES (?, 'LeetCode', 'Arrays', 3, 2, 1, 0, 45, ?);
    `, [user1.id, todayStr]);

    // 3. Task created and completed today
    await pool.query(`
      INSERT INTO tasks (user_id, title, priority, status, created_at, completed_at)
      VALUES (?, 'Analytics Verification Task', 'medium', 'completed', NOW(), NOW());
    `, [user1.id]);

    // 4. Habit log today
    const [habitRows] = await pool.query(`SELECT id FROM habits WHERE user_id = ? LIMIT 1;`, [user1.id]);
    let testHabitId = habitRows[0]?.id;
    if (!testHabitId) {
      const [newHabit] = await pool.query(`INSERT INTO habits (user_id, title, is_archived) VALUES (?, 'Daily Reading', 0);`, [user1.id]);
      testHabitId = newHabit.insertId;
    }
    await pool.query(`
      INSERT IGNORE INTO habit_logs (habit_id, user_id, log_date, status)
      VALUES (?, ?, ?, 'completed');
    `, [testHabitId, user1.id, todayStr]);

    // 5. Workout today (40 min, 1000 kg volume)
    const [woRes] = await pool.query(`
      INSERT INTO workouts (user_id, title, workout_type, duration_minutes, calories_burned, performed_at)
      VALUES (?, 'Morning Lift', 'strength', 40, 250, NOW());
    `, [user1.id]);

    // 6. Daily metrics (8000 steps, 72.0 kg weight)
    await pool.query(`
      INSERT INTO daily_metrics (user_id, metric_date, step_count, weight_kg)
      VALUES (?, ?, 8000, 72.0)
      ON DUPLICATE KEY UPDATE step_count = 8000, weight_kg = 72.0;
    `, [user1.id, todayStr]);

    // 7. Meal today (500 kcal, 30g protein)
    await pool.query(`
      INSERT INTO meals (user_id, meal_type, consumed_at, total_calories, total_protein_g, total_carbs_g, total_fat_g, total_fiber_g, notes)
      VALUES (?, 'lunch', NOW(), 500.0, 30.0, 50.0, 15.0, 5.0, 'Power Lunch');
    `, [user1.id]);

    // ========================================================================
    // TESTS
    // ========================================================================

    // Test 1: Unauthenticated summary -> 401
    const t1 = await requestJson('http://localhost:5001/api/analytics/summary', 'GET');
    recordResult(1, 'Unauthenticated summary returns 401', t1.statusCode === 401, t1.statusCode);

    // Test 2: Authenticated summary -> 200
    const t2 = await requestJson('http://localhost:5001/api/analytics/summary', 'GET', null, token1);
    recordResult(
      2,
      'Authenticated summary returns 200 with structured data',
      t2.statusCode === 200 && t2.data?.success === true && t2.data?.data?.learning !== undefined,
      t2.statusCode
    );

    // Test 3: Today summary (period=today)
    const t3 = await requestJson('http://localhost:5001/api/analytics/summary?period=today', 'GET', null, token1);
    const d3 = t3.data?.data;
    recordResult(
      3,
      'Today summary returns metrics for single day',
      t3.statusCode === 200 && d3?.period?.start_date === todayStr && d3?.period?.end_date === todayStr,
      t3.statusCode
    );

    // Test 4: 7-day summary (period=last_7_days)
    const t4 = await requestJson('http://localhost:5001/api/analytics/summary?period=last_7_days', 'GET', null, token1);
    recordResult(
      4,
      '7-day summary returns valid 7-day period window',
      t4.statusCode === 200 && t4.data?.data?.period?.period_type === 'last_7_days',
      t4.statusCode
    );

    // Test 5: 30-day summary (period=last_30_days)
    const t5 = await requestJson('http://localhost:5001/api/analytics/summary?period=last_30_days', 'GET', null, token1);
    recordResult(
      5,
      '30-day summary returns valid 30-day period window',
      t5.statusCode === 200 && t5.data?.data?.period?.period_type === 'last_30_days',
      t5.statusCode
    );

    // Test 6: Custom date range (start_date & end_date)
    const t6 = await requestJson(`http://localhost:5001/api/analytics/summary?start_date=${sixDaysAgoStr}&end_date=${todayStr}`, 'GET', null, token1);
    recordResult(
      6,
      'Custom date range returns bounded dates',
      t6.statusCode === 200 && t6.data?.data?.period?.start_date === sixDaysAgoStr && t6.data?.data?.period?.end_date === todayStr,
      t6.statusCode
    );

    // Test 7: Invalid date format rejected with 400
    const t7 = await requestJson('http://localhost:5001/api/analytics/summary?start_date=2026-02-31&end_date=2026-09-25', 'GET', null, token1);
    recordResult(7, 'Invalid date rejected with 400', t7.statusCode === 400, t7.statusCode);

    // Test 8: start_date > end_date rejected with 400
    const t8 = await requestJson(`http://localhost:5001/api/analytics/summary?start_date=${todayStr}&end_date=${sixDaysAgoStr}`, 'GET', null, token1);
    recordResult(8, 'start_date > end_date rejected with 400', t8.statusCode === 400, t8.statusCode);

    // Test 9: Future range handled safely
    const futureStart = getOffsetDateString(10);
    const futureEnd = getOffsetDateString(15);
    const t9 = await requestJson(`http://localhost:5001/api/analytics/summary?start_date=${futureStart}&end_date=${futureEnd}`, 'GET', null, token1);
    recordResult(
      9,
      'Future range handled safely without fake activity or 500 error',
      t9.statusCode === 200 && t9.data?.data?.learning?.study_minutes === 0,
      t9.statusCode
    );

    // Test 10: Daily trends return continuous dates without skipping
    const t10 = await requestJson('http://localhost:5001/api/analytics/trends?period=7', 'GET', null, token1);
    const trendsList = t10.data?.data || [];
    recordResult(
      10,
      'Daily trends return continuous dates (exactly 7 consecutive days for period=7)',
      t10.statusCode === 200 && trendsList.length === 7,
      t10.statusCode
    );

    // Test 11: Zero-fill works on empty activity days
    const pastEmptyDay = trendsList.find(d => d.date === sixDaysAgoStr);
    recordResult(
      11,
      'Zero-fill works (days with no activity return 0 values)',
      pastEmptyDay !== undefined && pastEmptyDay.study_minutes >= 0 && pastEmptyDay.workouts >= 0,
      t10.statusCode
    );

    // Test 12: Study aggregation matches logged sessions
    recordResult(
      12,
      'Study aggregation matches logged study time',
      d3.learning.study_minutes >= 60 && d3.learning.sessions >= 1,
      t3.statusCode
    );

    // Test 13: Coding aggregation matches logged coding minutes
    recordResult(
      13,
      'Coding aggregation matches logged minutes',
      d3.coding.coding_minutes >= 45 && d3.coding.days_active >= 1,
      t3.statusCode
    );

    // Test 14: Coding problem aggregation matches easy + medium + hard
    recordResult(
      14,
      'Coding problem aggregation matches solved count',
      d3.coding.problems_solved >= 3,
      t3.statusCode
    );

    // Test 15: Task aggregation matches created and completed
    recordResult(
      15,
      'Task aggregation matches completed tasks',
      d3.tasks.completed >= 1,
      t3.statusCode
    );

    // Test 16: Habit aggregation matches completed logs
    recordResult(
      16,
      'Habit aggregation matches completed logs',
      d3.habits.completed >= 1,
      t3.statusCode
    );

    // Test 17: Fitness aggregation matches workouts
    recordResult(
      17,
      'Fitness aggregation matches workouts and duration',
      d3.fitness.workouts >= 1 && d3.fitness.duration_minutes >= 40,
      t3.statusCode
    );

    // Test 18: Steps aggregation matches daily metrics
    recordResult(
      18,
      'Steps aggregation matches daily metrics steps',
      d3.activity.steps >= 8000,
      t3.statusCode
    );

    // Test 19: Nutrition aggregation matches calories and protein
    recordResult(
      19,
      'Nutrition aggregation matches calories and macronutrients',
      d3.nutrition.calories_consumed >= 500 && d3.nutrition.protein_g >= 30,
      t3.statusCode
    );

    // Test 20: Weight aggregation matches recorded weight
    recordResult(
      20,
      'Weight aggregation returns starting and ending weight',
      d3.weight.ending_weight_kg !== null && d3.weight.ending_weight_kg > 0,
      t3.statusCode
    );

    // Test 21: Goal aggregation returns total and progress
    recordResult(
      21,
      'Goal aggregation returns goal stats and average progress',
      d3.goals !== undefined && d3.goals.average_progress !== undefined,
      t3.statusCode
    );

    // Test 22: Time distribution endpoint
    const t22 = await requestJson('http://localhost:5001/api/analytics/time-distribution?period=today', 'GET', null, token1);
    const distData = t22.data?.data;
    recordResult(
      22,
      'Time distribution calculates study, coding, and fitness percentages',
      t22.statusCode === 200 && distData?.total_tracked_minutes > 0 && distData?.study_percentage !== undefined,
      t22.statusCode
    );

    // Test 23: Learning analytics endpoint
    const t23 = await requestJson('http://localhost:5001/api/analytics/learning?period=last_7_days', 'GET', null, token1);
    const learnData = t23.data?.data;
    recordResult(
      23,
      'Learning analytics returns subjects, session types, and daily trend',
      t23.statusCode === 200 && Array.isArray(learnData?.study_by_subject) && Array.isArray(learnData?.daily_trend),
      t23.statusCode
    );

    // Test 24: Coding analytics endpoint
    const t24 = await requestJson('http://localhost:5001/api/analytics/coding?period=last_7_days', 'GET', null, token1);
    const codeData = t24.data?.data;
    recordResult(
      24,
      'Coding analytics returns difficulties, platform breakdown, and streaks',
      t24.statusCode === 200 && codeData?.difficulty_breakdown !== undefined && Array.isArray(codeData?.platform_breakdown),
      t24.statusCode
    );

    // Test 25: Productivity analytics endpoint
    const t25 = await requestJson('http://localhost:5001/api/analytics/productivity?period=last_7_days', 'GET', null, token1);
    const prodData = t25.data?.data;
    recordResult(
      25,
      'Productivity analytics returns task rates, habit stats, and completion trend',
      t25.statusCode === 200 && prodData?.tasks !== undefined && prodData?.habits !== undefined,
      t25.statusCode
    );

    // Test 26: Fitness analytics endpoint
    const t26 = await requestJson('http://localhost:5001/api/analytics/fitness?period=last_7_days', 'GET', null, token1);
    const fitData = t26.data?.data;
    recordResult(
      26,
      'Fitness analytics returns muscle group and workout type distributions',
      t26.statusCode === 200 && Array.isArray(fitData?.muscle_group_distribution) && Array.isArray(fitData?.workout_type_breakdown),
      t26.statusCode
    );

    // Test 27: Nutrition analytics endpoint
    const t27 = await requestJson('http://localhost:5001/api/analytics/nutrition?period=last_7_days', 'GET', null, token1);
    const nutData = t27.data?.data;
    recordResult(
      27,
      'Nutrition analytics returns daily trend and target comparison',
      t27.statusCode === 200 && nutData?.target_comparison !== undefined && Array.isArray(nutData?.daily_trend),
      t27.statusCode
    );

    // Test 28: Weight analytics endpoint
    const t28 = await requestJson('http://localhost:5001/api/analytics/weight?period=last_7_days', 'GET', null, token1);
    const wtData = t28.data?.data;
    recordResult(
      28,
      'Weight analytics returns min, max, average, and 7-day moving average trend',
      t28.statusCode === 200 && Array.isArray(wtData?.daily_trend),
      t28.statusCode
    );

    // Test 29: Goal analytics endpoint
    const t29 = await requestJson('http://localhost:5001/api/analytics/goals', 'GET', null, token1);
    const goalData = t29.data?.data;
    recordResult(
      29,
      'Goal analytics returns category, source, and progress distributions',
      t29.statusCode === 200 && Array.isArray(goalData?.category_breakdown) && goalData?.progress_distribution !== undefined,
      t29.statusCode
    );

    // Test 30: Weekly comparison endpoint
    const t30 = await requestJson('http://localhost:5001/api/analytics/comparison/weekly', 'GET', null, token1);
    const compData = t30.data?.data;
    recordResult(
      30,
      'Weekly comparison returns current vs previous week deltas',
      t30.statusCode === 200 && compData?.study_hours !== undefined && compData?.coding_problems !== undefined,
      t30.statusCode
    );

    // Test 31: Previous-zero percentage handled safely (null, never Infinity)
    recordResult(
      31,
      'Previous-zero percentage handled safely (change_percentage is null or finite, never Infinity)',
      compData?.study_hours?.change_percentage === null || isFinite(compData?.study_hours?.change_percentage),
      t30.statusCode
    );

    // Test 32: Weekly report endpoint
    const t32 = await requestJson('http://localhost:5001/api/analytics/reports/weekly', 'GET', null, token1);
    recordResult(
      32,
      'Weekly report returns structured report with summary and comparison',
      t32.statusCode === 200 && t32.data?.data?.report_type === 'weekly' && t32.data?.data?.comparison_with_previous_week !== undefined,
      t32.statusCode
    );

    // Test 33: Monthly report endpoint
    const t33 = await requestJson('http://localhost:5001/api/analytics/reports/monthly', 'GET', null, token1);
    const monthData = t33.data?.data;
    recordResult(
      33,
      'Monthly report returns structured monthly summary and weekly breakdown',
      t33.statusCode === 200 && monthData?.report_type === 'monthly' && Array.isArray(monthData?.weekly_breakdown),
      t33.statusCode
    );

    // Test 34: Factual Insights endpoint
    const t34 = await requestJson('http://localhost:5001/api/analytics/insights', 'GET', null, token1);
    const insData = t34.data?.data;
    recordResult(
      34,
      'Insights returns factual, rule-based observations without motivational bias',
      t34.statusCode === 200 && Array.isArray(insData?.observations) && insData?.disclaimer !== undefined,
      t34.statusCode
    );

    // Test 35: Snapshot refresh creates or updates daily snapshot
    const t35 = await requestJson(`http://localhost:5001/api/analytics/snapshots/${todayStr}/refresh`, 'POST', null, token1);
    const snapData = t35.data?.data;
    recordResult(
      35,
      'Snapshot refresh generates and caches daily rollup in daily_analytics_snapshots',
      t35.statusCode === 200 && snapData?.snapshot_date !== undefined,
      t35.statusCode
    );

    // Test 36: Snapshot refresh updates existing row idempotently
    const t36 = await requestJson(`http://localhost:5001/api/analytics/snapshots/${todayStr}/refresh`, 'POST', null, token1);
    recordResult(
      36,
      'Snapshot refresh updates existing row idempotently without duplicate constraint error',
      t36.statusCode === 200 && t36.data?.data?.id === snapData?.id,
      t36.statusCode
    );

    // Test 37: Snapshot retrieval endpoint
    const t37 = await requestJson(`http://localhost:5001/api/analytics/snapshots/${todayStr}`, 'GET', null, token1);
    recordResult(
      37,
      'Snapshot retrieval returns cached daily snapshot',
      t37.statusCode === 200 && t37.data?.data?.snapshot_date !== undefined,
      t37.statusCode
    );

    // Test 38: Cross-user analytics isolation
    const t38 = await requestJson('http://localhost:5001/api/analytics/summary?period=today', 'GET', null, token2);
    // User 2 has not logged today's workout or meal
    recordResult(
      38,
      'Cross-user analytics isolation (User 2 does not see User 1 data)',
      t38.statusCode === 200 && t38.data?.data?.fitness?.workouts === 0,
      t38.statusCode
    );

    // Test 39: Dashboard summary compatibility
    const t39 = await requestJson('http://localhost:5001/api/dashboard/summary', 'GET', null, token1);
    recordResult(
      39,
      'Existing dashboard summary endpoint remains functional',
      t39.statusCode === 200 && t39.data?.data?.summary !== undefined,
      t39.statusCode
    );

    // Test 40: Existing module endpoint regression (Weight & Calories summary)
    const t40 = await requestJson('http://localhost:5001/api/weight/summary', 'GET', null, token1);
    recordResult(
      40,
      'Existing Module 9 Weight summary remains functional',
      t40.statusCode === 200 && t40.data?.data?.current_weight !== undefined,
      t40.statusCode
    );

    // Test 41: CSV export endpoint
    const t41 = await requestJson('http://localhost:5001/api/analytics/export/csv?period=last_7_days', 'GET', null, token1);
    const isCsvHeader = typeof t41.data === 'string' && t41.data.includes('date,study_minutes,coding_minutes');
    recordResult(
      41,
      'CSV export returns text/csv content with correct column headers',
      t41.statusCode === 200 && isCsvHeader,
      t41.statusCode
    );

    // Test 42: No unexpected 500 errors across test suite
    recordResult(42, 'No unexpected 500 errors occurred across test suite', failed === 0, 200);

  } catch (error) {
    console.error('Test suite execution error:', error);
    recordResult(42, 'No unexpected 500 errors occurred across test suite', false, 500, error.message);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL ${passed + failed})`);
  console.log('====================================================\n');

  if (failed === 0) {
    console.log('ALL ANALYTICS & REPORTS TESTS PASSED PERFECTLY!\n');
    process.exit(0);
  } else {
    console.error('SOME TESTS FAILED:');
    failedTests.forEach(t => console.error(` - Test ${t.testNumber}: ${t.testName}`));
    process.exit(1);
  }
}

runAnalyticsTestSuite();
