import { apiClient } from '../core/apiClient.js';

export const notificationService = {
  /**
   * Get notifications with optional filtering and pagination
   */
  async getNotifications({ unreadOnly = false, limit = 20, page = 1 } = {}) {
    const query = new URLSearchParams();
    if (unreadOnly) query.append('unread_only', 'true');
    if (limit) query.append('limit', String(limit));
    if (page) query.append('page', String(page));

    const qs = query.toString() ? `?${query.toString()}` : '';
    const res = await apiClient.get(`/notifications${qs}`);
    return res.data;
  },

  /**
   * Get unread notification count
   */
  async getUnreadCount() {
    const res = await apiClient.get('/notifications/unread-count');
    return res.data ? res.data.unread_count : 0;
  },

  /**
   * Mark a single notification as read
   */
  async markAsRead(id) {
    const res = await apiClient.patch(`/notifications/${id}/read`);
    return res.data;
  },

  /**
   * Mark all notifications as read
   */
  async markAllAsRead() {
    const res = await apiClient.patch('/notifications/read-all');
    return res.data;
  },

  /**
   * Delete a notification
   */
  async deleteNotification(id) {
    const res = await apiClient.delete(`/notifications/${id}`);
    return res.data;
  }
};
