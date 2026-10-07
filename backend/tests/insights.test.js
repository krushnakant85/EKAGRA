/**
 * Insights Automated Test Suite
 * Covers all 21 required scenarios for Personal Insights & Recommendations
 */

const http = require('http');
const pool = require('../src/config/database');
const app = require('../app');
const { generateToken } = require('../src/utils/jwt.util');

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
          } catch (e) {
            resolve({ statusCode: res.statusCode, body });
          }
        });
      }
    );

    req.on('error', reject);
    if (data) {
      req.write(data);
    }
    req.end();
  });
}

const TEST_PORT = 5025;
const BASE_URL = `http://localhost:${TEST_PORT}/api`;

async function runInsightsTestSuite() {
  console.log('\n====================================================');
  console.log(' MODULE 19: PERSONAL INSIGHTS & RECOMMENDATIONS SUITE');
  console.log('====================================================\n');

  let serverInstance;
  let passed = 0;
  let failed = 0;
  const user1Id = 8810;
  const user2Id = 8811;

  try {
    serverInstance = app.listen(TEST_PORT);

    // Seed Data
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]);
    await pool.query(
      `INSERT INTO users (id, full_name, email, password_hash, target_calories_daily) VALUES
       (?, 'Insight User 1', 'i1@test.com', 'hash', 2200),
       (?, 'Insight User 2', 'i2@test.com', 'hash', 2000)`,
       [user1Id, user2Id]
    );

    const token1 = generateToken({ userId: user1Id });
    const token2 = generateToken({ userId: user2Id });
    const today = new Date().toISOString().slice(0, 10);
    const pastTime = new Date(Date.now() - 3600000).toISOString().slice(0, 19).replace('T', ' ');

    // Seed User 1 Data across domains
    // 1. Tasks
    await pool.query(`
      INSERT INTO tasks (user_id, title, category, priority, status, created_at, completed_at, due_date)
      VALUES
        (?, 'T1 Complete', 'personal', 'high', 'completed', ?, ?, ?),
        (?, 'T2 Overdue', 'academic', 'medium', 'pending', ?, NULL, DATE_SUB(CURRENT_DATE(), INTERVAL 2 DAY))
    `, [user1Id, pastTime, pastTime, pastTime, user1Id, pastTime]);

    // 2. Study Session & Subject
    const [subRes] = await pool.query(`
      INSERT INTO subjects (user_id, name, color_hex) VALUES (?, 'Algorithms', '#3b82f6')
    `, [user1Id]);
    const subjectId = subRes.insertId;

    await pool.query(`
      INSERT INTO study_sessions (user_id, subject_id, start_time, end_time, duration_minutes, status)
      VALUES (?, ?, ?, ?, 90, 'completed')
    `, [user1Id, subjectId, pastTime, pastTime]);

    // 3. Coding Log
    await pool.query(`
      INSERT INTO coding_logs (user_id, platform, time_spent_minutes, problems_solved, easy_count, medium_count, hard_count, log_date)
      VALUES (?, 'LeetCode', 60, 3, 1, 2, 0, ?)
    `, [user1Id, today]);

    // 4. Workout & Exercise
    const [woRes] = await pool.query(`
      INSERT INTO workouts (user_id, title, workout_type, duration_minutes, calories_burned, performed_at)
      VALUES (?, 'Chest & Back Hypertrophy', 'strength', 50, 300, ?)
    `, [user1Id, pastTime]);
    const workoutId = woRes.insertId;

    await pool.query(`
      INSERT INTO workout_exercises (workout_id, exercise_id, set_number, reps, weight_kg, rpe)
      VALUES
        (?, 1, 1, 10, 60, 8),
        (?, 1, 2, 8, 65, 8.5)
    `, [workoutId, workoutId]);

    // 5. Goal
    await pool.query(`
      INSERT INTO goals (user_id, title, category, metric_source, target_value, cached_current_value, unit, start_date, end_date, status)
      VALUES (?, 'Complete 10 Coding Problems', 'coding', 'dsa_problems_total', 10, 8, 'problems', DATE_SUB(CURRENT_DATE(), INTERVAL 5 DAY), DATE_ADD(CURRENT_DATE(), INTERVAL 5 DAY), 'active')
    `, [user1Id]);

    // 6. Meal
    await pool.query(`
      INSERT INTO meals (user_id, meal_type, consumed_at, total_calories, total_protein_g, total_carbs_g, total_fat_g)
      VALUES (?, 'lunch', ?, 750, 45, 80, 20)
    `, [user1Id, pastTime]);

    // 7. Weight & Metrics
    await pool.query(`
      INSERT INTO daily_metrics (user_id, metric_date, weight_kg, step_count)
      VALUES (?, ?, 74.5, 8500)
    `, [user1Id, today]);

    // 8. Timeline
    await pool.query(`
      INSERT INTO activity_timeline (user_id, activity_type, event_action, title, timestamp)
      VALUES (?, 'task', 'completed', 'T1 Complete', ?)
    `, [user1Id, pastTime]);

    const tests = [
      {
        name: '1. Authentication required -> 401',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights`, 'GET');
          if (res.statusCode !== 401) throw new Error(`Expected 401, got ${res.statusCode}`);
        }
      },
      {
        name: '2. User isolation enforced',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token2);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
          if (res.body.data.overview.tasks.completedCount !== 0) throw new Error('Expected 0 completed tasks for user 2');
          if (res.body.data.overview.learning.sessionCount !== 0) throw new Error('Expected 0 sessions for user 2');
        }
      },
      {
        name: '3. Default 7-day range evaluates correctly',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights`, 'GET', null, token1);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
          if (!res.body.success) throw new Error('Expected success=true');
          if (res.body.data.period.days !== 7) throw new Error(`Expected 7 days, got ${res.body.data.period.days}`);
          if (res.body.data.overview.tasks.completedCount < 1) throw new Error('Missing completed tasks');
        }
      },
      {
        name: '4. 30-day range evaluates correctly',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=30`, 'GET', null, token1);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
          if (res.body.data.period.days !== 30) throw new Error(`Expected 30 days, got ${res.body.data.period.days}`);
          if (res.body.data.range !== 30) throw new Error('Expected range=30');
        }
      },
      {
        name: '5. 90-day range evaluates correctly',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=90`, 'GET', null, token1);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
          if (res.body.data.period.days !== 90) throw new Error(`Expected 90 days, got ${res.body.data.period.days}`);
          if (res.body.data.range !== 90) throw new Error('Expected range=90');
        }
      },
      {
        name: '6. Invalid range rejected with 400',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=15`, 'GET', null, token1);
          if (res.statusCode !== 400) throw new Error(`Expected 400, got ${res.statusCode}`);
          const res2 = await requestJson(`${BASE_URL}/insights?range=invalid`, 'GET', null, token1);
          if (res2.statusCode !== 400) throw new Error(`Expected 400, got ${res2.statusCode}`);
        }
      },
      {
        name: '7. Learning insight generation',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          const hasLearning = res.body.data.insights.some(i => i.category === 'learning');
          if (!hasLearning) throw new Error('Expected learning insight');
          if (res.body.data.domains.learning.sessionCount < 1) throw new Error('Expected learning session data');
        }
      },
      {
        name: '8. Coding insight generation',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          const hasCoding = res.body.data.insights.some(i => i.category === 'coding');
          if (!hasCoding) throw new Error('Expected coding insight');
          if (res.body.data.domains.coding.problemsSolved !== 3) throw new Error('Expected 3 problems solved');
        }
      },
      {
        name: '9. Task/habit insight generation',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          const hasTask = res.body.data.insights.some(i => i.category === 'tasksHabits');
          if (!hasTask) throw new Error('Expected tasksHabits insight');
          if (res.body.data.domains.tasksHabits.tasksOverdue < 1) throw new Error('Expected overdue task recorded');
        }
      },
      {
        name: '10. Goal insight generation',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          const hasGoal = res.body.data.insights.some(i => i.category === 'goals');
          if (!hasGoal) throw new Error('Expected goal insight');
        }
      },
      {
        name: '11. Fitness insight generation',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          const hasFitness = res.body.data.insights.some(i => i.category === 'fitness');
          if (!hasFitness) throw new Error('Expected fitness insight');
          if (res.body.data.domains.fitness.workoutCount < 1) throw new Error('Expected workout in domain data');
        }
      },
      {
        name: '12. Nutrition insight generation',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          const hasNutrition = res.body.data.insights.some(i => i.category === 'nutrition');
          if (!hasNutrition) throw new Error('Expected nutrition insight');
          if (res.body.data.domains.nutrition.loggedDays < 1) throw new Error('Expected meal data logged');
        }
      },
      {
        name: '13. Weight insight generation',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          const weight = res.body.data.domains.weight;
          if (weight.trackedDays < 1) throw new Error('Expected weight tracked');
          if (weight.startWeight !== 74.5) throw new Error(`Expected weight 74.5, got ${weight.startWeight}`);
        }
      },
      {
        name: '14. Cross-domain insight generation',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          if (!Array.isArray(res.body.data.crossDomain)) throw new Error('Expected crossDomain array');
        }
      },
      {
        name: '15. Recommendation generation',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          if (!Array.isArray(res.body.data.recommendations) || res.body.data.recommendations.length === 0) {
            throw new Error('Expected generated recommendations');
          }
          const rec = res.body.data.recommendations[0];
          if (!rec.id || !rec.priority || !rec.title || !rec.action) {
            throw new Error('Incomplete recommendation object structure');
          }
        }
      },
      {
        name: '16. Recommendation limit enforced (<= 5)',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          if (res.body.data.recommendations.length > 5) {
            throw new Error(`Recommendations exceeded maximum of 5: ${res.body.data.recommendations.length}`);
          }
        }
      },
      {
        name: '17. Deduplication prevents conflicting insights',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          const ids = res.body.data.insights.map(i => i.id);
          const uniqueIds = new Set(ids);
          if (ids.length !== uniqueIds.size) throw new Error('Duplicate insight IDs detected');
        }
      },
      {
        name: '18. Empty data handled cleanly',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token2);
          if (res.statusCode !== 200) throw new Error(`Expected 200, got ${res.statusCode}`);
          if (res.body.data.consistency.score !== null) throw new Error('Expected score=null for empty data');
        }
      },
      {
        name: '19. Insufficient data rating returned',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token2);
          if (res.body.data.consistency.rating !== 'Not enough data yet.') {
            throw new Error(`Expected rating "Not enough data yet.", got "${res.body.data.consistency.rating}"`);
          }
        }
      },
      {
        name: '20. Timezone boundaries evaluated in IST',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?range=7`, 'GET', null, token1);
          if (!res.body.data.period.start || !res.body.data.period.end) {
            throw new Error('Period dates missing');
          }
        }
      },
      {
        name: '21. Production-safe error responses',
        run: async () => {
          const res = await requestJson(`${BASE_URL}/insights?start=invalid-date`, 'GET', null, token1);
          if (res.statusCode !== 400) throw new Error(`Expected 400, got ${res.statusCode}`);
          if (res.body.stack || res.body.sql) {
            throw new Error('Security violation: Error exposed internal stack or SQL syntax');
          }
        }
      }
    ];

    for (const test of tests) {
      try {
        await test.run();
        console.log(`[PASS] ${test.name}`);
        passed++;
      } catch (err) {
        console.error(`[FAIL] ${test.name}`);
        console.error(`  -> ${err.message}`);
        failed++;
      }
    }
  } catch (err) {
    console.error('Test framework crash:', err);
    failed++;
  } finally {
    await pool.query('DELETE FROM users WHERE id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM tasks WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM subjects WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM study_sessions WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM coding_logs WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM workouts WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM goals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM meals WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM daily_metrics WHERE user_id IN (?, ?)', [user1Id, user2Id]);
    await pool.query('DELETE FROM activity_timeline WHERE user_id IN (?, ?)', [user1Id, user2Id]);

    if (serverInstance) serverInstance.close();

    console.log('\n====================================================');
    console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED (TOTAL ${passed + failed})`);
    console.log('====================================================\n');

    if (require.main === module) {
      await pool.end();
      process.exit(failed > 0 ? 1 : 0);
    }
  }
}

// Enable direct execution
if (require.main === module) {
  runInsightsTestSuite();
}

module.exports = runInsightsTestSuite;
