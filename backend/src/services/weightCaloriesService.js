const pool = require('../config/database');
const weightCaloriesRepo = require('../repositories/weightCaloriesRepository');
const timelineRepo = require('../repositories/timelineRepository');
const calorieService = require('./calorieService');
const goalProgressService = require('./goalProgressService');
const timelineService = require('./timelineService');
const { HTTP_STATUS } = require('../config/constants');

class WeightCaloriesService {
  /**
   * Helper: throw custom HTTP error
   */
  _throwError(message, statusCode = HTTP_STATUS.BAD_REQUEST) {
    const error = new Error(message);
    error.statusCode = statusCode;
    throw error;
  }

  /**
   * Helper: validate YYYY-MM-DD date and reject future dates
   */
  _validateDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') {
      this._throwError('Date is required in YYYY-MM-DD format');
    }

    const trimmed = dateStr.trim();
    const regex = /^\d{4}-\d{2}-\d{2}$/;
    if (!regex.test(trimmed)) {
      this._throwError('Date must be in YYYY-MM-DD format');
    }

    const parts = trimmed.split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const day = parseInt(parts[2], 10);

    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
      this._throwError('Date is not a valid calendar date');
    }

    // System local date check for future dates
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

    if (trimmed > todayStr) {
      this._throwError('Date cannot be in the future');
    }

    return trimmed;
  }

  /**
   * Helper: validate weight value (20 - 300 kg)
   */
  _validateWeight(weightInput) {
    if (weightInput === undefined || weightInput === null || String(weightInput).trim() === '') {
      this._throwError('weight_kg is required');
    }

    const weight = Number(weightInput);
    if (isNaN(weight)) {
      this._throwError('weight_kg must be a numeric value');
    }

    if (weight <= 0) {
      this._throwError('weight_kg must be greater than 0');
    }

    if (weight < 20 || weight > 300) {
      this._throwError('weight_kg must be between 20 and 300 kg');
    }

    return Math.round(weight * 100) / 100;
  }

  /**
   * Helper: trigger goal progress sync for active weight_target goals
   */
  async _syncWeightGoals(userId) {
    try {
      const activeWeightGoals = await weightCaloriesRepo.getActiveWeightGoals(userId);
      for (const goal of activeWeightGoals) {
        await goalProgressService.calculateProgress(goal, userId);
      }
    } catch (err) {
      // Non-blocking background sync failure logging
      console.error('Failed to sync weight goals for user:', userId, err.message);
    }
  }

  // ==========================================================================
  // WEIGHT RECORD MANAGEMENT
  // ==========================================================================

  /**
   * Log weight record for a specific date
   */
  async logWeight(userId, data) {
    const validDate = this._validateDate(data.date);
    const validWeight = this._validateWeight(data.weight_kg);

    // Verify if weight record already exists for this user and date
    const existing = await weightCaloriesRepo.getRawMetricRow(userId, validDate);
    if (existing && existing.weight_kg !== null) {
      this._throwError(`A weight record already exists for date ${validDate}. Use PUT to update.`, HTTP_STATUS.CONFLICT);
    }

    const record = await weightCaloriesRepo.createWeightRecord(userId, validDate, validWeight);

    // Sync weight goals
    await this._syncWeightGoals(userId);

    // Log timeline event (idempotent / updates if exists)
    const rawRow = await weightCaloriesRepo.getRawMetricRow(userId, validDate);
    const metricId = rawRow?.id || null;
    await timelineRepo.upsertWeightEvent(userId, metricId, validDate, validWeight);

    return record;
  }

  /**
   * Fetch weight history list (oldest to newest)
   */
  async getWeightHistory(userId, queryParams = {}) {
    let startDate = null;
    let endDate = null;

    if (queryParams.start_date) {
      startDate = this._validateDate(queryParams.start_date);
    }
    if (queryParams.end_date) {
      endDate = this._validateDate(queryParams.end_date);
    }

    if (startDate && endDate && startDate > endDate) {
      this._throwError('start_date cannot be after end_date');
    }

    return await weightCaloriesRepo.getWeightHistory(userId, startDate, endDate);
  }

  /**
   * Fetch weight record by date
   */
  async getWeightByDate(userId, dateStr) {
    const validDate = this._validateDate(dateStr);
    const record = await weightCaloriesRepo.getWeightRecord(userId, validDate);

    if (!record) {
      this._throwError(`No weight record found for date ${validDate}`, HTTP_STATUS.NOT_FOUND);
    }

    return record;
  }

  /**
   * Update weight record for date
   */
  async updateWeight(userId, dateStr, data) {
    const validDate = this._validateDate(dateStr);
    const validWeight = this._validateWeight(data.weight_kg);

    const existing = await weightCaloriesRepo.getWeightRecord(userId, validDate);
    if (!existing) {
      this._throwError(`No weight record found for date ${validDate}`, HTTP_STATUS.NOT_FOUND);
    }

    await weightCaloriesRepo.updateWeightRecord(userId, validDate, validWeight);

    // Sync weight goals
    await this._syncWeightGoals(userId);

    // Refresh timeline event
    const rawRow = await weightCaloriesRepo.getRawMetricRow(userId, validDate);
    const metricId = rawRow?.id || null;
    await timelineRepo.upsertWeightEvent(userId, metricId, validDate, validWeight);

    return {
      date: validDate,
      weight_kg: validWeight
    };
  }

  /**
   * Delete weight record for date
   */
  async deleteWeight(userId, dateStr) {
    const validDate = this._validateDate(dateStr);
    const existing = await weightCaloriesRepo.getWeightRecord(userId, validDate);

    if (!existing) {
      this._throwError(`No weight record found for date ${validDate}`, HTTP_STATUS.NOT_FOUND);
    }

    const rawRow = await weightCaloriesRepo.getRawMetricRow(userId, validDate);
    await pool.query(
      'DELETE FROM activity_timeline WHERE user_id = ? AND activity_type = "weight" AND (reference_id = ? OR DATE(timestamp) = ?)',
      [userId, rawRow?.id || 0, validDate]
    ).catch(() => {});

    await weightCaloriesRepo.deleteWeightRecord(userId, validDate);

    // Sync weight goals
    await this._syncWeightGoals(userId);

    return {
      message: 'Weight record deleted successfully',
      date: validDate
    };
  }

  /**
   * Get factual weight summary metrics
   */
  async getWeightSummary(userId) {
    const summary = await weightCaloriesRepo.getWeightSummary(userId);

    let direction = 'neutral';
    if (summary.total_change > 0) {
      direction = 'gain';
    } else if (summary.total_change < 0) {
      direction = 'loss';
    }

    return {
      ...summary,
      direction
    };
  }

  /**
   * Get weight trend with 7-day moving average
   */
  async getWeightTrend(userId, queryParams = {}) {
    const period = queryParams.period ? String(queryParams.period).toLowerCase() : '30d';
    let startDate = null;
    let endDate = null;

    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

    if (period === 'custom') {
      if (!queryParams.start_date || !queryParams.end_date) {
        this._throwError('start_date and end_date are required when period=custom');
      }
      startDate = this._validateDate(queryParams.start_date);
      endDate = this._validateDate(queryParams.end_date);
    } else {
      let days = 30;
      if (period === '7d') days = 7;
      else if (period === '30d') days = 30;
      else if (period === '90d') days = 90;
      else if (period === '180d') days = 180;
      else if (period === '1y') days = 365;

      const startD = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
      startDate = `${startD.getFullYear()}-${pad(startD.getMonth() + 1)}-${pad(startD.getDate())}`;
      endDate = todayStr;
    }

    const rawRecords = await weightCaloriesRepo.getWeightHistory(userId, startDate, endDate);

    // Compute 7-day moving average for each data point
    // For each record, average weights recorded in [record.date - 6 days, record.date]
    const recordsWithMA = rawRecords.map((item, idx) => {
      const itemDate = new Date(item.date + 'T00:00:00');
      const windowStart = new Date(itemDate);
      windowStart.setDate(windowStart.getDate() - 6);

      const windowRecords = rawRecords.filter(r => {
        const d = new Date(r.date + 'T00:00:00');
        return d >= windowStart && d <= itemDate;
      });

      const avg = windowRecords.reduce((sum, r) => sum + r.weight_kg, 0) / windowRecords.length;
      return {
        date: item.date,
        weight_kg: item.weight_kg,
        moving_average_7d: Math.round(avg * 100) / 100
      };
    });

    return {
      period,
      start_date: startDate,
      end_date: endDate,
      number_of_records: recordsWithMA.length,
      records: recordsWithMA
    };
  }

  // ==========================================================================
  // CALORIE ESTIMATION & TARGETS (REUSING JAVA ENGINE)
  // ==========================================================================

  /**
   * Get calorie estimation using Java engine
   */
  async getCalorieEstimate(userId, queryParams = {}) {
    const profile = await weightCaloriesRepo.getUserProfile(userId);
    if (!profile) {
      this._throwError('User profile not found', HTTP_STATUS.NOT_FOUND);
    }

    // Call existing Java engine via calorieService
    const estimate = await calorieService.getCalorieEstimate(userId, queryParams);

    return {
      profile: {
        age: estimate.inputs.age,
        gender: estimate.inputs.gender,
        height_cm: estimate.inputs.height_cm,
        weight_kg: estimate.inputs.weight_kg,
        activity_level: estimate.inputs.activity_level
      },
      calories: {
        bmr: estimate.calculation.bmr,
        tdee: estimate.calculation.tdee,
        maintenance: estimate.calculation.maintenance_calories,
        moderate_deficit: estimate.calculation.moderate_deficit_calories,
        moderate_surplus: estimate.calculation.moderate_surplus_calories
      }
    };
  }

  /**
   * Get calorie targets breakdown & current selection
   */
  async getCalorieTargets(userId) {
    const profile = await weightCaloriesRepo.getUserProfile(userId);
    if (!profile) {
      this._throwError('User profile not found', HTTP_STATUS.NOT_FOUND);
    }

    const currentSelectedTarget = Number(profile.target_calories_daily || 2200);

    // Call estimate via Java calculation engine
    let estimate = null;
    try {
      estimate = await this.getCalorieEstimate(userId);
    } catch (err) {
      // If profile is incomplete, return targets with incomplete flag
      return {
        is_profile_complete: false,
        missing_fields: err.missingFields || ['profile data'],
        selected_target: currentSelectedTarget,
        target_mode: 'custom',
        maintenance: null,
        moderate_deficit: null,
        moderate_surplus: null,
        custom_target: currentSelectedTarget,
        targets: {
          maintenance: null,
          moderate_deficit: null,
          moderate_surplus: null,
          custom: currentSelectedTarget
        }
      };
    }

    const { maintenance, moderate_deficit, moderate_surplus } = estimate.calories;

    let targetMode = 'custom';
    if (currentSelectedTarget === maintenance) {
      targetMode = 'maintenance';
    } else if (currentSelectedTarget === moderate_deficit) {
      targetMode = 'deficit';
    } else if (currentSelectedTarget === moderate_surplus) {
      targetMode = 'surplus';
    }

    return {
      is_profile_complete: true,
      selected_target: currentSelectedTarget,
      target_mode: targetMode,
      maintenance,
      moderate_deficit,
      moderate_surplus,
      custom_target: targetMode === 'custom' ? currentSelectedTarget : null,
      targets: {
        maintenance,
        moderate_deficit,
        moderate_surplus,
        custom: targetMode === 'custom' ? currentSelectedTarget : null
      }
    };
  }

  /**
   * Update user calorie target selection
   */
  async updateCalorieTarget(userId, data) {
    const { target_mode, custom_target, custom_calories } = data;
    const validModes = ['maintenance', 'deficit', 'surplus', 'custom'];

    if (!target_mode || !validModes.includes(String(target_mode).toLowerCase())) {
      this._throwError(`Invalid target_mode. Expected one of: ${validModes.join(', ')}`);
    }

    const mode = String(target_mode).toLowerCase();
    let newTargetCalories = 0;

    if (mode === 'custom') {
      const rawTarget = custom_target !== undefined ? custom_target : custom_calories;
      const val = Number(rawTarget);
      if (isNaN(val) || !Number.isInteger(val) || val < 500 || val > 10000) {
        this._throwError('Custom calorie target must be an integer between 500 and 10,000');
      }
      newTargetCalories = val;
    } else {
      const estimate = await this.getCalorieEstimate(userId);
      if (mode === 'maintenance') {
        newTargetCalories = estimate.calories.maintenance;
      } else if (mode === 'deficit') {
        newTargetCalories = estimate.calories.moderate_deficit;
      } else if (mode === 'surplus') {
        newTargetCalories = estimate.calories.moderate_surplus;
      }
    }

    await weightCaloriesRepo.updateTargetCalories(userId, newTargetCalories);

    return {
      target_mode: mode,
      target_calories_daily: newTargetCalories,
      custom_target: mode === 'custom' ? newTargetCalories : null,
      is_user_configured: true
    };
  }

  // ==========================================================================
  // NUTRITION INTEGRATION & HISTORY
  // ==========================================================================

  /**
   * Daily calorie comparison: estimated target vs actual logged intake
   */
  async getDailyCalorieSummary(userId, dateStr) {
    const validDate = this._validateDate(dateStr);

    const profile = await weightCaloriesRepo.getUserProfile(userId);
    const targetCalories = Number(profile?.target_calories_daily || 2200);

    const nutrition = await weightCaloriesRepo.getDailyNutritionIntake(userId, validDate);
    const actualCalories = nutrition.calories;

    const difference = Math.round((actualCalories - targetCalories) * 100) / 100;
    const percentage = targetCalories > 0
      ? Math.round((actualCalories / targetCalories) * 1000) / 10
      : 0;
    const remaining = Math.max(0, Math.round((targetCalories - actualCalories) * 100) / 100);

    return {
      date: validDate,
      estimated_target: targetCalories,
      target_calories: targetCalories,
      actual_intake: actualCalories,
      consumed_calories: actualCalories,
      difference,
      consumed_percentage: percentage,
      percentage,
      remaining_calories: remaining,
      status: difference > 0 ? 'surplus' : (difference < 0 ? 'deficit' : 'on_target'),
      macros: {
        protein: nutrition.protein,
        carbs: nutrition.carbs,
        fat: nutrition.fat,
        fiber: nutrition.fiber
      },
      meal_count: nutrition.meal_count,
      notice: 'This is a comparison between estimated target and logged intake, not an exact measurement of energy balance.'
    };
  }

  /**
   * Daily calorie history across a date range
   */
  async getCalorieHistory(userId, queryParams = {}) {
    const period = queryParams.period ? String(queryParams.period).toLowerCase() : '7d';
    let startDate = null;
    let endDate = null;

    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

    if (period === 'custom') {
      if (!queryParams.start_date || !queryParams.end_date) {
        this._throwError('start_date and end_date are required when period=custom');
      }
      startDate = this._validateDate(queryParams.start_date);
      endDate = this._validateDate(queryParams.end_date);
    } else {
      let days = 7;
      if (period === '7d') days = 7;
      else if (period === '30d') days = 30;
      else if (period === '90d') days = 90;

      const startD = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
      startDate = `${startD.getFullYear()}-${pad(startD.getMonth() + 1)}-${pad(startD.getDate())}`;
      endDate = todayStr;
    }

    const profile = await weightCaloriesRepo.getUserProfile(userId);
    const targetCalories = Number(profile?.target_calories_daily || 2200);

    const loggedIntake = await weightCaloriesRepo.getNutritionIntakeRange(userId, startDate, endDate);
    const intakeMap = new Map();
    loggedIntake.forEach(row => {
      intakeMap.set(row.date, row.calories);
    });

    // Build timeline
    const history = [];
    const cur = new Date(startDate + 'T00:00:00');
    const end = new Date(endDate + 'T00:00:00');

    while (cur <= end) {
      const dStr = `${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(cur.getDate())}`;
      const consumed = intakeMap.get(dStr) || 0;
      const diff = Math.round((consumed - targetCalories) * 100) / 100;
      const pct = targetCalories > 0 ? Math.round((consumed / targetCalories) * 1000) / 10 : 0;

      history.push({
        date: dStr,
        target_calories: targetCalories,
        consumed_calories: consumed,
        difference: diff,
        percentage: pct
      });

      cur.setDate(cur.getDate() + 1);
    }

    return history;
  }

  /**
   * Weight + Calorie Analytics & Adherence Correlation
   */
  async getAnalytics(userId, queryParams = {}) {
    const period = queryParams.period ? String(queryParams.period).toLowerCase() : '30d';
    let days = 30;
    if (period === '7d') days = 7;
    else if (period === '30d') days = 30;
    else if (period === '90d') days = 90;

    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const startD = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
    const startDate = `${startD.getFullYear()}-${pad(startD.getMonth() + 1)}-${pad(startD.getDate())}`;

    // 1. Weight records in period
    const weightRecords = await weightCaloriesRepo.getWeightHistory(userId, startDate, todayStr);
    let startingWeight = null;
    let currentWeight = null;
    let weightChange = null;

    if (weightRecords.length > 0) {
      startingWeight = weightRecords[0].weight_kg;
      currentWeight = weightRecords[weightRecords.length - 1].weight_kg;
      weightChange = Math.round((currentWeight - startingWeight) * 100) / 100;
    }

    // 2. Nutrition intake in period
    const profile = await weightCaloriesRepo.getUserProfile(userId);
    const averageTarget = Number(profile?.target_calories_daily || 2200);

    const loggedIntakes = await weightCaloriesRepo.getNutritionIntakeRange(userId, startDate, todayStr);
    const daysTracked = loggedIntakes.length;
    let totalCalories = 0;
    let daysAdherent = 0;

    loggedIntakes.forEach(item => {
      totalCalories += item.calories;
      // Adherent if within +/- 15% of target
      const lower = averageTarget * 0.85;
      const upper = averageTarget * 1.15;
      if (item.calories >= lower && item.calories <= upper) {
        daysAdherent++;
      }
    });

    const averageCalories = daysTracked > 0
      ? Math.round(totalCalories / daysTracked)
      : 0;

    const adherenceRate = daysTracked > 0
      ? Math.round((daysAdherent / daysTracked) * 1000) / 10
      : 0;

    const factualObservation = weightChange !== null
      ? `Weight changed by ${weightChange > 0 ? '+' : ''}${weightChange} kg over the period while average logged intake was ${averageCalories} kcal compared with estimated daily target of ${averageTarget} kcal.`
      : `Average logged intake was ${averageCalories} kcal compared with estimated daily target of ${averageTarget} kcal across ${daysTracked} tracked days.`;

    return {
      period,
      start_date: startDate,
      end_date: todayStr,
      starting_weight: startingWeight,
      current_weight: currentWeight,
      weight_change: weightChange,
      average_calories: averageCalories,
      average_target: averageTarget,
      days_tracked: daysTracked,
      days_weight_logged: weightRecords.length,
      calorie_target_adherence_rate: adherenceRate,
      factual_observation: factualObservation,
      narrative: factualObservation,
      disclaimer: 'Scale weight changes are influenced by water retention, glycogen levels, and digestive status, not solely body composition changes.'
    };
  }
}

module.exports = new WeightCaloriesService();
