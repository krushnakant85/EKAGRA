import { apiClient } from '../core/apiClient.js';

export const reminderService = {
  /**
   * Get user's reminders
   */
  async getReminders(isActive = null) {
    let endpoint = '/reminders';
    if (isActive !== null && isActive !== undefined) {
      endpoint += `?is_active=${isActive}`;
    }
    const res = await apiClient.get(endpoint);
    return res.data ? res.data.reminders : [];
  },

  /**
   * Get single reminder
   */
  async getReminder(id) {
    const res = await apiClient.get(`/reminders/${id}`);
    return res.data;
  },

  /**
   * Create a reminder
   */
  async createReminder(data) {
    const res = await apiClient.post('/reminders', data);
    return res.data;
  },

  /**
   * Update a reminder
   */
  async updateReminder(id, data) {
    const res = await apiClient.patch(`/reminders/${id}`, data);
    return res.data;
  },

  /**
   * Delete a reminder
   */
  async deleteReminder(id) {
    const res = await apiClient.delete(`/reminders/${id}`);
    return res.data;
  },

  /**
   * Toggle a reminder active state
   */
  async toggleReminder(id) {
    const res = await apiClient.patch(`/reminders/${id}/toggle`);
    return res.data;
  }
};
