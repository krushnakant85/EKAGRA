const db = require('../config/database');

class SettingsRepository {
  async getSettings(userId) {
    const [rows] = await db.query(
      'SELECT * FROM user_settings WHERE user_id = ?',
      [userId]
    );
    return rows.length ? rows[0] : null;
  }

  async createSettings(userId) {
    await db.query(
      `INSERT IGNORE INTO user_settings (user_id) VALUES (?)`,
      [userId]
    );
    return this.getSettings(userId);
  }

  async updateSettings(userId, updateData) {
    const fields = Object.keys(updateData);
    if (fields.length === 0) return this.getSettings(userId);

    const setClause = fields.map(f => `${f} = ?`).join(', ');
    const values = fields.map(f => updateData[f]);

    await db.query(
      `UPDATE user_settings SET ${setClause} WHERE user_id = ?`,
      [...values, userId]
    );
    return this.getSettings(userId);
  }
}

module.exports = new SettingsRepository();
