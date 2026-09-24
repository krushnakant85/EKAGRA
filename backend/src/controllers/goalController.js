const goalService = require('../services/goalService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class GoalController {
  async createGoal(req, res, next) {
    try {
      const goal = await goalService.createGoal(req.user.id, req.body);
      return sendSuccess(res, goal, 'Goal created successfully', HTTP_STATUS.CREATED);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getGoals(req, res, next) {
    try {
      const goals = await goalService.getGoals(req.user.id, req.query);
      return sendSuccess(res, goals, 'Goals retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getSummary(req, res, next) {
    try {
      const summary = await goalService.getSummary(req.user.id);
      return sendSuccess(res, summary, 'Goal summary retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getAnalytics(req, res, next) {
    try {
      const analytics = await goalService.getAnalytics(req.user.id, req.query.period);
      return sendSuccess(res, analytics, 'Goal analytics retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getGoalById(req, res, next) {
    try {
      const goal = await goalService.getGoalById(req.params.id, req.user.id);
      return sendSuccess(res, goal, 'Goal retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getGoalProgress(req, res, next) {
    try {
      const goal = await goalService.getGoalById(req.params.id, req.user.id);
      return sendSuccess(
        res,
        {
          goal: {
            id: goal.id,
            title: goal.title,
            metric_source: goal.metric_source,
            target_value: goal.target_value,
            unit: goal.unit,
            start_date: goal.start_date,
            end_date: goal.end_date,
            status: goal.status
          },
          progress: goal.progress
        },
        'Goal progress retrieved successfully',
        HTTP_STATUS.OK
      );
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async updateGoal(req, res, next) {
    try {
      const goal = await goalService.updateGoal(req.params.id, req.user.id, req.body);
      return sendSuccess(res, goal, 'Goal updated successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async deleteGoal(req, res, next) {
    try {
      await goalService.deleteGoal(req.params.id, req.user.id);
      return sendSuccess(res, null, 'Goal deleted successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async completeGoal(req, res, next) {
    try {
      const goal = await goalService.completeGoal(req.params.id, req.user.id);
      return sendSuccess(res, goal, 'Goal marked as completed', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async cancelGoal(req, res, next) {
    try {
      const goal = await goalService.cancelGoal(req.params.id, req.user.id);
      return sendSuccess(res, goal, 'Goal marked as cancelled', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async reopenGoal(req, res, next) {
    try {
      const goal = await goalService.reopenGoal(req.params.id, req.user.id);
      return sendSuccess(res, goal, 'Goal reopened to active', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async updateManualProgress(req, res, next) {
    try {
      const { current_value } = req.body;
      const goal = await goalService.updateManualProgress(req.params.id, req.user.id, current_value);
      return sendSuccess(res, goal, 'Manual goal progress updated successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }
}

module.exports = new GoalController();
