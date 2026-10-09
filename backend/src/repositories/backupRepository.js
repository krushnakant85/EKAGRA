/**
 * Student Life OS - Backup Repository
 * Module 23: Data Backup, Import & Restore
 *
 * Handles persistent storage of backup snapshots and atomic multi-entity
 * database queries/transactions with strict user-scoping.
 */

const pool = require('../config/database');

function formatSqlDatetime(val) {
  if (!val) return new Date().toISOString().slice(0, 19).replace('T', ' ');
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return new Date().toISOString().slice(0, 19).replace('T', ' ');
    return d.toISOString().slice(0, 19).replace('T', ' ');
  } catch {
    return new Date().toISOString().slice(0, 19).replace('T', ' ');
  }
}

class BackupRepository {
  /**
   * Save a backup snapshot to persistent storage in MySQL.
   */
  async createBackupSnapshot(userId, { backupCode, filename, fileSizeBytes, formatVersion, checksum, recordCounts, backupData }) {
    const query = `
      INSERT INTO user_backups
        (user_id, backup_code, filename, file_size_bytes, format_version, checksum, record_counts, backup_data)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const [result] = await pool.execute(query, [
      userId,
      backupCode,
      filename,
      fileSizeBytes,
      formatVersion,
      checksum,
      JSON.stringify(recordCounts),
      backupData
    ]);

    return {
      id: result.insertId,
      backupCode,
      filename,
      fileSizeBytes,
      formatVersion,
      checksum,
      recordCounts,
      createdAt: new Date().toISOString()
    };
  }

  /**
   * Get user's backup snapshots history (excludes heavy backup_data).
   */
  async getBackupHistory(userId) {
    const query = `
      SELECT id, backup_code, filename, file_size_bytes, format_version, checksum, record_counts, created_at
      FROM user_backups
      WHERE user_id = ?
      ORDER BY created_at DESC
    `;
    const [rows] = await pool.execute(query, [userId]);
    return rows.map(r => ({
      id: r.id,
      backupCode: r.backup_code,
      filename: r.filename,
      fileSizeBytes: r.file_size_bytes,
      formatVersion: r.format_version,
      checksum: r.checksum,
      recordCounts: typeof r.record_counts === 'string' ? JSON.parse(r.record_counts) : r.record_counts,
      createdAt: r.created_at
    }));
  }

  /**
   * Fetch a single backup snapshot by backup code with full payload.
   */
  async getBackupByCode(userId, backupCode) {
    const query = `
      SELECT id, backup_code, filename, file_size_bytes, format_version, checksum, record_counts, backup_data, created_at
      FROM user_backups
      WHERE user_id = ? AND backup_code = ?
      LIMIT 1
    `;
    const [rows] = await pool.execute(query, [userId, backupCode]);
    if (!rows || rows.length === 0) return null;
    const r = rows[0];
    return {
      id: r.id,
      backupCode: r.backup_code,
      filename: r.filename,
      fileSizeBytes: r.file_size_bytes,
      formatVersion: r.format_version,
      checksum: r.checksum,
      recordCounts: typeof r.record_counts === 'string' ? JSON.parse(r.record_counts) : r.record_counts,
      backupData: r.backup_data,
      createdAt: r.created_at
    };
  }

  /**
   * Delete a backup snapshot by code.
   */
  async deleteBackupByCode(userId, backupCode) {
    const query = `
      DELETE FROM user_backups
      WHERE user_id = ? AND backup_code = ?
    `;
    const [result] = await pool.execute(query, [userId, backupCode]);
    return result.affectedRows > 0;
  }

  /**
   * Fetch user's complete personal tracking datasets across all supported entities.
   */
  async getUserFullData(userId) {
    const data = {};

    // 1. User Profile summary (no password)
    const [users] = await pool.execute(
      'SELECT id, full_name, email, university, major, current_semester, target_study_hours_daily, target_steps_daily, target_calories_daily, target_water_ml_daily, created_at FROM users WHERE id = ?',
      [userId]
    );
    data.profile = users[0] || {};

    // 2. Learning
    const [subjects] = await pool.execute('SELECT * FROM subjects WHERE user_id = ?', [userId]);
    const [studySessions] = await pool.execute('SELECT * FROM study_sessions WHERE user_id = ?', [userId]);
    data.subjects = subjects;
    data.study_sessions = studySessions;

    // 3. Coding Logs
    const [coding] = await pool.execute('SELECT * FROM coding_logs WHERE user_id = ?', [userId]);
    data.coding_logs = coding;

    // 4. Habits & Logs
    const [habits] = await pool.execute('SELECT * FROM habits WHERE user_id = ?', [userId]);
    const [habitLogs] = await pool.execute('SELECT * FROM habit_logs WHERE user_id = ?', [userId]);
    data.habits = habits;
    data.habit_logs = habitLogs;

    // 5. Tasks
    const [tasks] = await pool.execute('SELECT * FROM tasks WHERE user_id = ?', [userId]);
    data.tasks = tasks;

    // 6. Goals & Milestones
    const [goals] = await pool.execute('SELECT * FROM goals WHERE user_id = ?', [userId]);
    const [milestones] = await pool.execute(
      'SELECT gm.* FROM goal_milestones gm JOIN goals g ON gm.goal_id = g.id WHERE g.user_id = ?',
      [userId]
    );
    data.goals = goals;
    data.goal_milestones = milestones;

    // 7. Fitness Workouts & Exercises
    const [workouts] = await pool.execute('SELECT * FROM workouts WHERE user_id = ?', [userId]);
    const [workoutExercises] = await pool.execute(
      'SELECT we.* FROM workout_exercises we JOIN workouts w ON we.workout_id = w.id WHERE w.user_id = ?',
      [userId]
    );
    data.workouts = workouts;
    data.workout_exercises = workoutExercises;

    // 8. Nutrition Meals & Items
    const [meals] = await pool.execute('SELECT * FROM meals WHERE user_id = ?', [userId]);
    const [mealItems] = await pool.execute(
      'SELECT mi.* FROM meal_items mi JOIN meals m ON mi.meal_id = m.id WHERE m.user_id = ?',
      [userId]
    );
    data.meals = meals;
    data.meal_items = mealItems;

    // 9. Daily Metrics
    const [dailyMetrics] = await pool.execute('SELECT * FROM daily_metrics WHERE user_id = ?', [userId]);
    data.daily_metrics = dailyMetrics;

    // 10. Reminders
    const [reminders] = await pool.execute('SELECT * FROM reminders WHERE user_id = ?', [userId]);
    data.reminders = reminders;

    // 11. User Settings
    const [settings] = await pool.execute('SELECT * FROM user_settings WHERE user_id = ?', [userId]);
    data.user_settings = settings[0] || null;

    return data;
  }

  /**
   * Get existing business keys for duplicate detection.
   */
  async getUserExistingBusinessKeys(userId) {
    const keys = {
      tasks: new Set(),
      study_sessions: new Set(),
      coding_logs: new Set(),
      habits: new Set(),
      habit_logs: new Set(),
      goals: new Set(),
      workouts: new Set(),
      meals: new Set(),
      daily_metrics: new Set(),
      reminders: new Set(),
      subjects: new Set()
    };

    const [tasks] = await pool.execute('SELECT title, due_date FROM tasks WHERE user_id = ?', [userId]);
    tasks.forEach(t => {
      const d = t.due_date ? new Date(t.due_date).toISOString().split('T')[0] : '';
      keys.tasks.add(`${(t.title || '').toLowerCase().trim()}|${d}`);
    });

    const [sessions] = await pool.execute('SELECT start_time FROM study_sessions WHERE user_id = ?', [userId]);
    sessions.forEach(s => {
      if (s.start_time) keys.study_sessions.add(new Date(s.start_time).toISOString());
    });

    const [codings] = await pool.execute('SELECT log_date, platform FROM coding_logs WHERE user_id = ?', [userId]);
    codings.forEach(c => {
      const d = c.log_date ? new Date(c.log_date).toISOString().split('T')[0] : '';
      keys.coding_logs.add(`${d}|${(c.platform || '').toLowerCase().trim()}`);
    });

    const [habits] = await pool.execute('SELECT id, title FROM habits WHERE user_id = ?', [userId]);
    const habitIdToTitle = new Map();
    habits.forEach(h => {
      keys.habits.add((h.title || '').toLowerCase().trim());
      habitIdToTitle.set(h.id, (h.title || '').toLowerCase().trim());
    });

    const [habitLogs] = await pool.execute('SELECT habit_id, log_date FROM habit_logs WHERE user_id = ?', [userId]);
    habitLogs.forEach(hl => {
      const d = hl.log_date ? new Date(hl.log_date).toISOString().split('T')[0] : '';
      const title = habitIdToTitle.get(hl.habit_id) || '';
      keys.habit_logs.add(`${title}|${d}`);
    });

    const [goals] = await pool.execute('SELECT title FROM goals WHERE user_id = ?', [userId]);
    goals.forEach(g => keys.goals.add((g.title || '').toLowerCase().trim()));

    const [workouts] = await pool.execute('SELECT title, performed_at FROM workouts WHERE user_id = ?', [userId]);
    workouts.forEach(w => {
      const d = w.performed_at ? new Date(w.performed_at).toISOString() : '';
      keys.workouts.add(`${(w.title || '').toLowerCase().trim()}|${d}`);
    });

    const [meals] = await pool.execute('SELECT meal_type, consumed_at FROM meals WHERE user_id = ?', [userId]);
    meals.forEach(m => {
      const d = m.consumed_at ? new Date(m.consumed_at).toISOString() : '';
      keys.meals.add(`${(m.meal_type || '').toLowerCase().trim()}|${d}`);
    });

    const [metrics] = await pool.execute('SELECT metric_date FROM daily_metrics WHERE user_id = ?', [userId]);
    metrics.forEach(m => {
      const d = m.metric_date ? new Date(m.metric_date).toISOString().split('T')[0] : '';
      keys.daily_metrics.add(d);
    });

    const [reminders] = await pool.execute('SELECT title, scheduled_at FROM reminders WHERE user_id = ?', [userId]);
    reminders.forEach(r => {
      const d = r.scheduled_at ? new Date(r.scheduled_at).toISOString() : '';
      keys.reminders.add(`${(r.title || '').toLowerCase().trim()}|${d}`);
    });

    const [subjects] = await pool.execute('SELECT name FROM subjects WHERE user_id = ?', [userId]);
    subjects.forEach(s => keys.subjects.add((s.name || '').toLowerCase().trim()));

    return keys;
  }

  /**
   * Execute atomic restore operation in a database transaction.
   * If strategy === 'replace', safely deletes user's existing records first.
   */
  async restoreDataInTransaction(userId, strategy, validatedEntities) {
    const conn = await pool.getConnection();
    const importedCounts = {};
    const skippedCounts = {};

    try {
      await conn.beginTransaction();

      // 1. If 'replace', clear existing records for this user only
      if (strategy === 'replace') {
        // Child tables first to prevent constraint violations
        await conn.execute('DELETE FROM study_session_pauses WHERE study_session_id IN (SELECT id FROM study_sessions WHERE user_id = ?)', [userId]);
        await conn.execute('DELETE FROM study_sessions WHERE user_id = ?', [userId]);
        await conn.execute('DELETE FROM subjects WHERE user_id = ?', [userId]);
        await conn.execute('DELETE FROM coding_logs WHERE user_id = ?', [userId]);
        await conn.execute('DELETE FROM habit_logs WHERE user_id = ?', [userId]);
        await conn.execute('DELETE FROM habits WHERE user_id = ?', [userId]);
        await conn.execute('DELETE FROM tasks WHERE user_id = ?', [userId]);
        await conn.execute('DELETE FROM goal_milestones WHERE goal_id IN (SELECT id FROM goals WHERE user_id = ?)', [userId]);
        await conn.execute('DELETE FROM goals WHERE user_id = ?', [userId]);
        await conn.execute('DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE user_id = ?)', [userId]);
        await conn.execute('DELETE FROM workouts WHERE user_id = ?', [userId]);
        await conn.execute('DELETE FROM meal_items WHERE meal_id IN (SELECT id FROM meals WHERE user_id = ?)', [userId]);
        await conn.execute('DELETE FROM meals WHERE user_id = ?', [userId]);
        await conn.execute('DELETE FROM daily_metrics WHERE user_id = ?', [userId]);
        await conn.execute('DELETE FROM reminders WHERE user_id = ?', [userId]);
        await conn.execute('DELETE FROM activity_timeline WHERE user_id = ?', [userId]);
      }

      // Maps for re-linking parent/child relationships
      const subjectMap = new Map(); // oldId -> newId or name -> newId
      const habitMap = new Map();   // oldId -> newId or title -> newId
      const goalMap = new Map();    // oldId -> newId or title -> newId
      const workoutMap = new Map(); // oldId -> newId
      const mealMap = new Map();    // oldId -> newId

      // Load existing user subjects and habits for remapping in 'merge' mode
      if (strategy === 'merge') {
        const [existingSubjects] = await conn.execute('SELECT id, name FROM subjects WHERE user_id = ?', [userId]);
        existingSubjects.forEach(s => subjectMap.set(s.name.toLowerCase().trim(), s.id));

        const [existingHabits] = await conn.execute('SELECT id, title FROM habits WHERE user_id = ?', [userId]);
        existingHabits.forEach(h => habitMap.set(h.title.toLowerCase().trim(), h.id));

        const [existingGoals] = await conn.execute('SELECT id, title FROM goals WHERE user_id = ?', [userId]);
        existingGoals.forEach(g => goalMap.set(g.title.toLowerCase().trim(), g.id));
      }

      // --- A. SUBJECTS ---
      importedCounts.subjects = 0;
      skippedCounts.subjects = 0;
      if (Array.isArray(validatedEntities.subjects)) {
        for (const sub of validatedEntities.subjects) {
          const normName = (sub.name || '').toLowerCase().trim();
          if (strategy === 'merge' && subjectMap.has(normName)) {
            skippedCounts.subjects++;
            if (sub.id) subjectMap.set(sub.id, subjectMap.get(normName));
            continue;
          }
          const [res] = await conn.execute(
            'INSERT INTO subjects (user_id, name, code, color_hex, target_hours_per_week) VALUES (?, ?, ?, ?, ?)',
            [userId, sub.name, sub.code || null, sub.color_hex || '#4F46E5', sub.target_hours_per_week || 5.0]
          );
          const newId = res.insertId;
          subjectMap.set(normName, newId);
          if (sub.id) subjectMap.set(sub.id, newId);
          importedCounts.subjects++;
        }
      }

      // --- B. STUDY SESSIONS ---
      importedCounts.study_sessions = 0;
      skippedCounts.study_sessions = 0;
      if (Array.isArray(validatedEntities.study_sessions)) {
        for (const ss of validatedEntities.study_sessions) {
          if (ss.__isDuplicate && strategy === 'merge') {
            skippedCounts.study_sessions++;
            continue;
          }
          let resolvedSubId = null;
          if (ss.subject_id && subjectMap.has(ss.subject_id)) {
            resolvedSubId = subjectMap.get(ss.subject_id);
          } else if (ss.subject_name && subjectMap.has(ss.subject_name.toLowerCase().trim())) {
            resolvedSubId = subjectMap.get(ss.subject_name.toLowerCase().trim());
          }

          const [res] = await conn.execute(
            `INSERT INTO study_sessions
              (user_id, subject_id, session_type, start_time, end_time, duration_minutes, paused_duration_minutes, status, notes, productivity_rating)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              userId,
              resolvedSubId,
              ss.session_type || 'quick_entry',
              formatSqlDatetime(ss.start_time),
              ss.end_time ? formatSqlDatetime(ss.end_time) : null,
              ss.duration_minutes || 0,
              ss.paused_duration_minutes || 0,
              ss.status || 'completed',
              ss.notes || null,
              ss.productivity_rating || null
            ]
          );
          importedCounts.study_sessions++;

          // Record timeline
          await conn.execute(
            'INSERT INTO activity_timeline (user_id, activity_type, reference_id, title, summary, timestamp) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, 'study', res.insertId, 'Study Session', `${ss.duration_minutes || 0} min study session`, formatSqlDatetime(ss.start_time)]
          );
        }
      }

      // --- C. CODING LOGS ---
      importedCounts.coding_logs = 0;
      skippedCounts.coding_logs = 0;
      if (Array.isArray(validatedEntities.coding_logs)) {
        for (const c of validatedEntities.coding_logs) {
          if (c.__isDuplicate && strategy === 'merge') {
            skippedCounts.coding_logs++;
            continue;
          }
          const [res] = await conn.execute(
            `INSERT INTO coding_logs
              (user_id, platform, topic_tag, problems_solved, easy_count, medium_count, hard_count, time_spent_minutes, log_date, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              userId,
              c.platform || 'LeetCode',
              c.topic_tag || null,
              c.problems_solved || 1,
              c.easy_count || 0,
              c.medium_count || 0,
              c.hard_count || 0,
              c.time_spent_minutes || 0,
              c.log_date,
              c.notes || null
            ]
          );
          importedCounts.coding_logs++;

          const ts = c.created_at || c.log_date || new Date().toISOString();
          await conn.execute(
            'INSERT INTO activity_timeline (user_id, activity_type, reference_id, title, summary, timestamp) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, 'coding', res.insertId, `Coding (${c.platform})`, `${c.problems_solved || 1} problems solved`, formatSqlDatetime(ts)]
          );
        }
      }

      // --- D. HABITS ---
      importedCounts.habits = 0;
      skippedCounts.habits = 0;
      if (Array.isArray(validatedEntities.habits)) {
        for (const h of validatedEntities.habits) {
          const normTitle = (h.title || '').toLowerCase().trim();
          if (strategy === 'merge' && habitMap.has(normTitle)) {
            skippedCounts.habits++;
            if (h.id) habitMap.set(h.id, habitMap.get(normTitle));
            continue;
          }
          const [res] = await conn.execute(
            'INSERT INTO habits (user_id, title, frequency, target_days_per_week, icon, color_hex, is_archived) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [userId, h.title, h.frequency || 'daily', h.target_days_per_week || 7, h.icon || 'check-circle', h.color_hex || null, h.is_archived ? 1 : 0]
          );
          const newId = res.insertId;
          habitMap.set(normTitle, newId);
          if (h.id) habitMap.set(h.id, newId);
          importedCounts.habits++;
        }
      }

      // --- E. HABIT LOGS ---
      importedCounts.habit_logs = 0;
      skippedCounts.habit_logs = 0;
      if (Array.isArray(validatedEntities.habit_logs)) {
        for (const hl of validatedEntities.habit_logs) {
          if (hl.__isDuplicate && strategy === 'merge') {
            skippedCounts.habit_logs++;
            continue;
          }
          let resolvedHabitId = null;
          if (hl.habit_id && habitMap.has(hl.habit_id)) {
            resolvedHabitId = habitMap.get(hl.habit_id);
          } else if (hl.habit_title && habitMap.has(hl.habit_title.toLowerCase().trim())) {
            resolvedHabitId = habitMap.get(hl.habit_title.toLowerCase().trim());
          }
          if (!resolvedHabitId) {
            skippedCounts.habit_logs++;
            continue;
          }
          try {
            await conn.execute(
              'INSERT INTO habit_logs (habit_id, user_id, log_date, status, notes) VALUES (?, ?, ?, ?, ?)',
              [resolvedHabitId, userId, hl.log_date, hl.status || 'completed', hl.notes || null]
            );
            importedCounts.habit_logs++;
          } catch (e) {
            if (e.code === 'ER_DUP_ENTRY') skippedCounts.habit_logs++;
            else throw e;
          }
        }
      }

      // --- F. TASKS ---
      importedCounts.tasks = 0;
      skippedCounts.tasks = 0;
      if (Array.isArray(validatedEntities.tasks)) {
        for (const t of validatedEntities.tasks) {
          if (t.__isDuplicate && strategy === 'merge') {
            skippedCounts.tasks++;
            continue;
          }
          const taskStatus = (t.status === 'todo' || !t.status) ? 'pending' : t.status;
          const taskPriority = ['low', 'medium', 'high'].includes(t.priority) ? t.priority : (t.priority === 'urgent' ? 'high' : 'medium');
          const [res] = await conn.execute(
            `INSERT INTO tasks (user_id, title, category, priority, status, due_date, completed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              userId,
              t.title,
              t.category || 'academic',
              taskPriority,
              taskStatus,
              t.due_date ? formatSqlDatetime(t.due_date) : null,
              t.completed_at ? formatSqlDatetime(t.completed_at) : null
            ]
          );
          importedCounts.tasks++;

          const ts = t.completed_at || t.due_date || new Date().toISOString();
          await conn.execute(
            'INSERT INTO activity_timeline (user_id, activity_type, reference_id, title, summary, timestamp) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, 'task', res.insertId, t.title, `Task: ${taskStatus}`, formatSqlDatetime(ts)]
          );
        }
      }

      // --- G. GOALS & MILESTONES ---
      importedCounts.goals = 0;
      skippedCounts.goals = 0;
      if (Array.isArray(validatedEntities.goals)) {
        for (const g of validatedEntities.goals) {
          const normTitle = (g.title || '').toLowerCase().trim();
          if (strategy === 'merge' && goalMap.has(normTitle)) {
            skippedCounts.goals++;
            if (g.id) goalMap.set(g.id, goalMap.get(normTitle));
            continue;
          }
          const [res] = await conn.execute(
            `INSERT INTO goals
              (user_id, title, category, tracking_type, metric_source, target_value, cached_current_value, unit, start_date, target_date, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              userId,
              g.title,
              g.category || 'general',
              g.tracking_type || 'automatic',
              g.metric_source || 'study_hours_total',
              g.target_value || 10,
              g.cached_current_value || 0,
              g.unit || 'hours',
              g.start_date || new Date().toISOString().split('T')[0],
              g.target_date || new Date().toISOString().split('T')[0],
              g.status || 'active'
            ]
          );
          const newId = res.insertId;
          goalMap.set(normTitle, newId);
          if (g.id) goalMap.set(g.id, newId);
          importedCounts.goals++;
        }
      }

      importedCounts.goal_milestones = 0;
      if (Array.isArray(validatedEntities.goal_milestones)) {
        for (const gm of validatedEntities.goal_milestones) {
          const resolvedGoalId = goalMap.get(gm.goal_id);
          if (!resolvedGoalId) continue;
          await conn.execute(
            'INSERT INTO goal_milestones (goal_id, title, target_value, is_completed, completed_at) VALUES (?, ?, ?, ?, ?)',
            [resolvedGoalId, gm.title, gm.target_value || 1, gm.is_completed ? 1 : 0, gm.completed_at || null]
          );
          importedCounts.goal_milestones++;
        }
      }

      // --- H. WORKOUTS & EXERCISES ---
      importedCounts.workouts = 0;
      skippedCounts.workouts = 0;
      if (Array.isArray(validatedEntities.workouts)) {
        for (const w of validatedEntities.workouts) {
          if (w.__isDuplicate && strategy === 'merge') {
            skippedCounts.workouts++;
            continue;
          }
          const [res] = await conn.execute(
            `INSERT INTO workouts (user_id, title, workout_type, duration_minutes, calories_burned, performed_at, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              userId,
              w.title,
              w.workout_type || 'strength',
              w.duration_minutes || 0,
              w.calories_burned || 0,
              formatSqlDatetime(w.performed_at),
              w.notes || null
            ]
          );
          const newId = res.insertId;
          if (w.id) workoutMap.set(w.id, newId);
          importedCounts.workouts++;

          await conn.execute(
            'INSERT INTO activity_timeline (user_id, activity_type, reference_id, title, summary, timestamp) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, 'workout', newId, w.title, `${w.duration_minutes || 0} min workout`, formatSqlDatetime(w.performed_at)]
          );
        }
      }

      importedCounts.workout_exercises = 0;
      if (Array.isArray(validatedEntities.workout_exercises)) {
        for (const we of validatedEntities.workout_exercises) {
          const resolvedWorkoutId = workoutMap.get(we.workout_id);
          if (!resolvedWorkoutId) continue;
          await conn.execute(
            'INSERT INTO workout_exercises (workout_id, exercise_id, set_number, reps, weight_kg, rpe) VALUES (?, ?, ?, ?, ?, ?)',
            [resolvedWorkoutId, we.exercise_id || 1, we.set_number || 1, we.reps || 1, we.weight_kg || 0, we.rpe || null]
          );
          importedCounts.workout_exercises++;
        }
      }

      // --- I. MEALS & ITEMS ---
      importedCounts.meals = 0;
      skippedCounts.meals = 0;
      if (Array.isArray(validatedEntities.meals)) {
        for (const m of validatedEntities.meals) {
          if (m.__isDuplicate && strategy === 'merge') {
            skippedCounts.meals++;
            continue;
          }
          const [res] = await conn.execute(
            `INSERT INTO meals (user_id, meal_type, consumed_at, total_calories, total_protein_g, total_carbs_g, total_fat_g, total_fiber_g, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              userId,
              m.meal_type || 'breakfast',
              formatSqlDatetime(m.consumed_at),
              m.total_calories || 0,
              m.total_protein_g || 0,
              m.total_carbs_g || 0,
              m.total_fat_g || 0,
              m.total_fiber_g || 0,
              m.notes || null
            ]
          );
          const newId = res.insertId;
          if (m.id) mealMap.set(m.id, newId);
          importedCounts.meals++;

          await conn.execute(
            'INSERT INTO activity_timeline (user_id, activity_type, reference_id, title, summary, timestamp) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, 'meal', newId, `${m.meal_type} Meal`, `${Math.round(m.total_calories || 0)} kcal`, formatSqlDatetime(m.consumed_at)]
          );
        }
      }

      importedCounts.meal_items = 0;
      if (Array.isArray(validatedEntities.meal_items)) {
        for (const mi of validatedEntities.meal_items) {
          const resolvedMealId = mealMap.get(mi.meal_id);
          if (!resolvedMealId) continue;
          await conn.execute(
            `INSERT INTO meal_items
              (meal_id, food_id, quantity, calculated_calories, calculated_protein_g, calculated_carbs_g, calculated_fat_g, calculated_fiber_g)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              resolvedMealId,
              mi.food_id || 1,
              mi.quantity || 100,
              mi.calculated_calories || 0,
              mi.calculated_protein_g || 0,
              mi.calculated_carbs_g || 0,
              mi.calculated_fat_g || 0,
              mi.calculated_fiber_g || 0
            ]
          );
          importedCounts.meal_items++;
        }
      }

      // --- J. DAILY METRICS ---
      importedCounts.daily_metrics = 0;
      skippedCounts.daily_metrics = 0;
      if (Array.isArray(validatedEntities.daily_metrics)) {
        for (const dm of validatedEntities.daily_metrics) {
          if (dm.__isDuplicate && strategy === 'merge') {
            skippedCounts.daily_metrics++;
            continue;
          }
          try {
            await conn.execute(
              `INSERT INTO daily_metrics
                (user_id, metric_date, step_count, weight_kg, water_intake_ml, sleep_hours, energy_level, mood, notes)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 step_count = VALUES(step_count),
                 weight_kg = VALUES(weight_kg),
                 water_intake_ml = VALUES(water_intake_ml),
                 sleep_hours = VALUES(sleep_hours)`,
              [
                userId,
                dm.metric_date,
                dm.step_count || 0,
                dm.weight_kg || null,
                dm.water_intake_ml || 0,
                dm.sleep_hours || null,
                dm.energy_level || null,
                dm.mood || null,
                dm.notes || null
              ]
            );
            importedCounts.daily_metrics++;
          } catch (e) {
            if (e.code === 'ER_DUP_ENTRY') skippedCounts.daily_metrics++;
            else throw e;
          }
        }
      }

      // --- K. REMINDERS ---
      importedCounts.reminders = 0;
      skippedCounts.reminders = 0;
      if (Array.isArray(validatedEntities.reminders)) {
        for (const r of validatedEntities.reminders) {
          if (r.__isDuplicate && strategy === 'merge') {
            skippedCounts.reminders++;
            continue;
          }
          const scheduledAt = r.scheduled_at || r.due_date || new Date().toISOString();
          await conn.execute(
            'INSERT INTO reminders (user_id, title, message, reminder_type, scheduled_at, is_active) VALUES (?, ?, ?, ?, ?, ?)',
            [userId, r.title, r.message || null, r.reminder_type || 'custom', scheduledAt, r.is_active !== undefined ? (r.is_active ? 1 : 0) : 1]
          );
          importedCounts.reminders++;
        }
      }

      // --- L. USER SETTINGS ---
      if (validatedEntities.user_settings && typeof validatedEntities.user_settings === 'object') {
        const s = validatedEntities.user_settings;
        await conn.execute(
          `INSERT INTO user_settings
            (user_id, theme, notifications_enabled, calendar_default_view, calendar_week_starts_on, learning_default_session_minutes, learning_default_break_minutes)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            theme = VALUES(theme),
            notifications_enabled = VALUES(notifications_enabled),
            calendar_default_view = VALUES(calendar_default_view),
            calendar_week_starts_on = VALUES(calendar_week_starts_on),
            learning_default_session_minutes = VALUES(learning_default_session_minutes),
            learning_default_break_minutes = VALUES(learning_default_break_minutes)`,
          [
            userId,
            s.theme || 'system',
            s.notifications_enabled !== undefined ? (s.notifications_enabled ? 1 : 0) : 1,
            s.calendar_default_view || 'day',
            s.calendar_week_starts_on || 'monday',
            s.learning_default_session_minutes || 25,
            s.learning_default_break_minutes || 5
          ]
        );
        importedCounts.user_settings = 1;
      }

      await conn.commit();
      return {
        success: true,
        strategy,
        importedCounts,
        skippedCounts
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
}

module.exports = new BackupRepository();
