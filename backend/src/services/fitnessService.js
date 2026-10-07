const fitnessRepository = require('../repositories/fitnessRepository');
const timelineService = require('./timelineService');
const { HTTP_STATUS } = require('../config/constants');
const { validateId } = require('../utils/validation.util');

const { istToUtc, APP_TIMEZONE, DB_TIMEZONE } = require('../utils/date.util');

const VALID_WORKOUT_TYPES = ['strength', 'cardio', 'calisthenics', 'sports'];

const formatDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

class FitnessService {
  /**
   * Create a workout with optional sets in a transaction
   */
  async createWorkout(userId, data) {
    const {
      title,
      workout_type,
      duration_minutes,
      calories_burned,
      distance_km,
      performed_at,
      notes,
      exercises
    } = data;

    // 1. Title validation
    if (!title || typeof title !== 'string' || !title.trim()) {
      const error = new Error('Workout title is required and cannot be empty');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const trimmedTitle = title.trim();
    if (trimmedTitle.length > 100) {
      const error = new Error('Workout title exceeds maximum length of 100 characters');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 2. Workout type validation
    const type = workout_type ? String(workout_type).toLowerCase().trim() : 'strength';
    if (!VALID_WORKOUT_TYPES.includes(type)) {
      const error = new Error(`Invalid workout_type. Allowed: ${VALID_WORKOUT_TYPES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 3. Duration validation
    if (duration_minutes === undefined || duration_minutes === null || isNaN(Number(duration_minutes))) {
      const error = new Error('duration_minutes is required and must be a valid number');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const duration = Number(duration_minutes);
    if (duration < 0) {
      const error = new Error('duration_minutes cannot be negative');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 4. Calories burned validation
    let calories = 0;
    if (calories_burned !== undefined && calories_burned !== null && calories_burned !== '') {
      calories = Number(calories_burned);
      if (isNaN(calories) || calories < 0) {
        const error = new Error('calories_burned must be a non-negative number');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
    }

    // 5. Distance validation (cardio/sports)
    let distance = null;
    if (distance_km !== undefined && distance_km !== null && distance_km !== '') {
      distance = Number(distance_km);
      if (isNaN(distance) || distance < 0) {
        const error = new Error('distance_km must be a non-negative number');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
    }

    // 6. Performed at date validation
    if (!performed_at) {
      const error = new Error('performed_at timestamp is required');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    let performedAtDate;
    try {
      if (typeof performed_at === 'string' && performed_at.includes('T') && !performed_at.endsWith('Z')) {
        const [dateStr, timeStr] = performed_at.split('T');
        performedAtDate = istToUtc(dateStr, timeStr);
      } else {
        performedAtDate = new Date(performed_at);
      }
    } catch (e) {
      const error = new Error('Invalid date/time format for performed_at');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (isNaN(performedAtDate.getTime())) {
      const error = new Error('Invalid date/time format for performed_at');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Reject future workout dates (allow 5-minute buffer for client-server clock drift)
    const maxAllowedTime = Date.now() + 5 * 60 * 1000;
    if (performedAtDate.getTime() > maxAllowedTime) {
      const error = new Error('Workout cannot be logged with a future date or time');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 7. Validate nested exercises and sets if provided
    const validatedExercises = [];
    if (Array.isArray(exercises) && exercises.length > 0) {
      for (let i = 0; i < exercises.length; i++) {
        const item = exercises[i];
        if (!item.exercise_id || isNaN(Number(item.exercise_id))) {
          const error = new Error(`Exercise item at index ${i} is missing a valid exercise_id`);
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }

        const exerciseId = Number(item.exercise_id);
        const exists = await fitnessRepository.validateExerciseExists(exerciseId, userId);
        if (!exists) {
          const error = new Error(`Exercise with ID ${exerciseId} does not exist or is not accessible`);
          error.statusCode = HTTP_STATUS.NOT_FOUND;
          throw error;
        }

        const sets = Array.isArray(item.sets) ? item.sets : [];
        const validatedSets = [];
        for (let j = 0; j < sets.length; j++) {
          const s = sets[j];
          const setNumber = s.set_number !== undefined ? Number(s.set_number) : j + 1;
          if (isNaN(setNumber) || setNumber <= 0) {
            const error = new Error(`Invalid set_number in exercise ${exerciseId} at set ${j + 1}`);
            error.statusCode = HTTP_STATUS.BAD_REQUEST;
            throw error;
          }

          if (s.reps === undefined || s.reps === null || isNaN(Number(s.reps))) {
            const error = new Error(`reps is required in exercise ${exerciseId} at set ${j + 1}`);
            error.statusCode = HTTP_STATUS.BAD_REQUEST;
            throw error;
          }
          const reps = Number(s.reps);
          if (reps < 0) {
            const error = new Error(`reps cannot be negative in exercise ${exerciseId} at set ${j + 1}`);
            error.statusCode = HTTP_STATUS.BAD_REQUEST;
            throw error;
          }

          let weight = 0.00;
          if (s.weight_kg !== undefined && s.weight_kg !== null && s.weight_kg !== '') {
            weight = Number(s.weight_kg);
            if (isNaN(weight) || weight < 0) {
              const error = new Error(`weight_kg cannot be negative in exercise ${exerciseId} at set ${j + 1}`);
              error.statusCode = HTTP_STATUS.BAD_REQUEST;
              throw error;
            }
          }

          let rpe = null;
          if (s.rpe !== undefined && s.rpe !== null && s.rpe !== '') {
            rpe = Number(s.rpe);
            if (isNaN(rpe) || rpe < 1 || rpe > 10) {
              const error = new Error(`RPE must be an integer between 1 and 10 in exercise ${exerciseId} at set ${j + 1}`);
              error.statusCode = HTTP_STATUS.BAD_REQUEST;
              throw error;
            }
          }

          validatedSets.push({
            set_number: setNumber,
            reps,
            weight_kg: weight,
            rpe
          });
        }

        validatedExercises.push({
          exercise_id: exerciseId,
          sets: validatedSets
        });
      }
    }

    // Execute insertion in transaction
    const connection = await fitnessRepository.getConnection();
    try {
      await connection.beginTransaction();

      const created = await fitnessRepository.createWorkout(
        userId,
        {
          title: trimmedTitle,
          workout_type: type,
          duration_minutes: duration,
          calories_burned: calories,
          distance_km: distance,
          performed_at: performedAtDate,
          notes: notes ? String(notes).trim() : null
        },
        connection
      );

      if (validatedExercises.length > 0) {
        await fitnessRepository.insertWorkoutExercises(created.id, validatedExercises, connection);
      }

      await connection.commit();
      const workoutDetail = await this.getWorkoutById(created.id, userId);
      const workout = workoutDetail?.workout || workoutDetail;

      if (workout && workout.id) {
        const wType = workout.workout_type ? workout.workout_type.charAt(0).toUpperCase() + workout.workout_type.slice(1) : 'Workout';
        const calStr = workout.calories_burned ? ` • ${workout.calories_burned} kcal` : '';
        await timelineService.logActivityEvent({
          userId,
          activityType: 'workout',
          referenceId: workout.id,
          eventAction: 'completed',
          title: `Workout — ${workout.title}`,
          summary: `${wType} • ${workout.duration_minutes} min${calStr}`,
          timestamp: workout.performed_at || new Date()
        });
      }

      return workoutDetail;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  /**
   * List workouts with filters
   */
  async getWorkouts(userId, query = {}) {
    const filters = {
      workout_type: query.workout_type ? String(query.workout_type).toLowerCase().trim() : undefined,
      start_date: query.start_date ? String(query.start_date).trim() : undefined,
      end_date: query.end_date ? String(query.end_date).trim() : undefined,
      exercise_id: query.exercise_id ? Number(query.exercise_id) : undefined,
      muscle_group_id: query.muscle_group_id ? Number(query.muscle_group_id) : undefined,
      page: query.page,
      limit: query.limit
    };

    if (filters.workout_type && !VALID_WORKOUT_TYPES.includes(filters.workout_type)) {
      const error = new Error(`Invalid workout_type filter. Allowed: ${VALID_WORKOUT_TYPES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    return fitnessRepository.findWorkouts(userId, filters);
  }

  /**
   * Get single workout details by ID with strict ownership check
   */
  async getWorkoutById(id, userId) {
    const workoutId = validateId(id, 'workout ID');
    const raw = await fitnessRepository.findRawWorkoutById(workoutId);
    if (!raw) {
      const error = new Error('Workout not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    if (Number(raw.user_id) !== Number(userId)) {
      const error = new Error('Access denied: You do not own this workout');
      error.statusCode = HTTP_STATUS.FORBIDDEN;
      throw error;
    }

    return fitnessRepository.getWorkoutDetail(workoutId, userId);
  }

  /**
   * Update workout details and sets
   */
  async updateWorkout(id, userId, updates) {
    const workoutId = validateId(id, 'workout ID');
    const raw = await fitnessRepository.findRawWorkoutById(workoutId);
    if (!raw) {
      const error = new Error('Workout not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    if (Number(raw.user_id) !== Number(userId)) {
      const error = new Error('Access denied: You do not own this workout');
      error.statusCode = HTTP_STATUS.FORBIDDEN;
      throw error;
    }

    const dataToUpdate = {};

    if (updates.title !== undefined) {
      if (!updates.title || typeof updates.title !== 'string' || !updates.title.trim()) {
        const error = new Error('Workout title cannot be empty');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.title = updates.title.trim();
    }

    if (updates.workout_type !== undefined) {
      const type = String(updates.workout_type).toLowerCase().trim();
      if (!VALID_WORKOUT_TYPES.includes(type)) {
        const error = new Error(`Invalid workout_type. Allowed: ${VALID_WORKOUT_TYPES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.workout_type = type;
    }

    if (updates.duration_minutes !== undefined) {
      const dur = Number(updates.duration_minutes);
      if (isNaN(dur) || dur < 0) {
        const error = new Error('duration_minutes must be a non-negative number');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.duration_minutes = dur;
    }

    if (updates.calories_burned !== undefined) {
      const cal = Number(updates.calories_burned);
      if (isNaN(cal) || cal < 0) {
        const error = new Error('calories_burned must be a non-negative number');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.calories_burned = cal;
    }

    if (updates.distance_km !== undefined) {
      const dist = updates.distance_km === null || updates.distance_km === '' ? null : Number(updates.distance_km);
      if (dist !== null && (isNaN(dist) || dist < 0)) {
        const error = new Error('distance_km must be a non-negative number');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.distance_km = dist;
    }

    if (updates.performed_at !== undefined) {
      let d;
      try {
        if (typeof updates.performed_at === 'string' && updates.performed_at.includes('T') && !updates.performed_at.endsWith('Z')) {
          const [dateStr, timeStr] = updates.performed_at.split('T');
          d = istToUtc(dateStr, timeStr);
        } else {
          d = new Date(updates.performed_at);
        }
      } catch (e) {
        const error = new Error('Invalid date/time format for performed_at');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      if (isNaN(d.getTime())) {
        const error = new Error('Invalid date/time format for performed_at');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      const maxAllowedTime = Date.now() + 5 * 60 * 1000;
      if (d.getTime() > maxAllowedTime) {
        const error = new Error('Workout cannot be logged with a future date or time');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.performed_at = d;
    }

    if (updates.notes !== undefined) {
      dataToUpdate.notes = updates.notes ? String(updates.notes).trim() : null;
    }

    // Validate exercises if provided
    let validatedExercises = null;
    if (updates.exercises !== undefined) {
      validatedExercises = [];
      if (Array.isArray(updates.exercises)) {
        for (let i = 0; i < updates.exercises.length; i++) {
          const item = updates.exercises[i];
          if (!item.exercise_id || isNaN(Number(item.exercise_id))) {
            const error = new Error(`Exercise item at index ${i} is missing a valid exercise_id`);
            error.statusCode = HTTP_STATUS.BAD_REQUEST;
            throw error;
          }

          const exerciseId = Number(item.exercise_id);
          const exists = await fitnessRepository.validateExerciseExists(exerciseId, userId);
          if (!exists) {
            const error = new Error(`Exercise with ID ${exerciseId} does not exist or is not accessible`);
            error.statusCode = HTTP_STATUS.NOT_FOUND;
            throw error;
          }

          const sets = Array.isArray(item.sets) ? item.sets : [];
          const validatedSets = [];
          for (let j = 0; j < sets.length; j++) {
            const s = sets[j];
            const setNumber = s.set_number !== undefined ? Number(s.set_number) : j + 1;
            if (isNaN(setNumber) || setNumber <= 0) {
              const error = new Error(`Invalid set_number in exercise ${exerciseId} at set ${j + 1}`);
              error.statusCode = HTTP_STATUS.BAD_REQUEST;
              throw error;
            }

            if (s.reps === undefined || s.reps === null || isNaN(Number(s.reps))) {
              const error = new Error(`reps is required in exercise ${exerciseId} at set ${j + 1}`);
              error.statusCode = HTTP_STATUS.BAD_REQUEST;
              throw error;
            }
            const reps = Number(s.reps);
            if (reps < 0) {
              const error = new Error(`reps cannot be negative in exercise ${exerciseId} at set ${j + 1}`);
              error.statusCode = HTTP_STATUS.BAD_REQUEST;
              throw error;
            }

            let weight = 0.00;
            if (s.weight_kg !== undefined && s.weight_kg !== null && s.weight_kg !== '') {
              weight = Number(s.weight_kg);
              if (isNaN(weight) || weight < 0) {
                const error = new Error(`weight_kg cannot be negative in exercise ${exerciseId} at set ${j + 1}`);
                error.statusCode = HTTP_STATUS.BAD_REQUEST;
                throw error;
              }
            }

            let rpe = null;
            if (s.rpe !== undefined && s.rpe !== null && s.rpe !== '') {
              rpe = Number(s.rpe);
              if (isNaN(rpe) || rpe < 1 || rpe > 10) {
                const error = new Error(`RPE must be an integer between 1 and 10 in exercise ${exerciseId} at set ${j + 1}`);
                error.statusCode = HTTP_STATUS.BAD_REQUEST;
                throw error;
              }
            }

            validatedSets.push({
              set_number: setNumber,
              reps,
              weight_kg: weight,
              rpe
            });
          }

          validatedExercises.push({
            exercise_id: exerciseId,
            sets: validatedSets
          });
        }
      }
    }

    const connection = await fitnessRepository.getConnection();
    try {
      await connection.beginTransaction();

      await fitnessRepository.updateWorkout(id, userId, dataToUpdate, connection);

      if (validatedExercises !== null) {
        await fitnessRepository.deleteWorkoutExercises(id, connection);
        if (validatedExercises.length > 0) {
          await fitnessRepository.insertWorkoutExercises(id, validatedExercises, connection);
        }
      }

      await connection.commit();
      return this.getWorkoutById(id, userId);
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  /**
   * Delete workout with strict ownership verification
   */
  async deleteWorkout(id, userId) {
    const workoutId = validateId(id, 'workout ID');
    const raw = await fitnessRepository.findRawWorkoutById(workoutId);
    if (!raw) {
      const error = new Error('Workout not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    if (Number(raw.user_id) !== Number(userId)) {
      const error = new Error('Access denied: You do not own this workout');
      error.statusCode = HTTP_STATUS.FORBIDDEN;
      throw error;
    }

    const deleted = await fitnessRepository.deleteWorkout(workoutId, userId);
    if (deleted) {
      await timelineService.deleteTimelineByReference(userId, 'workout', workoutId);
    }
    return deleted;
  }

  /**
   * Finish workout endpoint
   */
  async finishWorkout(id, userId) {
    return this.getWorkoutById(id, userId);
  }

  // ============================================================
  // EXERCISES & MUSCLE GROUPS
  // ============================================================

  async getExercises(filters = {}) {
    return fitnessRepository.findExercises(filters);
  }

  async getExerciseById(id, userId = null) {
    const exerciseId = validateId(id, 'exercise ID');
    const exercise = await fitnessRepository.findExerciseById(exerciseId, userId);
    if (!exercise) {
      const error = new Error('Exercise not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }
    return exercise;
  }

  async getMuscleGroups(filters = {}) {
    return fitnessRepository.findAllMuscleGroups(filters);
  }

  // ============================================================
  // ANALYTICS & PROGRESSION
  // ============================================================


  async getFullAnalytics(userId, query = {}) {
    let period = query.period || '30d';
    let days = period === '7d' ? 7 : (period === '90d' ? 90 : (period === 'all' ? 3650 : (period === '1y' ? 365 : 30)));
    let endDate = query.end_date || formatDate(new Date());

    let startDate = query.start_date;
    if (!startDate) {
      const d = new Date(endDate);
      d.setDate(d.getDate() - days);
      startDate = formatDate(d);
    }

    // For weekly comparison, calculate previous period
    const dPrevEnd = new Date(startDate);
    dPrevEnd.setDate(dPrevEnd.getDate() - 1);
    const prevEndDate = formatDate(dPrevEnd);

    const dPrevStart = new Date(dPrevEnd);
    dPrevStart.setDate(dPrevStart.getDate() - days);
    const prevStartDate = formatDate(dPrevStart);

    // Parallel calls
    const [
      summary,
      prevSummary,
      volumeTrend,
      muscleAnalytics,
      topExercises,
      trainingTypes,
      consistencyDates,
      prs
    ] = await Promise.all([
      fitnessRepository.getAnalyticsSummary(userId, startDate, endDate),
      fitnessRepository.getAnalyticsSummary(userId, prevStartDate, prevEndDate),
      fitnessRepository.getVolumeTrend(userId, startDate, endDate),
      fitnessRepository.getAdvancedMuscleAnalytics(userId, startDate, endDate),
      fitnessRepository.getTopExercisesAnalytics(userId, startDate, endDate),
      fitnessRepository.getTrainingTypeAnalytics(userId, startDate, endDate),
      fitnessRepository.getConsistencyAnalytics(userId, startDate, endDate),
      fitnessRepository.getPersonalRecords(userId)
    ]);

    // Format weekly comparison
    let comparison = null;
    if (prevSummary.total_workouts > 0 || summary.total_workouts > 0) {
      comparison = {
        workouts: {
          current: summary.total_workouts,
          previous: prevSummary.total_workouts,
          percent_change: prevSummary.total_workouts > 0
            ? Math.round(((summary.total_workouts - prevSummary.total_workouts) / prevSummary.total_workouts) * 100)
            : (summary.total_workouts > 0 ? 100 : 0)
        },
        sets: {
          current: summary.total_sets,
          previous: prevSummary.total_sets,
          percent_change: prevSummary.total_sets > 0
            ? Math.round(((summary.total_sets - prevSummary.total_sets) / prevSummary.total_sets) * 100)
            : (summary.total_sets > 0 ? 100 : 0)
        },
        volume: {
          current: summary.total_volume,
          previous: prevSummary.total_volume,
          percent_change: prevSummary.total_volume > 0
            ? Math.round(((summary.total_volume - prevSummary.total_volume) / prevSummary.total_volume) * 100)
            : (summary.total_volume > 0 ? 100 : 0)
        },
        duration: {
          current: summary.total_duration_minutes,
          previous: prevSummary.total_duration_minutes,
          percent_change: prevSummary.total_duration_minutes > 0
            ? Math.round(((summary.total_duration_minutes - prevSummary.total_duration_minutes) / prevSummary.total_duration_minutes) * 100)
            : (summary.total_duration_minutes > 0 ? 100 : 0)
        }
      };
    }

    // Process Muscle Distribution
    const totalPrimarySets = muscleAnalytics.reduce((sum, item) => sum + item.sets, 0);
    const muscleDistribution = muscleAnalytics.map(d => ({
      ...d,
      percentage: totalPrimarySets > 0 ? Math.round((d.sets / totalPrimarySets) * 100) : 0
    }));

    // Process Streaks (Consistency)
    let longestStreak = 0;
    let currentStreak = 0;
    let longestWeeklyStreak = 0;
    let currentWeeklyStreak = 0;

    // Streaks logic: simple daily streak calculation
    if (consistencyDates.length > 0) {
      let tempStreak = 1;
      for (let i = 1; i < consistencyDates.length; i++) {
        const d1 = new Date(consistencyDates[i-1]);
        const d2 = new Date(consistencyDates[i]);
        const diffTime = Math.abs(d2 - d1);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays === 1) {
          tempStreak++;
        } else {
          longestStreak = Math.max(longestStreak, tempStreak);
          tempStreak = 1;
        }
      }
      longestStreak = Math.max(longestStreak, tempStreak);
    }

    return {
      period: { start_date: startDate, end_date: endDate, label: period },
      summary,
      comparison,
      volume_trend: volumeTrend,
      muscle_distribution: muscleDistribution,
      top_exercises: topExercises,
      training_types: trainingTypes,
      consistency: {
        workouts_this_week: summary.total_workouts, // Simplified
        workouts_this_month: summary.total_workouts, // Depends on period
        longest_daily_streak: longestStreak,
        longest_weekly_streak: longestWeeklyStreak
      },
      recent_prs: prs.slice(0, 5) // Send top 5 recent PRs
    };
  }

  async getSummary(userId) {
    return fitnessRepository.getSummary(userId);
  }

  async getMuscleGroupAnalytics(userId, query = {}) {
    let startDate = query.start_date;
    let endDate = query.end_date || formatDate(new Date());

    if (!startDate) {
      const period = query.period || '30d';
      const days = period === '7d' ? 7 : (period === '90d' ? 90 : (period === 'all' ? 3650 : 30));
      const d = new Date();
      d.setDate(d.getDate() - days);
      startDate = formatDate(d);
    }

    const distribution = await fitnessRepository.getMuscleGroupAnalytics(userId, startDate, endDate);
    const totalSetsAcrossAll = distribution.reduce((sum, item) => sum + item.primary_sets, 0);

    return {
      period: query.period || 'custom',
      start_date: startDate,
      end_date: endDate,
      total_primary_sets: totalSetsAcrossAll,
      distribution: distribution.map((d) => ({
        ...d,
        percentage: totalSetsAcrossAll > 0 ? Math.round((d.primary_sets / totalSetsAcrossAll) * 100) : 0
      }))
    };
  }

  async getExerciseProgression(userId, exerciseId, query = {}) {
    const validExerciseId = validateId(exerciseId, 'exercise ID');
    const exercise = await fitnessRepository.findExerciseById(validExerciseId, userId);
    if (!exercise) {
      const error = new Error('Exercise not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    let startDate = query.start_date;
    let endDate = query.end_date;

    if (!startDate && query.period && query.period !== 'all') {
      const days = query.period === '7d' ? 7 : (query.period === '30d' ? 30 : 90);
      const d = new Date();
      d.setDate(d.getDate() - days);
      startDate = formatDate(d);
    }

    const rawSets = await fitnessRepository.getExerciseHistoryDetailed(userId, exerciseId);

    // Filter sets based on startDate and endDate if provided
    let filteredSets = rawSets;
    if (startDate || endDate) {
      filteredSets = rawSets.filter(s => {
        const d = s.performed_at.toISOString().split('T')[0];
        if (startDate && d < startDate) return false;
        if (endDate && d > endDate) return false;
        return true;
      });
    }

    // Group sets by workout (session)
    const workoutsMap = new Map();
    for (const s of filteredSets) {
      if (!workoutsMap.has(s.workout_id)) {
        workoutsMap.set(s.workout_id, {
          workout_id: s.workout_id,
          date: formatDate(s.performed_at),
          performed_at: s.performed_at,
          sets: [],
          total_volume: 0,
          max_weight: 0,
          total_reps: 0,
          estimated_1rm: 0,
          best_reps: 0,
          best_rpe: null
        });
      }
      const w = workoutsMap.get(s.workout_id);

      const weight = Number(s.weight_kg) || 0;
      const reps = Number(s.reps) || 0;
      const rpe = s.rpe ? Number(s.rpe) : null;
      const volume = weight * reps;

      let setE1RM = 0;
      if (weight > 0 && reps > 0) {
        setE1RM = reps === 1 ? weight : weight * (1 + reps / 30);
      }

      w.sets.push({
        set_id: s.set_id,
        weight: weight,
        reps: reps,
        rpe: rpe,
        volume: volume,
        estimated_1rm: Math.round(setE1RM * 10) / 10
      });

      w.total_volume += volume;
      w.total_reps += reps;
      if (weight > w.max_weight) {
        w.max_weight = weight;
        w.best_reps = reps;
        w.best_rpe = rpe;
      } else if (weight === w.max_weight && reps > w.best_reps) {
        w.best_reps = reps;
        w.best_rpe = rpe;
      }

      if (setE1RM > w.estimated_1rm) {
        w.estimated_1rm = setE1RM;
      }
    }

    const historyArray = Array.from(workoutsMap.values());
    historyArray.sort((a, b) => b.performed_at - a.performed_at);

    // Compute PRs (all time, ignoring start/end date filter for true PRs? We'll just use the filtered ones for simplicity, or we should use all rawSets. Let's use all rawSets to find true PRs.)
    let maxWeight = 0;
    let maxReps = 0;
    let maxSetVolume = 0;
    let maxWorkoutVolume = 0;
    let maxE1RM = 0;

    const allWorkoutsMap = new Map();
    for (const s of rawSets) {
      const weight = Number(s.weight_kg) || 0;
      const reps = Number(s.reps) || 0;
      const volume = weight * reps;

      let setE1RM = 0;
      if (weight > 0 && reps > 0) {
        setE1RM = reps === 1 ? weight : weight * (1 + reps / 30);
      }

      if (weight > maxWeight) maxWeight = weight;
      if (reps > maxReps) maxReps = reps;
      if (volume > maxSetVolume) maxSetVolume = volume;
      if (setE1RM > maxE1RM) maxE1RM = setE1RM;

      const wId = s.workout_id;
      allWorkoutsMap.set(wId, (allWorkoutsMap.get(wId) || 0) + volume);
    }

    for (const vol of allWorkoutsMap.values()) {
      if (vol > maxWorkoutVolume) maxWorkoutVolume = vol;
    }

    // Format history for response and compatibility
    const formattedHistory = historyArray.map(w => ({
      date: w.date,
      workout_id: w.workout_id,
      weight: w.max_weight, // to match "best" set weight
      reps: w.best_reps,
      rpe: w.best_rpe,
      volume: Math.round(w.total_volume * 100) / 100,
      max_weight: w.max_weight, // for compatibility
      total_volume: Math.round(w.total_volume * 100) / 100, // for compatibility
      estimated_1rm: Math.round(w.estimated_1rm * 10) / 10,
      set_count: w.sets.length,
      total_reps: w.total_reps,
      sets: w.sets
    }));

    const current = formattedHistory.length > 0 ? formattedHistory[0] : null;
    const previous = formattedHistory.length > 1 ? formattedHistory[1] : null;

    let maxWeightEver = 0;
    let maxEstimated1RMEver = 0;
    let totalLifetimeVolume = 0;
    for (const h of formattedHistory) {
      if (h.max_weight > maxWeightEver) maxWeightEver = h.max_weight;
      if (h.estimated_1rm > maxEstimated1RMEver) maxEstimated1RMEver = h.estimated_1rm;
      totalLifetimeVolume += h.total_volume;
    }

    return {
      exercise,
      current,
      previous,
      records: {
        max_weight: maxWeight,
        max_reps: maxReps,
        max_set_volume: Math.round(maxSetVolume * 100) / 100,
        max_workout_volume: Math.round(maxWorkoutVolume * 100) / 100,
        max_estimated_1rm: Math.round(maxE1RM * 10) / 10
      },
      stats: {
        total_sessions: formattedHistory.length,
        max_weight: maxWeightEver,
        best_estimated_1RM: maxEstimated1RMEver,
        total_volume: Math.round(totalLifetimeVolume * 100) / 100
      },
      history: formattedHistory
    };
  }

  async getPersonalRecords(userId) {
    const records = await fitnessRepository.getPersonalRecords(userId);
    return {
      total_exercises_with_records: records.length,
      records
    };
  }

  async getTrends(userId, query = {}) {
    const period = query.period || '30d';
    const days = period === '7d' ? 7 : (period === '90d' ? 90 : 30);

    const endDateObj = new Date();
    const startDateObj = new Date();
    startDateObj.setDate(endDateObj.getDate() - (days - 1));

    const startDate = formatDate(startDateObj);
    const endDate = formatDate(endDateObj);

    const dataMap = await fitnessRepository.getTrendsData(userId, startDate, endDate);

    // Continuous date generation with zero-fill
    const timeline = [];
    const cur = new Date(startDateObj);

    while (cur <= endDateObj) {
      const key = formatDate(cur);
      const found = dataMap.get(key);
      timeline.push(
        found || {
          date: key,
          workouts: 0,
          duration_minutes: 0,
          sets: 0,
          volume: 0
        }
      );
      cur.setDate(cur.getDate() + 1);
    }

    return {
      period,
      start_date: startDate,
      end_date: endDate,
      trends: timeline
    };
  }
  // ============================================================
  // WORKOUT TEMPLATES
  // ============================================================

  async getTemplates(userId) {
    return fitnessRepository.getTemplates(userId);
  }

  async getTemplateById(id, userId) {
    const template = await fitnessRepository.getTemplateById(id, userId);
    if (!template) {
      const error = new Error('Template not found');
      error.statusCode = 404;
      throw error;
    }
    const exercises = await fitnessRepository.getTemplateExercises(id);
    template.exercises = exercises;
    return template;
  }

  async createTemplate(userId, data) {
    if (!data.title) {
      const error = new Error('Title is required');
      error.statusCode = 400;
      throw error;
    }

    const connection = await fitnessRepository.getConnection();
    await connection.beginTransaction();
    try {
      const templateId = await fitnessRepository.createTemplate(userId, data, connection);

      if (data.exercises && Array.isArray(data.exercises)) {
        for (let i = 0; i < data.exercises.length; i++) {
          const ex = data.exercises[i];
          if (!ex.exercise_id) continue;
          await fitnessRepository.addTemplateExercise(templateId, {
            ...ex,
            order_index: i
          }, connection);
        }
      }

      await connection.commit();
      return this.getTemplateById(templateId, userId);
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  async updateTemplate(id, userId, data) {
    await this.getTemplateById(id, userId); // verify ownership

    const connection = await fitnessRepository.getConnection();
    await connection.beginTransaction();
    try {
      await fitnessRepository.updateTemplate(id, userId, data, connection);

      if (data.exercises && Array.isArray(data.exercises)) {
        await fitnessRepository.clearTemplateExercises(id, connection);
        for (let i = 0; i < data.exercises.length; i++) {
          const ex = data.exercises[i];
          if (!ex.exercise_id) continue;
          await fitnessRepository.addTemplateExercise(id, {
            ...ex,
            order_index: i
          }, connection);
        }
      }

      await connection.commit();
      return this.getTemplateById(id, userId);
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  async deleteTemplate(id, userId) {
    await this.getTemplateById(id, userId);
    return fitnessRepository.deleteTemplate(id, userId);
  }

  async startWorkoutFromTemplate(id, userId) {
    const template = await this.getTemplateById(id, userId);
    // Returns a "draft" workout object that the frontend can use to populate the UI.
    // We don't save it to the DB yet, because the user hasn't clicked Save.
    return {
      title: template.title,
      workout_type: template.workout_type,
      exercises: template.exercises.map(ex => ({
        exercise_id: ex.exercise_id,
        name: ex.name,
        target_sets: ex.target_sets,
        target_reps_min: ex.target_reps_min,
        target_reps_max: ex.target_reps_max,
        target_weight_kg: ex.target_weight_kg,
        target_rpe: ex.target_rpe,
        sets: Array.from({ length: ex.target_sets }).map((_, idx) => ({
          set_number: idx + 1,
          reps: ex.target_reps_min || 10,
          weight_kg: ex.target_weight_kg || 0,
          rpe: ex.target_rpe || null
        }))
      }))
    };
  }

  // ============================================================
  // PROGRESSIVE OVERLOAD
  // ============================================================

  async getExerciseNextTarget(userId, exerciseId, query = {}) {
    const exercise = await fitnessRepository.findExerciseById(exerciseId);
    if (!exercise) {
      const error = new Error('Exercise not found');
      error.statusCode = 404;
      throw error;
    }

    const history = await fitnessRepository.getRecentExerciseHistory(userId, exerciseId, 1);

    let target_sets = query.target_sets ? parseInt(query.target_sets) : null;
    let target_reps_min = query.target_reps_min ? parseInt(query.target_reps_min) : null;
    let target_reps_max = query.target_reps_max ? parseInt(query.target_reps_max) : null;

    if (history.length === 0) {
      return {
        exercise_id: exerciseId,
        exercise_name: exercise.name,
        has_history: false,
        message: 'No previous history to base progression on.'
      };
    }

    const lastWorkout = history[0];
    const lastSets = lastWorkout.sets;

    if (!target_sets) target_sets = lastSets.length;
    if (!target_reps_max && lastSets.length > 0) {
        target_reps_max = Math.max(...lastSets.map(s => s.reps));
        target_reps_min = Math.max(1, target_reps_max - 2);
    }

    let allReachedMaxReps = true;
    let allReachedMinReps = true;
    let highRpeCount = 0;
    let maxWeight = 0;

    for (const set of lastSets) {
      if (set.reps < target_reps_max) allReachedMaxReps = false;
      if (set.reps < target_reps_min) allReachedMinReps = false;
      if (set.rpe && set.rpe >= 9) highRpeCount++;
      if (set.weight_kg > maxWeight) maxWeight = set.weight_kg;
    }

    const isBodyweight = (exercise.equipment_type === 'bodyweight');

    let suggestedAction = 'Maintain current load';
    let suggestedWeight = maxWeight;
    let suggestedRepsMin = target_reps_min;
    let suggestedRepsMax = target_reps_max;
    let reason = 'Previous performance requires further consolidation before progressing.';
    let readyToProgress = false;
    let statusFlag = 'maintain'; // maintain, progress, review

    if (!allReachedMinReps) {
      suggestedAction = 'Review recent performance';
      reason = 'Previous session did not reach the minimum target reps across sets.';
      statusFlag = 'review';
    } else if (allReachedMaxReps) {
      if (highRpeCount >= lastSets.length && !isBodyweight) {
         reason = 'Reached top of rep range, but effort (RPE) was very high. Consider maintaining weight and improving bar speed/form first.';
         statusFlag = 'maintain';
      } else {
         readyToProgress = true;
         statusFlag = 'progress';
         reason = 'Previous session reached the top of the target rep range.';

         if (isBodyweight) {
             suggestedAction = 'Increase rep target';
             suggestedRepsMin += 1;
             suggestedRepsMax += 1;
         } else {
             suggestedAction = 'Increase weight';
             let increment = 2.5;
             if (exercise.equipment_type === 'dumbbell') increment = 2; // typical per-hand increment can be complex, but we add 2 or 2.5 to total
             suggestedWeight += increment;
         }
      }
    } else {
      // Reached min reps but not max reps -> double progression (reps first)
      statusFlag = 'maintain';
      suggestedAction = 'Increase reps';
      reason = 'Working within target rep range. Try to add reps before increasing weight.';
    }

    return {
      exercise_id: exerciseId,
      exercise_name: exercise.name,
      has_history: true,
      last_workout: lastWorkout,
      target: {
        sets: target_sets,
        reps_min: suggestedRepsMin,
        reps_max: suggestedRepsMax,
        weight_kg: isBodyweight && maxWeight === 0 ? null : suggestedWeight
      },
      progression: {
        status: statusFlag,
        ready_to_progress: readyToProgress,
        action: suggestedAction,
        reason: reason
      }
    };
  }

}

module.exports = new FitnessService();
