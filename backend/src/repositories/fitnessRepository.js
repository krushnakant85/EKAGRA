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
  // Let mysql2 serialize the Date object to UTC based on connection timezone config.
  // Using getFullYear/getHours extracts local time components, stripping the timezone offset and causing a double-shift.
  return d;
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
      let q = filters.search.toLowerCase().trim();
      if (q === 'shoulders' || q === 'shoulder') q = 'delt';
      else if (q === 'quads' || q === 'quad') q = 'quadriceps';
      else if (q === 'abs' || q === 'core') q = 'abdominis';
      else if (q === 'upper chest') q = 'chest (upper)';
      else if (q === 'lower chest') q = 'chest (lower)';

      const s = '%' + q + '%';
      conditions.push('(e.name LIKE ? OR mg1.name LIKE ? OR mg2.name LIKE ? OR e.equipment_type LIKE ?)');
      params.push(s, s, s, s);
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
        COUNT(w.id) AS total_workouts,
        COALESCE(SUM(w.duration_minutes), 0) AS total_duration_minutes,
        COALESCE(SUM(we_agg.total_sets), 0) AS total_sets,
        COALESCE(SUM(we_agg.total_reps), 0) AS total_reps,
        COALESCE(SUM(we_agg.total_volume), 0) AS total_volume,
        COUNT(CASE WHEN DATE(w.performed_at) = CURRENT_DATE() THEN w.id END) AS workouts_today,
        COUNT(CASE WHEN YEARWEEK(w.performed_at, 1) = YEARWEEK(CURRENT_DATE(), 1) THEN w.id END) AS current_week_workouts,
        COUNT(CASE WHEN YEARWEEK(w.performed_at, 1) = YEARWEEK(CURRENT_DATE() - INTERVAL 1 WEEK, 1) THEN w.id END) AS previous_week_workouts,
        COUNT(CASE WHEN YEAR(w.performed_at) = YEAR(CURRENT_DATE()) AND MONTH(w.performed_at) = MONTH(CURRENT_DATE()) THEN w.id END) AS workouts_this_month
      FROM workouts w
      LEFT JOIN (
        SELECT workout_id,
               COUNT(id) AS total_sets,
               SUM(reps) AS total_reps,
               SUM(reps * weight_kg) AS total_volume
        FROM workout_exercises
        GROUP BY workout_id
      ) we_agg ON w.id = we_agg.workout_id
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
   * Get detailed exercise history (all sets) for progression and PR calculation
   */
  async getExerciseHistoryDetailed(userId, exerciseId) {
    const query = `
      SELECT
        w.id AS workout_id,
        w.performed_at,
        we.id AS set_id,
        we.weight_kg,
        we.reps,
        we.rpe
      FROM workout_exercises we
      JOIN workouts w ON we.workout_id = w.id
      WHERE w.user_id = ? AND we.exercise_id = ?
      ORDER BY w.performed_at DESC, we.id ASC
    `;
    const [rows] = await pool.query(query, [userId, exerciseId]);
    return rows;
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
        COUNT(w.id) AS workouts,
        COALESCE(SUM(w.duration_minutes), 0) AS duration_minutes,
        COALESCE(SUM(we_agg.total_sets), 0) AS sets,
        COALESCE(SUM(we_agg.total_volume), 0) AS volume
      FROM workouts w
      LEFT JOIN (
        SELECT workout_id,
               COUNT(id) AS total_sets,
               SUM(reps * weight_kg) AS total_volume
        FROM workout_exercises
        GROUP BY workout_id
      ) we_agg ON w.id = we_agg.workout_id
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

  // ============================================================
  // ADVANCED ANALYTICS QUERIES
  // ============================================================

  async getAnalyticsSummary(userId, startDate, endDate) {
    const query = `
      SELECT
        COUNT(w.id) AS total_workouts,
        COALESCE(SUM(w.duration_minutes), 0) AS total_duration_minutes,
        COALESCE(SUM(we_agg.total_sets), 0) AS total_sets,
        COALESCE(SUM(we_agg.total_reps), 0) AS total_reps,
        COALESCE(SUM(we_agg.total_volume), 0) AS total_volume
      FROM workouts w
      LEFT JOIN (
        SELECT workout_id,
               COUNT(id) AS total_sets,
               SUM(reps) AS total_reps,
               SUM(reps * weight_kg) AS total_volume
        FROM workout_exercises
        GROUP BY workout_id
      ) we_agg ON w.id = we_agg.workout_id
      WHERE w.user_id = ? AND DATE(w.performed_at) >= ? AND DATE(w.performed_at) <= ?
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    const r = rows[0] || {};

    const totalWorkouts = Number(r.total_workouts || 0);
    const totalDuration = Number(r.total_duration_minutes || 0);
    const totalSets = Number(r.total_sets || 0);
    const totalVolume = Number(r.total_volume || 0);

    return {
      total_workouts: totalWorkouts,
      total_duration_minutes: totalDuration,
      total_sets: totalSets,
      total_volume: Math.round(totalVolume * 100) / 100,
      average_workout_duration: totalWorkouts > 0 ? Math.round(totalDuration / totalWorkouts) : 0,
      average_volume_per_workout: totalWorkouts > 0 ? Math.round(totalVolume / totalWorkouts) : 0
    };
  }

  async getVolumeTrend(userId, startDate, endDate) {
    const query = `
      SELECT
        DATE(w.performed_at) AS date,
        SUM(we.reps * we.weight_kg) AS total_volume,
        COUNT(DISTINCT w.id) as workouts_count
      FROM workouts w
      LEFT JOIN workout_exercises we ON w.id = we.workout_id
      WHERE w.user_id = ? AND DATE(w.performed_at) >= ? AND DATE(w.performed_at) <= ?
      GROUP BY DATE(w.performed_at)
      ORDER BY date ASC
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      date: formatDateKey(r.date),
      total_volume: Math.round(Number(r.total_volume || 0)),
      workouts_count: Number(r.workouts_count)
    }));
  }

  async getAdvancedMuscleAnalytics(userId, startDate, endDate) {
    const query = `
      SELECT
        mg.id AS muscle_id,
        mg.name AS muscle_name,
        COUNT(we.id) AS sets,
        SUM(we.reps * we.weight_kg) AS volume,
        COUNT(DISTINCT we.exercise_id) AS exercises_count,
        COUNT(DISTINCT w.id) AS frequency
      FROM muscle_groups mg
      JOIN exercises e ON e.primary_muscle_group_id = mg.id
      JOIN workout_exercises we ON we.exercise_id = e.id
      JOIN workouts w ON we.workout_id = w.id
      WHERE w.user_id = ? AND DATE(w.performed_at) >= ? AND DATE(w.performed_at) <= ?
      GROUP BY mg.id, mg.name
      ORDER BY sets DESC
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      muscle_id: Number(r.muscle_id),
      muscle_name: r.muscle_name,
      sets: Number(r.sets),
      volume: Math.round(Number(r.volume || 0)),
      exercises_count: Number(r.exercises_count),
      frequency: Number(r.frequency)
    }));
  }

  async getTopExercisesAnalytics(userId, startDate, endDate) {
    const query = `
      SELECT
        e.id AS exercise_id,
        e.name AS exercise_name,
        COUNT(we.id) AS sets,
        SUM(we.reps * we.weight_kg) AS volume,
        COUNT(DISTINCT w.id) AS frequency
      FROM exercises e
      JOIN workout_exercises we ON we.exercise_id = e.id
      JOIN workouts w ON we.workout_id = w.id
      WHERE w.user_id = ? AND DATE(w.performed_at) >= ? AND DATE(w.performed_at) <= ?
      GROUP BY e.id, e.name
      ORDER BY sets DESC
      LIMIT 10
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      exercise_id: Number(r.exercise_id),
      exercise_name: r.exercise_name,
      sets: Number(r.sets),
      volume: Math.round(Number(r.volume || 0)),
      frequency: Number(r.frequency)
    }));
  }

  async getTrainingTypeAnalytics(userId, startDate, endDate) {
    const query = `
      SELECT
        w.workout_type,
        COUNT(w.id) AS workouts_count,
        SUM(w.duration_minutes) AS total_duration,
        SUM(we_agg.total_volume) AS total_volume
      FROM workouts w
      LEFT JOIN (
        SELECT workout_id, SUM(reps * weight_kg) AS total_volume
        FROM workout_exercises
        GROUP BY workout_id
      ) we_agg ON w.id = we_agg.workout_id
      WHERE w.user_id = ? AND DATE(w.performed_at) >= ? AND DATE(w.performed_at) <= ?
      GROUP BY w.workout_type
      ORDER BY workouts_count DESC
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      workout_type: r.workout_type,
      workouts_count: Number(r.workouts_count),
      total_duration: Number(r.total_duration || 0),
      total_volume: Math.round(Number(r.total_volume || 0))
    }));
  }

  async getConsistencyAnalytics(userId, startDate, endDate) {
    const query = `
      SELECT DATE(performed_at) as date
      FROM workouts
      WHERE user_id = ? AND DATE(performed_at) >= ? AND DATE(performed_at) <= ?
      GROUP BY DATE(performed_at)
      ORDER BY date ASC
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => formatDateKey(r.date));
  }

  // ============================================================
  // WORKOUT TEMPLATES
  // ============================================================

  async createTemplate(userId, templateData, connection = null) {
    const executor = connection || pool;
    const query = `
      INSERT INTO workout_templates (user_id, title, description, workout_type)
      VALUES (?, ?, ?, ?);
    `;
    const params = [
      userId,
      templateData.title,
      templateData.description || null,
      templateData.workout_type || 'strength'
    ];
    const [result] = await executor.query(query, params);
    return result.insertId;
  }

  async getTemplates(userId) {
    const query = `
      SELECT * FROM workout_templates
      WHERE user_id = ?
      ORDER BY created_at DESC;
    `;
    const [rows] = await pool.query(query, [userId]);
    return rows;
  }

  async getTemplateById(id, userId, connection = null) {
    const executor = connection || pool;
    const query = `
      SELECT * FROM workout_templates
      WHERE id = ? AND user_id = ?;
    `;
    const [rows] = await executor.query(query, [id, userId]);
    return rows[0] || null;
  }

  async updateTemplate(id, userId, data, connection = null) {
    const executor = connection || pool;
    const updates = [];
    const params = [];

    if (data.title !== undefined) {
      updates.push('title = ?');
      params.push(data.title);
    }
    if (data.description !== undefined) {
      updates.push('description = ?');
      params.push(data.description);
    }
    if (data.workout_type !== undefined) {
      updates.push('workout_type = ?');
      params.push(data.workout_type);
    }

    if (updates.length === 0) return true;

    params.push(id, userId);
    const query = `
      UPDATE workout_templates
      SET ${updates.join(', ')}
      WHERE id = ? AND user_id = ?;
    `;
    const [result] = await executor.query(query, params);
    return result.affectedRows > 0;
  }

  async deleteTemplate(id, userId, connection = null) {
    const executor = connection || pool;
    const query = `
      DELETE FROM workout_templates
      WHERE id = ? AND user_id = ?;
    `;
    const [result] = await executor.query(query, [id, userId]);
    return result.affectedRows > 0;
  }

  // ============================================================
  // TEMPLATE EXERCISES
  // ============================================================

  async addTemplateExercise(templateId, exData, connection = null) {
    const executor = connection || pool;
    const query = `
      INSERT INTO template_exercises (
        template_id, exercise_id, order_index, target_sets,
        target_reps_min, target_reps_max, target_weight_kg, target_rpe
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);
    `;
    const params = [
      templateId,
      exData.exercise_id,
      exData.order_index || 0,
      exData.target_sets || 3,
      exData.target_reps_min || null,
      exData.target_reps_max || null,
      exData.target_weight_kg || null,
      exData.target_rpe || null
    ];
    await executor.query(query, params);
  }

  async getTemplateExercises(templateId, connection = null) {
    const executor = connection || pool;
    const query = `
      SELECT te.*, e.name, e.equipment_type, e.primary_muscle_group_id, m.name as muscle_name
      FROM template_exercises te
      JOIN exercises e ON te.exercise_id = e.id
      LEFT JOIN muscle_groups m ON e.primary_muscle_group_id = m.id
      WHERE te.template_id = ?
      ORDER BY te.order_index ASC;
    `;
    const [rows] = await executor.query(query, [templateId]);
    return rows;
  }

  async clearTemplateExercises(templateId, connection = null) {
    const executor = connection || pool;
    const query = `DELETE FROM template_exercises WHERE template_id = ?;`;
    await executor.query(query, [templateId]);
  }

  // ============================================================
  // PROGRESSIVE OVERLOAD EXTRAS
  // ============================================================

  async getRecentExerciseHistory(userId, exerciseId, limit = 5) {
    // Get the most recent workouts where this user performed this exercise
    const query = `
      SELECT w.id as workout_id, w.performed_at, we.set_number, we.reps, we.weight_kg, we.rpe
      FROM workout_exercises we
      JOIN workouts w ON we.workout_id = w.id
      WHERE w.user_id = ? AND we.exercise_id = ?
      ORDER BY w.performed_at DESC, we.set_number ASC
      LIMIT 100
    `;
    const [rows] = await pool.query(query, [userId, exerciseId]);

    // Group by workout
    const workouts = [];
    let currentWorkout = null;

    for (const row of rows) {
      if (!currentWorkout || currentWorkout.workout_id !== row.workout_id) {
        if (workouts.length >= limit) break; // We only need the top `limit` workouts
        currentWorkout = {
          workout_id: row.workout_id,
          performed_at: row.performed_at,
          sets: []
        };
        workouts.push(currentWorkout);
      }
      currentWorkout.sets.push({
        set_number: row.set_number,
        reps: row.reps,
        weight_kg: Number(row.weight_kg),
        rpe: row.rpe
      });
    }
    return workouts;
  }

}
module.exports = new FitnessRepository();
