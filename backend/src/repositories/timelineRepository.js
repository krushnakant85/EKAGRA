const pool = require('../config/database');

class TimelineRepository {
  /**
   * Helper: Format Date object to MySQL DATETIME string (YYYY-MM-DD HH:MM:SS)
   */
  _formatDateTime(date) {
    if (!date) return null;
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return null;
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  /**
   * Normalize database row to standard event representation
   */
  _normalizeRow(row) {
    if (!row) return null;
    return {
      id: Number(row.id),
      user_id: Number(row.user_id),
      activity_type: row.activity_type,
      reference_id: row.reference_id !== null ? Number(row.reference_id) : null,
      event_action: row.event_action,
      title: row.title,
      summary: row.summary,
      timestamp: row.timestamp,
      occurred_at: row.timestamp, // Dual alias for frontend and spec compliance
      created_at: row.created_at
    };
  }

  /**
   * Upsert a timeline event (idempotent duplicate prevention via uq_timeline_dedup)
   * @param {object} eventData
   * @param {object} [connection] - Optional MySQL connection for transactions
   */
  async createOrUpdateEvent(eventData, connection = null) {
    const {
      user_id,
      activity_type,
      reference_id = null,
      event_action = 'completed',
      title,
      summary = null,
      timestamp = new Date()
    } = eventData;

    const formattedTime = this._formatDateTime(timestamp);

    const query = `
      INSERT INTO activity_timeline (
        user_id, activity_type, reference_id, event_action, title, summary, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        title = VALUES(title),
        summary = VALUES(summary),
        timestamp = VALUES(timestamp);
    `;

    const client = connection || pool;
    const [result] = await client.query(query, [
      user_id,
      activity_type,
      reference_id,
      event_action,
      title,
      summary,
      formattedTime
    ]);

    const insertedId = result.insertId || result.id;
    if (insertedId) {
      return this.findEventById(insertedId, user_id, connection);
    }

    // If updated without new ID, lookup by unique deduplication key
    return this.findEventByKey(user_id, activity_type, reference_id, event_action, connection);
  }

  /**
   * Specifically update or insert a weight timeline event.
   * Preferred identity: user_id + activity_type='weight' + reference_id=<metricId>
   * If existing event found by reference_id (or fallback by date), update in place.
   * If not found, insert one.
   * Guaranteed never to produce duplicate events.
   */
  async upsertWeightEvent(userId, metricId, dateStr, weightKg) {
    const title = `Weight Recorded — ${weightKg} kg`;
    const summary = `Daily bodyweight logged: ${weightKg} kg`;
    const timestamp = `${dateStr} 07:00:00`;

    // 1. Search for existing timeline event by user_id + 'weight' + reference_id
    let existingRow = null;
    if (metricId) {
      const [rows] = await pool.query(
        `SELECT id FROM activity_timeline WHERE user_id = ? AND activity_type = 'weight' AND reference_id = ? LIMIT 1`,
        [userId, metricId]
      );
      if (rows.length > 0) {
        existingRow = rows[0];
      }
    }

    // 2. If not found by reference_id, check by date
    if (!existingRow && dateStr) {
      const [rowsByDate] = await pool.query(
        `SELECT id FROM activity_timeline WHERE user_id = ? AND activity_type = 'weight' AND DATE(timestamp) = ? LIMIT 1`,
        [userId, dateStr]
      );
      if (rowsByDate.length > 0) {
        existingRow = rowsByDate[0];
      }
    }

    // 3. If found, update in-place
    if (existingRow) {
      await pool.query(
        `UPDATE activity_timeline
         SET reference_id = COALESCE(?, reference_id),
             title = ?,
             summary = ?,
             timestamp = ?
         WHERE id = ?`,
        [metricId, title, summary, timestamp, existingRow.id]
      );
      return this.findEventById(existingRow.id, userId);
    }

    // 4. Otherwise insert new event
    const [insertResult] = await pool.query(
      `INSERT INTO activity_timeline (
        user_id, activity_type, reference_id, event_action, title, summary, timestamp
      ) VALUES (?, 'weight', ?, 'recorded', ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        title = VALUES(title),
        summary = VALUES(summary),
        timestamp = VALUES(timestamp)`,
      [userId, metricId, title, summary, timestamp]
    );
    return this.findEventById(insertResult.insertId, userId);
  }

  /**
   * Lookup event by unique deduplication key
   */
  async findEventByKey(userId, activityType, referenceId, eventAction, connection = null) {
    const client = connection || pool;
    let query;
    let params;

    if (referenceId === null) {
      query = `
        SELECT * FROM activity_timeline
        WHERE user_id = ? AND activity_type = ? AND reference_id IS NULL AND event_action = ?
        ORDER BY timestamp DESC
        LIMIT 1;
      `;
      params = [userId, activityType, eventAction];
    } else {
      query = `
        SELECT * FROM activity_timeline
        WHERE user_id = ? AND activity_type = ? AND reference_id = ? AND event_action = ?
        LIMIT 1;
      `;
      params = [userId, activityType, referenceId, eventAction];
    }

    const [rows] = await client.query(query, params);
    return rows.length > 0 ? this._normalizeRow(rows[0]) : null;
  }

  /**
   * Lookup event by ID with strict user isolation
   */
  async findEventById(id, userId, connection = null) {
    const client = connection || pool;
    const query = `
      SELECT * FROM activity_timeline
      WHERE id = ? AND user_id = ?
      LIMIT 1;
    `;
    const [rows] = await client.query(query, [id, userId]);
    return rows.length > 0 ? this._normalizeRow(rows[0]) : null;
  }

  /**
   * Delete single timeline event (strictly isolated to activity_timeline table)
   */
  async deleteEvent(id, userId) {
    const query = `
      DELETE FROM activity_timeline
      WHERE id = ? AND user_id = ?;
    `;
    const [result] = await pool.query(query, [id, userId]);
    return result.affectedRows > 0;
  }

  /**
   * Delete timeline event(s) associated with a source entity reference
   */
  async deleteEventByReference(userId, activityType, referenceId) {
    if (!userId || !activityType || !referenceId) return false;
    const query = `
      DELETE FROM activity_timeline
      WHERE user_id = ? AND activity_type = ? AND reference_id = ?;
    `;
    const [result] = await pool.query(query, [userId, activityType, referenceId]);
    return result.affectedRows > 0;
  }

  /**
   * Find paginated list of timeline events with filtering and search
   */
  async findEvents({ userId, activity_type, start_date, end_date, search, page = 1, limit = 20 }) {
    const conditions = ['user_id = ?'];
    const params = [userId];

    if (activity_type) {
      conditions.push('activity_type = ?');
      params.push(activity_type);
    }

    if (start_date) {
      conditions.push('timestamp >= ?');
      params.push(`${start_date} 00:00:00`);
    }

    if (end_date) {
      conditions.push('timestamp <= ?');
      params.push(`${end_date} 23:59:59`);
    }

    if (search && typeof search === 'string' && search.trim() !== '') {
      conditions.push('(title LIKE ? OR summary LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Total count query
    const countQuery = `
      SELECT COUNT(*) AS total
      FROM activity_timeline
      ${whereClause};
    `;
    const [countRows] = await pool.query(countQuery, params);
    const total = Number(countRows[0]?.total || 0);

    // Data query with pagination (order: newest first)
    const offset = (page - 1) * limit;
    const dataQuery = `
      SELECT *
      FROM activity_timeline
      ${whereClause}
      ORDER BY timestamp DESC, id DESC
      LIMIT ? OFFSET ?;
    `;
    const dataParams = [...params, Number(limit), Number(offset)];
    const [rows] = await pool.query(dataQuery, dataParams);

    return {
      items: rows.map((r) => this._normalizeRow(r)),
      total,
      page,
      limit
    };
  }

  /**
   * Fetch all activities for a single calendar day in chronological order (occurred_at ASC)
   * Stored timestamps are UTC DATETIME values. We convert timestamp to application timezone (+05:30)
   * so that activities near UTC/IST midnight boundary match the requested local calendar date.
   */
  async findDailyTimeline(userId, date) {
    const query = `
      SELECT *
      FROM activity_timeline
      WHERE user_id = ?
        AND DATE(CONVERT_TZ(timestamp, '+00:00', '+05:30')) = ?
      ORDER BY timestamp ASC, id ASC;
    `;
    const [rows] = await pool.query(query, [userId, date]);
    return rows.map((r) => this._normalizeRow(r));
  }

  /**
   * Timeline summary: counts, active days, first/last activity, type breakdown
   */
  async getTimelineSummary(userId, startDate, endDate) {
    const conditions = ['user_id = ?'];
    const params = [userId];

    if (startDate) {
      conditions.push('timestamp >= ?');
      params.push(`${startDate} 00:00:00`);
    }

    if (endDate) {
      conditions.push('timestamp <= ?');
      params.push(`${endDate} 23:59:59`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    // Overall aggregate stats
    const statsQuery = `
      SELECT 
        COUNT(*) AS total_events,
        COUNT(DISTINCT DATE(timestamp)) AS active_days,
        MIN(timestamp) AS first_activity,
        MAX(timestamp) AS last_activity
      FROM activity_timeline
      ${whereClause};
    `;
    const [statsRows] = await pool.query(statsQuery, params);
    const stats = statsRows[0] || {};

    // Breakdown by activity_type
    const breakdownQuery = `
      SELECT 
        activity_type,
        COUNT(*) AS count
      FROM activity_timeline
      ${whereClause}
      GROUP BY activity_type
      ORDER BY count DESC, activity_type ASC;
    `;
    const [breakdownRows] = await pool.query(breakdownQuery, params);

    return {
      total_events: Number(stats.total_events || 0),
      active_days: Number(stats.active_days || 0),
      first_activity: stats.first_activity || null,
      last_activity: stats.last_activity || null,
      breakdown: breakdownRows.map((b) => ({
        activity_type: b.activity_type,
        count: Number(b.count)
      }))
    };
  }

  /**
   * Fetch daily activity groupings for a date range (zero-filled for empty days)
   */
  async getDailyActivityGrouping(userId, startDate, endDate) {
    const query = `
      SELECT *
      FROM activity_timeline
      WHERE user_id = ?
        AND timestamp >= ?
        AND timestamp <= ?
      ORDER BY timestamp ASC, id ASC;
    `;
    const [rows] = await pool.query(query, [
      userId,
      `${startDate} 00:00:00`,
      `${endDate} 23:59:59`
    ]);

    // Group items by calendar date string YYYY-MM-DD
    const eventMap = new Map();
    for (const row of rows) {
      const d = new Date(row.timestamp);
      const pad = (n) => String(n).padStart(2, '0');
      const dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      if (!eventMap.has(dateStr)) {
        eventMap.set(dateStr, []);
      }
      eventMap.get(dateStr).push(this._normalizeRow(row));
    }

    // Generate zero-filled array from startDate to endDate
    const result = [];
    const curr = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T00:00:00Z`);

    while (curr <= end) {
      const pad = (n) => String(n).padStart(2, '0');
      const dateKey = `${curr.getUTCFullYear()}-${pad(curr.getUTCMonth() + 1)}-${pad(curr.getUTCDate())}`;
      const dayActivities = eventMap.get(dateKey) || [];

      result.push({
        date: dateKey,
        total_events: dayActivities.length,
        activities: dayActivities
      });

      curr.setUTCDate(curr.getUTCDate() + 1);
    }

    return result;
  }

  /**
   * Rebuild / backfill timeline events from existing source tables (idempotent)
   * Strictly isolated to the authenticated user's records.
   */
  async rebuildUserTimeline(userId) {
    let processed = 0;
    let created = 0;
    let updated = 0;
    let skipped = 0;

    // Purge orphaned timeline events whose source records no longer exist in the database
    await pool.query(
      `DELETE FROM activity_timeline
       WHERE user_id = ?
         AND activity_type = 'study'
         AND reference_id IS NOT NULL
         AND reference_id NOT IN (SELECT id FROM study_sessions WHERE user_id = ?);`,
      [userId, userId]
    );

    await pool.query(
      `DELETE FROM activity_timeline
       WHERE user_id = ?
         AND activity_type = 'coding'
         AND reference_id IS NOT NULL
         AND reference_id NOT IN (SELECT id FROM coding_logs WHERE user_id = ?);`,
      [userId, userId]
    );

    await pool.query(
      `DELETE FROM activity_timeline
       WHERE user_id = ?
         AND activity_type = 'task'
         AND reference_id IS NOT NULL
         AND reference_id NOT IN (SELECT id FROM tasks WHERE user_id = ? AND status = 'completed');`,
      [userId, userId]
    );

    await pool.query(
      `DELETE FROM activity_timeline
       WHERE user_id = ?
         AND activity_type = 'habit'
         AND reference_id IS NOT NULL
         AND reference_id NOT IN (SELECT id FROM habit_logs WHERE user_id = ? AND status = 'completed');`,
      [userId, userId]
    );

    await pool.query(
      `DELETE FROM activity_timeline
       WHERE user_id = ?
         AND activity_type = 'workout'
         AND reference_id IS NOT NULL
         AND reference_id NOT IN (SELECT id FROM workouts WHERE user_id = ?);`,
      [userId, userId]
    );

    await pool.query(
      `DELETE FROM activity_timeline
       WHERE user_id = ?
         AND activity_type = 'meal'
         AND reference_id IS NOT NULL
         AND reference_id NOT IN (SELECT id FROM meals WHERE user_id = ?);`,
      [userId, userId]
    );

    await pool.query(
      `DELETE FROM activity_timeline
       WHERE user_id = ?
         AND activity_type = 'weight'
         AND reference_id IS NOT NULL
         AND reference_id NOT IN (SELECT id FROM daily_metrics WHERE user_id = ? AND weight_kg IS NOT NULL);`,
      [userId, userId]
    );

    await pool.query(
      `DELETE FROM activity_timeline
       WHERE user_id = ?
         AND activity_type = 'goal'
         AND reference_id IS NOT NULL
         AND reference_id NOT IN (SELECT id FROM goals WHERE user_id = ?);`,
      [userId, userId]
    );

    const pad = (n) => String(n).padStart(2, '0');
    const toDateStr = (date) => {
      const d = date instanceof Date ? date : new Date(date);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    };

    // Helper to safely upsert and track statistics
    const upsertCandidate = async (event) => {
      processed++;
      try {
        const query = `
          INSERT INTO activity_timeline (
            user_id, activity_type, reference_id, event_action, title, summary, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            title = VALUES(title),
            summary = VALUES(summary),
            timestamp = VALUES(timestamp);
        `;
        const [res] = await pool.query(query, [
          event.user_id,
          event.activity_type,
          event.reference_id,
          event.event_action,
          event.title,
          event.summary,
          event.timestamp
        ]);

        if (res.affectedRows === 1) {
          created++;
        } else if (res.affectedRows === 2) {
          updated++;
        } else {
          skipped++;
        }
      } catch (err) {
        skipped++;
      }
    };

    // 1. Study sessions (status = 'completed' and not cancelled)
    const [studyRows] = await pool.query(
      `SELECT ss.id, ss.user_id, ss.duration_minutes, ss.start_time, ss.end_time, s.name AS subject_name
       FROM study_sessions ss
       LEFT JOIN subjects s ON ss.subject_id = s.id
       WHERE ss.user_id = ? AND ss.status = 'completed' AND ss.end_time IS NOT NULL;`,
      [userId]
    );
    for (const ss of studyRows) {
      const subj = ss.subject_name || 'General';
      const dur = ss.duration_minutes || 0;
      await upsertCandidate({
        user_id: userId,
        activity_type: 'study',
        reference_id: ss.id,
        event_action: 'completed',
        title: `Study Session — ${subj}`,
        summary: `Studied ${subj} for ${dur} minute${dur === 1 ? '' : 's'}`,
        timestamp: toDateStr(ss.end_time || ss.start_time)
      });
    }

    // 2. Coding logs
    const [codingRows] = await pool.query(
      `SELECT id, user_id, platform, topic_tag, problems_solved, time_spent_minutes, DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date, created_at
       FROM coding_logs
       WHERE user_id = ?;`,
      [userId]
    );
    for (const cl of codingRows) {
      const probs = cl.problems_solved || 1;
      const topic = cl.topic_tag ? ` • ${cl.topic_tag}` : '';
      const summary = `${cl.platform}${topic} • ${probs} problem${probs === 1 ? '' : 's'} • ${cl.time_spent_minutes} min`;
      const timeStr = cl.created_at ? toDateStr(cl.created_at) : `${cl.log_date} 12:00:00`;
      await upsertCandidate({
        user_id: userId,
        activity_type: 'coding',
        reference_id: cl.id,
        event_action: 'recorded',
        title: `Coding — ${probs} problem${probs === 1 ? '' : 's'}`,
        summary,
        timestamp: timeStr
      });
    }

    // 3. Completed tasks
    const [taskRows] = await pool.query(
      `SELECT id, user_id, title, category, priority, completed_at, created_at
       FROM tasks
       WHERE user_id = ? AND status = 'completed' AND completed_at IS NOT NULL;`,
      [userId]
    );
    for (const t of taskRows) {
      const cat = t.category ? t.category.charAt(0).toUpperCase() + t.category.slice(1) : 'General';
      const prio = t.priority ? t.priority.charAt(0).toUpperCase() + t.priority.slice(1) : 'Medium';
      await upsertCandidate({
        user_id: userId,
        activity_type: 'task',
        reference_id: t.id,
        event_action: 'completed',
        title: `Task Completed — ${t.title}`,
        summary: `${cat} task completed • Priority: ${prio}`,
        timestamp: toDateStr(t.completed_at)
      });
    }

    // 4. Completed habit logs
    const [habitRows] = await pool.query(
      `SELECT hl.id, hl.user_id, DATE_FORMAT(hl.log_date, '%Y-%m-%d') AS log_date, hl.created_at, h.title AS habit_title
       FROM habit_logs hl
       JOIN habits h ON hl.habit_id = h.id
       WHERE hl.user_id = ? AND hl.status = 'completed';`,
      [userId]
    );
    for (const hl of habitRows) {
      const timeStr = hl.created_at ? toDateStr(hl.created_at) : `${hl.log_date} 08:00:00`;
      await upsertCandidate({
        user_id: userId,
        activity_type: 'habit',
        reference_id: hl.id,
        event_action: 'completed',
        title: `Habit Completed — ${hl.habit_title}`,
        summary: `Daily habit logged as completed for ${hl.log_date}`,
        timestamp: timeStr
      });
    }

    // 5. Workouts
    const [workoutRows] = await pool.query(
      `SELECT id, user_id, title, workout_type, duration_minutes, calories_burned, performed_at
       FROM workouts
       WHERE user_id = ?;`,
      [userId]
    );
    for (const w of workoutRows) {
      const wType = w.workout_type ? w.workout_type.charAt(0).toUpperCase() + w.workout_type.slice(1) : 'Workout';
      const calStr = w.calories_burned ? ` • ${w.calories_burned} kcal` : '';
      await upsertCandidate({
        user_id: userId,
        activity_type: 'workout',
        reference_id: w.id,
        event_action: 'completed',
        title: `Workout — ${w.title}`,
        summary: `${wType} • ${w.duration_minutes} min${calStr}`,
        timestamp: toDateStr(w.performed_at)
      });
    }

    // 6. Meals
    const [mealRows] = await pool.query(
      `SELECT id, user_id, meal_type, total_calories, total_protein_g, consumed_at
       FROM meals
       WHERE user_id = ?;`,
      [userId]
    );
    for (const m of mealRows) {
      const mType = m.meal_type ? m.meal_type.charAt(0).toUpperCase() + m.meal_type.slice(1) : 'Meal';
      const cal = Math.round(Number(m.total_calories || 0));
      const pro = Math.round(Number(m.total_protein_g || 0));
      await upsertCandidate({
        user_id: userId,
        activity_type: 'meal',
        reference_id: m.id,
        event_action: 'recorded',
        title: `Meal — ${mType}`,
        summary: `${cal} kcal • ${pro}g protein`,
        timestamp: toDateStr(m.consumed_at)
      });
    }

    // 7. Daily metrics (Weight records)
    const [weightRows] = await pool.query(
      `SELECT id, user_id, DATE_FORMAT(metric_date, '%Y-%m-%d') AS metric_date, weight_kg
       FROM daily_metrics
       WHERE user_id = ? AND weight_kg IS NOT NULL;`,
      [userId]
    );
    for (const wm of weightRows) {
      processed++;
      try {
        const row = await this.upsertWeightEvent(userId, wm.id, wm.metric_date, wm.weight_kg);
        if (row) created++;
      } catch (err) {
        skipped++;
      }
    }

    // 8. Goals
    const [goalRows] = await pool.query(
      `SELECT id, user_id, title, category, status, target_value, unit, created_at
       FROM goals
       WHERE user_id = ?;`,
      [userId]
    );
    for (const g of goalRows) {
      const cat = g.category ? g.category.charAt(0).toUpperCase() + g.category.slice(1) : 'Goal';
      // Created event
      await upsertCandidate({
        user_id: userId,
        activity_type: 'goal',
        reference_id: g.id,
        event_action: 'created',
        title: `Goal Created — ${g.title}`,
        summary: `Target: ${g.target_value} ${g.unit} (${cat})`,
        timestamp: toDateStr(g.created_at)
      });

      // Completed / Abandoned event if status matches
      if (g.status === 'completed') {
        await upsertCandidate({
          user_id: userId,
          activity_type: 'goal',
          reference_id: g.id,
          event_action: 'completed',
          title: `Goal Completed — ${g.title}`,
          summary: `Successfully reached target of ${g.target_value} ${g.unit}`,
          timestamp: toDateStr(g.created_at) // approximate if completed_at not stored
        });
      } else if (g.status === 'abandoned' || g.status === 'cancelled') {
        await upsertCandidate({
          user_id: userId,
          activity_type: 'goal',
          reference_id: g.id,
          event_action: 'cancelled',
          title: `Goal Cancelled — ${g.title}`,
          summary: `Goal was abandoned or cancelled`,
          timestamp: toDateStr(g.created_at)
        });
      }
    }

    return {
      processed,
      created,
      updated,
      skipped
    };
  }
}

module.exports = new TimelineRepository();
