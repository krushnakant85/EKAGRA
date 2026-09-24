const habitService = require('../services/habitService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class HabitController {
  async createHabit(req, res, next) {
    try {
      const habit = await habitService.createHabit(req.user.id, req.body);
      return sendSuccess(res, habit, 'Habit created successfully', HTTP_STATUS.CREATED);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getHabits(req, res, next) {
    try {
      const habits = await habitService.getHabits(req.user.id, req.query);
      return sendSuccess(res, habits, 'Habits retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getHabitSummary(req, res, next) {
    try {
      const summary = await habitService.getSummary(req.user.id);
      return sendSuccess(res, summary, 'Habit summary retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getHabitById(req, res, next) {
    try {
      const habit = await habitService.getHabitById(req.params.id, req.user.id);
      return sendSuccess(res, habit, 'Habit retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async updateHabit(req, res, next) {
    try {
      const habit = await habitService.updateHabit(req.params.id, req.user.id, req.body);
      return sendSuccess(res, habit, 'Habit updated successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async deleteHabit(req, res, next) {
    try {
      await habitService.deleteHabit(req.params.id, req.user.id);
      return sendSuccess(res, null, 'Habit deleted successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async archiveHabit(req, res, next) {
    try {
      const habit = await habitService.archiveHabit(req.params.id, req.user.id);
      return sendSuccess(res, habit, 'Habit archived successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async unarchiveHabit(req, res, next) {
    try {
      const habit = await habitService.unarchiveHabit(req.params.id, req.user.id);
      return sendSuccess(res, habit, 'Habit unarchived successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async logHabit(req, res, next) {
    try {
      const log = await habitService.logHabit(req.params.id, req.user.id, req.body);
      return sendSuccess(res, log, 'Habit completed and logged successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode, error.data || null);
      }
      next(error);
    }
  }

  async unlogHabit(req, res, next) {
    try {
      await habitService.unlogHabit(req.params.id, req.user.id, req.body);
      return sendSuccess(res, null, 'Habit log removed successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getStreak(req, res, next) {
    try {
      const streak = await habitService.getStreak(req.params.id, req.user.id);
      return sendSuccess(res, streak, 'Habit streak retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getProgress(req, res, next) {
    try {
      const progress = await habitService.getWeeklyProgress(req.params.id, req.user.id);
      return sendSuccess(res, progress, 'Habit weekly progress retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }
}

module.exports = new HabitController();
