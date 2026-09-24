import { apiClient } from '../core/apiClient.js';

/**
 * Tasks Service
 * Client-side integration for Tasks API
 */
class TasksService {
  /**
   * Fetch tasks with optional filters
   * @param {object} filters - { status, priority, category, due_date, start_date, end_date }
   * @returns {Promise<Array<object>>}
   */
  async getTasks(filters = {}) {
    const params = new URLSearchParams();
    if (filters.status) params.append('status', filters.status);
    if (filters.priority) params.append('priority', filters.priority);
    if (filters.category) params.append('category', filters.category);
    if (filters.due_date) params.append('due_date', filters.due_date);
    if (filters.start_date) params.append('start_date', filters.start_date);
    if (filters.end_date) params.append('end_date', filters.end_date);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const response = await apiClient.get(`/tasks${qs}`);
    return response.data || [];
  }

  /**
   * Fetch task summary metrics
   * @returns {Promise<object>}
   */
  async getSummary() {
    const response = await apiClient.get('/tasks/summary');
    return response.data;
  }

  /**
   * Fetch single task by ID
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async getTask(id) {
    const response = await apiClient.get(`/tasks/${id}`);
    return response.data;
  }

  /**
   * Create a new task
   * @param {object} taskData - { title, description, category, priority, due_date }
   * @returns {Promise<object>}
   */
  async createTask(taskData) {
    const response = await apiClient.post('/tasks', taskData);
    return response.data;
  }

  /**
   * Update an existing task
   * @param {number|string} id
   * @param {object} updates
   * @returns {Promise<object>}
   */
  async updateTask(id, updates) {
    const response = await apiClient.put(`/tasks/${id}`, updates);
    return response.data;
  }

  /**
   * Delete a task
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async deleteTask(id) {
    const response = await apiClient.delete(`/tasks/${id}`);
    return response.data;
  }

  /**
   * Mark task as completed
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async completeTask(id) {
    const response = await apiClient.post(`/tasks/${id}/complete`);
    return response.data;
  }

  /**
   * Reopen a completed task
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async reopenTask(id) {
    const response = await apiClient.post(`/tasks/${id}/reopen`);
    return response.data;
  }
}

export const tasksService = new TasksService();
export default tasksService;
