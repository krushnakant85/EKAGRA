const settingsRepository = require('../repositories/settingsRepository');

class SettingsService {
  async getSettings(userId) {
    let settings = await settingsRepository.getSettings(userId);
    if (!settings) {
      settings = await settingsRepository.createSettings(userId);
    }
    return this.sanitize(settings);
  }

  async updateSettings(userId, payload) {
    let currentSettings = await settingsRepository.getSettings(userId);
    if (!currentSettings) {
      currentSettings = await settingsRepository.createSettings(userId);
    }

    const updateData = {};

    if (payload.theme !== undefined) {
      if (!['system', 'light', 'dark'].includes(payload.theme)) {
        throw new Error('Invalid theme value');
      }
      updateData.theme = payload.theme;
    }

    if (payload.notifications_enabled !== undefined) {
      updateData.notifications_enabled = Boolean(payload.notifications_enabled);
    }

    if (payload.calendar_default_view !== undefined) {
      if (!['day', 'week'].includes(payload.calendar_default_view)) {
        throw new Error('Invalid calendar_default_view value');
      }
      updateData.calendar_default_view = payload.calendar_default_view;
    }

    if (payload.calendar_week_starts_on !== undefined) {
      if (!['monday', 'sunday'].includes(payload.calendar_week_starts_on)) {
        throw new Error('Invalid calendar_week_starts_on value');
      }
      updateData.calendar_week_starts_on = payload.calendar_week_starts_on;
    }

    if (payload.learning_default_session_minutes !== undefined) {
      const val = parseInt(payload.learning_default_session_minutes, 10);
      if (isNaN(val) || val < 1 || val > 120) {
        throw new Error('Invalid learning_default_session_minutes (must be 1-120)');
      }
      updateData.learning_default_session_minutes = val;
    }

    if (payload.learning_default_break_minutes !== undefined) {
      const val = parseInt(payload.learning_default_break_minutes, 10);
      if (isNaN(val) || val < 1 || val > 60) {
        throw new Error('Invalid learning_default_break_minutes (must be 1-60)');
      }
      updateData.learning_default_break_minutes = val;
    }

    const updated = await settingsRepository.updateSettings(userId, updateData);
    return this.sanitize(updated);
  }

  sanitize(settings) {
    if (!settings) return null;
    return {
      theme: settings.theme,
      notifications_enabled: Boolean(settings.notifications_enabled),
      calendar_default_view: settings.calendar_default_view,
      calendar_week_starts_on: settings.calendar_week_starts_on,
      learning_default_session_minutes: settings.learning_default_session_minutes,
      learning_default_break_minutes: settings.learning_default_break_minutes
    };
  }
}

module.exports = new SettingsService();
