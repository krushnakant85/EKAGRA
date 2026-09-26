const taskRepository = require('../repositories/taskRepository');
const timelineService = require('./timelineService');
const { HTTP_STATUS } = require('../config/constants');
const { validateId } = require('../utils/validation.util');

const VALID_PRIORITIES = ['low', 'medium', 'high'];
const VALID_CATEGORIES = ['academic', 'coding', 'fitness', 'personal', 'admin'];
const VALID_STATUSES = ['pending', 'completed', 'cancelled'];

const ALLOWED_TRANSITIONS = {
  pending: ['completed', 'cancelled'],
  completed: ['pending'],
  cancelled: ['pending']
};

/**
 * Format local date as YYYY-MM-DD
 * @returns {string}
 */
const getTodayDateString = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Validate and parse a date string
 * @param {string|Date} dateStr
 * @returns {Date|null}
 */
const parseDate = (dateStr) => {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) {
    const error = new Error('Invalid date format for due_date');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }
  return d;
};

class TaskService {
  /**
   * Create a new task
   * @param {number} userId
   * @param {object} taskData
   * @returns {Promise<object>}
   */
  async createTask(userId, { title, description, category, priority, due_date, status }) {
    if (!title || typeof title !== 'string' || !title.trim()) {
      const error = new Error('Task title is required and cannot be empty');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle.length > 255) {
      const error = new Error('Task title exceeds maximum length of 255 characters');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const taskCategory = category ? category.toLowerCase().trim() : 'academic';
    if (!VALID_CATEGORIES.includes(taskCategory)) {
      const error = new Error(`Invalid category. Allowed: ${VALID_CATEGORIES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const taskPriority = priority ? priority.toLowerCase().trim() : 'medium';
    if (!VALID_PRIORITIES.includes(taskPriority)) {
      const error = new Error(`Invalid priority. Allowed: ${VALID_PRIORITIES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (status !== undefined && status !== null) {
      const stat = String(status).toLowerCase().trim();
      if (!VALID_STATUSES.includes(stat)) {
        const error = new Error(`Invalid status. Allowed: ${VALID_STATUSES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      if (stat !== 'pending') {
        const error = new Error('New tasks must start in pending status');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
    }

    const dueDate = parseDate(due_date);

    return taskRepository.create(userId, {
      title: trimmedTitle,
      description: description ? description.trim() : null,
      category: taskCategory,
      priority: taskPriority,
      status: 'pending',
      dueDate
    });
  }

  /**
   * Get all tasks for user with filters
   * @param {number} userId
   * @param {object} filters
   * @returns {Promise<Array<object>>}
   */
  async getTasks(userId, filters = {}) {
    if (filters.priority && !VALID_PRIORITIES.includes(filters.priority.toLowerCase())) {
      const error = new Error(`Invalid priority filter. Allowed: ${VALID_PRIORITIES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (filters.category && !VALID_CATEGORIES.includes(filters.category.toLowerCase())) {
      const error = new Error(`Invalid category filter. Allowed: ${VALID_CATEGORIES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (filters.status && !VALID_STATUSES.includes(filters.status.toLowerCase())) {
      const error = new Error(`Invalid status filter. Allowed: ${VALID_STATUSES.join(', ')}`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const cleanedFilters = {
      status: filters.status ? filters.status.toLowerCase().trim() : undefined,
      priority: filters.priority ? filters.priority.toLowerCase().trim() : undefined,
      category: filters.category ? filters.category.toLowerCase().trim() : undefined,
      due_date: filters.due_date ? filters.due_date.trim() : undefined,
      start_date: filters.start_date ? filters.start_date.trim() : undefined,
      end_date: filters.end_date ? filters.end_date.trim() : undefined
    };

    return taskRepository.findAll(userId, cleanedFilters);
  }

  /**
   * Get task by ID with strict ownership verification
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async getTaskById(id, userId) {
    const taskId = validateId(id, 'task ID');
    const rawTask = await taskRepository.findRawById(taskId);
    if (!rawTask) {
      const error = new Error('Task not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    if (Number(rawTask.user_id) !== Number(userId)) {
      const error = new Error('Access denied: You do not own this task');
      error.statusCode = HTTP_STATUS.FORBIDDEN;
      throw error;
    }

    return rawTask;
  }

  /**
   * Update task by ID with ownership check and transition validation
   * @param {number} id
   * @param {number} userId
   * @param {object} updates
   * @returns {Promise<object>}
   */
  async updateTask(id, userId, updates) {
    const currentTask = await this.getTaskById(id, userId);

    const dataToUpdate = {};

    if (updates.title !== undefined) {
      if (!updates.title || typeof updates.title !== 'string' || !updates.title.trim()) {
        const error = new Error('Task title cannot be empty');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.title = updates.title.trim();
    }

    if (updates.description !== undefined) {
      dataToUpdate.description = updates.description ? updates.description.trim() : null;
    }

    if (updates.category !== undefined) {
      const cat = updates.category.toLowerCase().trim();
      if (!VALID_CATEGORIES.includes(cat)) {
        const error = new Error(`Invalid category. Allowed: ${VALID_CATEGORIES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.category = cat;
    }

    if (updates.priority !== undefined) {
      const prio = updates.priority.toLowerCase().trim();
      if (!VALID_PRIORITIES.includes(prio)) {
        const error = new Error(`Invalid priority. Allowed: ${VALID_PRIORITIES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      dataToUpdate.priority = prio;
    }

    if (updates.due_date !== undefined) {
      dataToUpdate.due_date = parseDate(updates.due_date);
    }

    if (updates.status !== undefined) {
      const stat = updates.status.toLowerCase().trim();
      if (!VALID_STATUSES.includes(stat)) {
        const error = new Error(`Invalid status. Allowed: ${VALID_STATUSES.join(', ')}`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }

      const currentStatus = currentTask.status;
      if (currentStatus !== stat) {
        const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
        if (!allowedNext.includes(stat)) {
          const error = new Error(`Invalid status transition from '${currentStatus}' to '${stat}'`);
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }
      }

      dataToUpdate.status = stat;
      if (stat === 'completed') {
        dataToUpdate.completed_at = new Date();
      } else if (stat === 'pending') {
        dataToUpdate.completed_at = null;
      }
    }

    const updatedTask = await taskRepository.update(id, userId, dataToUpdate);

    if (dataToUpdate.status === 'completed' && updatedTask) {
      const cat = updatedTask.category ? updatedTask.category.charAt(0).toUpperCase() + updatedTask.category.slice(1) : 'General';
      const prio = updatedTask.priority ? updatedTask.priority.charAt(0).toUpperCase() + updatedTask.priority.slice(1) : 'Medium';
      await timelineService.logActivityEvent({
        userId,
        activityType: 'task',
        referenceId: updatedTask.id,
        eventAction: 'completed',
        title: `Task Completed — ${updatedTask.title}`,
        summary: `${cat} task completed • Priority: ${prio}`,
        timestamp: updatedTask.completed_at || new Date()
      });
    }

    return updatedTask;
  }

  /**
   * Delete task by ID with ownership check
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<boolean>}
   */
  async deleteTask(id, userId) {
    await this.getTaskById(id, userId);
    const deleted = await taskRepository.delete(id, userId);
    if (deleted) {
      await timelineService.deleteTimelineByReference(userId, 'task', id);
    }
    return deleted;
  }

  /**
   * Complete task (transition: pending -> completed)
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async completeTask(id, userId) {
    const task = await this.getTaskById(id, userId);
    if (task.status === 'completed') {
      return task;
    }
    if (task.status !== 'pending') {
      const error = new Error(`Cannot complete task from '${task.status}' status`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const completed = await taskRepository.setStatus(id, userId, 'completed', new Date());

    if (completed) {
      const cat = completed.category ? completed.category.charAt(0).toUpperCase() + completed.category.slice(1) : 'General';
      const prio = completed.priority ? completed.priority.charAt(0).toUpperCase() + completed.priority.slice(1) : 'Medium';
      await timelineService.logActivityEvent({
        userId,
        activityType: 'task',
        referenceId: completed.id,
        eventAction: 'completed',
        title: `Task Completed — ${completed.title}`,
        summary: `${cat} task completed • Priority: ${prio}`,
        timestamp: completed.completed_at || new Date()
      });
    }

    return completed;
  }

  /**
   * Reopen task (transition: completed -> pending or cancelled -> pending)
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async reopenTask(id, userId) {
    const task = await this.getTaskById(id, userId);
    if (task.status === 'pending') {
      return task;
    }
    if (task.status !== 'completed' && task.status !== 'cancelled') {
      const error = new Error(`Cannot reopen task from '${task.status}' status`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    return taskRepository.setStatus(id, userId, 'pending', null);
  }

  /**
   * Get task summary
   * @param {number} userId
   * @returns {Promise<object>}
   */
  async getSummary(userId) {
    const today = getTodayDateString();
    return taskRepository.getSummary(userId, today);
  }
}

module.exports = new TaskService();
