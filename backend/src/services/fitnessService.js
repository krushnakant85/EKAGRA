const fitnessRepository = require('../repositories/fitnessRepository');
const timelineService = require('./timelineService');
const { HTTP_STATUS } = require('../config/constants');
const { validateId } = require('../utils/validation.util');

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
    const performedAtDate = new Date(performed_at);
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
      const d = new Date(updates.performed_at);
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

    const history = await fitnessRepository.getExerciseProgression(userId, exerciseId, startDate, endDate);

    // Calculate progression stats
    let maxWeightEver = 0;
    let maxEstimated1RMEver = 0;
    let totalLifetimeVolume = 0;

    for (const h of history) {
      if (h.max_weight > maxWeightEver) maxWeightEver = h.max_weight;
      if (h.estimated_1rm > maxEstimated1RMEver) maxEstimated1RMEver = h.estimated_1rm;
      totalLifetimeVolume += h.total_volume;
    }

    return {
      exercise,
      stats: {
        total_sessions: history.length,
        max_weight: maxWeightEver,
        best_estimated_1RM: maxEstimated1RMEver,
        total_volume: Math.round(totalLifetimeVolume * 100) / 100
      },
      history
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
}

module.exports = new FitnessService();
