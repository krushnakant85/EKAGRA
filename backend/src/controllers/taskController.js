const taskService = require('../services/taskService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class TaskController {
  async createTask(req, res, next) {
    try {
      const task = await taskService.createTask(req.user.id, req.body);
      return sendSuccess(res, task, 'Task created successfully', HTTP_STATUS.CREATED);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getTasks(req, res, next) {
    try {
      const tasks = await taskService.getTasks(req.user.id, req.query);
      return sendSuccess(res, tasks, 'Tasks retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getSummary(req, res, next) {
    try {
      const summary = await taskService.getSummary(req.user.id);
      return sendSuccess(res, summary, 'Task summary retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async getTaskById(req, res, next) {
    try {
      const task = await taskService.getTaskById(req.params.id, req.user.id);
      return sendSuccess(res, task, 'Task retrieved successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async updateTask(req, res, next) {
    try {
      const task = await taskService.updateTask(req.params.id, req.user.id, req.body);
      return sendSuccess(res, task, 'Task updated successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async deleteTask(req, res, next) {
    try {
      await taskService.deleteTask(req.params.id, req.user.id);
      return sendSuccess(res, null, 'Task deleted successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async completeTask(req, res, next) {
    try {
      const task = await taskService.completeTask(req.params.id, req.user.id);
      return sendSuccess(res, task, 'Task marked as completed', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }

  async reopenTask(req, res, next) {
    try {
      const task = await taskService.reopenTask(req.params.id, req.user.id);
      return sendSuccess(res, task, 'Task reopened successfully', HTTP_STATUS.OK);
    } catch (error) {
      if (error.statusCode) {
        return sendError(res, error.message, error.statusCode);
      }
      next(error);
    }
  }
}

module.exports = new TaskController();
