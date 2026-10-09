const pool = require('../config/database');

const DOMAIN_TYPE_MAP = {
  learning: 'study',
  study: 'study',
  coding: 'coding',
  task: 'task',
  tasks: 'task',
  habit: 'habit',
  habits: 'habit',
  fitness: 'workout',
  workout: 'workout',
  nutrition: 'meal',
  meal: 'meal',
  weight: 'weight',
  goal: 'goal',
  goals: 'goal',
  system: 'system'
};

const REVERSE_TYPE_MAP = {
  study: 'learning',
  coding: 'coding',
  task: 'task',
  habit: 'habit',
  workout: 'fitness',
  meal: 'nutrition',
  weight: 'weight',
  goal: 'goal',
  system: 'system'
};

class HistoryRepository {
  /**
   * Helper: Map external type filter to internal activity_timeline activity_type
   */
  mapActivityType(externalType) {
    if (!externalType) return null;
    const lower = String(externalType).trim().toLowerCase();
    return DOMAIN_TYPE_MAP[lower] || null;
  }

  /**
   * Helper: Map internal activity_timeline activity_type to user-facing type
   */
  mapToDisplayType(internalType) {
    return REVERSE_TYPE_MAP[internalType] || internalType;
  }

  /**
   * Find paginated historical activities with server-side filters and search
   */
  async findHistory({
    userId,
    activityType = null,
    startDate = null,
    endDate = null,
    search = null,
    sort = 'newest',
    status = null,
    page = 1,
    limit = 25
  }) {
    const conditions = ['user_id = ?'];
    const params = [userId];

    if (activityType) {
      conditions.push('activity_type = ?');
      params.push(activityType);
    }

    if (startDate) {
      conditions.push("DATE(CONVERT_TZ(timestamp, '+00:00', '+05:30')) >= ?");
      params.push(startDate);
    }

    if (endDate) {
      conditions.push("DATE(CONVERT_TZ(timestamp, '+00:00', '+05:30')) <= ?");
      params.push(endDate);
    }

    if (status) {
      conditions.push('event_action = ?');
      params.push(status);
    }

    if (search && typeof search === 'string' && search.trim() !== '') {
      conditions.push('(title LIKE ? OR summary LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    // 1. Total count query
    const countQuery = `
      SELECT COUNT(*) AS total
      FROM activity_timeline
      ${whereClause};
    `;
    const [countRows] = await pool.query(countQuery, params);
    const total = Number(countRows[0]?.total || 0);

    // 2. Data query
    const sortOrder = sort === 'oldest' ? 'ASC' : 'DESC';
    const offset = (page - 1) * limit;

    const dataQuery = `
      SELECT
        id,
        user_id,
        activity_type,
        reference_id,
        event_action,
        title,
        summary,
        timestamp,
        DATE_FORMAT(CONVERT_TZ(timestamp, '+00:00', '+05:30'), '%Y-%m-%d') AS ist_date,
        created_at
      FROM activity_timeline
      ${whereClause}
      ORDER BY timestamp ${sortOrder}, id ${sortOrder}
      LIMIT ? OFFSET ?;
    `;

    const dataParams = [...params, limit, offset];
    const [rows] = await pool.query(dataQuery, dataParams);

    return {
      items: rows,
      total
    };
  }

  /**
   * Find single timeline activity by ID
   */
  async findById(timelineId, userId) {
    const [rows] = await pool.query(
      `SELECT
        id,
        user_id,
        activity_type,
        reference_id,
        event_action,
        title,
        summary,
        timestamp,
        DATE_FORMAT(CONVERT_TZ(timestamp, '+00:00', '+05:30'), '%Y-%m-%d') AS ist_date,
        created_at
       FROM activity_timeline
       WHERE id = ? AND user_id = ?
       LIMIT 1;`,
      [timelineId, userId]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Find single timeline activity by reference
   */
  async findByReference(activityType, referenceId, userId) {
    const [rows] = await pool.query(
      `SELECT
        id,
        user_id,
        activity_type,
        reference_id,
        event_action,
        title,
        summary,
        timestamp,
        DATE_FORMAT(CONVERT_TZ(timestamp, '+00:00', '+05:30'), '%Y-%m-%d') AS ist_date,
        created_at
       FROM activity_timeline
       WHERE activity_type = ? AND reference_id = ? AND user_id = ?
       ORDER BY timestamp DESC
       LIMIT 1;`,
      [activityType, referenceId, userId]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Get domain-specific details for an activity
   */
  async getDomainDetails(activityType, referenceId, userId) {
    if (!referenceId) return null;

    try {
      switch (activityType) {
        case 'workout': {
          const [wRows] = await pool.query(
            `SELECT id, title, workout_type, duration_minutes, calories_burned, performed_at, notes
             FROM workouts WHERE id = ? AND user_id = ?;`,
            [referenceId, userId]
          );
          if (wRows.length === 0) return null;
          const [exRows] = await pool.query(
            `SELECT we.id, we.set_number, we.reps, we.weight_kg, we.rpe, e.name AS exercise_name
             FROM workout_exercises we
             JOIN exercises e ON we.exercise_id = e.id
             WHERE we.workout_id = ?
             ORDER BY we.exercise_id, we.set_number;`,
            [referenceId]
          );
          return {
            ...wRows[0],
            exercises: exRows
          };
        }
        case 'meal': {
          const [mRows] = await pool.query(
            `SELECT id, meal_type, consumed_at, total_calories, total_protein_g, total_carbs_g, total_fat_g, notes
             FROM meals WHERE id = ? AND user_id = ?;`,
            [referenceId, userId]
          );
          if (mRows.length === 0) return null;
          const [itemRows] = await pool.query(
            `SELECT mi.id, mi.quantity_g, mi.calories, mi.protein_g, f.name AS food_name
             FROM meal_items mi
             JOIN foods f ON mi.food_id = f.id
             WHERE mi.meal_id = ?;`,
            [referenceId]
          );
          return {
            ...mRows[0],
            items: itemRows
          };
        }
        case 'study': {
          const [sRows] = await pool.query(
            `SELECT ss.id, ss.subject_id, s.name AS subject_name, ss.start_time, ss.end_time, ss.duration_minutes, ss.notes, ss.status
             FROM study_sessions ss
             LEFT JOIN subjects s ON ss.subject_id = s.id
             WHERE ss.id = ? AND ss.user_id = ?;`,
            [referenceId, userId]
          );
          return sRows.length > 0 ? sRows[0] : null;
        }
        case 'coding': {
          const [cRows] = await pool.query(
            `SELECT id, platform, topic_tag, problems_solved, easy_count, medium_count, hard_count, time_spent_minutes, log_date, notes
             FROM coding_logs WHERE id = ? AND user_id = ?;`,
            [referenceId, userId]
          );
          return cRows.length > 0 ? cRows[0] : null;
        }
        case 'task': {
          const [tRows] = await pool.query(
            `SELECT id, title, category, priority, status, due_date, completed_at, created_at
             FROM tasks WHERE id = ? AND user_id = ?;`,
            [referenceId, userId]
          );
          return tRows.length > 0 ? tRows[0] : null;
        }
        case 'habit': {
          const [hRows] = await pool.query(
            `SELECT hl.id, hl.habit_id, h.title AS habit_title, hl.log_date, hl.status, hl.notes
             FROM habit_logs hl
             JOIN habits h ON hl.habit_id = h.id
             WHERE hl.id = ? AND hl.user_id = ?;`,
            [referenceId, userId]
          );
          return hRows.length > 0 ? hRows[0] : null;
        }
        case 'weight': {
          const [dmRows] = await pool.query(
            `SELECT id, metric_date, weight_kg, steps, sleep_hours, notes
             FROM daily_metrics WHERE id = ? AND user_id = ?;`,
            [referenceId, userId]
          );
          return dmRows.length > 0 ? dmRows[0] : null;
        }
        case 'goal': {
          const [gRows] = await pool.query(
            `SELECT id, title, category, status, target_value, cached_current_value, unit, start_date, target_date
             FROM goals WHERE id = ? AND user_id = ?;`,
            [referenceId, userId]
          );
          return gRows.length > 0 ? gRows[0] : null;
        }
        default:
          return null;
      }
    } catch {
      return null;
    }
  }

  /**
   * Delete workout and associated workout_exercises safely
   */
  async deleteWorkout(workoutId, userId) {
    const [result] = await pool.query(
      `DELETE FROM workouts WHERE id = ? AND user_id = ?;`,
      [workoutId, userId]
    );
    if (result.affectedRows > 0) {
      await pool.query(
        `DELETE FROM activity_timeline WHERE user_id = ? AND activity_type = 'workout' AND reference_id = ?;`,
        [userId, workoutId]
      );
      return true;
    }
    return false;
  }

  /**
   * Delete coding log safely
   */
  async deleteCodingLog(codingLogId, userId) {
    const [result] = await pool.query(
      `DELETE FROM coding_logs WHERE id = ? AND user_id = ?;`,
      [codingLogId, userId]
    );
    if (result.affectedRows > 0) {
      await pool.query(
        `DELETE FROM activity_timeline WHERE user_id = ? AND activity_type = 'coding' AND reference_id = ?;`,
        [userId, codingLogId]
      );
      return true;
    }
    return false;
  }

  /**
   * Delete habit log entry safely
   */
  async deleteHabitLog(habitLogId, userId) {
    const [result] = await pool.query(
      `DELETE FROM habit_logs WHERE id = ? AND user_id = ?;`,
      [habitLogId, userId]
    );
    if (result.affectedRows > 0) {
      await pool.query(
        `DELETE FROM activity_timeline WHERE user_id = ? AND activity_type = 'habit' AND reference_id = ?;`,
        [userId, habitLogId]
      );
      return true;
    }
    return false;
  }

  /**
   * Delete standalone timeline event
   */
  async deleteTimelineEvent(timelineId, userId) {
    const [result] = await pool.query(
      `DELETE FROM activity_timeline WHERE id = ? AND user_id = ?;`,
      [timelineId, userId]
    );
    return result.affectedRows > 0;
  }
}

module.exports = new HistoryRepository();
