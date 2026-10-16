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
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayString() {
  return formatDate(new Date());
}

function getOffsetDateString(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return formatDate(d);
}

async function runFitnessTestSuite() {
  console.log('====================================================');
  console.log(' MODULE 7: FITNESS TRACKER Ã¢â‚¬â€ 71 SCENARIO TEST SUITE');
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

    // Clean test workouts for test users
    await pool.query('DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE user_id IN (?, ?))', [user1.id, user2.id]);
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1.id, user2.id]);
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1.id, user2.id]);

    const todayStr = getTodayString();
    const yesterdayStr = getOffsetDateString(-1);
    const lastWeekStr = getOffsetDateString(-7);
    const futureDateStr = getOffsetDateString(2);
    const pastWorkoutTime = new Date(Date.now() - 60000).toISOString();

    // Fetch an exercise for tests (Bench Press)
    const [exRows] = await pool.query('SELECT id, name FROM exercises WHERE name LIKE ? LIMIT 1', ['%Bench Press%']);
    const benchPressId = exRows[0]?.id || 1;

    // ============================================================
    // 1. AUTH & BASIC WORKOUT CRUD (1 - 11)
    // ============================================================

    // Test 1: Unauthenticated request -> 401
    const unauthRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'GET');
    recordResult(1, 'Unauthenticated request returns 401', unauthRes.statusCode === 401, unauthRes.statusCode);

    // Test 2: Create basic workout with valid data -> 201
    const createRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'Morning Push Workout',
      workout_type: 'strength',
      duration_minutes: 50,
      calories_burned: 320,
      performed_at: pastWorkoutTime,
      notes: 'Chest and shoulders focus'
    }, token1);
    const createdWorkout = createRes.data?.data;
    recordResult(
      2,
      'Create workout returns 201 with workout object',
      createRes.statusCode === 201 && createdWorkout?.workout?.id && createdWorkout.workout.title === 'Morning Push Workout',
      createRes.statusCode
    );

    // Test 3: Invalid workout title (empty / whitespace) -> 400
    const emptyTitleRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: '   ',
      workout_type: 'strength',
      duration_minutes: 45,
      performed_at: pastWorkoutTime
    }, token1);
    recordResult(3, 'Empty workout title rejected with 400', emptyTitleRes.statusCode === 400, emptyTitleRes.statusCode);

    // Test 4: Invalid workout type -> 400
    const invalidTypeRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'Zumba Class',
      workout_type: 'zumba_invalid',
      duration_minutes: 45,
      performed_at: pastWorkoutTime
    }, token1);
    recordResult(4, 'Invalid workout_type rejected with 400', invalidTypeRes.statusCode === 400, invalidTypeRes.statusCode);

    // Test 5: Negative duration rejected -> 400
    const negDurRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'Negative Duration Run',
      workout_type: 'cardio',
      duration_minutes: -30,
      performed_at: pastWorkoutTime
    }, token1);
    recordResult(5, 'Negative duration rejected with 400', negDurRes.statusCode === 400, negDurRes.statusCode);

    // Test 6: Future workout date/time rejected -> 400
    const futureRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'Future Workout',
      workout_type: 'strength',
      duration_minutes: 45,
      performed_at: `${futureDateStr} 12:00:00`
    }, token1);
    recordResult(6, 'Future workout date rejected with 400', futureRes.statusCode === 400, futureRes.statusCode);

    // Test 7: Get workouts list returns array with total_sets and total_volume
    const listRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'GET', null, token1);
    const workoutsList = listRes.data?.data;
    recordResult(
      7,
      'Get workouts list returns 200 array with summary stats',
      listRes.statusCode === 200 && Array.isArray(workoutsList) && workoutsList.length >= 1 && workoutsList[0].total_volume !== undefined,
      listRes.statusCode
    );

    // Test 8: Filter workouts by workout_type
    const filterTypeRes = await requestJson('http://localhost:5001/api/fitness/workouts?workout_type=strength', 'GET', null, token1);
    recordResult(
      8,
      'Filter workouts by workout_type returns matching items',
      filterTypeRes.statusCode === 200 && filterTypeRes.data?.data?.every(w => w.workout_type === 'strength'),
      filterTypeRes.statusCode
    );

    // Test 9: Filter workouts by date range
    const filterDateRes = await requestJson(`http://localhost:5001/api/fitness/workouts?start_date=${todayStr}&end_date=${todayStr}`, 'GET', null, token1);
    recordResult(
      9,
      'Filter workouts by date range returns matching items',
      filterDateRes.statusCode === 200 && filterDateRes.data?.data?.length >= 1,
      filterDateRes.statusCode
    );

    // Test 10: Get workout by ID returns 200 with details
    const getSingleRes = await requestJson(`http://localhost:5001/api/fitness/workouts/${createdWorkout.workout.id}`, 'GET', null, token1);
    recordResult(
      10,
      'Get workout by ID returns 200 with full details',
      getSingleRes.statusCode === 200 && getSingleRes.data?.data?.workout?.id === createdWorkout.workout.id,
      getSingleRes.statusCode
    );

    // Test 11: Update workout metadata
    const updateRes = await requestJson(`http://localhost:5001/api/fitness/workouts/${createdWorkout.workout.id}`, 'PUT', {
      title: 'Morning Push Workout (Heavy)',
      duration_minutes: 60
    }, token1);
    recordResult(
      11,
      'Update workout updates title and duration',
      updateRes.statusCode === 200 && updateRes.data?.data?.workout?.title === 'Morning Push Workout (Heavy)' && updateRes.data?.data?.workout?.duration_minutes === 60,
      updateRes.statusCode
    );

    // ============================================================
    // 2. EXERCISE SETS & VOLUME VALIDATIONS (12 - 21)
    // ============================================================

    // Test 12: Create workout with exercises and multiple sets
    const fullWorkoutRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'Chest Day Hypertrophy',
      workout_type: 'strength',
      duration_minutes: 65,
      performed_at: pastWorkoutTime,
      exercises: [
        {
          exercise_id: 1,
          sets: [
            { set_number: 1, reps: 10, weight_kg: 60.0, rpe: 8 },
            { set_number: 2, reps: 8, weight_kg: 70.0, rpe: 8.5 },
            { set_number: 3, reps: 6, weight_kg: 75.0, rpe: 9 }
          ]
        }
      ]
    }, token1);
    const fullWorkout = fullWorkoutRes.data?.data;
    recordResult(
      12,
      'Create workout with exercises and sets returns 201',
      fullWorkoutRes.statusCode === 201 && fullWorkout?.exercises?.length === 1 && fullWorkout.exercises[0].sets.length === 3,
      fullWorkoutRes.statusCode
    );

    // Test 13: Multiple sets for same exercise properly stored with set_number
    const sets = fullWorkout?.exercises?.[0]?.sets || [];
    const setsCorrect = sets.length === 3 && sets[0].set_number === 1 && sets[1].set_number === 2 && sets[2].set_number === 3;
    recordResult(13, 'Sets properly ordered and numbered (1, 2, 3)', setsCorrect, null);

    // Test 14: Invalid exercise rejected (non-existent exercise ID) -> 404
    const invalidExRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'Phantom Exercise Workout',
      workout_type: 'strength',
      duration_minutes: 40,
      performed_at: pastWorkoutTime,
      exercises: [
        {
          exercise_id: 999999,
          sets: [{ set_number: 1, reps: 10, weight_kg: 50 }]
        }
      ]
    }, token1);
    recordResult(14, 'Non-existent exercise rejected with 404', invalidExRes.statusCode === 404, invalidExRes.statusCode);

    // Test 15: Invalid reps rejected (< 0) -> 400
    const negRepsRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'Negative Reps Workout',
      workout_type: 'strength',
      duration_minutes: 40,
      performed_at: pastWorkoutTime,
      exercises: [
        {
          exercise_id: 1,
          sets: [{ set_number: 1, reps: -5, weight_kg: 50 }]
        }
      ]
    }, token1);
    recordResult(15, 'Negative reps rejected with 400', negRepsRes.statusCode === 400, negRepsRes.statusCode);

    // Test 16: Invalid weight rejected (< 0) -> 400
    const negWeightRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'Negative Weight Workout',
      workout_type: 'strength',
      duration_minutes: 40,
      performed_at: pastWorkoutTime,
      exercises: [
        {
          exercise_id: 1,
          sets: [{ set_number: 1, reps: 10, weight_kg: -20 }]
        }
      ]
    }, token1);
    recordResult(16, 'Negative weight rejected with 400', negWeightRes.statusCode === 400, negWeightRes.statusCode);

    // Test 17: Invalid RPE rejected (< 1 or > 10) -> 400
    const badRpeRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'Bad RPE Workout',
      workout_type: 'strength',
      duration_minutes: 40,
      performed_at: pastWorkoutTime,
      exercises: [
        {
          exercise_id: 1,
          sets: [{ set_number: 1, reps: 10, weight_kg: 50, rpe: 15 }]
        }
      ]
    }, token1);
    recordResult(17, 'Invalid RPE (> 10) rejected with 400', badRpeRes.statusCode === 400, badRpeRes.statusCode);

    // Test 18: Workout detail returns exercises and sets with primary and secondary muscle groups
    const detailRes = await requestJson(`http://localhost:5001/api/fitness/workouts/${fullWorkout.workout.id}`, 'GET', null, token1);
    const detailData = detailRes.data?.data;
    const hasPrimaryMuscle = Boolean(detailData?.exercises?.[0]?.primary_muscle?.name);
    recordResult(
      18,
      'Workout detail includes exercise primary muscle group',
      detailRes.statusCode === 200 && hasPrimaryMuscle,
      detailRes.statusCode
    );

    // Test 19: Total sets calculation
    const expectedSets = 3;
    recordResult(
      19,
      'Total sets calculation matches (3 sets)',
      detailData?.summary?.total_sets === expectedSets,
      null,
      `Expected ${expectedSets}, got ${detailData?.summary?.total_sets}`
    );

    // Test 20: Total reps calculation (10 + 8 + 6 = 24 reps)
    const expectedReps = 24;
    recordResult(
      20,
      'Total reps calculation matches (24 reps)',
      detailData?.summary?.total_reps === expectedReps,
      null,
      `Expected ${expectedReps}, got ${detailData?.summary?.total_reps}`
    );

    // Test 21: Total volume calculation (10*60 + 8*70 + 6*75 = 600 + 560 + 450 = 1610 kg)
    const expectedVolume = 1610.0;
    recordResult(
      21,
      'Total volume calculation matches (1610 kg)',
      detailData?.summary?.total_volume === expectedVolume,
      null,
      `Expected ${expectedVolume}, got ${detailData?.summary?.total_volume}`
    );

    // ============================================================
    // 3. SECURITY & CROSS-USER ISOLATION (22 - 24)
    // ============================================================

    // Test 22: Cross-user workout GET blocked -> 403
    const crossGetRes = await requestJson(`http://localhost:5001/api/fitness/workouts/${fullWorkout.workout.id}`, 'GET', null, token2);
    recordResult(
      22,
      'Cross-user workout GET blocked with 403',
      crossGetRes.statusCode === 403,
      crossGetRes.statusCode
    );

    // Test 23: Cross-user workout UPDATE blocked -> 403
    const crossUpdateRes = await requestJson(`http://localhost:5001/api/fitness/workouts/${fullWorkout.workout.id}`, 'PUT', {
      title: 'Hacked Workout Title'
    }, token2);
    recordResult(
      23,
      'Cross-user workout UPDATE blocked with 403',
      crossUpdateRes.statusCode === 403,
      crossUpdateRes.statusCode
    );

    // Test 24: Cross-user workout DELETE blocked -> 403
    const crossDelRes = await requestJson(`http://localhost:5001/api/fitness/workouts/${fullWorkout.workout.id}`, 'DELETE', null, token2);
    recordResult(
      24,
      'Cross-user workout DELETE blocked with 403',
      crossDelRes.statusCode === 403,
      crossDelRes.statusCode
    );

    // ============================================================
    // 4. CATALOG, SUMMARY, ANALYTICS & PRs (25 - 33)
    // ============================================================

    // Test 25: Exercise catalog endpoint
    const exercisesRes = await requestJson('http://localhost:5001/api/fitness/exercises', 'GET', null, token1);
    recordResult(
      25,
      'Exercise catalog endpoint returns 200 array of exercises',
      exercisesRes.statusCode === 200 && Array.isArray(exercisesRes.data?.data) && exercisesRes.data?.data.length >= 10,
      exercisesRes.statusCode
    );

    // Test 26: Exercise catalog search by name
    const searchRes = await requestJson('http://localhost:5001/api/fitness/exercises?search=Bench', 'GET', null, token1);
    recordResult(
      26,
      'Exercise search by name returns matching exercises',
      searchRes.statusCode === 200 && searchRes.data?.data?.every(e => e.name.toLowerCase().includes('bench')),
      searchRes.statusCode
    );

    // Test 27: Muscle-group endpoint
    const muscleGroupsRes = await requestJson('http://localhost:5001/api/fitness/muscle-groups', 'GET', null, token1);
    recordResult(
      27,
      'Muscle-group endpoint returns 200 array with body_region',
      muscleGroupsRes.statusCode === 200 && Array.isArray(muscleGroupsRes.data?.data) && muscleGroupsRes.data?.data.length >= 15 && muscleGroupsRes.data?.data[0].body_region !== undefined,
      muscleGroupsRes.statusCode
    );

    // Test 28: Fitness summary returns factual metrics
    const summaryRes = await requestJson('http://localhost:5001/api/fitness/summary', 'GET', null, token1);
    const sumData = summaryRes.data?.data;
    recordResult(
      28,
      'Fitness summary returns factual metrics (workouts, duration, volume, sets)',
      summaryRes.statusCode === 200 && sumData?.total_workouts >= 2 && sumData?.total_sets >= 3 && sumData?.total_volume >= 1610,
      summaryRes.statusCode,
      JSON.stringify(sumData)
    );

    // Test 29: Muscle-group analytics returns distribution
    const mgaRes = await requestJson('http://localhost:5001/api/fitness/muscle-groups/analytics?period=7d', 'GET', null, token1);
    const mgaData = mgaRes.data?.data;
    recordResult(
      29,
      'Muscle-group analytics returns distribution of primary and secondary sets',
      mgaRes.statusCode === 200 && Array.isArray(mgaData?.distribution) && mgaData?.distribution.length >= 1 && mgaData.total_primary_sets >= 3,
      mgaRes.statusCode,
      JSON.stringify(mgaData?.distribution?.[0])
    );

    // Test 30: Exercise progression returns historical performance for user
    const progRes = await requestJson(`http://localhost:5001/api/fitness/exercises/${benchPressId}/progress`, 'GET', null, token1);
    const progData = progRes.data?.data;
    recordResult(
      30,
      'Exercise progression returns chronological sessions with max_weight and estimated_1RM',
      progRes.statusCode === 200 && Array.isArray(progData?.history) && progData.history.length >= 1 && progData.history[0].max_weight === 75.0,
      progRes.statusCode,
      JSON.stringify(progData?.stats)
    );

    // Test 31: Personal records returns best performance per exercise
    const prsRes = await requestJson('http://localhost:5001/api/fitness/personal-records', 'GET', null, token1);
    const prsData = prsRes.data?.data;
    recordResult(
      31,
      'Personal records returns best lifts and estimated_1RM',
      prsRes.statusCode === 200 && Array.isArray(prsData?.records) && prsData.records.some(r => r.highest_weight === 75.0),
      prsRes.statusCode,
      JSON.stringify(prsData?.records?.[0])
    );

    // Test 32: Trends with continuous zero-filled dates
    const trendsRes = await requestJson('http://localhost:5001/api/fitness/trends?period=7d', 'GET', null, token1);
    const trendsData = trendsRes.data?.data;
    recordResult(
      32,
      'Trends returns continuous 7-day timeline with zero-fill',
      trendsRes.statusCode === 200 && Array.isArray(trendsData?.trends) && trendsData.trends.length === 7 && trendsData.trends.some(t => t.date === todayStr && t.workouts >= 1),
      trendsRes.statusCode,
      `Length: ${trendsData?.trends?.length}`
    );

    // Test 33: Delete workout removes workout and cascades sets
    const delRes = await requestJson(`http://localhost:5001/api/fitness/workouts/${createdWorkout.workout.id}`, 'DELETE', null, token1);
    const checkDelRes = await requestJson(`http://localhost:5001/api/fitness/workouts/${createdWorkout.workout.id}`, 'GET', null, token1);
    recordResult(
      33,
      'Delete workout removes workout (subsequent GET returns 404)',
      delRes.statusCode === 200 && checkDelRes.statusCode === 404,
      delRes.statusCode
    );

    // ============================================================
    // 5. GOAL & DASHBOARD INTEGRATION (34 - 36)
    // ============================================================

    // Test 34: Workout Goal Progress Integration
    // Create goal: 5 workouts this month
    const workoutGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Hit 5 Workouts This Month',
      category: 'fitness',
      metric_source: 'workout_sessions_count',
      target_value: 5,
      unit: 'workouts',
      start_date: todayStr,
      end_date: getOffsetDateString(30)
    }, token1);
    const workoutGoal = workoutGoalRes.data?.data;

    // We already have 1 remaining workout logged today (fullWorkout)
    const goalProg1 = await requestJson(`http://localhost:5001/api/goals/${workoutGoal.id}/progress`, 'GET', null, token1);
    const gCur1 = goalProg1.data?.data?.progress?.current_value;

    // Log another workout
    const secondWorkoutRes = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'Morning Run',
      workout_type: 'cardio',
      duration_minutes: 30,
      distance_km: 4.5,
      performed_at: pastWorkoutTime
    }, token1);

    const goalProg2 = await requestJson(`http://localhost:5001/api/goals/${workoutGoal.id}/progress`, 'GET', null, token1);
    const gCur2 = goalProg2.data?.data?.progress?.current_value;
    recordResult(
      34,
      'Workout sessions goal progress updates automatically when workout is logged',
      goalProg2.statusCode === 200 && gCur2 === gCur1 + 1,
      goalProg2.statusCode,
      `Before: ${gCur1}, After: ${gCur2}`
    );

    // Test 35: Muscle-set Goal Progress Integration
    // Create goal: 10 sets
    const muscleSetGoalRes = await requestJson('http://localhost:5001/api/goals', 'POST', {
      title: 'Complete 10 Sets',
      category: 'fitness',
      metric_source: 'muscle_sets_count',
      target_value: 10,
      unit: 'sets',
      start_date: todayStr,
      end_date: getOffsetDateString(30)
    }, token1);
    const muscleSetGoal = muscleSetGoalRes.data?.data;
    const muscleProg1 = await requestJson(`http://localhost:5001/api/goals/${muscleSetGoal.id}/progress`, 'GET', null, token1);
    const mCur1 = muscleProg1.data?.data?.progress?.current_value;

    // Log a workout with 4 sets
    await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', {
      title: 'Extra Chest Sets',
      workout_type: 'strength',
      duration_minutes: 25,
      performed_at: pastWorkoutTime,
      exercises: [
        {
          exercise_id: 1,
          sets: [
            { set_number: 1, reps: 10, weight_kg: 60 },
            { set_number: 2, reps: 10, weight_kg: 60 },
            { set_number: 3, reps: 8, weight_kg: 65 },
            { set_number: 4, reps: 8, weight_kg: 65 }
          ]
        }
      ]
    }, token1);

    const muscleProg2 = await requestJson(`http://localhost:5001/api/goals/${muscleSetGoal.id}/progress`, 'GET', null, token1);
    const mCur2 = muscleProg2.data?.data?.progress?.current_value;
    recordResult(
      35,
      'Muscle sets goal progress updates automatically when sets are logged (+4 sets)',
      muscleProg2.statusCode === 200 && mCur2 === mCur1 + 4,
      muscleProg2.statusCode,
      `Before: ${mCur1}, After: ${mCur2}`
    );

    // Test 36: Dashboard Regression
    const dashRes = await requestJson(`http://localhost:5001/api/dashboard/summary?date=${todayStr}`, 'GET', null, token1);
    const dashData = dashRes.data?.data;
    const workoutsCount = dashData?.summary?.workouts !== undefined ? dashData.summary.workouts : dashData?.workouts;
    recordResult(
      36,
      'Dashboard summary returns 200 with workouts count reflected without 500 errors',
      dashRes.statusCode === 200 && typeof workoutsCount === 'number' && workoutsCount >= 2,
      dashRes.statusCode,
      `Workouts count: ${workoutsCount}`
    );

    // ============================================================
    // 6. MODULE REGRESSION CHECKS (37 - 39)
    // ============================================================

    // Test 37: Goals module endpoint remains functional
    const goalsCheckRes = await requestJson('http://localhost:5001/api/goals/summary', 'GET', null, token1);
    recordResult(37, 'Goals summary endpoint remains functional', goalsCheckRes.statusCode === 200, goalsCheckRes.statusCode);

    // Test 38: Tasks & Habits module endpoint remains functional
    const tasksCheckRes = await requestJson('http://localhost:5001/api/tasks/summary', 'GET', null, token1);
    recordResult(38, 'Tasks summary endpoint remains functional', tasksCheckRes.statusCode === 200, tasksCheckRes.statusCode);

    // Test 39: Coding tracker stats endpoint remains functional
    const codingCheckRes = await requestJson('http://localhost:5001/api/coding/stats', 'GET', null, token1);
    recordResult(39, 'Coding tracker stats endpoint remains functional', codingCheckRes.statusCode === 200, codingCheckRes.statusCode);

    // Cleanup test data
    await pool.query('DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE user_id IN (?, ?))', [user1.id, user2.id]);
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1.id, user2.id]);
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1.id, user2.id]);

// =========================================================================
    // Tests 40-56: Mandatory Exercise Checks by exact name
    // =========================================================================
    const mandatoryExercises = [
      'Barbell Bench Press (Flat)',
      'Incline Dumbbell Press',
      'Barbell Back Squat',
      'Leg Press',
      'Romanian Deadlift',
      'Lat Pulldown',
      'Barbell Row',
      'Barbell Overhead Press',
      'Dumbbell Lateral Raise',
      'Dumbbell Curl',
      'Hammer Curl',
      'Cable Triceps Pushdown',
      'Skull Crushers',
      'Barbell Hip Thrust',
      'Standing Calf Raise',
      'Cable Crunch',
      'Ab Wheel Rollout'
    ];

    const catalogRes = await requestJson('http://localhost:5001/api/fitness/exercises?limit=300', 'GET', null, token1);
    const catalogNames = catalogRes.data?.data?.map(e => e.name) || [];

    for (let i = 0; i < mandatoryExercises.length; i++) {
      const exName = mandatoryExercises[i];
      const found = catalogNames.includes(exName);
      recordResult(40 + i, `Mandatory exercise exists: ${exName}`, found, catalogRes.statusCode, found ? null : 'Not found in DB');
    }

    // =========================================================================
    // Tests 57-71: Mandatory Searches
    // =========================================================================
    const searches = [
      'chest', 'upper chest', 'back', 'lat', 'shoulders', 'delt', 'rear delt',
      'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs', 'obliques'
    ];

    for (let i = 0; i < searches.length; i++) {
      const q = searches[i];
      const sRes = await requestJson(`http://localhost:5001/api/fitness/exercises?search=${encodeURIComponent(q)}&limit=10`, 'GET', null, token1);
      const found = sRes.data?.data?.length > 0;
      recordResult(57 + i, `Search for '${q}' returns results`, found, sRes.statusCode, found ? null : 'No results returned');
    }




    // =========================================================================
    // Tests 72-73: Duration & Volume Regression Tests using deltas
    // =========================================================================

    const rtSumBaseRes = await requestJson('http://localhost:5001/api/fitness/summary', 'GET', null, token1);
    const sumBase = rtSumBaseRes.data.data;

    // Test 72: One workout -> correct duration (No Duplication)
    const rtWorkout1 = {
      title: "Regression leg day",
      workout_type: "Strength",
      duration_minutes: 45,
      performed_at: new Date().toISOString(),
      notes: "Testing duration",
      exercises: [
        {
          exercise_id: 1,
          sets: [
            { reps: 10, weight_kg: 100, rpe: 8 },
            { reps: 10, weight_kg: 100, rpe: 8 },
            { reps: 10, weight_kg: 100, rpe: 8 }
          ]
        },
        {
          exercise_id: 1,
          sets: [
            { reps: 10, weight_kg: 100, rpe: 8 },
            { reps: 10, weight_kg: 100, rpe: 8 },
            { reps: 10, weight_kg: 100, rpe: 8 }
          ]
        },
        {
          exercise_id: 1,
          sets: [
            { reps: 10, weight_kg: 100, rpe: 8 },
            { reps: 10, weight_kg: 100, rpe: 8 },
            { reps: 10, weight_kg: 100, rpe: 8 }
          ]
        }
      ]
    };
    const rw1Res = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', rtWorkout1, token1);

    const regSum1Res = await requestJson('http://localhost:5001/api/fitness/summary', 'GET', null, token1);
    const sum1 = regSum1Res.data.data;

    // Deltas
    const deltaDur1 = sum1.total_duration_minutes - sumBase.total_duration_minutes;
    const deltaSets1 = sum1.total_sets - sumBase.total_sets;
    const deltaVol1 = sum1.total_volume - sumBase.total_volume;

    recordResult(72, "One workout -> correct duration (No JOIN duplication)", deltaDur1 === 45 && deltaSets1 === 9 && deltaVol1 === 9000, regSum1Res.statusCode, `Dur: ${deltaDur1}, Vol: ${deltaVol1}`);

    // Test 73: Multiple workouts -> summed once per workout
    const rtWorkout2 = {
      title: "Regression chest day",
      workout_type: "Strength",
      duration_minutes: 60,
      performed_at: new Date().toISOString(),
      notes: "Testing duration 2",
      exercises: [
        {
          exercise_id: 1,
          sets: [
            { reps: 5, weight_kg: 200, rpe: 9 },
            { reps: 5, weight_kg: 200, rpe: 9 },
            { reps: 5, weight_kg: 200, rpe: 9 }
          ]
        },
        {
          exercise_id: 1,
          sets: [
            { reps: 5, weight_kg: 200, rpe: 9 },
            { reps: 5, weight_kg: 200, rpe: 9 },
            { reps: 5, weight_kg: 200, rpe: 9 }
          ]
        }
      ]
    };
    const rw2Res = await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', rtWorkout2, token1);

    const regSum2Res = await requestJson('http://localhost:5001/api/fitness/summary', 'GET', null, token1);
    const sum2 = regSum2Res.data.data;

    const deltaDur2 = sum2.total_duration_minutes - sumBase.total_duration_minutes;
    const deltaSets2 = sum2.total_sets - sumBase.total_sets;
    const deltaVol2 = sum2.total_volume - sumBase.total_volume;

    recordResult(73, "Multiple workouts -> duration summed once per workout", deltaDur2 === 105 && deltaSets2 === 15 && deltaVol2 === 15000, regSum2Res.statusCode, `Dur: ${deltaDur2}, Vol: ${deltaVol2}`);

    // =========================================================================
    // Tests 74-88: Analytics API Tests (15 tests)
    // =========================================================================

    // Log a fresh workout for analytics testing
    const analyticsWorkout = {
      title: "Analytics Test Workout",
      workout_type: "Strength",
      duration_minutes: 50,
      performed_at: new Date().toISOString(),
      notes: "Analytics data",
      exercises: [
        {
          exercise_id: 1,
          sets: [
            { reps: 10, weight_kg: 100, rpe: 8 },
            { reps: 10, weight_kg: 100, rpe: 8 }
          ]
        },
        {
          exercise_id: 2, // Ensure latPulldownId exists in context, but since it's dynamic, I'll use benchPressId
          sets: [
            { reps: 12, weight_kg: 60, rpe: 7 }
          ]
        }
      ]
    };
    await requestJson('http://localhost:5001/api/fitness/workouts', 'POST', analyticsWorkout, token1);

    const aRes = await requestJson('http://localhost:5001/api/fitness/analytics?period=all', 'GET', null, token1);
    const aData = aRes.data?.data;

    recordResult(74, 'Analytics endpoint returns 200 OK', aRes.statusCode === 200, aRes.statusCode);
    recordResult(75, 'Analytics response contains summary object', !!aData?.summary, aRes.statusCode);
    recordResult(76, 'Analytics summary contains total_workouts > 0', aData?.summary?.total_workouts > 0, aRes.statusCode);
    recordResult(77, 'Analytics summary contains total_duration_minutes', aData?.summary?.total_duration_minutes !== undefined, aRes.statusCode);
    recordResult(78, 'Analytics summary contains total_sets', aData?.summary?.total_sets > 0, aRes.statusCode);
    recordResult(79, 'Analytics summary contains total_volume', aData?.summary?.total_volume > 0, aRes.statusCode);
    recordResult(80, 'Analytics volume_trend is an array', Array.isArray(aData?.volume_trend), aRes.statusCode);
    recordResult(81, 'Analytics volume_trend has data points', aData?.volume_trend.length > 0, aRes.statusCode);
    recordResult(82, 'Analytics muscle_distribution is an array', Array.isArray(aData?.muscle_distribution), aRes.statusCode);
    recordResult(83, 'Analytics top_exercises is an array', Array.isArray(aData?.top_exercises), aRes.statusCode);
    recordResult(84, 'Analytics top_exercises contains logged exercise', aData?.top_exercises.some(e => e.exercise_id === 1), aRes.statusCode);
    recordResult(85, 'Analytics consistency object exists', !!aData?.consistency, aRes.statusCode);
    recordResult(86, 'Analytics training_types is an array', Array.isArray(aData?.training_types), aRes.statusCode);
    recordResult(87, 'Analytics recent_prs is an array', Array.isArray(aData?.recent_prs), aRes.statusCode);

    // User 2 Analytics Isolation
    const aRes2 = await requestJson('http://localhost:5001/api/fitness/analytics?period=all', 'GET', null, token2);
    const aData2 = aRes2.data?.data;
    recordResult(88, 'Analytics respects user isolation (User 2 has 0 workouts)', aData2?.summary?.total_workouts === 0, aRes2.statusCode);

    // End Analytics Tests
  console.log('====================================================\n');

    } catch (err) {


    console.error('Fatal error running fitness test suite:', err);
    failed++;
  } finally {
    if (serverInstance) {
      serverInstance.close();
    }
  }

  console.log('\n====================================================');



    if (failed > 0) {
    console.error('Failed test summary:');
    failedTests.forEach((f) => {
      console.error(`- Test ${f.testNumber}: ${f.testName} (${f.error})`);
    });
    process.exit(1);
  } else {
    console.log('ALL FITNESS TRACKER TESTS PASSED PERFECTLY!');
    process.exit(0);
  }
}

runFitnessTestSuite();
