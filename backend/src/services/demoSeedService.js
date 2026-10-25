const pool = require('../config/database');
const { generateToken } = require('../utils/jwt.util');

const DEMO_EMAIL = 'demo@ekagra.app';
let cachedDemoUserId = null;

/**
 * =============================================================================
 * EKAGRA - Demo Account Service & Scoped Seed Manager
 * =============================================================================
 * Architecture:
 * - ADDITIVE seed strictly scoped to demo user only.
 * - Never TRUNCATE or DELETE any table.
 * - Never touches other users' rows.
 * - Scoped reset: ONLY deletes and re-inserts rows where user_id = demoUserId.
 * =============================================================================
 */

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateTime(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function getPastDate(daysAgo, hour = 10, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/**
 * Find or create the base demo user record
 */
async function ensureDemoUserRecord() {
  const [existing] = await pool.query(
    'SELECT id, email, full_name, is_verified FROM users WHERE email = ? LIMIT 1;',
    [DEMO_EMAIL]
  );

  if (existing.length > 0) {
    cachedDemoUserId = existing[0].id;
    return existing[0];
  }

  // Pre-hashed bcrypt placeholder for demo account (direct token login supported)
  const dummyPasswordHash = '$2a$10$eEskGf1Zkm0Q5V5Gv6C1ue23kQJ1W2zK7/x9z8.P0d.rGfT7lHk8m';

  const [insertRes] = await pool.query(
    `INSERT INTO users (
      email, password_hash, full_name, is_verified, email_verified_at,
      university, major, current_semester,
      age, gender, height_cm, target_weight_kg, activity_level,
      target_study_hours_daily, target_steps_daily, target_calories_daily, target_water_ml_daily
    ) VALUES (?, ?, ?, TRUE, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      DEMO_EMAIL,
      dummyPasswordHash,
      'Alex Chen (Demo Student)',
      'State Technical University',
      'Computer Science & Engineering',
      4,
      20,
      'male',
      175.0,
      70.0,
      'moderate',
      4.00,
      8500,
      2200,
      3000
    ]
  );

  cachedDemoUserId = insertRes.insertId;
  return {
    id: insertRes.insertId,
    email: DEMO_EMAIL,
    full_name: 'Alex Chen (Demo Student)',
    is_verified: 1
  };
}

/**
 * Scoped Reset: ONLY deletes rows where user_id = demoUserId.
 * Strictly preserves foreign-key ordering and NEVER touches any other user.
 * ZERO TRUNCATE statements.
 */
async function resetDemoUserData(demoUserId) {
  // 1. Study session pauses & sessions
  await pool.query(
    'DELETE FROM study_session_pauses WHERE study_session_id IN (SELECT id FROM study_sessions WHERE user_id = ?);',
    [demoUserId]
  );
  await pool.query('DELETE FROM study_sessions WHERE user_id = ?;', [demoUserId]);

  // 2. Coding logs
  await pool.query('DELETE FROM coding_logs WHERE user_id = ?;', [demoUserId]);

  // 3. Habit logs & habits
  await pool.query('DELETE FROM habit_logs WHERE user_id = ?;', [demoUserId]);
  await pool.query('DELETE FROM habits WHERE user_id = ?;', [demoUserId]);

  // 4. Tasks
  await pool.query('DELETE FROM tasks WHERE user_id = ?;', [demoUserId]);

  // 5. Goal milestones & goals
  await pool.query(
    'DELETE FROM goal_milestones WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ?);',
    [demoUserId]
  );
  await pool.query('DELETE FROM goals WHERE user_id = ?;', [demoUserId]);

  // 6. Workout exercises & workouts
  await pool.query(
    'DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE user_id = ?);',
    [demoUserId]
  );
  await pool.query('DELETE FROM workouts WHERE user_id = ?;', [demoUserId]);

  // 7. Template exercises & workout templates
  await pool.query(
    'DELETE FROM template_exercises WHERE template_id IN (SELECT id FROM workout_templates WHERE user_id = ?);',
    [demoUserId]
  );
  await pool.query('DELETE FROM workout_templates WHERE user_id = ?;', [demoUserId]);

  // 8. Meal items & meals
  await pool.query(
    'DELETE FROM meal_items WHERE meal_id IN (SELECT id FROM meals WHERE user_id = ?);',
    [demoUserId]
  );
  await pool.query('DELETE FROM meals WHERE user_id = ?;', [demoUserId]);

  // 9. Daily metrics & analytics snapshots
  await pool.query('DELETE FROM daily_metrics WHERE user_id = ?;', [demoUserId]);
  await pool.query('DELETE FROM daily_analytics_snapshots WHERE user_id = ?;', [demoUserId]);

  // 10. Timeline & AI conversations
  await pool.query('DELETE FROM activity_timeline WHERE user_id = ?;', [demoUserId]);
  await pool.query(
    'DELETE FROM ai_messages WHERE conversation_id IN (SELECT id FROM ai_conversations WHERE user_id = ?);',
    [demoUserId]
  );
  await pool.query('DELETE FROM ai_conversations WHERE user_id = ?;', [demoUserId]);

  // 11. Notifications & reminders
  await pool.query('DELETE FROM notifications WHERE user_id = ?;', [demoUserId]);
  await pool.query('DELETE FROM reminders WHERE user_id = ?;', [demoUserId]);

  // 12. User achievements, saved views, backups, preferences, settings, subjects
  await pool.query('DELETE FROM user_achievements WHERE user_id = ?;', [demoUserId]);
  await pool.query('DELETE FROM user_saved_views WHERE user_id = ?;', [demoUserId]);
  await pool.query('DELETE FROM user_backups WHERE user_id = ?;', [demoUserId]);
  await pool.query('DELETE FROM subjects WHERE user_id = ?;', [demoUserId]);
  await pool.query('DELETE FROM user_productivity_preferences WHERE user_id = ?;', [demoUserId]);
  await pool.query('DELETE FROM user_settings WHERE user_id = ?;', [demoUserId]);
}

/**
 * Seed 3 weeks (21 days) of realistic student life data for demo user
 */
async function seedDemoUserData(demoUserId) {
  // A. Reset profile fields to clean state
  await pool.query(
    `UPDATE users SET
      full_name = 'Alex Chen (Demo Student)',
      university = 'State Technical University',
      major = 'Computer Science & Engineering',
      current_semester = 4,
      age = 20,
      gender = 'male',
      height_cm = 175.0,
      target_weight_kg = 70.0,
      activity_level = 'moderate',
      target_study_hours_daily = 4.00,
      target_steps_daily = 8500,
      target_calories_daily = 2200,
      target_water_ml_daily = 3000
    WHERE id = ?;`,
    [demoUserId]
  );

  // B. Productivity Preferences & Settings
  await pool.query(
    `INSERT INTO user_productivity_preferences (
      user_id, is_score_enabled, study_weight, coding_weight, habits_weight, tasks_weight, fitness_weight
    ) VALUES (?, TRUE, 0.35, 0.25, 0.20, 0.10, 0.10);`,
    [demoUserId]
  );

  await pool.query(
    `INSERT INTO user_settings (
      user_id, theme, notifications_enabled, calendar_default_view, calendar_week_starts_on,
      learning_default_session_minutes, learning_default_break_minutes
    ) VALUES (?, 'dark', TRUE, 'week', 'monday', 25, 5);`,
    [demoUserId]
  );

  // C. Subjects (4 core engineering courses)
  const [sub1] = await pool.query(
    'INSERT INTO subjects (user_id, name, code, color_hex, target_hours_per_week) VALUES (?, ?, ?, ?, ?);',
    [demoUserId, 'Data Structures & Algorithms', 'CS201', '#6366F1', 6.0]
  );
  const [sub2] = await pool.query(
    'INSERT INTO subjects (user_id, name, code, color_hex, target_hours_per_week) VALUES (?, ?, ?, ?, ?);',
    [demoUserId, 'Operating Systems', 'CS202', '#10B981', 5.0]
  );
  const [sub3] = await pool.query(
    'INSERT INTO subjects (user_id, name, code, color_hex, target_hours_per_week) VALUES (?, ?, ?, ?, ?);',
    [demoUserId, 'Database Management Systems', 'CS203', '#F59E0B', 4.0]
  );
  const [sub4] = await pool.query(
    'INSERT INTO subjects (user_id, name, code, color_hex, target_hours_per_week) VALUES (?, ?, ?, ?, ?);',
    [demoUserId, 'Computer Networks', 'CS204', '#EC4899', 4.0]
  );

  const subjectIds = [sub1.insertId, sub2.insertId, sub3.insertId, sub4.insertId];

  // D. Habits (4 daily habits)
  const [h1] = await pool.query(
    'INSERT INTO habits (user_id, title, frequency, target_days_per_week, icon, color_hex) VALUES (?, ?, ?, ?, ?, ?);',
    [demoUserId, 'Drink 3L Water', 'daily', 7, 'droplet', '#38BDF8']
  );
  const [h2] = await pool.query(
    'INSERT INTO habits (user_id, title, frequency, target_days_per_week, icon, color_hex) VALUES (?, ?, ?, ?, ?, ?);',
    [demoUserId, 'Daily LeetCode Problem', 'daily', 7, 'code', '#F59E0B']
  );
  const [h3] = await pool.query(
    'INSERT INTO habits (user_id, title, frequency, target_days_per_week, icon, color_hex) VALUES (?, ?, ?, ?, ?, ?);',
    [demoUserId, 'Read Technical Book (30 min)', 'daily', 6, 'book-open', '#10B981']
  );
  const [h4] = await pool.query(
    'INSERT INTO habits (user_id, title, frequency, target_days_per_week, icon, color_hex) VALUES (?, ?, ?, ?, ?, ?);',
    [demoUserId, 'Workout or Active Recovery', 'daily', 5, 'activity', '#EC4899']
  );

  const habits = [h1.insertId, h2.insertId, h3.insertId, h4.insertId];

  // E. 3 Weeks (21 Days) of Historical & Daily Data
  // Weights smoothly progressing from 73.6 kg down to 72.1 kg
  const startWeight = 73.6;
  const targetWeight = 72.1;

  for (let daysAgo = 20; daysAgo >= 0; daysAgo--) {
    const curDate = getPastDate(daysAgo, 0, 0);
    const dateStr = formatDate(curDate);
    const progressFraction = (20 - daysAgo) / 20.0;
    const curWeight = (startWeight - progressFraction * (startWeight - targetWeight) + (Math.sin(daysAgo) * 0.15)).toFixed(2);
    const steps = 7600 + Math.floor(Math.abs(Math.sin(daysAgo * 1.7)) * 2800);
    const water = 2800 + Math.floor(Math.abs(Math.cos(daysAgo * 0.9)) * 500);
    const sleep = (6.8 + Math.abs(Math.sin(daysAgo * 0.8)) * 1.2).toFixed(1);

    // 1. Daily Metrics
    await pool.query(
      `INSERT INTO daily_metrics (
        user_id, metric_date, step_count, weight_kg, water_intake_ml, sleep_hours, energy_level, mood, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        demoUserId,
        dateStr,
        steps,
        Number(curWeight),
        water,
        Number(sleep),
        4 + (daysAgo % 2),
        4 + ((daysAgo + 1) % 2),
        `Day ${21 - daysAgo} consistency logged.`
      ]
    );

    // 2. Study Sessions (1 to 2 sessions per day)
    const subIdx = daysAgo % 4;
    const durationMins = 50 + (daysAgo % 3) * 20;
    const sessionStart = getPastDate(daysAgo, 10 + (daysAgo % 2), 0);
    const sessionEnd = new Date(sessionStart.getTime() + durationMins * 60000);

    const studyNotes = [
      'Reviewed AVL Trees and balanced binary search tree rotations',
      'Implemented Page replacement algorithms (FIFO, LRU)',
      'Constructed B+ Tree indexes and studied query execution plans',
      'Analyzed TCP 3-way handshake and sliding window flow control'
    ][subIdx];

    const [studyRes] = await pool.query(
      `INSERT INTO study_sessions (
        user_id, subject_id, session_type, start_time, end_time, duration_minutes,
        target_duration_minutes, status, notes, productivity_rating
      ) VALUES (?, ?, 'pomodoro', ?, ?, ?, ?, 'completed', ?, 5);`,
      [
        demoUserId,
        subjectIds[subIdx],
        formatDateTime(sessionStart),
        formatDateTime(sessionEnd),
        durationMins,
        durationMins,
        studyNotes
      ]
    );

    // Add activity timeline entry for study
    await pool.query(
      `INSERT INTO activity_timeline (
        user_id, activity_type, reference_id, title, summary, timestamp
      ) VALUES (?, 'study', ?, ?, ?, ?);`,
      [
        demoUserId,
        studyRes.insertId,
        'Completed Study Session',
        `Focused ${durationMins}m on ${studyNotes}`,
        formatDateTime(sessionEnd)
      ]
    );

    // 3. Coding Logs (Almost every day)
    if (daysAgo % 7 !== 0) {
      const codingMins = 45 + (daysAgo % 4) * 15;
      const easy = 1 + (daysAgo % 2);
      const med = 1 + ((daysAgo + 1) % 2);
      const hard = daysAgo % 5 === 0 ? 1 : 0;
      const totalProblems = easy + med + hard;

      const [codeRes] = await pool.query(
        `INSERT INTO coding_logs (
          user_id, platform, topic_tag, problems_solved, easy_count, medium_count, hard_count,
          time_spent_minutes, log_date, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          demoUserId,
          daysAgo % 2 === 0 ? 'LeetCode' : 'Codeforces',
          ['Dynamic Programming', 'Graph Theory', 'Trees & Tries', 'Sliding Window'][daysAgo % 4],
          totalProblems,
          easy,
          med,
          hard,
          codingMins,
          dateStr,
          `Solved ${totalProblems} problems focusing on optimal time complexity.`
        ]
      );

      await pool.query(
        `INSERT INTO activity_timeline (
          user_id, activity_type, reference_id, title, summary, timestamp
        ) VALUES (?, 'coding', ?, ?, ?, ?);`,
        [
          demoUserId,
          codeRes.insertId,
          'Logged Coding Practice',
          `Solved ${totalProblems} algorithmic problems in ${codingMins}m`,
          formatDateTime(getPastDate(daysAgo, 16, 30))
        ]
      );
    }

    // 4. Habit Logs (All 4 habits)
    for (let hIdx = 0; hIdx < habits.length; hIdx++) {
      // 90% completed, 10% missed
      const isCompleted = !(daysAgo % 9 === 0 && hIdx === 2);
      await pool.query(
        `INSERT INTO habit_logs (
          habit_id, user_id, log_date, status, notes
        ) VALUES (?, ?, ?, ?, ?);`,
        [
          habits[hIdx],
          demoUserId,
          dateStr,
          isCompleted ? 'completed' : 'missed',
          isCompleted ? 'Maintained daily streak' : 'Busy with exam preparation'
        ]
      );
    }

    // 5. Workouts (3-4 times per week)
    let workoutMins = 0;
    let caloriesBurned = 0;
    if (daysAgo % 2 === 0) {
      workoutMins = 55;
      caloriesBurned = 360;
      const workoutType = ['strength', 'cardio', 'strength', 'calisthenics'][daysAgo % 4];
      const workoutTitle = ['Upper Body Push & Core', '30m Interval Cardio', 'Back & Biceps Pull', 'Legs & Mobility'][daysAgo % 4];

      const [wRes] = await pool.query(
        `INSERT INTO workouts (
          user_id, title, workout_type, duration_minutes, calories_burned, performed_at, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [
          demoUserId,
          workoutTitle,
          workoutType,
          workoutMins,
          caloriesBurned,
          formatDateTime(getPastDate(daysAgo, 18, 0)),
          'High energy workout, good form maintained.'
        ]
      );

      await pool.query(
        `INSERT INTO activity_timeline (
          user_id, activity_type, reference_id, title, summary, timestamp
        ) VALUES (?, 'workout', ?, ?, ?, ?);`,
        [
          demoUserId,
          wRes.insertId,
          workoutTitle,
          `Completed ${workoutMins}m ${workoutType} workout (${caloriesBurned} kcal burned)`,
          formatDateTime(getPastDate(daysAgo, 18, 55))
        ]
      );
    }

    // 6. Meals (Realistic nutrient breakdown)
    const breakfastCals = 520;
    const lunchCals = 780;
    const dinnerCals = 680;
    const snackCals = 220;
    const totalDailyCalories = breakfastCals + lunchCals + dinnerCals + snackCals; // 2200 kcal

    await pool.query(
      `INSERT INTO meals (
        user_id, meal_type, consumed_at, total_calories, total_protein_g, total_carbs_g, total_fat_g, total_fiber_g, notes
      ) VALUES
      (?, 'breakfast', ?, ?, 35.0, 55.0, 14.0, 8.0, 'Oatmeal with whey protein, chia seeds & banana'),
      (?, 'lunch', ?, ?, 55.0, 80.0, 22.0, 10.0, 'Grilled chicken breast with brown rice & steamed broccoli'),
      (?, 'dinner', ?, ?, 48.0, 65.0, 18.0, 9.0, 'Paneer & tofu stir-fry with quinoa'),
      (?, 'snack', ?, ?, 18.0, 22.0, 6.0, 4.0, 'Greek yogurt with handful of almonds');`,
      [
        demoUserId, formatDateTime(getPastDate(daysAgo, 8, 30)), breakfastCals,
        demoUserId, formatDateTime(getPastDate(daysAgo, 13, 0)), lunchCals,
        demoUserId, formatDateTime(getPastDate(daysAgo, 20, 0)), dinnerCals,
        demoUserId, formatDateTime(getPastDate(daysAgo, 16, 45)), snackCals
      ]
    );

    // 7. Daily Analytics Snapshot Rollup
    const codingMinsRollup = daysAgo % 7 !== 0 ? 55 : 0;
    const dsaProblemsRollup = daysAgo % 7 !== 0 ? 3 : 0;
    const prodScore = 82 + (daysAgo % 5) * 2.5;

    await pool.query(
      `INSERT INTO daily_analytics_snapshots (
        user_id, snapshot_date, study_minutes_total, coding_minutes_total, dsa_problems_total,
        tasks_completed_count, habits_completed_count, habits_total_count, step_count_total,
        workout_minutes_total, calories_consumed, calories_burned, protein_consumed_g, carbs_consumed_g,
        fat_consumed_g, fiber_consumed_g, calculated_productivity_score
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        demoUserId,
        dateStr,
        durationMins,
        codingMinsRollup,
        dsaProblemsRollup,
        2,
        4,
        4,
        steps,
        workoutMins,
        totalDailyCalories,
        caloriesBurned,
        156.0,
        222.0,
        60.0,
        31.0,
        prodScore
      ]
    );
  }

  // F. Tasks (Completed and Upcoming)
  const taskData = [
    { title: 'Submit OS Assignment 2 (Virtual Memory)', cat: 'academic', prio: 'high', status: 'completed', days: 2 },
    { title: 'Implement LRU Cache in C++ for LeetCode 146', cat: 'coding', prio: 'high', status: 'completed', days: 3 },
    { title: 'Read Chapter 4 Silberschatz: Threads & Concurrency', cat: 'academic', prio: 'medium', status: 'completed', days: 5 },
    { title: 'DBMS Normalization Practice Set (3NF & BCNF)', cat: 'academic', prio: 'high', status: 'completed', days: 7 },
    { title: 'Set up local Redis cache container for project', cat: 'coding', prio: 'medium', status: 'completed', days: 9 },
    { title: 'Revise Graph Algorithms (Dijkstra, Bellman-Ford)', cat: 'coding', prio: 'high', status: 'completed', days: 12 },
    { title: 'Review Operating Systems midterm exam papers', cat: 'academic', prio: 'high', status: 'pending', days: -1 },
    { title: 'Complete LeetCode Weekly Contest practice run', cat: 'coding', prio: 'high', status: 'pending', days: -2 },
    { title: 'Review Database indexing strategies & EXPLAIN output', cat: 'academic', prio: 'medium', status: 'pending', days: -3 },
    { title: '30-minute full body mobility and foam rolling', cat: 'fitness', prio: 'low', status: 'pending', days: -1 }
  ];

  for (const t of taskData) {
    const dueDate = getPastDate(t.days, 18, 0);
    const completedAt = t.status === 'completed' ? formatDateTime(dueDate) : null;
    await pool.query(
      `INSERT INTO tasks (
        user_id, title, category, priority, status, due_date, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?);`,
      [demoUserId, t.title, t.cat, t.prio, t.status, formatDateTime(dueDate), completedAt]
    );
  }

  // G. Goals & Milestones
  const [g1] = await pool.query(
    `INSERT INTO goals (
      user_id, title, category, tracking_type, metric_source, target_value,
      cached_current_value, unit, start_date, end_date, status
    ) VALUES (?, 'Master 100 LeetCode Problems', 'coding', 'automatic', 'dsa_problems_total', 100, 52, 'problems', ?, ?, 'active');`,
    [demoUserId, formatDate(getPastDate(20)), formatDate(getPastDate(-30))]
  );

  const [g2] = await pool.query(
    `INSERT INTO goals (
      user_id, title, category, tracking_type, metric_source, target_value,
      cached_current_value, unit, start_date, end_date, status
    ) VALUES (?, 'Complete 80 Hours Deep Study', 'academic', 'automatic', 'study_hours_total', 80, 48.5, 'hours', ?, ?, 'active');`,
    [demoUserId, formatDate(getPastDate(20)), formatDate(getPastDate(-20))]
  );

  const [g3] = await pool.query(
    `INSERT INTO goals (
      user_id, title, category, tracking_type, metric_source, target_value,
      cached_current_value, unit, start_date, end_date, status
    ) VALUES (?, 'Target Weight 70kg Goal', 'fitness', 'automatic', 'weight_target', 70.0, 72.1, 'kg', ?, ?, 'active');`,
    [demoUserId, formatDate(getPastDate(20)), formatDate(getPastDate(-40))]
  );

  // Goal Milestones
  await pool.query(
    `INSERT INTO goal_milestones (goal_id, title, target_value, is_completed, completed_at) VALUES
    (?, 'Solve 25 Problems', 25, TRUE, ?),
    (?, 'Solve 50 Problems', 50, TRUE, ?),
    (?, 'Solve 75 Problems', 75, FALSE, NULL),
    (?, 'Solve 100 Problems', 100, FALSE, NULL);`,
    [
      g1.insertId, formatDateTime(getPastDate(12)),
      g1.insertId, formatDateTime(getPastDate(2)),
      g1.insertId,
      g1.insertId
    ]
  );

  await pool.query(
    `INSERT INTO goal_milestones (goal_id, title, target_value, is_completed, completed_at) VALUES
    (?, 'First 20 Hours Logged', 20, TRUE, ?),
    (?, '40 Hours Milestone', 40, TRUE, ?),
    (?, '60 Hours Milestone', 60, FALSE, NULL),
    (?, '80 Hours Full Completion', 80, FALSE, NULL);`,
    [
      g2.insertId, formatDateTime(getPastDate(14)),
      g2.insertId, formatDateTime(getPastDate(4)),
      g2.insertId,
      g2.insertId
    ]
  );

  // H. Unlocked Achievements (from catalog)
  const [achievements] = await pool.query(
    "SELECT id FROM achievements WHERE `key` IN ('learning_sessions_1', 'learning_sessions_5', 'learning_hours_10', 'learning_streak_7', 'coding_sessions_1', 'coding_sessions_10', 'coding_streak_7') LIMIT 10;"
  );
  for (const ach of achievements) {
    await pool.query(
      'INSERT IGNORE INTO user_achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?);',
      [demoUserId, ach.id, formatDateTime(getPastDate(5))]
    );
  }

  // I. In-app Reminders & Notifications
  const [rem] = await pool.query(
    `INSERT INTO reminders (
      user_id, title, message, reminder_type, scheduled_at, repeat_type, is_active
    ) VALUES (?, 'Review Operating Systems Notes', 'Evening review of OS chapter 4 before bed.', 'academic', ?, 'daily', TRUE);`,
    [demoUserId, formatDateTime(getPastDate(-1, 21, 0))]
  );

  await pool.query(
    `INSERT INTO notifications (
      user_id, reminder_id, title, message, notification_type, read_at
    ) VALUES
    (?, ?, 'Daily Goal Streak Intact!', 'You logged 4.5 hours of study and 1 workout yesterday.', 'streak', ?),
    (?, NULL, 'Consistency Milestone Reached', 'You maintained your 7-day study streak across all subjects.', 'achievement', NULL);`,
    [
      demoUserId, rem.insertId, formatDateTime(getPastDate(1, 9, 0)),
      demoUserId
    ]
  );
}

/**
 * Perform on-login or nightly reset & re-seed for the demo account
 * @returns {Promise<{ user: object, token: string }>}
 */
async function authenticateDemoUser() {
  const demoUser = await ensureDemoUserRecord();
  await resetDemoUserData(demoUser.id);
  await seedDemoUserData(demoUser.id);

  const token = generateToken({
    userId: demoUser.id,
    email: DEMO_EMAIL,
    isDemo: true
  });

  const { password_hash, ...safeUser } = demoUser;
  return {
    user: {
      ...safeUser,
      isDemo: true
    },
    token
  };
}

/**
 * Check whether a user ID matches the demo account
 * @param {number} userId
 * @returns {Promise<boolean>}
 */
async function isDemoUser(userId) {
  if (!userId) return false;
  if (cachedDemoUserId && Number(userId) === Number(cachedDemoUserId)) {
    return true;
  }
  const [rows] = await pool.query('SELECT email FROM users WHERE id = ? LIMIT 1;', [userId]);
  if (rows.length > 0 && rows[0].email === DEMO_EMAIL) {
    cachedDemoUserId = Number(userId);
    return true;
  }
  return false;
}

module.exports = {
  DEMO_EMAIL,
  ensureDemoUserRecord,
  resetDemoUserData,
  seedDemoUserData,
  authenticateDemoUser,
  isDemoUser
};
