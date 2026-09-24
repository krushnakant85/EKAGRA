const pool = require('../config/database');

/**
 * Format Date to YYYY-MM-DD
 */
function formatDateKey(date) {
  if (!date) return null;
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Format datetime to YYYY-MM-DD HH:mm:ss
 */
function formatDateTime(date) {
  if (!date) return null;
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${day} ${h}:${min}:${s}`;
}

class FitnessRepository {
  /**
   * Acquire a connection for transaction
   */
  async getConnection() {
    return pool.getConnection();
  }

  // ============================================================
  // WORKOUT CRUD
  // ============================================================

  /**
   * Create a workout record
   */
  async createWorkout(userId, workoutData, connection = null) {
    const executor = connection || pool;
    const query = `
      INSERT INTO workouts (
        user_id,
        title,
        workout_type,
        duration_minutes,
        calories_burned,
        distance_km,
        performed_at,
        notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);
    `;

    const params = [
      userId,
      workoutData.title,
      workoutData.workout_type || 'strength',
      workoutData.duration_minutes,
      workoutData.calories_burned || 0,
      workoutData.distance_km !== undefined ? workoutData.distance_km : null,
      formatDateTime(workoutData.performed_at),
      workoutData.notes || null
    ];

    const [result] = await executor.query(query, params);
    return this.findWorkoutById(result.insertId, userId, executor);
  }

  /**
   * Find workout by ID scoped to authenticated user
   */
  async findWorkoutById(id, userId, connection = null) {
    const executor = connection || pool;
    const query = `
      SELECT 
        w.id,
        w.user_id,
        w.title,
        w.workout_type,
        w.duration_minutes,
        w.calories_burned,
        w.distance_km,
        w.performed_at,
        w.notes,
        w.created_at,
        w.updated_at
      FROM workouts w
      WHERE w.id = ? AND w.user_id = ?
      LIMIT 1;
    `;
    const [rows] = await executor.query(query, [id, userId]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Find raw workout without user filter (to distinguish 403 vs 404)
   */
  async findRawWorkoutById(id, connection = null) {
    const executor = connection || pool;
    const query = `
      SELECT 
        id,
        user_id,
        title,
        workout_type,
        duration_minutes,
        calories_burned,
        distance_km,
        performed_at,
        notes,
        created_at,
        updated_at
      FROM workouts
      WHERE id = ?
      LIMIT 1;
    `;
    const [rows] = await executor.query(query, [id]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * List workouts with filters, aggregated stats, and pagination
   */
  async findWorkouts(userId, filters = {}) {
    const conditions = ['w.user_id = ?'];
    const params = [userId];

    if (filters.workout_type) {
      conditions.push('w.workout_type = ?');
      params.push(filters.workout_type);
    }

    if (filters.start_date) {
      conditions.push('DATE(w.performed_at) >= ?');
      params.push(filters.start_date);
    }

    if (filters.end_date) {
      conditions.push('DATE(w.performed_at) <= ?');
      params.push(filters.end_date);
    }

    if (filters.exercise_id) {
      conditions.push('EXISTS (SELECT 1 FROM workout_exercises we2 WHERE we2.workout_id = w.id AND we2.exercise_id = ?)');
      params.push(filters.exercise_id);
    }

    if (filters.muscle_group_id) {
      conditions.push(`
        EXISTS (
          SELECT 1 FROM workout_exercises we3
          JOIN exercises e3 ON we3.exercise_id = e3.id
          WHERE we3.workout_id = w.id
            AND (e3.primary_muscle_group_id = ? OR e3.secondary_muscle_group_id = ?)
        )
      `);
      params.push(filters.muscle_group_id, filters.muscle_group_id);
    }

    const whereClause = conditions.join(' AND ');

    // Aggregated list query
    const query = `
      SELECT 
        w.id,
        w.user_id,
        w.title,
        w.workout_type,
        w.duration_minutes,
        w.calories_burned,
        w.distance_km,
        w.performed_at,
        w.notes,
        w.created_at,
        w.updated_at,
        COUNT(DISTINCT we.exercise_id) AS exercise_count,
        COUNT(we.id) AS total_sets,
        COALESCE(SUM(we.reps), 0) AS total_reps,
        COALESCE(SUM(we.reps * we.weight_kg), 0) AS total_volume
      FROM workouts w
      LEFT JOIN workout_exercises we ON w.id = we.workout_id
      WHERE ${whereClause}
      GROUP BY w.id
      ORDER BY w.performed_at DESC, w.id DESC
      LIMIT ? OFFSET ?;
    `;

    const limit = Math.max(1, Math.min(100, Number(filters.limit) || 20));
    const page = Math.max(1, Number(filters.page) || 1);
    const offset = (page - 1) * limit;

    const queryParams = [...params, limit, offset];
    const [rows] = await pool.query(query, queryParams);

    // Total count query for pagination
    const countQuery = `
      SELECT COUNT(DISTINCT w.id) AS total_count
      FROM workouts w
      WHERE ${whereClause};
    `;
    const [countRows] = await pool.query(countQuery, params);
    const totalCount = Number(countRows[0]?.total_count || 0);

    const formattedRows = rows.map((r) => ({
      id: Number(r.id),
      user_id: Number(r.user_id),
      title: r.title,
      workout_type: r.workout_type,
      duration_minutes: Number(r.duration_minutes),
      calories_burned: Number(r.calories_burned || 0),
      distance_km: r.distance_km !== null ? Number(r.distance_km) : null,
      performed_at: r.performed_at,
      notes: r.notes,
      created_at: r.created_at,
      updated_at: r.updated_at,
      exercise_count: Number(r.exercise_count || 0),
      total_sets: Number(r.total_sets || 0),
      total_reps: Number(r.total_reps || 0),
      total_volume: Math.round(Number(r.total_volume || 0) * 100) / 100
    }));

    return {
      workouts: formattedRows,
      pagination: {
        total: totalCount,
        page,
        limit,
        pages: Math.ceil(totalCount / limit) || 1
      }
    };
  }

  /**
   * Update an existing workout record
   */
  async updateWorkout(id, userId, updates, connection = null) {
    const executor = connection || pool;
    const fields = [];
    const params = [];

    if (updates.title !== undefined) {
      fields.push('title = ?');
      params.push(updates.title);
    }
    if (updates.workout_type !== undefined) {
      fields.push('workout_type = ?');
      params.push(updates.workout_type);
    }
    if (updates.duration_minutes !== undefined) {
      fields.push('duration_minutes = ?');
      params.push(updates.duration_minutes);
    }
    if (updates.calories_burned !== undefined) {
      fields.push('calories_burned = ?');
      params.push(updates.calories_burned);
    }
    if (updates.distance_km !== undefined) {
      fields.push('distance_km = ?');
      params.push(updates.distance_km);
    }
    if (updates.performed_at !== undefined) {
      fields.push('performed_at = ?');
      params.push(formatDateTime(updates.performed_at));
    }
    if (updates.notes !== undefined) {
      fields.push('notes = ?');
      params.push(updates.notes);
    }

    if (fields.length === 0) {
      return this.findWorkoutById(id, userId, executor);
    }

    params.push(id, userId);
    const query = `UPDATE workouts SET ${fields.join(', ')} WHERE id = ? AND user_id = ?;`;
    await executor.query(query, params);

    return this.findWorkoutById(id, userId, executor);
  }

  /**
   * Delete a workout (and its workout_exercises via CASCADE)
   */
  async deleteWorkout(id, userId, connection = null) {
    const executor = connection || pool;
    const query = 'DELETE FROM workouts WHERE id = ? AND user_id = ?;';
    const [result] = await executor.query(query, [id, userId]);
    return result.affectedRows > 0;
  }

  // ============================================================
  // WORKOUT EXERCISES (SETS)
  // ============================================================

  /**
   * Insert multiple exercise sets for a workout
   */
  async insertWorkoutExercises(workoutId, exercisesWithSets, connection = null) {
    const executor = connection || pool;
    if (!exercisesWithSets || exercisesWithSets.length === 0) return [];

    const rowsToInsert = [];
    for (const item of exercisesWithSets) {
      const exerciseId = item.exercise_id;
      const sets = item.sets || [];
      for (const s of sets) {
        rowsToInsert.push([
          workoutId,
          exerciseId,
          s.set_number,
          s.reps,
          s.weight_kg !== undefined ? Number(s.weight_kg) : 0.00,
          s.rpe !== undefined && s.rpe !== null ? Number(s.rpe) : null
        ]);
      }
    }

    if (rowsToInsert.length === 0) return [];

    const query = `
      INSERT INTO workout_exercises (
        workout_id,
        exercise_id,
        set_number,
        reps,
        weight_kg,
        rpe
      ) VALUES ?;
    `;

    await executor.query(query, [rowsToInsert]);
  }

  /**
   * Delete existing sets for a workout (for updates)
   */
  async deleteWorkoutExercises(workoutId, connection = null) {
    const executor = connection || pool;
    const query = 'DELETE FROM workout_exercises WHERE workout_id = ?;';
    await executor.query(query, [workoutId]);
  }

  /**
   * Get complete hierarchical details of a workout (exercises, muscle groups, sets, totals)
   */
  async getWorkoutDetail(workoutId, userId) {
    const workout = await this.findWorkoutById(workoutId, userId);
    if (!workout) return null;

    const query = `
      SELECT 
        we.id AS set_id,
        we.workout_id,
        we.set_number,
        we.reps,
        we.weight_kg,
        we.rpe,
        e.id AS exercise_id,
        e.name AS exercise_name,
        e.equipment_type,
        e.is_custom,
        mg1.id AS primary_muscle_id,
        mg1.name AS primary_muscle_name,
        mg1.body_region AS primary_body_region,
        mg2.id AS secondary_muscle_id,
        mg2.name AS secondary_muscle_name,
        mg2.body_region AS secondary_body_region
      FROM workout_exercises we
      JOIN exercises e ON we.exercise_id = e.id
      JOIN muscle_groups mg1 ON e.primary_muscle_group_id = mg1.id
      LEFT JOIN muscle_groups mg2 ON e.secondary_muscle_group_id = mg2.id
      WHERE we.workout_id = ?
      ORDER BY e.name ASC, we.set_number ASC, we.id ASC;
    `;

    const [rows] = await pool.query(query, [workoutId]);

    // Group sets by exercise
    const exerciseMap = new Map();
    let totalWorkoutSets = 0;
    let totalWorkoutReps = 0;
    let totalWorkoutVolume = 0;

    for (const row of rows) {
      totalWorkoutSets++;
      const reps = Number(row.reps || 0);
      const weight = Number(row.weight_kg || 0);
      const setVolume = reps * weight;

      totalWorkoutReps += reps;
      totalWorkoutVolume += setVolume;

      if (!exerciseMap.has(row.exercise_id)) {
        exerciseMap.set(row.exercise_id, {
          exercise: {
            id: Number(row.exercise_id),
            name: row.exercise_name,
            equipment_type: row.equipment_type,
            is_custom: Boolean(row.is_custom)
          },
          primary_muscle: {
            id: Number(row.primary_muscle_id),
            name: row.primary_muscle_name,
            body_region: row.primary_body_region
          },
          secondary_muscle: row.secondary_muscle_id ? {
            id: Number(row.secondary_muscle_id),
            name: row.secondary_muscle_name,
            body_region: row.secondary_body_region
          } : null,
          sets: [],
          total_sets: 0,
          total_reps: 0,
          total_volume: 0
        });
      }

      const exerciseEntry = exerciseMap.get(row.exercise_id);
      exerciseEntry.sets.push({
        id: Number(row.set_id),
        set_number: Number(row.set_number),
        reps,
        weight_kg: weight,
        rpe: row.rpe !== null ? Number(row.rpe) : null,
        volume: Math.round(setVolume * 100) / 100
      });
      exerciseEntry.total_sets++;
      exerciseEntry.total_reps += reps;
      exerciseEntry.total_volume = Math.round((exerciseEntry.total_volume + setVolume) * 100) / 100;
    }

    return {
      workout: {
        id: Number(workout.id),
        user_id: Number(workout.user_id),
        title: workout.title,
        workout_type: workout.workout_type,
        duration_minutes: Number(workout.duration_minutes),
        calories_burned: Number(workout.calories_burned || 0),
        distance_km: workout.distance_km !== null ? Number(workout.distance_km) : null,
        performed_at: workout.performed_at,
        notes: workout.notes,
        created_at: workout.created_at,
        updated_at: workout.updated_at
      },
      exercises: Array.from(exerciseMap.values()),
      summary: {
        total_exercises: exerciseMap.size,
        total_sets: totalWorkoutSets,
        total_reps: totalWorkoutReps,
        total_volume: Math.round(totalWorkoutVolume * 100) / 100,
        duration_minutes: Number(workout.duration_minutes)
      }
    };
  }

  // ============================================================
  // EXERCISES & MUSCLE GROUPS CATALOG
  // ============================================================

  /**
   * List exercises with filtering and muscle group details
   */
  async findExercises(filters = {}) {
    const conditions = ['(e.is_custom = FALSE OR e.created_by_user_id = ?)'];
    const params = [filters.userId || 0];

    if (filters.search) {
      conditions.push('e.name LIKE ?');
      params.push(`%${filters.search.trim()}%`);
    }

    if (filters.muscle_group_id) {
      conditions.push('(e.primary_muscle_group_id = ? OR e.secondary_muscle_group_id = ?)');
      params.push(filters.muscle_group_id, filters.muscle_group_id);
    }

    if (filters.equipment_type) {
      conditions.push('e.equipment_type = ?');
      params.push(filters.equipment_type);
    }

    if (filters.body_region) {
      conditions.push('(mg1.body_region = ? OR mg2.body_region = ?)');
      params.push(filters.body_region, filters.body_region);
    }

    const whereClause = conditions.join(' AND ');
    const query = `
      SELECT 
        e.id,
        e.name,
        e.equipment_type,
        e.is_custom,
        e.created_by_user_id,
        mg1.id AS primary_muscle_id,
        mg1.name AS primary_muscle_name,
        mg1.body_region AS primary_body_region,
        mg2.id AS secondary_muscle_id,
        mg2.name AS secondary_muscle_name,
        mg2.body_region AS secondary_body_region
      FROM exercises e
      JOIN muscle_groups mg1 ON e.primary_muscle_group_id = mg1.id
      LEFT JOIN muscle_groups mg2 ON e.secondary_muscle_group_id = mg2.id
      WHERE ${whereClause}
      ORDER BY e.name ASC;
    `;

    const [rows] = await pool.query(query, params);
    return rows.map((r) => ({
      id: Number(r.id),
      name: r.name,
      equipment_type: r.equipment_type,
      is_custom: Boolean(r.is_custom),
      created_by_user_id: r.created_by_user_id ? Number(r.created_by_user_id) : null,
      primary_muscle: {
        id: Number(r.primary_muscle_id),
        name: r.primary_muscle_name,
        body_region: r.primary_body_region
      },
      secondary_muscle: r.secondary_muscle_id ? {
        id: Number(r.secondary_muscle_id),
        name: r.secondary_muscle_name,
        body_region: r.secondary_body_region
      } : null
    }));
  }

  /**
   * Find exercise by ID
   */
  async findExerciseById(id, userId = null) {
    const query = `
      SELECT 
        e.id,
        e.name,
        e.equipment_type,
        e.is_custom,
        e.created_by_user_id,
        mg1.id AS primary_muscle_id,
        mg1.name AS primary_muscle_name,
        mg1.body_region AS primary_body_region,
        mg2.id AS secondary_muscle_id,
        mg2.name AS secondary_muscle_name,
        mg2.body_region AS secondary_body_region
      FROM exercises e
      JOIN muscle_groups mg1 ON e.primary_muscle_group_id = mg1.id
      LEFT JOIN muscle_groups mg2 ON e.secondary_muscle_group_id = mg2.id
      WHERE e.id = ? AND (e.is_custom = FALSE OR e.created_by_user_id = ?)
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [id, userId || 0]);
    if (rows.length === 0) return null;

    const r = rows[0];
    return {
      id: Number(r.id),
      name: r.name,
      equipment_type: r.equipment_type,
      is_custom: Boolean(r.is_custom),
      created_by_user_id: r.created_by_user_id ? Number(r.created_by_user_id) : null,
      primary_muscle: {
        id: Number(r.primary_muscle_id),
        name: r.primary_muscle_name,
        body_region: r.primary_body_region
      },
      secondary_muscle: r.secondary_muscle_id ? {
        id: Number(r.secondary_muscle_id),
        name: r.secondary_muscle_name,
        body_region: r.secondary_body_region
      } : null
    };
  }

  /**
   * Check if exercise exists and is accessible by user
   */
  async validateExerciseExists(exerciseId, userId = null) {
    const query = `
      SELECT id FROM exercises 
      WHERE id = ? AND (is_custom = FALSE OR created_by_user_id = ?) 
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [exerciseId, userId || 0]);
    return rows.length > 0;
  }

  /**
   * List all muscle groups
   */
  async findAllMuscleGroups(filters = {}) {
    let query = 'SELECT id, name, body_region FROM muscle_groups';
    const params = [];

    if (filters.body_region) {
      query += ' WHERE body_region = ?';
      params.push(filters.body_region);
    }
    query += ' ORDER BY body_region ASC, name ASC;';

    const [rows] = await pool.query(query, params);
    return rows.map((r) => ({
      id: Number(r.id),
      name: r.name,
      body_region: r.body_region
    }));
  }

  // ============================================================
  // ANALYTICS & AGGREGATIONS
  // ============================================================

  /**
   * Get fitness summary metrics for dashboard & top KPI cards
   */
  async getSummary(userId) {
    const query = `
      SELECT
        COUNT(DISTINCT w.id) AS total_workouts,
        COALESCE(SUM(w.duration_minutes), 0) AS total_duration_minutes,
        COUNT(we.id) AS total_sets,
        COALESCE(SUM(we.reps), 0) AS total_reps,
        COALESCE(SUM(we.reps * we.weight_kg), 0) AS total_volume,
        COUNT(DISTINCT CASE WHEN DATE(w.performed_at) = CURRENT_DATE() THEN w.id END) AS workouts_today,
        COUNT(DISTINCT CASE WHEN YEARWEEK(w.performed_at, 1) = YEARWEEK(CURRENT_DATE(), 1) THEN w.id END) AS current_week_workouts,
        COUNT(DISTINCT CASE WHEN YEARWEEK(w.performed_at, 1) = YEARWEEK(CURRENT_DATE() - INTERVAL 1 WEEK, 1) THEN w.id END) AS previous_week_workouts,
        COUNT(DISTINCT CASE WHEN YEAR(w.performed_at) = YEAR(CURRENT_DATE()) AND MONTH(w.performed_at) = MONTH(CURRENT_DATE()) THEN w.id END) AS workouts_this_month
      FROM workouts w
      LEFT JOIN workout_exercises we ON w.id = we.workout_id
      WHERE w.user_id = ?;
    `;

    const [rows] = await pool.query(query, [userId]);
    const r = rows[0] || {};

    const totalWorkouts = Number(r.total_workouts || 0);
    const totalDuration = Number(r.total_duration_minutes || 0);
    const avgDuration = totalWorkouts > 0 ? Math.round(totalDuration / totalWorkouts) : 0;

    return {
      workouts_today: Number(r.workouts_today || 0),
      workouts_this_week: Number(r.current_week_workouts || 0),
      workouts_this_month: Number(r.workouts_this_month || 0),
      total_workouts: totalWorkouts,
      total_duration_minutes: totalDuration,
      total_sets: Number(r.total_sets || 0),
      total_reps: Number(r.total_reps || 0),
      total_volume: Math.round(Number(r.total_volume || 0) * 100) / 100,
      average_workout_duration: avgDuration,
      current_week_workouts: Number(r.current_week_workouts || 0),
      previous_week_workouts: Number(r.previous_week_workouts || 0)
    };
  }

  /**
   * Get muscle group distribution analytics
   * Distinguishes primary sets and secondary involvement
   */
  async getMuscleGroupAnalytics(userId, startDate, endDate) {
    const query = `
      SELECT 
        mg.id AS muscle_group_id,
        mg.name AS muscle_group_name,
        mg.body_region,
        COALESCE(SUM(CASE WHEN e.primary_muscle_group_id = mg.id THEN 1 ELSE 0 END), 0) AS primary_sets,
        COALESCE(SUM(CASE WHEN e.secondary_muscle_group_id = mg.id THEN 1 ELSE 0 END), 0) AS secondary_sets
      FROM muscle_groups mg
      LEFT JOIN exercises e ON (e.primary_muscle_group_id = mg.id OR e.secondary_muscle_group_id = mg.id)
      LEFT JOIN workout_exercises we ON we.exercise_id = e.id
      LEFT JOIN workouts w ON we.workout_id = w.id AND w.user_id = ? AND DATE(w.performed_at) BETWEEN ? AND ?
      GROUP BY mg.id, mg.name, mg.body_region
      HAVING (primary_sets > 0 OR secondary_sets > 0)
      ORDER BY primary_sets DESC, secondary_sets DESC, mg.name ASC;
    `;

    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map((r) => ({
      muscle_group_id: Number(r.muscle_group_id),
      muscle_group_name: r.muscle_group_name,
      body_region: r.body_region,
      primary_sets: Number(r.primary_sets),
      secondary_sets: Number(r.secondary_sets),
      total_effective_sets: Number(r.primary_sets) + Math.round(Number(r.secondary_sets) * 0.5 * 10) / 10
    }));
  }

  /**
   * Get historical performance progression for an exercise
   */
  async getExerciseProgression(userId, exerciseId, startDate = null, endDate = null) {
    const conditions = ['w.user_id = ?', 'we.exercise_id = ?'];
    const params = [userId, exerciseId];

    if (startDate) {
      conditions.push('DATE(w.performed_at) >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('DATE(w.performed_at) <= ?');
      params.push(endDate);
    }

    const whereClause = conditions.join(' AND ');
    const query = `
      SELECT 
        DATE(w.performed_at) AS session_date,
        COUNT(we.id) AS set_count,
        SUM(we.reps) AS total_reps,
        MAX(we.weight_kg) AS max_weight,
        SUM(we.reps * we.weight_kg) AS total_volume,
        MAX(
          CASE 
            WHEN we.weight_kg > 0 AND we.reps > 0 AND we.reps <= 10 
              THEN we.weight_kg * (36.0 / (37.0 - we.reps))
            WHEN we.weight_kg > 0 
              THEN we.weight_kg
            ELSE 0 
          END
        ) AS max_estimated_1rm
      FROM workout_exercises we
      JOIN workouts w ON we.workout_id = w.id
      WHERE ${whereClause}
      GROUP BY DATE(w.performed_at)
      ORDER BY session_date ASC;
    `;

    const [rows] = await pool.query(query, params);
    return rows.map((r) => ({
      date: formatDateKey(r.session_date),
      set_count: Number(r.set_count),
      total_reps: Number(r.total_reps),
      max_weight: Number(r.max_weight || 0),
      total_volume: Math.round(Number(r.total_volume || 0) * 100) / 100,
      estimated_1rm: Math.round(Number(r.max_estimated_1rm || 0) * 10) / 10
    }));
  }

  /**
   * Get personal records across all exercises
   */
  async getPersonalRecords(userId) {
    const query = `
      SELECT 
        e.id AS exercise_id,
        e.name AS exercise_name,
        e.equipment_type,
        mg1.name AS primary_muscle_name,
        MAX(we.weight_kg) AS highest_weight,
        MAX(
          CASE 
            WHEN we.weight_kg > 0 AND we.reps > 0 AND we.reps <= 10 
              THEN we.weight_kg * (36.0 / (37.0 - we.reps))
            WHEN we.weight_kg > 0 
              THEN we.weight_kg
            ELSE 0 
          END
        ) AS highest_estimated_1rm,
        MAX(we.reps) AS highest_reps_overall,
        COUNT(DISTINCT w.id) AS sessions_count,
        COUNT(we.id) AS lifetime_sets
      FROM workout_exercises we
      JOIN workouts w ON we.workout_id = w.id
      JOIN exercises e ON we.exercise_id = e.id
      JOIN muscle_groups mg1 ON e.primary_muscle_group_id = mg1.id
      WHERE w.user_id = ?
      GROUP BY e.id, e.name, e.equipment_type, mg1.name
      ORDER BY highest_weight DESC, sessions_count DESC;
    `;

    const [rows] = await pool.query(query, [userId]);
    return rows.map((r) => ({
      exercise_id: Number(r.exercise_id),
      exercise_name: r.exercise_name,
      equipment_type: r.equipment_type,
      primary_muscle: r.primary_muscle_name,
      highest_weight: Number(r.highest_weight || 0),
      estimated_1RM: Math.round(Number(r.highest_estimated_1rm || 0) * 10) / 10,
      highest_reps: Number(r.highest_reps_overall || 0),
      sessions_count: Number(r.sessions_count || 0),
      lifetime_sets: Number(r.lifetime_sets || 0)
    }));
  }

  /**
   * Get trend timeline over days with daily aggregated metrics
   */
  async getTrendsData(userId, startDate, endDate) {
    const query = `
      SELECT 
        DATE(w.performed_at) AS log_date,
        COUNT(DISTINCT w.id) AS workouts,
        COALESCE(SUM(w.duration_minutes), 0) AS duration_minutes,
        COUNT(we.id) AS sets,
        COALESCE(SUM(we.reps * we.weight_kg), 0) AS volume
      FROM workouts w
      LEFT JOIN workout_exercises we ON w.id = we.workout_id
      WHERE w.user_id = ? AND DATE(w.performed_at) BETWEEN ? AND ?
      GROUP BY DATE(w.performed_at)
      ORDER BY log_date ASC;
    `;

    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const map = new Map();
    for (const r of rows) {
      const dateKey = formatDateKey(r.log_date);
      map.set(dateKey, {
        date: dateKey,
        workouts: Number(r.workouts || 0),
        duration_minutes: Number(r.duration_minutes || 0),
        sets: Number(r.sets || 0),
        volume: Math.round(Number(r.volume || 0) * 100) / 100
      });
    }
    return map;
  }
}

module.exports = new FitnessRepository();
