const pool = require('../config/database');

class WeightCaloriesRepository {
  /**
   * Get single weight record for a user by date
   * @param {number} userId
   * @param {string} date - YYYY-MM-DD
   */
  async getWeightRecord(userId, date) {
    const query = `
      SELECT 
        DATE_FORMAT(metric_date, '%Y-%m-%d') AS date,
        weight_kg
      FROM daily_metrics
      WHERE user_id = ? AND metric_date = ? AND weight_kg IS NOT NULL
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [userId, date]);
    if (rows.length > 0) {
      return {
        date: rows[0].date,
        weight_kg: Number(rows[0].weight_kg)
      };
    }
    return null;
  }

  /**
   * Check if a daily_metrics row exists for user and date (whether weight is set or not)
   * @param {number} userId
   * @param {string} date
   */
  async getRawMetricRow(userId, date) {
    const query = `
      SELECT id, weight_kg
      FROM daily_metrics
      WHERE user_id = ? AND metric_date = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [userId, date]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Insert new weight record into daily_metrics
   * @param {number} userId
   * @param {string} date
   * @param {number} weightKg
   */
  async createWeightRecord(userId, date, weightKg) {
    const query = `
      INSERT INTO daily_metrics (user_id, metric_date, weight_kg)
      VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE weight_kg = VALUES(weight_kg);
    `;
    await pool.query(query, [userId, date, weightKg]);
    return {
      date,
      weight_kg: Number(weightKg)
    };
  }

  /**
   * Update weight for an existing date
   * @param {number} userId
   * @param {string} date
   * @param {number} weightKg
   */
  async updateWeightRecord(userId, date, weightKg) {
    const query = `
      UPDATE daily_metrics
      SET weight_kg = ?
      WHERE user_id = ? AND metric_date = ?;
    `;
    const [result] = await pool.query(query, [weightKg, userId, date]);
    return result.affectedRows > 0;
  }

  /**
   * Nullify or delete weight record for date
   * @param {number} userId
   * @param {string} date
   */
  async deleteWeightRecord(userId, date) {
    // Check if the row has other metric data
    const queryCheck = `
      SELECT id, step_count, water_intake_ml, sleep_hours, energy_level, mood, notes
      FROM daily_metrics
      WHERE user_id = ? AND metric_date = ? AND weight_kg IS NOT NULL
      LIMIT 1;
    `;
    const [rows] = await pool.query(queryCheck, [userId, date]);
    if (rows.length === 0) {
      return false;
    }

    const row = rows[0];
    const hasOtherData =
      (row.step_count && Number(row.step_count) > 0) ||
      (row.water_intake_ml && Number(row.water_intake_ml) > 0) ||
      row.sleep_hours !== null ||
      row.energy_level !== null ||
      row.mood !== null ||
      (row.notes && String(row.notes).trim() !== '');

    if (hasOtherData) {
      const updateQuery = `
        UPDATE daily_metrics
        SET weight_kg = NULL
        WHERE user_id = ? AND metric_date = ?;
      `;
      await pool.query(updateQuery, [userId, date]);
    } else {
      const deleteQuery = `
        DELETE FROM daily_metrics
        WHERE user_id = ? AND metric_date = ?;
      `;
      await pool.query(deleteQuery, [userId, date]);
    }

    return true;
  }

  /**
   * Fetch chronological weight history (oldest to newest)
   * @param {number} userId
   * @param {string} [startDate]
   * @param {string} [endDate]
   */
  async getWeightHistory(userId, startDate = null, endDate = null) {
    let query = `
      SELECT 
        DATE_FORMAT(metric_date, '%Y-%m-%d') AS date,
        weight_kg
      FROM daily_metrics
      WHERE user_id = ? AND weight_kg IS NOT NULL
    `;
    const params = [userId];

    if (startDate && endDate) {
      query += ` AND metric_date BETWEEN ? AND ?`;
      params.push(startDate, endDate);
    } else if (startDate) {
      query += ` AND metric_date >= ?`;
      params.push(startDate);
    } else if (endDate) {
      query += ` AND metric_date <= ?`;
      params.push(endDate);
    }

    query += ` ORDER BY metric_date ASC, id ASC;`;

    const [rows] = await pool.query(query, params);
    return rows.map(r => ({
      date: r.date,
      weight_kg: Number(r.weight_kg)
    }));
  }

  /**
   * Compute factual weight summary metrics
   * @param {number} userId
   */
  async getWeightSummary(userId) {
    // 1. Get user target weight from users table
    const [userRows] = await pool.query(
      `SELECT target_weight_kg FROM users WHERE id = ? LIMIT 1;`,
      [userId]
    );
    const targetWeight = userRows.length > 0 && userRows[0].target_weight_kg !== null
      ? Number(userRows[0].target_weight_kg)
      : null;

    // 2. Fetch min, max, count, first, last
    const aggQuery = `
      SELECT 
        COUNT(weight_kg) AS number_of_records,
        MAX(weight_kg) AS highest_weight,
        MIN(weight_kg) AS lowest_weight
      FROM daily_metrics
      WHERE user_id = ? AND weight_kg IS NOT NULL;
    `;
    const [aggRows] = await pool.query(aggQuery, [userId]);
    const numRecords = Number(aggRows[0]?.number_of_records || 0);

    if (numRecords === 0) {
      return {
        current_weight: null,
        starting_weight: null,
        target_weight: targetWeight,
        total_change: null,
        change_from_previous: null,
        highest_weight: null,
        lowest_weight: null,
        number_of_records: 0,
        latest_record_date: null
      };
    }

    // Earliest record
    const [earliestRows] = await pool.query(`
      SELECT DATE_FORMAT(metric_date, '%Y-%m-%d') AS date, weight_kg
      FROM daily_metrics
      WHERE user_id = ? AND weight_kg IS NOT NULL
      ORDER BY metric_date ASC, id ASC
      LIMIT 1;
    `, [userId]);

    // Latest 2 records for change_from_previous
    const [latestRows] = await pool.query(`
      SELECT DATE_FORMAT(metric_date, '%Y-%m-%d') AS date, weight_kg
      FROM daily_metrics
      WHERE user_id = ? AND weight_kg IS NOT NULL
      ORDER BY metric_date DESC, id DESC
      LIMIT 2;
    `, [userId]);

    const currentWeight = Number(latestRows[0].weight_kg);
    const latestDate = latestRows[0].date;
    const startingWeight = Number(earliestRows[0].weight_kg);

    let changeFromPrev = 0;
    if (latestRows.length > 1) {
      const prevWeight = Number(latestRows[1].weight_kg);
      changeFromPrev = Math.round((currentWeight - prevWeight) * 100) / 100;
    }

    const totalChange = Math.round((currentWeight - startingWeight) * 100) / 100;

    return {
      current_weight: currentWeight,
      starting_weight: startingWeight,
      target_weight: targetWeight,
      total_change: totalChange,
      change_from_previous: changeFromPrev,
      highest_weight: Number(aggRows[0].highest_weight),
      lowest_weight: Number(aggRows[0].lowest_weight),
      number_of_records: numRecords,
      latest_record_date: latestDate
    };
  }

  /**
   * Fetch user profile along with latest weight_kg
   * @param {number} userId
   */
  async getUserProfile(userId) {
    const userQuery = `
      SELECT 
        id,
        email,
        full_name,
        age,
        gender,
        height_cm,
        target_weight_kg,
        target_calories_daily,
        activity_level
      FROM users
      WHERE id = ?
      LIMIT 1;
    `;
    const [userRows] = await pool.query(userQuery, [userId]);
    if (userRows.length === 0) return null;

    const u = userRows[0];

    // Fetch latest weight
    const weightQuery = `
      SELECT weight_kg
      FROM daily_metrics
      WHERE user_id = ? AND weight_kg IS NOT NULL
      ORDER BY metric_date DESC, id DESC
      LIMIT 1;
    `;
    const [weightRows] = await pool.query(weightQuery, [userId]);
    const latestWeight = weightRows.length > 0 ? Number(weightRows[0].weight_kg) : null;

    return {
      ...u,
      current_weight_kg: latestWeight
    };
  }

  /**
   * Update target calories on users table
   * @param {number} userId
   * @param {number} targetCalories
   */
  async updateTargetCalories(userId, targetCalories) {
    const query = `
      UPDATE users
      SET target_calories_daily = ?
      WHERE id = ?;
    `;
    const [result] = await pool.query(query, [targetCalories, userId]);
    return result.affectedRows > 0;
  }

  /**
   * Fetch daily logged nutrition from meals table for single date
   * @param {number} userId
   * @param {string} date - YYYY-MM-DD
   */
  async getDailyNutritionIntake(userId, date) {
    const query = `
      SELECT 
        COALESCE(SUM(total_calories), 0) AS total_calories,
        COALESCE(SUM(total_protein_g), 0) AS total_protein,
        COALESCE(SUM(total_carbs_g), 0) AS total_carbs,
        COALESCE(SUM(total_fat_g), 0) AS total_fat,
        COALESCE(SUM(total_fiber_g), 0) AS total_fiber,
        COUNT(id) AS meal_count
      FROM meals
      WHERE user_id = ? AND DATE(consumed_at) = ?;
    `;
    const [rows] = await pool.query(query, [userId, date]);
    return {
      calories: Math.round(Number(rows[0]?.total_calories || 0) * 100) / 100,
      protein: Math.round(Number(rows[0]?.total_protein || 0) * 100) / 100,
      carbs: Math.round(Number(rows[0]?.total_carbs || 0) * 100) / 100,
      fat: Math.round(Number(rows[0]?.total_fat || 0) * 100) / 100,
      fiber: Math.round(Number(rows[0]?.total_fiber || 0) * 100) / 100,
      meal_count: Number(rows[0]?.meal_count || 0)
    };
  }

  /**
   * Fetch date-grouped nutrition intake across a date range
   * @param {number} userId
   * @param {string} startDate
   * @param {string} endDate
   */
  async getNutritionIntakeRange(userId, startDate, endDate) {
    const query = `
      SELECT 
        DATE_FORMAT(consumed_at, '%Y-%m-%d') AS date,
        COALESCE(SUM(total_calories), 0) AS calories,
        COUNT(id) AS meal_count
      FROM meals
      WHERE user_id = ? AND DATE(consumed_at) BETWEEN ? AND ?
      GROUP BY DATE_FORMAT(consumed_at, '%Y-%m-%d')
      ORDER BY date ASC;
    `;
    const [rows] = await pool.query(query, [userId, startDate, endDate]);
    return rows.map(r => ({
      date: r.date,
      calories: Math.round(Number(r.calories) * 100) / 100,
      meal_count: Number(r.meal_count)
    }));
  }

  /**
   * Get active weight goals for user to trigger automatic progress refresh
   * @param {number} userId
   */
  async getActiveWeightGoals(userId) {
    const query = `
      SELECT *
      FROM goals
      WHERE user_id = ? AND metric_source = 'weight_target' AND status = 'active';
    `;
    const [rows] = await pool.query(query, [userId]);
    return rows;
  }
}

module.exports = new WeightCaloriesRepository();
