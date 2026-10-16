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

async function runTimelineTestSuite() {
  console.log('====================================================');
  console.log(' MODULE 11: PERSONAL ACTIVITY TIMELINE Ã¢â‚¬â€ 46 SCENARIO TEST SUITE');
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
    const validTimeStr = `${todayStr} ${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}:${String(new Date().getSeconds()).padStart(2, '0')}`;

    // Initial rebuild to seed timeline from existing user records
    await requestJson('http://localhost:5001/api/timeline/rebuild', 'POST', null, token1);

    // Test 1: Unauthenticated list returns 401
    const res1 = await requestJson('http://localhost:5001/api/timeline', 'GET');
    recordResult(1, 'Unauthenticated list returns 401', res1.statusCode === 401, res1.statusCode);

    // Test 2: Authenticated timeline list returns 200
    const res2 = await requestJson('http://localhost:5001/api/timeline', 'GET', null, token1);
    recordResult(
      2,
      'Authenticated timeline list returns 200',
      res2.statusCode === 200 && res2.data?.success === true && Array.isArray(res2.data?.data?.items),
      res2.statusCode
    );

    // Test 3: Timeline ordered newest first
    const items3 = res2.data?.data?.items || [];
    let isOrderedDesc = true;
    for (let i = 0; i < items3.length - 1; i++) {
      const t1 = new Date(items3[i].occurred_at || items3[i].timestamp).getTime();
      const t2 = new Date(items3[i + 1].occurred_at || items3[i + 1].timestamp).getTime();
      if (t1 < t2) {
        isOrderedDesc = false;
        break;
      }
    }
    recordResult(3, 'Timeline ordered newest first', isOrderedDesc);

    // Test 4: Pagination works
    const res4 = await requestJson('http://localhost:5001/api/timeline?page=1&limit=2', 'GET', null, token1);
    recordResult(
      4,
      'Pagination works',
      res4.statusCode === 200 &&
        res4.data?.data?.pagination?.page === 1 &&
        res4.data?.data?.pagination?.limit === 2 &&
        res4.data?.data?.items?.length <= 2,
      res4.statusCode
    );

    // Test 5: Limit enforced
    const res5 = await requestJson('http://localhost:5001/api/timeline?limit=3', 'GET', null, token1);
    recordResult(
      5,
      'Limit enforced',
      res5.statusCode === 200 && res5.data?.data?.pagination?.limit === 3 && res5.data?.data?.items?.length <= 3,
      res5.statusCode
    );

    // Test 6: Maximum limit enforced (> 100 rejected with 400)
    const res6 = await requestJson('http://localhost:5001/api/timeline?limit=150', 'GET', null, token1);
    recordResult(6, 'Maximum limit enforced', res6.statusCode === 400, res6.statusCode);

    // Test 7: Activity type filter
    const res7 = await requestJson('http://localhost:5001/api/timeline?activity_type=study', 'GET', null, token1);
    const studyItems = res7.data?.data?.items || [];
    const allStudy = studyItems.every((it) => it.activity_type === 'study');
    recordResult(7, 'Activity type filter', res7.statusCode === 200 && allStudy, res7.statusCode);

    // Test 8: Invalid activity type rejected
    const res8 = await requestJson('http://localhost:5001/api/timeline?activity_type=invalid_type_xyz', 'GET', null, token1);
    recordResult(8, 'Invalid activity type rejected', res8.statusCode === 400, res8.statusCode);

    // Test 9: Start date filter
    const res9 = await requestJson(`http://localhost:5001/api/timeline?start_date=${yesterdayStr}`, 'GET', null, token1);
    recordResult(9, 'Start date filter', res9.statusCode === 200 && Array.isArray(res9.data?.data?.items), res9.statusCode);

    // Test 10: End date filter
    const res10 = await requestJson(`http://localhost:5001/api/timeline?end_date=${todayStr}`, 'GET', null, token1);
    recordResult(10, 'End date filter', res10.statusCode === 200 && Array.isArray(res10.data?.data?.items), res10.statusCode);

    // Test 11: Custom date range
    const res11 = await requestJson(
      `http://localhost:5001/api/timeline?start_date=${yesterdayStr}&end_date=${todayStr}`,
      'GET',
      null,
      token1
    );
    recordResult(11, 'Custom date range', res11.statusCode === 200 && Array.isArray(res11.data?.data?.items), res11.statusCode);

    // Test 12: Invalid date rejected
    const res12 = await requestJson('http://localhost:5001/api/timeline?start_date=not-a-date', 'GET', null, token1);
    recordResult(12, 'Invalid date rejected', res12.statusCode === 400, res12.statusCode);

    // Test 13: start_date > end_date rejected
    const res13 = await requestJson(
      `http://localhost:5001/api/timeline?start_date=${todayStr}&end_date=${yesterdayStr}`,
      'GET',
      null,
      token1
    );
    recordResult(13, 'start_date > end_date rejected', res13.statusCode === 400, res13.statusCode);

    // Test 14: Search works
    // Create a manual system event with a unique search keyword
    const searchToken = `SecretKeyword_${Date.now()}`;
    await requestJson(
      'http://localhost:5001/api/timeline',
      'POST',
      {
        activity_type: 'system',
        title: `System Alert ${searchToken}`,
        summary: 'Maintenance completed'
      },
      token1
    );

    const res14 = await requestJson(`http://localhost:5001/api/timeline?search=${searchToken}`, 'GET', null, token1);
    const searchFound = res14.data?.data?.items?.some((it) => it.title.includes(searchToken));
    recordResult(14, 'Search works', res14.statusCode === 200 && searchFound, res14.statusCode);

    // Test 15: Single event retrieval
    const testEvent = res14.data?.data?.items?.[0];
    const res15 = await requestJson(`http://localhost:5001/api/timeline/${testEvent.id}`, 'GET', null, token1);
    recordResult(15, 'Single event retrieval', res15.statusCode === 200 && res15.data?.data?.id === testEvent.id, res15.statusCode);

    // Test 16: Missing event returns 404
    const res16 = await requestJson('http://localhost:5001/api/timeline/999999999', 'GET', null, token1);
    recordResult(16, 'Missing event returns 404', res16.statusCode === 404, res16.statusCode);

    // Test 17: Cross-user event access blocked
    const res17 = await requestJson(`http://localhost:5001/api/timeline/${testEvent.id}`, 'GET', null, token2);
    recordResult(17, 'Cross-user event access blocked', res17.statusCode === 404, res17.statusCode);

    // Test 18: Delete timeline event
    const res18 = await requestJson(`http://localhost:5001/api/timeline/${testEvent.id}`, 'DELETE', null, token1);
    recordResult(18, 'Delete timeline event', res18.statusCode === 200, res18.statusCode);

    // Test 19: Deleting timeline event does not delete source activity
    // Create a workout, verify timeline event created, delete timeline event, verify workout still exists in workouts table!
    const workoutTitle = `Workout Source Check ${Date.now()}`;
    const workoutRes = await requestJson(
      'http://localhost:5001/api/fitness/workouts',
      'POST',
      {
        title: workoutTitle,
        workout_type: 'strength',
        duration_minutes: 45,
        calories_burned: 300,
        performed_at: validTimeStr
      },
      token1
    );
    const workoutId = workoutRes.data?.data?.workout?.id || workoutRes.data?.data?.id;
    // Find timeline event for this workout
    const findTL = await requestJson(`http://localhost:5001/api/timeline?search=${encodeURIComponent(workoutTitle)}`, 'GET', null, token1);
    const workoutTLEvent = findTL.data?.data?.items?.find((it) => it.reference_id === workoutId || it.title.includes(workoutTitle));
    let sourceRemains = false;
    if (workoutTLEvent) {
      await requestJson(`http://localhost:5001/api/timeline/${workoutTLEvent.id}`, 'DELETE', null, token1);
      // Verify source workout is still accessible
      const checkWorkout = await requestJson(`http://localhost:5001/api/fitness/workouts/${workoutId}`, 'GET', null, token1);
      const retrievedId = checkWorkout.data?.data?.workout?.id || checkWorkout.data?.data?.id;
      sourceRemains = checkWorkout.statusCode === 200 && retrievedId === workoutId;
    }
    recordResult(19, 'Deleting timeline event does not delete source activity', sourceRemains);

    // Test 20: Daily timeline returns chronological order
    const res20 = await requestJson(`http://localhost:5001/api/timeline/day/${todayStr}`, 'GET', null, token1);
    let chronoOrder = true;
    const dayItems = res20.data?.data?.items || [];
    for (let i = 0; i < dayItems.length - 1; i++) {
      const t1 = new Date(dayItems[i].occurred_at || dayItems[i].timestamp).getTime();
      const t2 = new Date(dayItems[i + 1].occurred_at || dayItems[i + 1].timestamp).getTime();
      if (t1 > t2) {
        chronoOrder = false;
        break;
      }
    }
    recordResult(20, 'Daily timeline returns chronological order', res20.statusCode === 200 && chronoOrder, res20.statusCode);

    // Test 21: Empty day handled correctly
    const res21 = await requestJson(`http://localhost:5001/api/timeline/day/2010-01-01`, 'GET', null, token1);
    recordResult(
      21,
      'Empty day handled correctly',
      res21.statusCode === 200 && res21.data?.data?.date === '2010-01-01' && Array.isArray(res21.data?.data?.items) && res21.data?.data?.items.length === 0,
      res21.statusCode
    );

    // Test 22: Daily summary works
    const res22 = await requestJson(`http://localhost:5001/api/timeline/summary?period=today`, 'GET', null, token1);
    recordResult(
      22,
      'Daily summary works',
      res22.statusCode === 200 &&
        typeof res22.data?.data?.total_events === 'number' &&
        Array.isArray(res22.data?.data?.breakdown),
      res22.statusCode
    );

    // Test 23: Study event automatically created
    const studyRes = await requestJson(
      'http://localhost:5001/api/learning/study-sessions',
      'POST',
      {
        session_type: 'quick_entry',
        started_at: `${todayStr}T09:00:00`,
        ended_at: `${todayStr}T10:00:00`,
        notes: 'Study timeline test'
      },
      token1
    );
    const studyId = studyRes.data?.data?.id;
    const tlAfterStudy = await requestJson('http://localhost:5001/api/timeline?activity_type=study', 'GET', null, token1);
    const studyEventFound = tlAfterStudy.data?.data?.items?.some((it) => it.reference_id === studyId);
    recordResult(23, 'Study event automatically created', studyEventFound);

    // Test 24: Coding event automatically created
    const codingRes = await requestJson(
      'http://localhost:5001/api/coding/logs',
      'POST',
      {
        platform: 'LeetCode',
        topic_tag: 'Arrays',
        problems_solved: 3,
        easy_count: 2,
        medium_count: 1,
        hard_count: 0,
        coding_minutes: 45,
        logged_date: todayStr
      },
      token1
    );
    const codingId = codingRes.data?.data?.id;
    const tlAfterCoding = await requestJson('http://localhost:5001/api/timeline?activity_type=coding', 'GET', null, token1);
    const codingEventFound = tlAfterCoding.data?.data?.items?.some((it) => it.reference_id === codingId);
    recordResult(24, 'Coding event automatically created', codingEventFound);

    // Test 25: Task completion event automatically created
    const taskCreateRes = await requestJson(
      'http://localhost:5001/api/tasks',
      'POST',
      {
        title: `Task for timeline ${Date.now()}`,
        category: 'academic',
        priority: 'high'
      },
      token1
    );
    const taskId = taskCreateRes.data?.data?.id;
    await requestJson(`http://localhost:5001/api/tasks/${taskId}/complete`, 'POST', null, token1);
    const tlAfterTask = await requestJson('http://localhost:5001/api/timeline?activity_type=task', 'GET', null, token1);
    const taskEventFound = tlAfterTask.data?.data?.items?.some((it) => it.reference_id === taskId);
    recordResult(25, 'Task completion event automatically created', taskEventFound);

    // Test 26: Habit completion event automatically created
    const habitCreateRes = await requestJson(
      'http://localhost:5001/api/habits',
      'POST',
      {
        title: `Habit for timeline ${Date.now()}`,
        frequency: 'daily',
        target_days_per_week: 7
      },
      token1
    );
    const habitId = habitCreateRes.data?.data?.id;
    const habitLogRes = await requestJson(`http://localhost:5001/api/habits/${habitId}/log`, 'POST', { log_date: todayStr }, token1);
    const habitLogId = habitLogRes.data?.data?.id;
    const tlAfterHabit = await requestJson('http://localhost:5001/api/timeline?activity_type=habit', 'GET', null, token1);
    const habitEventFound = tlAfterHabit.data?.data?.items?.some((it) => it.reference_id === habitLogId);
    recordResult(26, 'Habit completion event automatically created', habitEventFound);

    // Test 27: Workout event automatically created
    const workoutRes2 = await requestJson(
      'http://localhost:5001/api/fitness/workouts',
      'POST',
      {
        title: `Auto Workout ${Date.now()}`,
        workout_type: 'cardio',
        duration_minutes: 30,
        calories_burned: 250,
        performed_at: validTimeStr
      },
      token1
    );
    const workoutId2 = workoutRes2.data?.data?.workout?.id || workoutRes2.data?.data?.id;
    const tlAfterWorkout = await requestJson('http://localhost:5001/api/timeline?activity_type=workout', 'GET', null, token1);
    const workoutEventFound = tlAfterWorkout.data?.data?.items?.some((it) => it.reference_id === workoutId2);
    recordResult(27, 'Workout event automatically created', workoutEventFound);

    // Test 28: Meal event automatically created
    const mealRes = await requestJson(
      'http://localhost:5001/api/nutrition/meals',
      'POST',
      {
        meal_type: 'breakfast',
        consumed_at: validTimeStr
      },
      token1
    );
    const mealId = mealRes.data?.data?.id;
    const tlAfterMeal = await requestJson('http://localhost:5001/api/timeline?activity_type=meal', 'GET', null, token1);
    const mealEventFound = tlAfterMeal.data?.data?.items?.some((it) => it.reference_id === mealId);
    recordResult(28, 'Meal event automatically created', mealEventFound);

    // Test 29: Weight event automatically created
    // Use an unrecorded date so logWeight succeeds
    const weightDate = getOffsetDateString(-2);
    // Delete existing weight if any
    try {
      await requestJson(`http://localhost:5001/api/weight-calories/weight/${weightDate}`, 'DELETE', null, token1);
    } catch {}
    const weightRes = await requestJson(
      'http://localhost:5001/api/weight-calories/weight',
      'POST',
      {
        date: weightDate,
        weight_kg: 72.5
      },
      token1
    );
    const tlAfterWeight = await requestJson('http://localhost:5001/api/timeline?activity_type=weight', 'GET', null, token1);
    const weightEventFound = tlAfterWeight.data?.data?.items?.some((it) => it.title.includes('72.5'));
    recordResult(29, 'Weight event automatically created', weightEventFound);

    // Test 30: Goal state event automatically created
    const goalRes = await requestJson(
      'http://localhost:5001/api/goals',
      'POST',
      {
        title: `Goal Timeline Test ${Date.now()}`,
        category: 'academic',
        metric_source: 'study_hours_total',
        target_value: 50,
        unit: 'hours',
        start_date: todayStr,
        target_date: getOffsetDateString(30)
      },
      token1
    );
    const goalId = goalRes.data?.data?.id;
    const tlAfterGoal = await requestJson('http://localhost:5001/api/timeline?activity_type=goal', 'GET', null, token1);
    const goalEventFound = tlAfterGoal.data?.data?.items?.some((it) => it.reference_id === goalId && it.event_action === 'created');
    recordResult(30, 'Goal state event automatically created', goalEventFound);

    // Test 31: Duplicate events prevented
    // Attempting to log the same event action for same entity should not create duplicate row
    const [rowsBefore] = await pool.query(
      'SELECT COUNT(*) AS c FROM activity_timeline WHERE user_id = ? AND activity_type = "goal" AND reference_id = ? AND event_action = "created"',
      [user1.id, goalId]
    );
    // Re-call rebuild to test deduplication
    await requestJson('http://localhost:5001/api/timeline/rebuild', 'POST', null, token1);
    const [rowsAfter] = await pool.query(
      'SELECT COUNT(*) AS c FROM activity_timeline WHERE user_id = ? AND activity_type = "goal" AND reference_id = ? AND event_action = "created"',
      [user1.id, goalId]
    );
    recordResult(31, 'Duplicate events prevented', rowsBefore[0].c === 1 && rowsAfter[0].c === 1);

    // Test 32: Goal progress recalculation does not create noisy duplicate events
    await requestJson(`http://localhost:5001/api/goals/${goalId}`, 'GET', null, token1);
    const [rowsGoalEvents] = await pool.query(
      'SELECT COUNT(*) AS c FROM activity_timeline WHERE user_id = ? AND activity_type = "goal" AND reference_id = ?',
      [user1.id, goalId]
    );
    recordResult(32, 'Goal progress recalculation does not create noisy duplicate events', rowsGoalEvents[0].c === 1);

    // Test 33: Weight update does not create duplicate timeline event
    await requestJson(
      `http://localhost:5001/api/weight-calories/weight/${weightDate}`,
      'PUT',
      { weight_kg: 73.0 },
      token1
    );
    const [weightEvents] = await pool.query(
      'SELECT COUNT(*) AS c FROM activity_timeline WHERE user_id = ? AND activity_type = "weight" AND DATE(timestamp) = ?',
      [user1.id, weightDate]
    );
    recordResult(33, 'Weight update does not create duplicate timeline event', weightEvents[0].c === 1);

    // Test 34: Meal item update does not create duplicate meal events
    // Add food item to meal
    const foodListRes = await requestJson('http://localhost:5001/api/nutrition/foods?limit=1', 'GET', null, token1);
    const foodItem = foodListRes.data?.data?.items?.[0];
    if (foodItem && mealId) {
      await requestJson(
        `http://localhost:5001/api/nutrition/meals/${mealId}/items`,
        'POST',
        { food_id: foodItem.id, quantity: 150 },
        token1
      );
    }
    const [mealEvents] = await pool.query(
      'SELECT COUNT(*) AS c FROM activity_timeline WHERE user_id = ? AND activity_type = "meal" AND reference_id = ?',
      [user1.id, mealId]
    );
    recordResult(34, 'Meal item update does not create duplicate meal events', mealEvents[0].c === 1);

    // Test 35: Rebuild/backfill is idempotent
    const [beforeRebuild] = await pool.query('SELECT COUNT(*) AS c FROM activity_timeline WHERE user_id = ?', [user1.id]);
    const rebuild1 = await requestJson('http://localhost:5001/api/timeline/rebuild', 'POST', null, token1);
    const [midRebuild] = await pool.query('SELECT COUNT(*) AS c FROM activity_timeline WHERE user_id = ?', [user1.id]);
    const rebuild2 = await requestJson('http://localhost:5001/api/timeline/rebuild', 'POST', null, token1);
    const [afterRebuild] = await pool.query('SELECT COUNT(*) AS c FROM activity_timeline WHERE user_id = ?', [user1.id]);
    recordResult(
      35,
      'Rebuild/backfill is idempotent',
      rebuild1.statusCode === 200 &&
        rebuild2.statusCode === 200 &&
        midRebuild[0].c === afterRebuild[0].c &&
        midRebuild[0].c >= beforeRebuild[0].c
    );

    // Test 36: Cross-user rebuild isolation
    const [u2Before] = await pool.query('SELECT COUNT(*) AS c FROM activity_timeline WHERE user_id = ?', [user2.id]);
    await requestJson('http://localhost:5001/api/timeline/rebuild', 'POST', null, token1);
    const [u2After] = await pool.query('SELECT COUNT(*) AS c FROM activity_timeline WHERE user_id = ?', [user2.id]);
    recordResult(36, 'Cross-user rebuild isolation', u2Before[0].c === u2After[0].c);

    // Test 37: Dashboard recent activity remains functional
    const dashRes = await requestJson('http://localhost:5001/api/dashboard/summary', 'GET', null, token1);
    recordResult(37, 'Dashboard recent activity remains functional', dashRes.statusCode === 200 && dashRes.data?.success === true);

    // Test 38: Existing Analytics endpoint remains functional
    const analyticsRes = await requestJson('http://localhost:5001/api/analytics/summary', 'GET', null, token1);
    recordResult(38, 'Existing Analytics endpoint remains functional', analyticsRes.statusCode === 200 && analyticsRes.data?.success === true);

    // Test 39: Existing Weight & Calories endpoint remains functional
    const wcRes = await requestJson('http://localhost:5001/api/weight-calories/daily-summary', 'GET', null, token1);
    recordResult(39, 'Existing Weight & Calories endpoint remains functional', wcRes.statusCode === 200 && wcRes.data?.success === true);

    // Test 40: Existing Nutrition endpoint remains functional
    const nutRes = await requestJson('http://localhost:5001/api/nutrition/daily', 'GET', null, token1);
    recordResult(40, 'Existing Nutrition endpoint remains functional', nutRes.statusCode === 200 && nutRes.data?.success === true);

    // Test 41: Existing Fitness endpoint remains functional
    const fitRes = await requestJson('http://localhost:5001/api/fitness/summary', 'GET', null, token1);
    recordResult(41, 'Existing Fitness endpoint remains functional', fitRes.statusCode === 200 && fitRes.data?.success === true);

    // Test 42: Existing Goals endpoint remains functional
    const goalsRes = await requestJson('http://localhost:5001/api/goals', 'GET', null, token1);
    recordResult(42, 'Existing Goals endpoint remains functional', goalsRes.statusCode === 200 && Array.isArray(goalsRes.data?.data));

    // Test 43: Existing Tasks/Habits endpoint remains functional
    const tasksRes = await requestJson('http://localhost:5001/api/tasks', 'GET', null, token1);
    recordResult(43, 'Existing Tasks/Habits endpoint remains functional', tasksRes.statusCode === 200 && Array.isArray(tasksRes.data?.data));

    // Test 44: Existing Coding endpoint remains functional
    const codingLogsRes = await requestJson('http://localhost:5001/api/coding/logs', 'GET', null, token1);
    recordResult(44, 'Existing Coding endpoint remains functional', codingLogsRes.statusCode === 200 && Array.isArray(codingLogsRes.data?.data));

    // Test 45: Existing Learning endpoint remains functional
    const learningRes = await requestJson('http://localhost:5001/api/learning/study-sessions', 'GET', null, token1);
    recordResult(45, 'Existing Learning endpoint remains functional', learningRes.statusCode === 200 && (Array.isArray(learningRes.data?.data?.sessions) || Array.isArray(learningRes.data?.data)));

    // Test 46: No unexpected 500 errors
    const testDailyGroup = await requestJson('http://localhost:5001/api/timeline/daily', 'GET', null, token1);
    recordResult(46, 'No unexpected 500 errors', testDailyGroup.statusCode === 200 && Array.isArray(testDailyGroup.data?.data));

    // ----------------------------------------------------
    // TIMEZONE & DATE CONSISTENCY (TASK 13 REGRESSION TESTS)
    // ----------------------------------------------------

    const tzUnique = `tz_${Date.now()}`;
    const boundaryTitle = `UTC Boundary Event ${tzUnique}`;
    const prevDayTitle = `Prev Day Event ${tzUnique}`;

    // Test 47: Activity at 2026-10-01 20:00:00 UTC included in 2026-10-02 IST
    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, event_action, title, summary, timestamp)
       VALUES (?, 'system', 'recorded', ?, 'Boundary event at 20:00 UTC', '2026-10-01 20:00:00')`,
      [user1.id, boundaryTitle]
    );

    const res47 = await requestJson('http://localhost:5001/api/timeline/day/2026-10-02', 'GET', null, token1);
    const dayItems47 = res47.data?.data?.items || [];
    const eventFound47 = dayItems47.some((it) => it.title === boundaryTitle);
    recordResult(
      47,
      'UTC/IST boundary: activity at 2026-10-01 20:00:00 UTC included in /api/timeline/day/2026-10-02',
      res47.statusCode === 200 && eventFound47,
      res47.statusCode
    );

    // Test 48: Activity clearly belonging to previous IST day must not appear
    // 2026-10-01 18:00:00 UTC = 2026-10-01 23:30:00 IST -> must belong to 2026-10-01, NOT 2026-10-02
    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, event_action, title, summary, timestamp)
       VALUES (?, 'system', 'recorded', ?, 'Prev day event at 18:00 UTC', '2026-10-01 18:00:00')`,
      [user1.id, prevDayTitle]
    );

    const res48Check02 = await requestJson('http://localhost:5001/api/timeline/day/2026-10-02', 'GET', null, token1);
    const dayItems48Check02 = res48Check02.data?.data?.items || [];
    const excludedFrom02 = !dayItems48Check02.some((it) => it.title === prevDayTitle);

    const res48Check01 = await requestJson('http://localhost:5001/api/timeline/day/2026-10-01', 'GET', null, token1);
    const dayItems48Check01 = res48Check01.data?.data?.items || [];
    const includedIn01 = dayItems48Check01.some((it) => it.title === prevDayTitle);

    recordResult(
      48,
      'Previous-day boundary: activity at 2026-10-01 18:00:00 UTC does not appear in 2026-10-02, appears in 2026-10-01',
      excludedFrom02 && includedIn01
    );

    // Test 49: Multiple activities around midnight remain correctly ordered chronologically
    const ev1Title = `Midnight Event 1 ${tzUnique}`;
    const ev2Title = `Midnight Event 2 ${tzUnique}`;
    const ev3Title = `Midnight Event 3 ${tzUnique}`;
    await pool.query(
      `INSERT INTO activity_timeline (user_id, activity_type, event_action, title, summary, timestamp)
       VALUES
         (?, 'system', 'recorded', ?, '00:00:00 IST', '2026-10-01 18:30:00'),
         (?, 'system', 'recorded', ?, '02:00:00 IST', '2026-10-01 20:30:00'),
         (?, 'system', 'recorded', ?, '23:59:59 IST', '2026-10-02 18:29:59')`,
      [user1.id, ev1Title, user1.id, ev2Title, user1.id, ev3Title]
    );

    const res49 = await requestJson('http://localhost:5001/api/timeline/day/2026-10-02', 'GET', null, token1);
    const items49 = (res49.data?.data?.items || []).filter((it) =>
      [ev1Title, ev2Title, ev3Title, boundaryTitle].includes(it.title)
    );
    // Boundary title was at 20:00:00 UTC (01:30:00 IST)
    // Correct chronological order: ev1 (18:30:00 UTC), boundary (20:00:00 UTC), ev2 (20:30:00 UTC), ev3 (18:29:59 UTC next day)
    const expectedOrder = [ev1Title, boundaryTitle, ev2Title, ev3Title];
    const actualOrder = items49.map((it) => it.title);
    const isOrderedCorrectly =
      actualOrder.length === 4 &&
      actualOrder.every((title, idx) => title === expectedOrder[idx]);

    recordResult(
      49,
      'Multiple activities around midnight remain strictly chronological in day view',
      isOrderedCorrectly,
      res49.statusCode,
      `Actual order: ${actualOrder.join(' -> ')}`
    );

    // Test 50: Cross-user isolation on day endpoint and rebuild idempotence
    const res50User2 = await requestJson('http://localhost:5001/api/timeline/day/2026-10-02', 'GET', null, token2);
    const user2DayItems = res50User2.data?.data?.items || [];
    const noLeak = !user2DayItems.some((it) =>
      [boundaryTitle, prevDayTitle, ev1Title, ev2Title, ev3Title].includes(it.title)
    );

    // Clean up temporary timezone test items from timeline
    await pool.query('DELETE FROM activity_timeline WHERE title LIKE ?', [`%${tzUnique}%`]);

    recordResult(
      50,
      'Cross-user isolation intact for daily timeline endpoint',
      res50User2.statusCode === 200 && noLeak
    );

  } catch (err) {
    console.error('Test suite execution error:', err);
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  console.log('\n====================================================');
  console.log(` TIMELINE TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) {
    console.error('Failed Scenarios:');
    failedTests.forEach((f) => console.error(` - Test ${f.testNumber}: ${f.testName} (${f.error})`));
    process.exit(1);
  } else {
    console.log(`All ${passed} scenarios passed successfully!`);
    process.exit(0);
  }
}

runTimelineTestSuite();
