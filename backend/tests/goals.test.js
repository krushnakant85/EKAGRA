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

async function runGoalsTestSuite() {
  console.log('====================================================');
  console.log(' MODULE 6: GOAL MANAGEMENT Ã¢â‚¬â€ 42 SCENARIO TEST SUITE');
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
      email: 'other.student@university.edu',
      password: 'password123'
    });
    if (loginRes2.statusCode === 200) {
      token2 = loginRes2.data?.data?.token;
      user2 = loginRes2.data?.data?.user;
    } else {
      const regRes2 = await requestJson('http://localhost:5001/api/auth/register', 'POST', {
        email: 'other.student@university.edu',
        password: 'password123',
        full_name: 'Other Student'
      });
      token2 = regRes2.data?.data?.token;
      user2 = regRes2.data?.data?.user;
    }

    // Clean test goals and activity logs for test users
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1.id, user2.id]);
    await pool.query('DELETE FROM study_sessions WHERE user_id IN (?, ?)', [user1.id, user2.id]);
    await pool.query('DELETE FROM coding_logs WHERE user_id IN (?, ?)', [user1.id, user2.id]);
    await pool.query('DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE user_id IN (?, ?))', [user1.id, user2.id]);
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1.id, user2.id]);
    await pool.query('DELETE FROM daily_metrics WHERE user_id IN (?, ?)', [user1.id, user2.id]);
    await pool.query('DELETE FROM habit_logs WHERE user_id IN (?, ?)', [user1.id, user2.id]);

    const todayStr = getTodayString();
    const yesterdayStr = getOffsetDateString(-1);
    const lastWeekStr = getOffsetDateString(-7);
    const tomorrowStr = getOffsetDateString(1);
    const nextMonthStr = getOffsetDateString(30);

    // ============================================================
    // 1. AUTH & VALIDATION TESTS (1 - 9)
    // ============================================================

    // Test 1: Unauthenticated request -> 401
    const unauthRes = await requestJson('http://localhost:5001/api/goals', 'GET');
    recordResult(1, 'Unauthenticated request returns 401', unauthRes.statusCode === 401, unauthRes.statusCode);

    // Test 2: Create goal with missing required fields -> 400
    const missingFieldsRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Incomplete Goal'
    }, token1);
    recordResult(2, 'Missing required fields returns 400', missingFieldsRes.statusCode === 400, missingFieldsRes.statusCode);

    // Test 3: Create goal with invalid category -> 400
    const invalidCatRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Bad Category',
      category: 'invalid_category',
      metric_source: 'manual_checkpoint',
      target_value: 10,
      end_date: nextMonthStr
    }, token1);
    recordResult(3, 'Invalid category returns 400', invalidCatRes.statusCode === 400, invalidCatRes.statusCode);

    // Test 4: Create goal with invalid metric_source -> 400
    const invalidSourceRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Bad Metric Source',
      category: 'academic',
      metric_source: 'unknown_source',
      target_value: 10,
      end_date: nextMonthStr
    }, token1);
    recordResult(4, 'Invalid metric_source returns 400', invalidSourceRes.statusCode === 400, invalidSourceRes.statusCode);

    // Test 5: Create goal with end_date < start_date -> 400
    const invalidDateRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Time Traveler Goal',
      category: 'academic',
      metric_source: 'manual_checkpoint',
      target_value: 10,
      start_date: todayStr,
      end_date: yesterdayStr
    }, token1);
    recordResult(5, 'end_date before start_date returns 400', invalidDateRes.statusCode === 400, invalidDateRes.statusCode);

    // Test 6: Create study_hours_subject goal without subject_id -> 400
    const missingSubjRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Study Subject Missing ID',
      category: 'academic',
      metric_source: 'study_hours_subject',
      target_value: 20,
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    recordResult(6, 'study_hours_subject without subject_id returns 400', missingSubjRes.statusCode === 400, missingSubjRes.statusCode);

    // Test 7: Create study_hours_subject goal with non-existent / other user subject_id -> 404
    const badSubjRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Study Nonexistent Subject',
      category: 'academic',
      metric_source: 'study_hours_subject',
      subject_id: 999999,
      target_value: 20,
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    recordResult(7, 'study_hours_subject with non-existent subject returns 404', badSubjRes.statusCode === 404, badSubjRes.statusCode);

    // Test 8: Create habit_completion_count goal without habit_id -> 400
    const missingHabitRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Habit Goal Missing ID',
      category: 'habit',
      metric_source: 'habit_completion_count',
      target_value: 20,
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    recordResult(8, 'habit_completion_count without habit_id returns 400', missingHabitRes.statusCode === 400, missingHabitRes.statusCode);

    // Test 9: Create habit_completion_count goal with non-existent habit_id -> 404
    const badHabitRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Habit Nonexistent Goal',
      category: 'habit',
      metric_source: 'habit_completion_count',
      habit_id: 999999,
      target_value: 20,
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    recordResult(9, 'habit_completion_count with non-existent habit returns 404', badHabitRes.statusCode === 404, badHabitRes.statusCode);

    // ============================================================
    // 2. CRUD & BASELINE API TESTS (10 - 18)
    // ============================================================

    // Test 10: Create valid manual checkpoint goal -> 201
    const createGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Read 5 Research Papers',
      description: 'System design papers for conference',
      category: 'academic',
      metric_source: 'manual_checkpoint',
      target_value: 5,
      unit: 'papers',
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    const testGoal1 = createGoalRes.data?.data;
    recordResult(
      10,
      'Create valid manual checkpoint goal returns 201',
      createGoalRes.statusCode === 201 && testGoal1?.id && testGoal1.title === 'Read 5 Research Papers',
      createGoalRes.statusCode
    );

    // Test 11: Backwards compatibility alias: response includes target_date matching end_date
    recordResult(
      11,
      'Response includes target_date alias matching end_date',
      testGoal1?.target_date === testGoal1?.end_date && Boolean(testGoal1?.target_date),
      null,
      `target_date: ${testGoal1?.target_date}, end_date: ${testGoal1?.end_date}`
    );

    // Test 12: Get goals list for authenticated user -> 200 with goals array & progress object
    const listRes = await requestJson('http://localhost:5001/api/goals', 'GET', null, token1);
    const goalsList = listRes.data?.data;
    recordResult(
      12,
      'Get goals list returns 200 array with progress objects',
      listRes.statusCode === 200 && Array.isArray(goalsList) && goalsList.length >= 1 && goalsList[0].progress !== undefined,
      listRes.statusCode
    );

    // Test 13: Filter goals by status (active)
    const filterStatusRes = await requestJson('http://localhost:5001/api/goals?status=active', 'GET', null, token1);
    recordResult(
      13,
      'Filter goals by status returns filtered results',
      filterStatusRes.statusCode === 200 && filterStatusRes.data?.data?.every(g => g.status === 'active'),
      filterStatusRes.statusCode
    );

    // Test 14: Filter goals by category (academic)
    const filterCatRes = await requestJson('http://localhost:5001/api/goals?category=academic', 'GET', null, token1);
    recordResult(
      14,
      'Filter goals by category returns academic goals',
      filterCatRes.statusCode === 200 && filterCatRes.data?.data?.every(g => g.category === 'academic'),
      filterCatRes.statusCode
    );

    // Test 15: Get single goal by ID -> 200 with details and progress
    const getSingleRes = await requestJson(`http://localhost:5001/api/goals/${testGoal1.id}`, 'GET', null, token1);
    recordResult(
      15,
      'Get single goal by ID returns 200 with progress',
      getSingleRes.statusCode === 200 && getSingleRes.data?.data?.id === testGoal1.id && getSingleRes.data?.data?.progress?.target_value === 5,
      getSingleRes.statusCode
    );

    // Test 16: Cross-user access check: user2 requesting user1 goal -> 403
    const crossGetRes = await requestJson(`http://localhost:5001/api/goals/${testGoal1.id}`, 'GET', null, token2);
    recordResult(
      16,
      'Cross-user access returns 403',
      crossGetRes.statusCode === 403,
      crossGetRes.statusCode
    );

    // Test 17: Update goal fields -> 200
    const updateRes = await requestJson(`http://localhost:5001/api/goals/${testGoal1.id}`, 'PUT', {
      title: 'Read 8 Research Papers',
      target_value: 8
    }, token1);
    recordResult(
      17,
      'Update goal updates title and target_value',
      updateRes.statusCode === 200 && updateRes.data?.data?.title === 'Read 8 Research Papers' && Number(updateRes.data?.data?.target_value) === 8,
      updateRes.statusCode
    );

    // Test 18: Cross-user update check -> 403
    const crossUpdateRes = await requestJson(`http://localhost:5001/api/goals/${testGoal1.id}`, 'PUT', {
      title: 'Hacked Title'
    }, token2);
    recordResult(
      18,
      'Cross-user update returns 403',
      crossUpdateRes.statusCode === 403,
      crossUpdateRes.statusCode
    );

    // ============================================================
    // 3. STATUS TRANSITIONS (19 - 23)
    // ============================================================

    // Test 19: Transition: active -> completed
    const completeRes = await requestJson(`http://localhost:5001/api/goals/${testGoal1.id}/complete`, 'POST', null, token1);
    recordResult(
      19,
      'Complete goal marks status as completed',
      completeRes.statusCode === 200 && completeRes.data?.data?.status === 'completed',
      completeRes.statusCode
    );

    // Test 20: Transition: completed -> active via reopen
    const reopenRes1 = await requestJson(`http://localhost:5001/api/goals/${testGoal1.id}/reopen`, 'POST', null, token1);
    recordResult(
      20,
      'Reopen completed goal sets status back to active',
      reopenRes1.statusCode === 200 && reopenRes1.data?.data?.status === 'active',
      reopenRes1.statusCode
    );

    // Test 21: Transition: active -> cancelled
    const cancelRes = await requestJson(`http://localhost:5001/api/goals/${testGoal1.id}/cancel`, 'POST', null, token1);
    recordResult(
      21,
      'Cancel goal marks status as cancelled',
      cancelRes.statusCode === 200 && cancelRes.data?.data?.status === 'cancelled',
      cancelRes.statusCode
    );

    // Test 22: Transition: cancelled -> active via reopen
    const reopenRes2 = await requestJson(`http://localhost:5001/api/goals/${testGoal1.id}/reopen`, 'POST', null, token1);
    recordResult(
      22,
      'Reopen cancelled goal sets status back to active',
      reopenRes2.statusCode === 200 && reopenRes2.data?.data?.status === 'active',
      reopenRes2.statusCode
    );

    // Test 23: Status transition on non-existent goal -> 404
    const badTransRes = await requestJson('http://localhost:5001/api/goals/999999/complete', 'POST', null, token1);
    recordResult(
      23,
      'Status action on non-existent goal returns 404',
      badTransRes.statusCode === 404,
      badTransRes.statusCode
    );

    // ============================================================
    // 4. AUTOMATIC PROGRESS METRICS (24 - 36)
    // ============================================================

    // Set up a subject for User 1
    const [subRows] = await pool.query('SELECT id FROM subjects WHERE user_id = ? LIMIT 1', [user1.id]);
    let subjectId1 = subRows?.[0]?.id;
    if (!subjectId1) {
      const [insSub] = await pool.query(
        'INSERT INTO subjects (user_id, name, code) VALUES (?, ?, ?)',
        [user1.id, 'Computer Networks', 'CS301']
      );
      subjectId1 = insSub.insertId;
    }

    // Set up a habit for User 1
    const [habRows] = await pool.query('SELECT id FROM habits WHERE user_id = ? LIMIT 1', [user1.id]);
    let habitId1 = habRows?.[0]?.id;
    if (!habitId1) {
      const [insHab] = await pool.query(
        'INSERT INTO habits (user_id, title, category, frequency, target_days_per_week) VALUES (?, ?, ?, ?, ?)',
        [user1.id, 'Morning Meditation', 'wellness', 'daily', 7]
      );
      habitId1 = insHab.insertId;
    }

    // Test 24: Automatic Progress - Source 1: study_hours_total
    const studyTotalGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Study 10 Hours This Week',
      category: 'academic',
      metric_source: 'study_hours_total',
      target_value: 10,
      unit: 'hours',
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    const studyGoal = studyTotalGoalRes.data?.data;

    // Insert 120 minutes (2.0 hours) of completed study session today
    await pool.query(
      'INSERT INTO study_sessions (user_id, subject_id, duration_minutes, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, ?)',
      [user1.id, subjectId1, 120, `${todayStr} 10:00:00`, `${todayStr} 12:00:00`, 'completed']
    );

    const studyProgressRes = await requestJson(`http://localhost:5001/api/goals/${studyGoal.id}/progress`, 'GET', null, token1);
    const sp = studyProgressRes.data?.data?.progress;
    recordResult(
      24,
      'study_hours_total progress calculates dynamically from study_sessions',
      studyProgressRes.statusCode === 200 && sp?.current_value >= 2.0 && sp?.percentage >= 20.0,
      studyProgressRes.statusCode,
      `current_value: ${sp?.current_value}, percentage: ${sp?.percentage}`
    );

    // Test 25: Date window scoping: session outside [start_date, end_date] must NOT count
    await pool.query(
      'INSERT INTO study_sessions (user_id, subject_id, duration_minutes, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, ?)',
      [user1.id, subjectId1, 300, `${lastWeekStr} 10:00:00`, `${lastWeekStr} 15:00:00`, 'completed'] // 5 hours outside window
    );
    const studyProgressAfterOldRes = await requestJson(`http://localhost:5001/api/goals/${studyGoal.id}/progress`, 'GET', null, token1);
    const spAfter = studyProgressAfterOldRes.data?.data?.progress;
    recordResult(
      25,
      'Activities outside [start_date, end_date] do not count towards progress',
      spAfter?.current_value === sp?.current_value,
      null,
      `Expected ${sp?.current_value}, got ${spAfter?.current_value}`
    );

    // Test 26: Automatic Progress - Source 2: study_hours_subject
    const [subRows2] = await pool.query('SELECT id FROM subjects WHERE user_id = ? AND id != ? LIMIT 1', [user1.id, subjectId1]);
    let subjectId2 = subRows2?.[0]?.id;
    if (!subjectId2) {
      const [insSub2] = await pool.query('INSERT INTO subjects (user_id, name, code) VALUES (?, ?, ?)', [user1.id, 'Operating Systems', 'CS302']);
      subjectId2 = insSub2.insertId;
    }
    const subjGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'OS Deep Study',
      category: 'academic',
      metric_source: 'study_hours_subject',
      subject_id: subjectId2,
      target_value: 5,
      unit: 'hours',
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    const subjGoal = subjGoalRes.data?.data;
    // Log 90 mins for OS
    await pool.query(
      'INSERT INTO study_sessions (user_id, subject_id, duration_minutes, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, ?)',
      [user1.id, subjectId2, 90, `${todayStr} 14:00:00`, `${todayStr} 15:30:00`, 'completed']
    );
    const subjProgRes = await requestJson(`http://localhost:5001/api/goals/${subjGoal.id}/progress`, 'GET', null, token1);
    recordResult(
      26,
      'study_hours_subject scopes only to specified subject',
      subjProgRes.statusCode === 200 && subjProgRes.data?.data?.progress?.current_value === 1.5,
      subjProgRes.statusCode,
      `Current value: ${subjProgRes.data?.data?.progress?.current_value}`
    );

    // Test 27: Automatic Progress - Source 3: dsa_problems_total
    const dsaGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Solve 20 DSA Problems',
      category: 'coding',
      metric_source: 'dsa_problems_total',
      target_value: 20,
      unit: 'problems',
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    const dsaGoal = dsaGoalRes.data?.data;
    // Log 5 problems solved into coding_logs
    await pool.query(
      'INSERT INTO coding_logs (user_id, platform, problems_solved, time_spent_minutes, log_date) VALUES (?, ?, ?, ?, ?)',
      [user1.id, 'LeetCode', 5, 60, todayStr]
    );
    const dsaProgRes = await requestJson(`http://localhost:5001/api/goals/${dsaGoal.id}/progress`, 'GET', null, token1);
    recordResult(
      27,
      'dsa_problems_total progress calculates from coding_logs problems_solved',
      dsaProgRes.statusCode === 200 && dsaProgRes.data?.data?.progress?.current_value >= 5,
      dsaProgRes.statusCode,
      `Current value: ${dsaProgRes.data?.data?.progress?.current_value}`
    );

    // Test 28: Automatic Progress - Source 4: coding_hours_total
    const codingHrsGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Code 15 Hours',
      category: 'coding',
      metric_source: 'coding_hours_total',
      target_value: 15,
      unit: 'hours',
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    const codingHrsGoal = codingHrsGoalRes.data?.data;
    // Log 120 minutes of project work into coding_logs
    await pool.query(
      'INSERT INTO coding_logs (user_id, platform, problems_solved, time_spent_minutes, log_date) VALUES (?, ?, ?, ?, ?)',
      [user1.id, 'VS Code', 0, 120, todayStr]
    );
    const codingHrsProgRes = await requestJson(`http://localhost:5001/api/goals/${codingHrsGoal.id}/progress`, 'GET', null, token1);
    recordResult(
      28,
      'coding_hours_total progress converts time_spent_minutes to hours',
      codingHrsProgRes.statusCode === 200 && codingHrsProgRes.data?.data?.progress?.current_value >= 2.0,
      codingHrsProgRes.statusCode,
      `Current value: ${codingHrsProgRes.data?.data?.progress?.current_value}`
    );

    // Test 29: Automatic Progress - Source 5: workout_sessions_count
    const workoutGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Hit 4 Gym Sessions',
      category: 'fitness',
      metric_source: 'workout_sessions_count',
      target_value: 4,
      unit: 'sessions',
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    const workoutGoal = workoutGoalRes.data?.data;
    // Insert a workout session
    const [insWorkout] = await pool.query(
      'INSERT INTO workouts (user_id, title, workout_type, duration_minutes, performed_at) VALUES (?, ?, ?, ?, ?)',
      [user1.id, 'Full Body Workout', 'strength', 45, `${todayStr} 18:00:00`]
    );
    const workoutProgRes = await requestJson(`http://localhost:5001/api/goals/${workoutGoal.id}/progress`, 'GET', null, token1);
    recordResult(
      29,
      'workout_sessions_count calculates from workouts table',
      workoutProgRes.statusCode === 200 && workoutProgRes.data?.data?.progress?.current_value >= 1,
      workoutProgRes.statusCode,
      `Current value: ${workoutProgRes.data?.data?.progress?.current_value}`
    );

    // Test 30: Automatic Progress - Source 6: muscle_sets_count
    const chestSetsGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Complete 10 Sets',
      category: 'fitness',
      metric_source: 'muscle_sets_count',
      target_value: 10,
      unit: 'sets',
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    const chestGoal = chestSetsGoalRes.data?.data;
    // Insert workout exercises (3 sets)
    await pool.query(
      'INSERT INTO workout_exercises (workout_id, exercise_id, set_number, reps, weight_kg) VALUES (?, 1, 1, 10, 60.0), (?, 1, 2, 10, 60.0), (?, 1, 3, 10, 60.0)',
      [insWorkout.insertId, insWorkout.insertId, insWorkout.insertId]
    );
    const chestProgRes = await requestJson(`http://localhost:5001/api/goals/${chestGoal.id}/progress`, 'GET', null, token1);
    recordResult(
      30,
      'muscle_sets_count calculates total sets from workout_exercises',
      chestProgRes.statusCode === 200 && chestProgRes.data?.data?.progress?.current_value >= 3,
      chestProgRes.statusCode,
      `Current value: ${chestProgRes.data?.data?.progress?.current_value}`
    );

    // Test 31: Automatic Progress - Source 7: step_count_total
    const stepGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Walk 50,000 Steps',
      category: 'fitness',
      metric_source: 'step_count_total',
      target_value: 50000,
      unit: 'steps',
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    const stepGoal = stepGoalRes.data?.data;
    // Upsert daily metrics step count
    await pool.query(
      'INSERT INTO daily_metrics (user_id, metric_date, step_count) VALUES (?, ?, 8500) ON DUPLICATE KEY UPDATE step_count = 8500',
      [user1.id, todayStr]
    );
    const stepProgRes = await requestJson(`http://localhost:5001/api/goals/${stepGoal.id}/progress`, 'GET', null, token1);
    recordResult(
      31,
      'step_count_total aggregates step_count from daily_metrics',
      stepProgRes.statusCode === 200 && stepProgRes.data?.data?.progress?.current_value >= 8500,
      stepProgRes.statusCode,
      `Current value: ${stepProgRes.data?.data?.progress?.current_value}`
    );

    // Test 32: Automatic Progress - Source 8: habit_completion_count
    const habitGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Meditate 10 Times',
      category: 'habit',
      metric_source: 'habit_completion_count',
      habit_id: habitId1,
      target_value: 10,
      unit: 'days',
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    const habitGoal = habitGoalRes.data?.data;
    // Log habit completion for today
    await pool.query(
      'INSERT INTO habit_logs (habit_id, user_id, log_date, status) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE status = ?',
      [habitId1, user1.id, todayStr, 'completed', 'completed']
    );
    const habitProgRes = await requestJson(`http://localhost:5001/api/goals/${habitGoal.id}/progress`, 'GET', null, token1);
    recordResult(
      32,
      'habit_completion_count aggregates completed habit_logs',
      habitProgRes.statusCode === 200 && habitProgRes.data?.data?.progress?.current_value >= 1,
      habitProgRes.statusCode,
      `Current value: ${habitProgRes.data?.data?.progress?.current_value}`
    );

    // Test 33: Directional Weight Target - Weight Loss (initial: 80, target: 75, current: 77 -> 60%)
    await pool.query(
      'INSERT INTO daily_metrics (user_id, metric_date, weight_kg) VALUES (?, ?, 77.0) ON DUPLICATE KEY UPDATE weight_kg = 77.0',
      [user1.id, todayStr]
    );
    const weightLossGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Cut Weight to 75kg',
      category: 'fitness',
      metric_source: 'weight_target',
      initial_value: 80.0,
      target_value: 75.0,
      unit: 'kg',
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    const wlProg = weightLossGoalRes.data?.data?.progress;
    recordResult(
      33,
      'weight_target (Weight Loss) calculates percentage (80->75 at 77 = 60%)',
      wlProg?.current_value === 77.0 && wlProg?.percentage === 60.0,
      null,
      `current: ${wlProg?.current_value}, pct: ${wlProg?.percentage}%`
    );

    // Test 34: Directional Weight Target - Weight Gain (initial: 65, target: 70, current: 68 -> 60%)
    await pool.query(
      'INSERT INTO daily_metrics (user_id, metric_date, weight_kg) VALUES (?, ?, 68.0) ON DUPLICATE KEY UPDATE weight_kg = 68.0',
      [user2.id, todayStr]
    );
    const weightGainGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Bulk to 70kg',
      category: 'fitness',
      metric_source: 'weight_target',
      initial_value: 65.0,
      target_value: 70.0,
      unit: 'kg',
      start_date: todayStr,
      end_date: nextMonthStr
    }, token2);
    const wgProg = weightGainGoalRes.data?.data?.progress;
    recordResult(
      34,
      'weight_target (Weight Gain) calculates percentage (65->70 at 68 = 60%)',
      wgProg?.current_value === 68.0 && wgProg?.percentage === 60.0,
      null,
      `current: ${wgProg?.current_value}, pct: ${wgProg?.percentage}%`
    );

    // Test 35: Automatic Progress - Source 10: manual_checkpoint update via PUT /:id/progress
    const manualProgRes = await requestJson(`http://localhost:5001/api/goals/${testGoal1.id}/progress`, 'PUT', {
      current_value: 4
    }, token1);
    const mp = manualProgRes.data?.data?.progress;
    recordResult(
      35,
      'manual_checkpoint updates progress via PUT /:id/progress',
      manualProgRes.statusCode === 200 && mp?.current_value === 4 && mp?.percentage === 50.0,
      manualProgRes.statusCode,
      `current_value: ${mp?.current_value}, percentage: ${mp?.percentage}`
    );

    // Test 36: Security: Reject manual progress edit on automatic metric_source goal -> 400
    const fakeProgRes = await requestJson(`http://localhost:5001/api/goals/${studyGoal.id}/progress`, 'PUT', {
      current_value: 9.9
    }, token1);
    recordResult(
      36,
      'Reject manual progress edit on automatic metric_source goal returns 400',
      fakeProgRes.statusCode === 400,
      fakeProgRes.statusCode
    );

    // ============================================================
    // 5. ADVANCED PROGRESS, SUMMARY, ANALYTICS & DELETE (37 - 42)
    // ============================================================

    // Test 37: Progress capping: Value exceeding target_value caps at 100%
    const capGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Quick Milestone',
      category: 'academic',
      metric_source: 'manual_checkpoint',
      target_value: 10,
      start_date: todayStr,
      end_date: nextMonthStr
    }, token1);
    const capGoalId = capGoalRes.data?.data?.id;
    const capUpdateRes = await requestJson(`http://localhost:5001/api/goals/${capGoalId}/progress`, 'PUT', {
      current_value: 25 // 250% raw
    }, token1);
    const capProg = capUpdateRes.data?.data?.progress;
    recordResult(
      37,
      'Progress percentage exceeding target caps at 100%',
      capProg?.percentage === 100.0 && capProg?.is_completed === true,
      null,
      `percentage: ${capProg?.percentage}, is_completed: ${capProg?.is_completed}`
    );

    // Test 38: Overdue calculation: Goal with end_date in the past and status=active is flagged overdue
    const pastGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Past Goal',
      category: 'academic',
      metric_source: 'manual_checkpoint',
      target_value: 5,
      start_date: lastWeekStr,
      end_date: yesterdayStr
    }, token1);
    const pastGoal = pastGoalRes.data?.data;
    recordResult(
      38,
      'Active goal with past end_date is flagged as overdue',
      pastGoal?.progress?.is_overdue === true,
      null,
      `is_overdue: ${pastGoal?.progress?.is_overdue}`
    );

    // Test 39: Goal Summary endpoint GET /api/goals/summary
    const summaryRes = await requestJson('http://localhost:5001/api/goals/summary', 'GET', null, token1);
    const sumData = summaryRes.data?.data;
    recordResult(
      39,
      'Goal summary returns total, active, completed, overdue, and average_progress',
      summaryRes.statusCode === 200 && sumData?.total_goals >= 5 && sumData?.active_goals >= 1 && typeof sumData?.average_progress === 'number',
      summaryRes.statusCode,
      JSON.stringify(sumData)
    );

    // Test 40: Goal Analytics endpoint GET /api/goals/analytics
    const analyticsRes = await requestJson('http://localhost:5001/api/goals/analytics', 'GET', null, token1);
    const anaData = analyticsRes.data?.data;
    recordResult(
      40,
      'Goal analytics returns statusBreakdown, categoryBreakdown, completionRate',
      analyticsRes.statusCode === 200 && anaData?.statusBreakdown && anaData?.categoryBreakdown && anaData?.completionRate !== undefined,
      analyticsRes.statusCode,
      JSON.stringify(anaData?.completionRate)
    );

    // Test 41: Delete goal -> 200, subsequent GET -> 404
    const delRes = await requestJson(`http://localhost:5001/api/goals/${capGoalId}`, 'DELETE', null, token1);
    const checkDelRes = await requestJson(`http://localhost:5001/api/goals/${capGoalId}`, 'GET', null, token1);
    recordResult(
      41,
      'Delete goal removes goal (subsequent GET returns 404)',
      delRes.statusCode === 200 && checkDelRes.statusCode === 404,
      delRes.statusCode
    );

    // Test 42: Cross-user delete returns 403
    const crossDelRes = await requestJson(`http://localhost:5001/api/goals/${testGoal1.id}`, 'DELETE', null, token2);
    recordResult(
      42,
      'Cross-user delete returns 403',
      crossDelRes.statusCode === 403,
      crossDelRes.statusCode
    );

    // =========================================================================
    // Tests 43Ã¢â‚¬â€œ45: Fitness exercise_weight_target Progressive Overload Goals
    // =========================================================================

    // Test 43: exercise_weight_target without filter_entity_id returns 400
    const noExGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Bench Press Target Missing Exercise',
      category: 'fitness',
      metric_source: 'exercise_weight_target',
      target_value: 60,
      start_date: todayStr,
      end_date: tomorrowStr
    }, token1);
    recordResult(
      43,
      'exercise_weight_target without exercise_id returns 400',
      noExGoalRes.statusCode === 400,
      noExGoalRes.statusCode
    );

    // Test 44: Create valid exercise_weight_target goal returns 201
    const exGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Bench Press 60kg Goal',
      category: 'fitness',
      metric_source: 'exercise_weight_target',
      filter_entity_id: 1, // Bench Press
      initial_value: 50,
      target_value: 60,
      start_date: yesterdayStr,
      end_date: tomorrowStr
    }, token1);
    const exGoal = exGoalRes.data?.data;
    recordResult(
      44,
      'Create valid exercise_weight_target goal returns 201 with unit kg',
      exGoalRes.statusCode === 201 && exGoal?.metric_source === 'exercise_weight_target' && exGoal?.unit === 'kg',
      exGoalRes.statusCode
    );

    // Test 45: exercise_weight_target progress calculates dynamically from workout data (50->60 at 55kg = 50%)
    await pool.query('DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE user_id = ?)', [user1.id]);
    await pool.query('DELETE FROM workouts WHERE user_id = ?', [user1.id]);

    const benchWorkout = {
      title: 'Progressive Goal Benchmark Workout',
      workout_type: 'Strength',
      duration_minutes: 45,
      performed_at: new Date().toISOString(),
      notes: 'Testing goal progress calculation',
      exercises: [
        {
          exercise_id: 1,
          sets: [
            { reps: 8, weight_kg: 55, rpe: 8 },
            { reps: 8, weight_kg: 55, rpe: 8 }
          ]
        }
      ]
    };
    await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', benchWorkout, token1);

    const exGoalProgressRes = await requestJson(`http://localhost:5001/api/goals/${exGoal.id}`, 'GET', null, token1);
    const exProg = exGoalProgressRes.data?.data?.progress;
    const isProg50 = exProg?.current_value === 55 && exProg?.percentage === 50;
    recordResult(
      45,
      'exercise_weight_target progress calculates accurately from fitness data (50->60 at 55kg = 50%)',
      isProg50,
      exGoalProgressRes.statusCode,
      `Current: ${exProg?.current_value}, Percentage: ${exProg?.percentage}%`
    );

    // Cleanup test goals
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1.id, user2.id]);

  } catch (err) {
    console.error('Fatal error running goal test suite:', err);
    failed++;
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  console.log('\n====================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL 45)`);
  console.log('====================================================\n');

  if (failed > 0) {
    console.error('Failed test summary:');
    failedTests.forEach((f) => {
      console.error(`- Test ${f.testNumber}: ${f.testName} (${f.error})`);
    });
    process.exit(1);
  } else {
    console.log('ALL GOAL MANAGEMENT TESTS PASSED PERFECTLY!');
    process.exit(0);
  }
}

runGoalsTestSuite();
