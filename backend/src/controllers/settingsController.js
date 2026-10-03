const settingsService = require('../services/settingsService');

class SettingsController {
  async getSettings(req, res, next) {
    try {
      const userId = req.user.id;
      const settings = await settingsService.getSettings(userId);
      res.json({ status: 'success', data: settings });
    } catch (error) {
      next(error);
    }
  }

  async updateSettings(req, res, next) {
    try {
      const userId = req.user.id;
      const updated = await settingsService.updateSettings(userId, req.body);
      res.json({ status: 'success', data: updated });
    } catch (error) {
      if (error.message.includes('Invalid')) {
        return res.status(400).json({ status: 'error', message: error.message });
      }
      next(error);
    }
  }
}

module.exports = new SettingsController();
