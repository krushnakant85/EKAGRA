const fitnessService = require('../services/fitnessService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class FitnessController {
  // ============================================================
  // WORKOUTS
  // ============================================================

  async createWorkout(req, res, next) {
    try {
      const workout = await fitnessService.createWorkout(req.user.id, req.body);
      return sendSuccess(res, workout, 'Workout logged successfully', HTTP_STATUS.CREATED);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getWorkouts(req, res, next) {
    try {
      const result = await fitnessService.getWorkouts(req.user.id, req.query);
      return sendSuccess(res, result.workouts, 'Workouts retrieved successfully', HTTP_STATUS.OK, {
        pagination: result.pagination
      });
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getWorkoutById(req, res, next) {
    try {
      const workout = await fitnessService.getWorkoutById(req.params.id, req.user.id);
      return sendSuccess(res, workout, 'Workout retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async updateWorkout(req, res, next) {
    try {
      const workout = await fitnessService.updateWorkout(req.params.id, req.user.id, req.body);
      return sendSuccess(res, workout, 'Workout updated successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async deleteWorkout(req, res, next) {
    try {
      await fitnessService.deleteWorkout(req.params.id, req.user.id);
      return sendSuccess(res, null, 'Workout deleted successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async finishWorkout(req, res, next) {
    try {
      const workout = await fitnessService.finishWorkout(req.params.id, req.user.id);
      return sendSuccess(res, workout, 'Workout marked as finished', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  // ============================================================
  // EXERCISES & MUSCLE GROUPS
  // ============================================================

  async getExercises(req, res, next) {
    try {
      const filters = {
        search: req.query.search,
        muscle_group_id: req.query.muscle_group_id ? Number(req.query.muscle_group_id) : undefined,
        equipment_type: req.query.equipment_type,
        body_region: req.query.body_region,
        userId: req.user.id
      };
      const exercises = await fitnessService.getExercises(filters);
      return sendSuccess(res, exercises, 'Exercises retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getExerciseById(req, res, next) {
    try {
      const exercise = await fitnessService.getExerciseById(req.params.id, req.user.id);
      return sendSuccess(res, exercise, 'Exercise details retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getMuscleGroups(req, res, next) {
    try {
      const filters = {
        body_region: req.query.body_region
      };
      const muscleGroups = await fitnessService.getMuscleGroups(filters);
      return sendSuccess(res, muscleGroups, 'Muscle groups retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  // ============================================================
  // ANALYTICS, PROGRESSION & PRs
  // ============================================================

  async getSummary(req, res, next) {
    try {
      const summary = await fitnessService.getSummary(req.user.id);
      return sendSuccess(res, summary, 'Fitness summary retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getMuscleGroupAnalytics(req, res, next) {
    try {
      const analytics = await fitnessService.getMuscleGroupAnalytics(req.user.id, req.query);
      return sendSuccess(res, analytics, 'Muscle group analytics retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getExerciseProgression(req, res, next) {
    try {
      const progression = await fitnessService.getExerciseProgression(req.user.id, req.params.id, req.query);
      return sendSuccess(res, progression, 'Exercise progression retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getPersonalRecords(req, res, next) {
    try {
      const prs = await fitnessService.getPersonalRecords(req.user.id);
      return sendSuccess(res, prs, 'Personal records retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getTrends(req, res, next) {
    try {
      const trends = await fitnessService.getTrends(req.user.id, req.query);
      return sendSuccess(res, trends, 'Fitness trends retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }
}

module.exports = new FitnessController();
