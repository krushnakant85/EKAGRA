/**
 * Module 21: Achievements, Streaks & Milestones Automated Test Suite
 *
 * Comprehensive verification for:
 * 1. Authentication requirement
 * 2. Strict user isolation
 * 3. Achievement catalog definitions (39 items)
 * 4. Category filtering
 * 5. Learning milestones (sessions & hours)
 * 6. Coding milestones (sessions & problems)
 * 7. Fitness milestones (workouts, hours & PRs)
 * 8. Goal milestones (creation & completions)
 * 9. Task milestones
 * 10. Habit streak milestones
 * 11. Nutrition milestones
 * 12. Weight milestones
 * 13. General active days productivity milestones
 * 14. Streak engine current/longest calculation
 * 15. Streak break handling (midnight grace period)
 * 16. Duplicate day activity handling (single active day)
 * 17. IST boundary conversion (18:29:59 vs 18:30:00 UTC)
 * 18. Achievement progress calculation
 * 19. Unlock persistence in user_achievements table
 * 20. Idempotent reconciliation / duplicate prevention
 * 21. Historical data reconciliation
 * 22. In-app unlock notification dispatch
 * 23. Empty user state
 * 24. Summary endpoint metrics
 * 25. Streaks endpoint metrics
 * 26. Production safe error handling
 */

const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');
const { generateToken } = require('../src/utils/jwt.util');
const { getAppTodayDateString, utcToIst } = require('../src/utils/date.util');
const { calculateStreak, getPreviousDayStr } = require('../src/utils/streakEngine');

const TEST_PORT = 5027;
const BASE_URL = `http://localhost:${TEST_PORT}/api`;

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
        method: method,
        headers: headers
      },
      (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            const parsed = body ? JSON.parse(body) : null;
            resolve({ statusCode: res.statusCode, body: parsed });
          } catch {
            resolve({ statusCode: res.statusCode, body });
          }
        });
      }
    );

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runAchievementsTestSuite() {
  console.log('\n====================================================');
  console.log(' MODULE 21: ACHIEVEMENTS, STREAKS & MILESTONES TESTS');
  console.log('====================================================\n');

  let serverInstance;
  let passed = 0;
  let failed = 0;

  const user1Id = 8920;
  const user2Id = 8921;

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
    serverInstance = app.listen(TEST_PORT);

    // Clean up test data
    await pool.query('DELETE FROM user_achievements WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM notifications WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM study_sessions WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM coding_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE user_id IN (?, ?))', [user1Id, user2Id]);
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM habit_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM habits WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM meals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM daily_metrics WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]);

    // Seed test users
    await pool.query(
      `INSERT INTO users (id, full_name, email, password_hash) VALUES
       (?, 'Achievement User 1', 'achieve1@test.com', 'hash'),
       (?, 'Achievement User 2', 'achieve2@test.com', 'hash')`,
      [user1Id, user2Id]
    );

    const token1 = generateToken({ userId: user1Id });
    const token2 = generateToken({ userId: user2Id });
    const todayStr = getAppTodayDateString();
    const yesterdayStr = getPreviousDayStr(todayStr);

    // -------------------------------------------------------------------------
    // TEST 1: Authentication Requirement
    // -------------------------------------------------------------------------
    const unauthRes = await requestJson(`${BASE_URL}/achievements`, 'GET');
    assert('1. GET /api/achievements requires authentication (401)', unauthRes.statusCode === 401);

    // -------------------------------------------------------------------------
    // TEST 2: Achievement Catalog Definitions Available
    // -------------------------------------------------------------------------
    const catalogRes = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token1);
    assert(
      '2. GET /api/achievements returns all 39 active definitions',
      catalogRes.statusCode === 200 &&
      Array.isArray(catalogRes.body.data) &&
      catalogRes.body.data.length === 39,
      `Expected 39, got: ${catalogRes.body?.data?.length}`
    );

    // -------------------------------------------------------------------------
    // TEST 3: Category Filtering
    // -------------------------------------------------------------------------
    const learningRes = await requestJson(`${BASE_URL}/achievements?category=learning`, 'GET', null, token1);
    assert(
      '3. GET /api/achievements?category=learning filters accurately (8 items)',
      learningRes.statusCode === 200 &&
      learningRes.body.data.length === 8 &&
      learningRes.body.data.every(a => a.category === 'learning')
    );

    const fitnessRes = await requestJson(`${BASE_URL}/achievements?category=fitness`, 'GET', null, token1);
    assert(
      '4. GET /api/achievements?category=fitness filters accurately (8 items)',
      fitnessRes.statusCode === 200 &&
      fitnessRes.body.data.length === 8 &&
      fitnessRes.body.data.every(a => a.category === 'fitness')
    );

    // -------------------------------------------------------------------------
    // TEST 5: Empty User State
    // -------------------------------------------------------------------------
    const summaryEmptyRes = await requestJson(`${BASE_URL}/achievements/summary`, 'GET', null, token2);
    assert(
      '5. User with zero activity has 0 unlocked and 0% completion',
      summaryEmptyRes.statusCode === 200 &&
      summaryEmptyRes.body.data.unlockedCount === 0 &&
      summaryEmptyRes.body.data.completionPercentage === 0 &&
      summaryEmptyRes.body.data.recentUnlocks.length === 0
    );

    // -------------------------------------------------------------------------
    // TEST 6: First Study Session Unlock
    // -------------------------------------------------------------------------
    await pool.query(`
      INSERT INTO study_sessions (user_id, start_time, duration_minutes, status)
      VALUES (?, UTC_TIMESTAMP(), 45, 'completed')
    `, [user1Id]);

    const studyUnlockRes = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token1);
    const firstStudyAch = studyUnlockRes.body.data.find(a => a.key === 'learning_sessions_1');
    assert(
      '6. First Study Session unlocks automatically upon completing session',
      firstStudyAch && firstStudyAch.isUnlocked === true && firstStudyAch.unlockedAt !== null
    );

    // -------------------------------------------------------------------------
    // TEST 7: User Isolation
    // -------------------------------------------------------------------------
    const user2Check = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token2);
    const user2StudyAch = user2Check.body.data.find(a => a.key === 'learning_sessions_1');
    assert(
      '7. User 2 does not receive User 1 unlocks (strict isolation)',
      user2StudyAch && user2StudyAch.isUnlocked === false
    );

    // -------------------------------------------------------------------------
    // TEST 8: Learning Hours Milestone
    // -------------------------------------------------------------------------
    // Add sessions totaling 600 minutes for user 1
    await pool.query(`
      INSERT INTO study_sessions (user_id, start_time, duration_minutes, status)
      VALUES
        (?, UTC_TIMESTAMP(), 200, 'completed'),
        (?, UTC_TIMESTAMP(), 200, 'completed'),
        (?, UTC_TIMESTAMP(), 155, 'completed')
    `, [user1Id, user1Id, user1Id]); // Total duration: 45 + 555 = 600 min

    const hoursRes = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token1);
    const hours10Ach = hoursRes.body.data.find(a => a.key === 'learning_hours_10');
    assert(
      '8. 10 Hours Learning (600 minutes) unlocks when duration reached',
      hours10Ach && hours10Ach.isUnlocked === true
    );

    // -------------------------------------------------------------------------
    // TEST 9: Coding Session & Problems Milestone
    // -------------------------------------------------------------------------
    await pool.query(`
      INSERT INTO coding_logs (user_id, platform, problems_solved, time_spent_minutes, log_date)
      VALUES (?, 'LeetCode', 100, 120, ?)
    `, [user1Id, todayStr]);

    const codingAchRes = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token1);
    const firstCoding = codingAchRes.body.data.find(a => a.key === 'coding_sessions_1');
    const problems100 = codingAchRes.body.data.find(a => a.key === 'coding_problems_100');
    assert(
      '9. First Coding Session and 100 Problems Solved unlock from coding data',
      firstCoding && firstCoding.isUnlocked === true &&
      problems100 && problems100.isUnlocked === true
    );

    // -------------------------------------------------------------------------
    // TEST 10: Fitness Workouts & Training Hours
    // -------------------------------------------------------------------------
    await pool.query(`
      INSERT INTO workouts (user_id, title, duration_minutes, performed_at)
      VALUES (?, 'Leg Day Heavy', 600, UTC_TIMESTAMP())
    `, [user1Id]);

    const fitnessAchRes = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token1);
    const firstWorkout = fitnessAchRes.body.data.find(a => a.key === 'fitness_workouts_1');
    const workoutHours10 = fitnessAchRes.body.data.find(a => a.key === 'fitness_hours_10');
    assert(
      '10. First Workout and 10 Training Hours unlock from workout records',
      firstWorkout && firstWorkout.isUnlocked === true &&
      workoutHours10 && workoutHours10.isUnlocked === true
    );

    // -------------------------------------------------------------------------
    // TEST 11: Fitness PR Achievements
    // -------------------------------------------------------------------------
    // Seed exercise and sets
    const [mg] = await pool.query('SELECT id FROM muscle_groups LIMIT 1');
    const mgId = mg[0]?.id || 1;
    const [ex1] = await pool.query(`
      INSERT INTO exercises (name, primary_muscle_group_id, equipment_type)
      VALUES ('Test Bench Press', ?, 'barbell')
    `, [mgId]);
    const exerciseId = ex1.insertId;

    const [wRow] = await pool.query('SELECT id FROM workouts WHERE user_id = ? LIMIT 1', [user1Id]);
    const workoutId = wRow[0].id;

    await pool.query(`
      INSERT INTO workout_exercises (workout_id, exercise_id, set_number, reps, weight_kg)
      VALUES (?, ?, 1, 8, 80.00)
    `, [workoutId, exerciseId]);

    const prAchRes = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token1);
    const firstPrAch = prAchRes.body.data.find(a => a.key === 'fitness_pr_1');
    assert(
      '11. First Personal Record unlocks from exercise PR calculation',
      firstPrAch && firstPrAch.isUnlocked === true
    );

    // -------------------------------------------------------------------------
    // TEST 12: Goal Milestones (Creation & Completion)
    // -------------------------------------------------------------------------
    await pool.query(`
      INSERT INTO goals (user_id, title, category, tracking_type, metric_source, target_value, unit, start_date, end_date, status)
      VALUES (?, 'Learn System Design', 'academic', 'manual', 'manual_checkpoint', 10, 'chapters', '2026-10-01', '2026-10-31', 'completed')
    `, [user1Id]);

    const goalsAchRes = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token1);
    const goalCreatedAch = goalsAchRes.body.data.find(a => a.key === 'goals_created_1');
    const goalCompletedAch = goalsAchRes.body.data.find(a => a.key === 'goals_completed_1');
    assert(
      '12. First Goal Created and First Goal Completed unlock properly',
      goalCreatedAch && goalCreatedAch.isUnlocked === true &&
      goalCompletedAch && goalCompletedAch.isUnlocked === true
    );

    // -------------------------------------------------------------------------
    // TEST 13: Task Milestones
    // -------------------------------------------------------------------------
    await pool.query(`
      INSERT INTO tasks (user_id, title, status, completed_at)
      VALUES (?, 'Deploy to staging', 'completed', UTC_TIMESTAMP())
    `, [user1Id]);

    const taskAchRes = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token1);
    const firstTaskAch = taskAchRes.body.data.find(a => a.key === 'tasks_completed_1');
    assert(
      '13. First Task Completed unlocks when task marked completed',
      firstTaskAch && firstTaskAch.isUnlocked === true
    );

    // -------------------------------------------------------------------------
    // TEST 14: Nutrition Milestones
    // -------------------------------------------------------------------------
    await pool.query(`
      INSERT INTO meals (user_id, meal_type, consumed_at, total_calories)
      VALUES (?, 'lunch', UTC_TIMESTAMP(), 650.00)
    `, [user1Id]);

    const nutritionAchRes = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token1);
    const firstFoodLog = nutritionAchRes.body.data.find(a => a.key === 'nutrition_logs_1');
    assert(
      '14. First Food Log unlocks from meal tracking',
      firstFoodLog && firstFoodLog.isUnlocked === true
    );

    // -------------------------------------------------------------------------
    // TEST 15: Weight Milestones
    // -------------------------------------------------------------------------
    await pool.query(`
      INSERT INTO daily_metrics (user_id, metric_date, weight_kg)
      VALUES (?, ?, 72.50)
    `, [user1Id, todayStr]);

    const weightAchRes = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token1);
    const firstWeightAch = weightAchRes.body.data.find(a => a.key === 'weight_entries_1');
    assert(
      '15. First Weight Entry unlocks from daily weight measurement',
      firstWeightAch && firstWeightAch.isUnlocked === true
    );

    // -------------------------------------------------------------------------
    // TEST 16: Habit Streak Calculation & Milestone
    // -------------------------------------------------------------------------
    const [hRes] = await pool.query(`
      INSERT INTO habits (user_id, title, frequency, target_days_per_week)
      VALUES (?, 'Read Research Papers', 'daily', 7)
    `, [user1Id]);
    const habitId = hRes.insertId;

    // Seed 7 consecutive days of completed logs
    let cursor = todayStr;
    for (let i = 0; i < 7; i++) {
      await pool.query(`
        INSERT INTO habit_logs (habit_id, user_id, log_date, status)
        VALUES (?, ?, ?, 'completed')
      `, [habitId, user1Id, cursor]);
      cursor = getPreviousDayStr(cursor);
    }

    const habitAchRes = await requestJson(`${BASE_URL}/achievements`, 'GET', null, token1);
    const habitStreak7 = habitAchRes.body.data.find(a => a.key === 'habits_streak_7');
    assert(
      '16. 7-Day Habit Streak unlocks when 7 consecutive days are logged',
      habitStreak7 && habitStreak7.isUnlocked === true
    );

    // -------------------------------------------------------------------------
    // TEST 17: Streak Engine Deterministic Calculations
    // -------------------------------------------------------------------------
    const testDates = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-05', '2026-10-06', '2026-10-07'];
    const streakResult = calculateStreak(testDates, '2026-10-07', 'test');
    assert(
      '17. Streak Engine calculates current = 3, longest = 3 on 2026-10-07',
      streakResult.current === 3 && streakResult.longest === 3 && streakResult.activeToday === true
    );

    // -------------------------------------------------------------------------
    // TEST 18: Streak Break Handling (Midnight Grace Period)
    // -------------------------------------------------------------------------
    // On 2026-10-08 with no activity yet, current streak should still show 3
    const graceResult = calculateStreak(testDates, '2026-10-08', 'test');
    assert(
      '18. Streak Engine preserves active streak during current day (activeToday = false, current = 3)',
      graceResult.current === 3 && graceResult.activeToday === false
    );

    // On 2026-10-09 without activity, streak is broken (current = 0, longest = 3)
    const brokenResult = calculateStreak(testDates, '2026-10-09', 'test');
    assert(
      '19. Streak Engine correctly marks streak broken after 2 missed days (current = 0, longest = 3)',
      brokenResult.current === 0 && brokenResult.longest === 3
    );

    // -------------------------------------------------------------------------
    // TEST 20: Duplicate Day Activity Handling
    // -------------------------------------------------------------------------
    const duplicateDates = ['2026-10-01', '2026-10-01', '2026-10-01', '2026-10-02'];
    const dupResult = calculateStreak(duplicateDates, '2026-10-02', 'test');
    assert(
      '20. Duplicate activities on same calendar day count as 1 active day (current = 2)',
      dupResult.current === 2 && dupResult.totalActiveDays === 2
    );

    // -------------------------------------------------------------------------
    // TEST 21: IST Timezone Boundary Conversion
    // -------------------------------------------------------------------------
    // 2026-10-07 18:29:59 UTC = 2026-10-07 23:59:59 IST (Oct 7)
    // 2026-10-07 18:30:00 UTC = 2026-10-08 00:00:00 IST (Oct 8)
    const datePre = utcToIst('2026-10-07T18:29:59Z');
    const datePost = utcToIst('2026-10-07T18:30:00Z');
    assert(
      '21. IST boundary: 18:29:59 UTC belongs to Oct 7, 18:30:00 UTC belongs to Oct 8',
      datePre.dateStr === '2026-10-07' && datePost.dateStr === '2026-10-08'
    );

    // -------------------------------------------------------------------------
    // TEST 22: Achievement Progress Calculation for Locked Items
    // -------------------------------------------------------------------------
    const lockedAch = habitAchRes.body.data.find(a => a.key === 'habits_streak_30');
    assert(
      '22. Locked achievement shows accurate progress object with percentage',
      lockedAch &&
      lockedAch.isUnlocked === false &&
      lockedAch.progress.current === 7 &&
      lockedAch.progress.target === 30 &&
      lockedAch.progress.percentage === 23.3
    );

    // -------------------------------------------------------------------------
    // TEST 23: Unlock Persistence in Database
    // -------------------------------------------------------------------------
    const [uaRows] = await pool.query('SELECT * FROM user_achievements WHERE user_id = ?', [user1Id]);
    assert(
      '23. Unlocks are persisted into user_achievements with unlocked_at timestamp',
      uaRows.length > 0 && uaRows.every(r => r.unlocked_at !== null)
    );

    // -------------------------------------------------------------------------
    // TEST 24: Duplicate Unlock Prevention (Idempotency)
    // -------------------------------------------------------------------------
    const countBefore = uaRows.length;
    const reconcileRes = await requestJson(`${BASE_URL}/achievements/reconcile`, 'POST', {}, token1);
    const [uaRowsAfter] = await pool.query('SELECT * FROM user_achievements WHERE user_id = ?', [user1Id]);
    assert(
      '24. Reconcile endpoint is strictly idempotent and does not create duplicate unlocks',
      reconcileRes.statusCode === 200 &&
      uaRowsAfter.length === countBefore &&
      reconcileRes.body.data.newlyUnlocked.length === 0
    );

    // -------------------------------------------------------------------------
    // TEST 25: In-App Notification Dispatch
    // -------------------------------------------------------------------------
    const [notifRows] = await pool.query(
      "SELECT * FROM notifications WHERE user_id = ? AND notification_type = 'achievement'",
      [user1Id]
    );
    assert(
      '25. In-app notifications created upon unlocking achievements',
      notifRows.length > 0 && notifRows[0].title.includes('Achievement')
    );

    // -------------------------------------------------------------------------
    // TEST 26: Summary Endpoint
    // -------------------------------------------------------------------------
    const summaryRes = await requestJson(`${BASE_URL}/achievements/summary`, 'GET', null, token1);
    assert(
      '26. GET /api/achievements/summary returns total, unlocked, percentage, and active streaks',
      summaryRes.statusCode === 200 &&
      summaryRes.body.data.totalCount === 39 &&
      summaryRes.body.data.unlockedCount > 0 &&
      summaryRes.body.data.completionPercentage > 0 &&
      summaryRes.body.data.streaks.habits.current === 7 &&
      summaryRes.body.data.topStreak !== null
    );

    // -------------------------------------------------------------------------
    // TEST 27: Streaks Endpoint
    // -------------------------------------------------------------------------
    const streaksRes = await requestJson(`${BASE_URL}/achievements/streaks`, 'GET', null, token1);
    assert(
      '27. GET /api/achievements/streaks returns 6 core streak domains',
      streaksRes.statusCode === 200 &&
      streaksRes.body.data.learning &&
      streaksRes.body.data.coding &&
      streaksRes.body.data.fitness &&
      streaksRes.body.data.habits &&
      streaksRes.body.data.nutrition &&
      streaksRes.body.data.general
    );

    // -------------------------------------------------------------------------
    // TEST 28: Production-Safe Errors
    // -------------------------------------------------------------------------
    const invalidCategoryRes = await requestJson(`${BASE_URL}/achievements?category=invalid_category`, 'GET', null, token1);
    assert(
      '28. Safe error handling: invalid category returns clean 200 empty array without SQL errors',
      invalidCategoryRes.statusCode === 200 &&
      Array.isArray(invalidCategoryRes.body.data) &&
      invalidCategoryRes.body.data.length === 0
    );

  } catch (err) {
    console.error('Unexpected test error in achievements suite:', err);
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
    console.log('All Module 21 Achievements test cases passed cleanly!');
    process.exit(0);
  }
}

if (require.main === module) {
  runAchievementsTestSuite();
}

module.exports = { runAchievementsTestSuite };
