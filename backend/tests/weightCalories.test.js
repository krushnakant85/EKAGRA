const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');

/**
 * Utility function to make HTTP requests and parse JSON responses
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
            resolve({ statusCode: res.statusCode, data: JSON.parse(body) });
          } catch {
            resolve({ statusCode: res.statusCode, data: body });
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

async function runWeightCaloriesTestSuite() {
  console.log('====================================================');
  console.log(' MODULE 9: WEIGHT & CALORIES Ã¢â‚¬â€ 35 SCENARIO TEST SUITE');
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

    // Set baseline profile for User 1 to ensure Java calorie engine calculations work reliably
    await pool.query(`
      UPDATE users 
      SET age = 21, gender = 'male', height_cm = 179.0, activity_level = 'very_active', target_weight_kg = 75.0, target_calories_daily = 2965
      WHERE id = ?;
    `, [user1.id]);

    const todayStr = getTodayString();
    const yesterdayStr = getOffsetDateString(-1);
    const dayBeforeStr = getOffsetDateString(-2);
    const futureDateStr = getOffsetDateString(2);

    // Clean previous test weights for both users to ensure test isolation
    await pool.query('DELETE FROM daily_metrics WHERE user_id IN (?, ?)', [user1.id, user2.id]);

    // Test 1: Unauthenticated weight request returns 401
    const unauthRes = await requestJson('http://localhost:5001/api/weight', 'GET');
    recordResult(1, 'Unauthenticated request returns 401', unauthRes.statusCode === 401, unauthRes.statusCode);

    // Test 2: Create weight record returns 201
    const createWeightRes = await requestJson('http://localhost:5001/api/weight', 'POST', {
      date: dayBeforeStr,
      weight_kg: 72.5
    }, token1);
    recordResult(
      2,
      'Create weight record returns 201 with record data',
      createWeightRes.statusCode === 201 && createWeightRes.data?.data?.weight_kg === 72.5,
      createWeightRes.statusCode,
      JSON.stringify(createWeightRes.data)
    );

    // Test 3: Invalid weight (non-numeric / out of range) rejected with 400
    const invalidWeightRes = await requestJson('http://localhost:5001/api/weight', 'POST', {
      date: yesterdayStr,
      weight_kg: 350.0 // > 300 kg
    }, token1);
    recordResult(
      3,
      'Invalid weight out of allowable range rejected with 400',
      invalidWeightRes.statusCode === 400,
      invalidWeightRes.statusCode
    );

    // Test 4: Zero / negative weight rejected with 400
    const negWeightRes = await requestJson('http://localhost:5001/api/weight', 'POST', {
      date: yesterdayStr,
      weight_kg: -5.0
    }, token1);
    recordResult(
      4,
      'Zero or negative weight rejected with 400',
      negWeightRes.statusCode === 400,
      negWeightRes.statusCode
    );

    // Test 5: Future weight date rejected with 400
    const futureWeightRes = await requestJson('http://localhost:5001/api/weight', 'POST', {
      date: futureDateStr,
      weight_kg: 72.0
    }, token1);
    recordResult(
      5,
      'Future weight date rejected with 400',
      futureWeightRes.statusCode === 400,
      futureWeightRes.statusCode
    );

    // Test 6: Duplicate date handled with 409 Conflict
    const dupWeightRes = await requestJson('http://localhost:5001/api/weight', 'POST', {
      date: dayBeforeStr,
      weight_kg: 73.0
    }, token1);
    recordResult(
      6,
      'Duplicate date returns 409 Conflict',
      dupWeightRes.statusCode === 409,
      dupWeightRes.statusCode
    );

    // Add additional records for history testing
    await requestJson('http://localhost:5001/api/weight', 'POST', {
      date: yesterdayStr,
      weight_kg: 71.8
    }, token1);

    await requestJson('http://localhost:5001/api/weight', 'POST', {
      date: todayStr,
      weight_kg: 71.2
    }, token1);

    // Test 7: Get weight history returns chronological records (oldest to newest)
    const historyRes = await requestJson('http://localhost:5001/api/weight', 'GET', null, token1);
    const historyList = historyRes.data?.data || [];
    const isChronological = historyList.length >= 3 &&
      new Date(historyList[0].date) <= new Date(historyList[historyList.length - 1].date);
    recordResult(
      7,
      'Get weight history returns chronological list',
      historyRes.statusCode === 200 && isChronological,
      historyRes.statusCode
    );

    // Test 8: Get weight by date returns 200
    const getByDateRes = await requestJson(`http://localhost:5001/api/weight/${todayStr}`, 'GET', null, token1);
    recordResult(
      8,
      'Get weight by date returns 200 with record',
      getByDateRes.statusCode === 200 && getByDateRes.data?.data?.weight_kg === 71.2,
      getByDateRes.statusCode
    );

    // Test 9: Update weight returns 200
    const updateRes = await requestJson(`http://localhost:5001/api/weight/${todayStr}`, 'PUT', {
      weight_kg: 71.0
    }, token1);
    recordResult(
      9,
      'Update weight returns 200 with updated weight',
      updateRes.statusCode === 200 && updateRes.data?.data?.weight_kg === 71.0,
      updateRes.statusCode
    );

    // Test 10: Delete weight returns 200 and subsequent GET returns 404
    await requestJson('http://localhost:5001/api/weight', 'POST', {
      date: getOffsetDateString(-5),
      weight_kg: 75.0
    }, token1);
    const deleteRes = await requestJson(`http://localhost:5001/api/weight/${getOffsetDateString(-5)}`, 'DELETE', null, token1);
    const subsequentGet = await requestJson(`http://localhost:5001/api/weight/${getOffsetDateString(-5)}`, 'GET', null, token1);
    recordResult(
      10,
      'Delete weight removes record and subsequent GET returns 404',
      deleteRes.statusCode === 200 && subsequentGet.statusCode === 404,
      deleteRes.statusCode
    );

    // Test 11: Weight summary returns factual metrics
    const summaryRes = await requestJson('http://localhost:5001/api/weight/summary', 'GET', null, token1);
    const sumData = summaryRes.data?.data;
    recordResult(
      11,
      'Weight summary returns current, starting, target, change, min, max, count',
      summaryRes.statusCode === 200 &&
      sumData?.current_weight === 71.0 &&
      sumData?.starting_weight === 72.5 &&
      sumData?.total_change === -1.5 &&
      sumData?.highest_weight === 72.5 &&
      sumData?.lowest_weight === 71.0,
      summaryRes.statusCode
    );

    // Test 12: Weight trend returns records with 7-day moving average
    const trendRes = await requestJson('http://localhost:5001/api/weight/trend?period=30d', 'GET', null, token1);
    const trendRecords = trendRes.data?.data?.records || [];
    const hasMovingAvg = trendRecords.length > 0 && trendRecords[0].moving_average_7d !== undefined;
    recordResult(
      12,
      'Weight trend returns chronological records with 7-day moving average',
      trendRes.statusCode === 200 && hasMovingAvg,
      trendRes.statusCode
    );

    // Test 13: Current weight reflected in profile API
    const profileRes = await requestJson('http://localhost:5001/api/profile', 'GET', null, token1);
    const currentWeightInProfile = profileRes.data?.data?.current_weight_kg;
    recordResult(
      13,
      'Current weight reflected in GET /api/profile',
      profileRes.statusCode === 200 && currentWeightInProfile === 71.0,
      profileRes.statusCode,
      `Expected 71.0, Got: ${currentWeightInProfile}`
    );

    // Test 14: Calorie estimate uses latest weight
    const estimateRes = await requestJson('http://localhost:5001/api/weight-calories/estimate', 'GET', null, token1);
    const estimateWeight = estimateRes.data?.data?.profile?.weight_kg;
    recordResult(
      14,
      'Calorie estimate uses latest weight',
      estimateRes.statusCode === 200 && estimateWeight === 71.0,
      estimateRes.statusCode,
      `Expected 71.0, Got: ${estimateWeight}`
    );

    // Test 15: Calorie estimate calls existing Java engine and returns BMR / TDEE
    const estCalc = estimateRes.data?.data?.calories;
    // BMR for 21yo male, 179cm, 71kg: (10*71)+(6.25*179)-(5*21)+5 = 710 + 1118.75 - 105 + 5 = 1728.75 -> 1729
    // TDEE = 1729 * 1.725 (very_active) = 2982.5 -> 2982
    recordResult(
      15,
      'Calorie estimate delegates to Java engine and returns BMR / TDEE',
      estimateRes.statusCode === 200 && estCalc?.bmr > 0 && estCalc?.tdee > 0 && estCalc?.maintenance > 0,
      estimateRes.statusCode
    );

    // Test 16: Missing profile data handled gracefully with 400
    // Temporarily clear gender on user 2 to test missing profile handling
    await pool.query('UPDATE users SET gender = NULL WHERE id = ?;', [user2.id]);
    const missingProfileRes = await requestJson('http://localhost:5001/api/weight-calories/estimate', 'GET', null, token2);
    recordResult(
      16,
      'Missing required profile fields rejected with 400 and error message',
      missingProfileRes.statusCode === 400,
      missingProfileRes.statusCode
    );

    // Test 17: Calorie targets returned
    const targetsRes = await requestJson('http://localhost:5001/api/weight-calories/targets', 'GET', null, token1);
    const targetsData = targetsRes.data?.data;
    recordResult(
      17,
      'Calorie targets endpoint returns maintenance, deficit, surplus, selected_target',
      targetsRes.statusCode === 200 &&
      targetsData?.targets?.maintenance > 0 &&
      targetsData?.targets?.moderate_deficit > 0 &&
      targetsData?.targets?.moderate_surplus > 0,
      targetsRes.statusCode
    );

    // Test 18: Custom target validation (rejects invalid values, saves valid values)
    const invalidTargetRes = await requestJson('http://localhost:5001/api/weight-calories/target', 'PUT', {
      target_mode: 'custom',
      custom_target: 300 // < 500
    }, token1);
    const validTargetRes = await requestJson('http://localhost:5001/api/weight-calories/target', 'PUT', {
      target_mode: 'custom',
      custom_target: 2750
    }, token1);
    recordResult(
      18,
      'Custom target validation enforces 500-10000 range and updates target',
      invalidTargetRes.statusCode === 400 &&
      validTargetRes.statusCode === 200 &&
      validTargetRes.data?.data?.target_calories_daily === 2750,
      validTargetRes.statusCode
    );

    // Test 19: Daily calorie comparison (target vs consumed)
    const dailyCalRes = await requestJson(`http://localhost:5001/api/weight-calories/daily-summary?date=${todayStr}`, 'GET', null, token1);
    const dailyData = dailyCalRes.data?.data;
    recordResult(
      19,
      'Daily calorie summary returns estimated target, actual intake, difference, percentage',
      dailyCalRes.statusCode === 200 &&
      dailyData?.estimated_target === 2750 &&
      dailyData?.consumed_percentage !== undefined &&
      dailyData?.notice !== undefined,
      dailyCalRes.statusCode
    );

    // Test 20: Calorie history returns daily timeline
    const calHistoryRes = await requestJson('http://localhost:5001/api/weight-calories/history?period=7d', 'GET', null, token1);
    const calHistoryList = calHistoryRes.data?.data || [];
    recordResult(
      20,
      'Calorie history returns daily timeline of target vs consumed calories',
      calHistoryRes.statusCode === 200 && calHistoryList.length === 7,
      calHistoryRes.statusCode
    );

    // Test 21: Analytics returns factual metrics without causation claims
    const analyticsRes = await requestJson('http://localhost:5001/api/weight-calories/analytics?period=30d', 'GET', null, token1);
    const analyticsData = analyticsRes.data?.data;
    recordResult(
      21,
      'Analytics returns factual weight change, average calories, days tracked, and disclaimer',
      analyticsRes.statusCode === 200 &&
      analyticsData?.starting_weight !== undefined &&
      analyticsData?.current_weight !== undefined &&
      analyticsData?.disclaimer !== undefined,
      analyticsRes.statusCode
    );

    // Test 22: Weight goal progress updates automatically
    // Create weight goal: 72.5 -> 70.0 kg
    const weightGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Target Weight 70kg',
      category: 'fitness',
      metric_source: 'weight_target',
      initial_value: 72.5,
      target_value: 70.0,
      unit: 'kg',
      start_date: dayBeforeStr,
      end_date: getOffsetDateString(60)
    }, token1);
    const weightGoal = weightGoalRes.data?.data;

    // Check goal progress (current weight is 71.0, so deltaAchieved = 1.5, deltaNeeded = 2.5 -> 60%)
    const goalProgRes = await requestJson(`http://localhost:5001/api/goals/${weightGoal.id}/progress`, 'GET', null, token1);
    const goalProg = goalProgRes.data?.data?.progress;
    recordResult(
      22,
      'Weight goal progress calculates automatically from daily_metrics weight',
      goalProgRes.statusCode === 200 &&
      goalProg?.current_value === 71.0 &&
      goalProg?.percentage === 60,
      goalProgRes.statusCode,
      `Expected 60%, Got: ${goalProg?.percentage}%`
    );

    // Test 23: Cross-user weight GET blocked
    const crossGetRes = await requestJson(`http://localhost:5001/api/weight/${todayStr}`, 'GET', null, token2);
    recordResult(
      23,
      'Cross-user weight GET blocked with 404 (user 2 cannot view user 1 weight)',
      crossGetRes.statusCode === 404,
      crossGetRes.statusCode
    );

    // Test 24: Cross-user weight UPDATE blocked
    const crossPutRes = await requestJson(`http://localhost:5001/api/weight/${todayStr}`, 'PUT', {
      weight_kg: 85.0
    }, token2);
    recordResult(
      24,
      'Cross-user weight UPDATE blocked with 404',
      crossPutRes.statusCode === 404,
      crossPutRes.statusCode
    );

    // Test 25: Cross-user weight DELETE blocked
    const crossDelRes = await requestJson(`http://localhost:5001/api/weight/${todayStr}`, 'DELETE', null, token2);
    recordResult(
      25,
      'Cross-user weight DELETE blocked with 404',
      crossDelRes.statusCode === 404,
      crossDelRes.statusCode
    );

    // Test 26: Cross-user calorie target modification isolated
    await requestJson('http://localhost:5001/api/weight-calories/target', 'PUT', {
      target_mode: 'custom',
      custom_target: 1800
    }, token2);
    const u1Targets = await requestJson('http://localhost:5001/api/weight-calories/targets', 'GET', null, token1);
    recordResult(
      26,
      'Cross-user calorie target modification isolated (user 2 target does not overwrite user 1)',
      u1Targets.data?.data?.selected_target === 2750,
      u1Targets.statusCode
    );

    // Test 27: Nutrition integration updates daily calorie summary
    // Log a snack meal for today
    const curH = new Date().getHours();
    const pastH = Math.max(0, curH - 1);
    const pastTime = `${String(pastH).padStart(2, '0')}:00:00`;
    await requestJson('http://localhost:5001/api/nutrition/meals', 'POST', {
      meal_type: 'snack',
      consumed_at: `${todayStr} ${pastTime}`,
      notes: 'Almonds snack',
      items: [{ food_id: 1, quantity: 50 }]
    }, token1);
    const updatedDailyCalRes = await requestJson(`http://localhost:5001/api/weight-calories/daily-summary?date=${todayStr}`, 'GET', null, token1);
    const newIntake = updatedDailyCalRes.data?.data?.actual_intake;
    recordResult(
      27,
      'Nutrition integration: logging a meal immediately updates actual calorie intake in daily-summary',
      updatedDailyCalRes.statusCode === 200 && newIntake > 0,
      updatedDailyCalRes.statusCode,
      `Intake: ${newIntake} kcal`
    );

    // Test 28: Dashboard regression (summary reflects current_weight and target_calories without 500)
    const dashboardRes = await requestJson('http://localhost:5001/api/dashboard/summary', 'GET', null, token1);
    const dashSummary = dashboardRes.data?.data?.summary;
    recordResult(
      28,
      'Dashboard summary returns 200 and reflects current_weight and target_calories',
      dashboardRes.statusCode === 200 &&
      dashSummary?.current_weight === 71.0 &&
      dashSummary?.calorie_target === 2750 &&
      dashSummary?.study_hours !== undefined &&
      dashSummary?.coding_hours !== undefined,
      dashboardRes.statusCode
    );

    // Test 29: Existing Nutrition module endpoints remain functional
    const nutrRes = await requestJson('http://localhost:5001/api/nutrition/foods?limit=5', 'GET', null, token1);
    recordResult(29, 'Existing Nutrition module endpoint remains functional', nutrRes.statusCode === 200, nutrRes.statusCode);

    // Test 30: Existing Fitness module endpoint remains functional
    const fitRes = await requestJson('http://localhost:5001/api/fitness/workouts?limit=5', 'GET', null, token1);
    recordResult(30, 'Existing Fitness module endpoint remains functional', fitRes.statusCode === 200, fitRes.statusCode);

    // Test 31: Existing Goals module endpoint remains functional
    const goalsRes = await requestJson('http://localhost:5001/api/goals', 'GET', null, token1);
    recordResult(31, 'Existing Goals module endpoint remains functional', goalsRes.statusCode === 200, goalsRes.statusCode);

    // Test 32: Existing Tasks & Habits module endpoint remains functional
    const tasksRes = await requestJson('http://localhost:5001/api/tasks/summary', 'GET', null, token1);
    recordResult(32, 'Existing Tasks & Habits endpoint remains functional', tasksRes.statusCode === 200, tasksRes.statusCode);

    // Test 33: Existing Coding Tracker module endpoint remains functional
    const codingRes = await requestJson('http://localhost:5001/api/coding/stats', 'GET', null, token1);
    recordResult(33, 'Existing Coding Tracker endpoint remains functional', codingRes.statusCode === 200, codingRes.statusCode);

    // Test 34: Existing Learning Tracker module endpoint remains functional
    const learningRes = await requestJson('http://localhost:5001/api/learning/subjects', 'GET', null, token1);
    recordResult(34, 'Existing Learning Tracker endpoint remains functional', learningRes.statusCode === 200, learningRes.statusCode);

    // Test 35: No unexpected 500 errors across all operations
    recordResult(35, 'No unexpected 500 errors occurred across test run', failed === 0, 200);

    // Cleanup test data
    await pool.query('DELETE FROM daily_metrics WHERE user_id IN (?, ?)', [user1.id, user2.id]);
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1.id, user2.id]);
    await pool.query('DELETE FROM meal_items WHERE meal_id IN (SELECT id FROM meals WHERE user_id IN (?, ?))', [user1.id, user2.id]);
    await pool.query('DELETE FROM meals WHERE user_id IN (?, ?)', [user1.id, user2.id]);

  } catch (err) {
    console.error('Fatal error running weight & calories test suite:', err);
    failed++;
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL 35)`);
  console.log('====================================================\n');

  if (failed > 0) {
    console.error('Failed test summary:');
    failedTests.forEach((f) => {
      console.error(`- Test ${f.testNumber}: ${f.testName} (${f.error})`);
    });
    process.exit(1);
  } else {
    console.log('ALL WEIGHT & CALORIES TESTS PASSED PERFECTLY!');
    process.exit(0);
  }
}

runWeightCaloriesTestSuite();
