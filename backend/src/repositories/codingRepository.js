const pool = require('../config/database');

/**
 * Helper to map MySQL coding_logs row to standardized API object
 */
const mapRow = (row) => {
  if (!row) return null;
  
  let loggedDateStr = null;
  if (row.log_date) {
    if (typeof row.log_date === 'string') {
      loggedDateStr = row.log_date.slice(0, 10);
    } else if (row.log_date instanceof Date) {
      // Format as YYYY-MM-DD using UTC or local parts
      const y = row.log_date.getFullYear();
      const m = String(row.log_date.getMonth() + 1).padStart(2, '0');
      const d = String(row.log_date.getDate()).padStart(2, '0');
      loggedDateStr = `${y}-${m}-${d}`;
    }
  }

  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    platform: row.platform,
    topic_tag: row.topic_tag || null,
    problems_solved: Number(row.problems_solved || 0),
    easy_count: Number(row.easy_count || 0),
    medium_count: Number(row.medium_count || 0),
    hard_count: Number(row.hard_count || 0),
    coding_minutes: Number(row.time_spent_minutes || 0),
    logged_date: loggedDateStr,
    notes: row.notes || null,
    created_at: row.created_at
  };
};

/**
 * Format a Date object to YYYY-MM-DD
 */
function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Coding Repository
 * Handles all database operations for the coding_logs table
 */
class CodingRepository {
  /**
   * Insert a new coding log
   */
  async createLog(userId, logData) {
    const query = `
      INSERT INTO coding_logs (
        user_id,
        platform,
        topic_tag,
        problems_solved,
        easy_count,
        medium_count,
        hard_count,
        time_spent_minutes,
        log_date,
        notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    `;

    const values = [
      userId,
      logData.platform,
      logData.topic_tag || null,
      logData.problems_solved,
      logData.easy_count,
      logData.medium_count,
      logData.hard_count,
      logData.coding_minutes,
      logData.logged_date,
      logData.notes || null
    ];

    const [result] = await pool.query(query, values);
    return this.getLogByIdAndUserId(result.insertId, userId);
  }

  /**
   * Get all coding logs for a user with optional filtering
   * @param {number} userId - Authenticated user ID
   * @param {object} filters - { platform, topic, start_date, end_date }
   */
  async getLogs(userId, filters = {}) {
    let query = `
      SELECT 
        id,
        user_id,
        platform,
        topic_tag,
        problems_solved,
        easy_count,
        medium_count,
        hard_count,
        time_spent_minutes,
        DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date,
        notes,
        created_at
      FROM coding_logs
      WHERE user_id = ?
    `;

    const values = [userId];

    if (filters.platform && String(filters.platform).trim() !== '') {
      query += ' AND platform = ?';
      values.push(String(filters.platform).trim());
    }

    if (filters.topic && String(filters.topic).trim() !== '') {
      query += ' AND LOWER(topic_tag) = LOWER(?)';
      values.push(String(filters.topic).trim());
    }

    if (filters.start_date && String(filters.start_date).trim() !== '') {
      query += ' AND log_date >= ?';
      values.push(String(filters.start_date).trim());
    }

    if (filters.end_date && String(filters.end_date).trim() !== '') {
      query += ' AND log_date <= ?';
      values.push(String(filters.end_date).trim());
    }

    query += ' ORDER BY log_date DESC, id DESC;';

    const [rows] = await pool.query(query, values);
    return rows.map(mapRow);
  }

  /**
   * Get single coding log by ID and User ID
   */
  async getLogByIdAndUserId(id, userId) {
    const query = `
      SELECT 
        id,
        user_id,
        platform,
        topic_tag,
        problems_solved,
        easy_count,
        medium_count,
        hard_count,
        time_spent_minutes,
        DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date,
        notes,
        created_at
      FROM coding_logs
      WHERE id = ? AND user_id = ?
      LIMIT 1;
    `;

    const [rows] = await pool.query(query, [id, userId]);
    return rows.length > 0 ? mapRow(rows[0]) : null;
  }

  /**
   * Get single coding log by ID regardless of owner (for access control checks)
   */
  async getLogById(id) {
    const query = `
      SELECT id, user_id
      FROM coding_logs
      WHERE id = ?
      LIMIT 1;
    `;

    const [rows] = await pool.query(query, [id]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Update allowed fields for a coding log
   */
  async updateLog(id, userId, fieldsToUpdate) {
    const setClauses = [];
    const values = [];

    const columnMap = {
      platform: 'platform',
      topic_tag: 'topic_tag',
      problems_solved: 'problems_solved',
      easy_count: 'easy_count',
      medium_count: 'medium_count',
      hard_count: 'hard_count',
      coding_minutes: 'time_spent_minutes',
      time_spent_minutes: 'time_spent_minutes',
      logged_date: 'log_date',
      log_date: 'log_date',
      notes: 'notes'
    };

    for (const [key, value] of Object.entries(fieldsToUpdate)) {
      const col = columnMap[key];
      if (col) {
        setClauses.push(`${col} = ?`);
        values.push(value);
      }
    }

    if (setClauses.length === 0) {
      return this.getLogByIdAndUserId(id, userId);
    }

    const query = `
      UPDATE coding_logs
      SET ${setClauses.join(', ')}
      WHERE id = ? AND user_id = ?;
    `;
    values.push(id, userId);

    await pool.query(query, values);
    return this.getLogByIdAndUserId(id, userId);
  }

  /**
   * Delete a coding log
   */
  async deleteLog(id, userId) {
    const query = `
      DELETE FROM coding_logs
      WHERE id = ? AND user_id = ?;
    `;
    const [result] = await pool.query(query, [id, userId]);
    return result.affectedRows > 0;
  }

  /**
   * Aggregate statistics for today, week, month, and all time
   */
  async getStats(userId) {
    const query = `
      SELECT
        -- Today
        COALESCE(SUM(CASE WHEN log_date = CURRENT_DATE() THEN time_spent_minutes ELSE 0 END), 0) AS today_minutes,
        COALESCE(SUM(CASE WHEN log_date = CURRENT_DATE() THEN problems_solved ELSE 0 END), 0) AS today_problems,
        COALESCE(SUM(CASE WHEN log_date = CURRENT_DATE() THEN easy_count ELSE 0 END), 0) AS today_easy,
        COALESCE(SUM(CASE WHEN log_date = CURRENT_DATE() THEN medium_count ELSE 0 END), 0) AS today_medium,
        COALESCE(SUM(CASE WHEN log_date = CURRENT_DATE() THEN hard_count ELSE 0 END), 0) AS today_hard,

        -- Week (Monday of this week to today)
        COALESCE(SUM(CASE WHEN log_date >= DATE_SUB(CURRENT_DATE(), INTERVAL WEEKDAY(CURRENT_DATE()) DAY) AND log_date <= CURRENT_DATE() THEN time_spent_minutes ELSE 0 END), 0) AS week_minutes,
        COALESCE(SUM(CASE WHEN log_date >= DATE_SUB(CURRENT_DATE(), INTERVAL WEEKDAY(CURRENT_DATE()) DAY) AND log_date <= CURRENT_DATE() THEN problems_solved ELSE 0 END), 0) AS week_problems,
        COALESCE(SUM(CASE WHEN log_date >= DATE_SUB(CURRENT_DATE(), INTERVAL WEEKDAY(CURRENT_DATE()) DAY) AND log_date <= CURRENT_DATE() THEN easy_count ELSE 0 END), 0) AS week_easy,
        COALESCE(SUM(CASE WHEN log_date >= DATE_SUB(CURRENT_DATE(), INTERVAL WEEKDAY(CURRENT_DATE()) DAY) AND log_date <= CURRENT_DATE() THEN medium_count ELSE 0 END), 0) AS week_medium,
        COALESCE(SUM(CASE WHEN log_date >= DATE_SUB(CURRENT_DATE(), INTERVAL WEEKDAY(CURRENT_DATE()) DAY) AND log_date <= CURRENT_DATE() THEN hard_count ELSE 0 END), 0) AS week_hard,

        -- Month (1st of current month to today)
        COALESCE(SUM(CASE WHEN log_date >= DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01') AND log_date <= CURRENT_DATE() THEN time_spent_minutes ELSE 0 END), 0) AS month_minutes,
        COALESCE(SUM(CASE WHEN log_date >= DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01') AND log_date <= CURRENT_DATE() THEN problems_solved ELSE 0 END), 0) AS month_problems,
        COALESCE(SUM(CASE WHEN log_date >= DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01') AND log_date <= CURRENT_DATE() THEN easy_count ELSE 0 END), 0) AS month_easy,
        COALESCE(SUM(CASE WHEN log_date >= DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01') AND log_date <= CURRENT_DATE() THEN medium_count ELSE 0 END), 0) AS month_medium,
        COALESCE(SUM(CASE WHEN log_date >= DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01') AND log_date <= CURRENT_DATE() THEN hard_count ELSE 0 END), 0) AS month_hard,

        -- All Time
        COALESCE(SUM(time_spent_minutes), 0) AS all_time_minutes,
        COALESCE(SUM(problems_solved), 0) AS all_time_problems,
        COALESCE(SUM(easy_count), 0) AS all_time_easy,
        COALESCE(SUM(medium_count), 0) AS all_time_medium,
        COALESCE(SUM(hard_count), 0) AS all_time_hard
      FROM coding_logs
      WHERE user_id = ?;
    `;

    const [rows] = await pool.query(query, [userId]);
    const r = rows[0] || {};

    return {
      today: {
        coding_minutes: Number(r.today_minutes || 0),
        problems_solved: Number(r.today_problems || 0),
        easy: Number(r.today_easy || 0),
        medium: Number(r.today_medium || 0),
        hard: Number(r.today_hard || 0),
        easy_count: Number(r.today_easy || 0),
        medium_count: Number(r.today_medium || 0),
        hard_count: Number(r.today_hard || 0)
      },
      week: {
        coding_minutes: Number(r.week_minutes || 0),
        problems_solved: Number(r.week_problems || 0),
        easy: Number(r.week_easy || 0),
        medium: Number(r.week_medium || 0),
        hard: Number(r.week_hard || 0),
        easy_count: Number(r.week_easy || 0),
        medium_count: Number(r.week_medium || 0),
        hard_count: Number(r.week_hard || 0)
      },
      month: {
        coding_minutes: Number(r.month_minutes || 0),
        problems_solved: Number(r.month_problems || 0),
        easy: Number(r.month_easy || 0),
        medium: Number(r.month_medium || 0),
        hard: Number(r.month_hard || 0),
        easy_count: Number(r.month_easy || 0),
        medium_count: Number(r.month_medium || 0),
        hard_count: Number(r.month_hard || 0)
      },
      all_time: {
        coding_minutes: Number(r.all_time_minutes || 0),
        problems_solved: Number(r.all_time_problems || 0),
        easy: Number(r.all_time_easy || 0),
        medium: Number(r.all_time_medium || 0),
        hard: Number(r.all_time_hard || 0),
        easy_count: Number(r.all_time_easy || 0),
        medium_count: Number(r.all_time_medium || 0),
        hard_count: Number(r.all_time_hard || 0)
      }
    };
  }

  /**
   * Fetch daily aggregated coding activity trends for 7d, 30d, or 90d
   */
  async getTrends(userId, periodDays = 7) {
    const days = [7, 30, 90].includes(Number(periodDays)) ? Number(periodDays) : 7;

    const query = `
      SELECT 
        DATE_FORMAT(log_date, '%Y-%m-%d') AS date_str,
        COALESCE(SUM(time_spent_minutes), 0) AS coding_minutes,
        COALESCE(SUM(problems_solved), 0) AS problems_solved
      FROM coding_logs
      WHERE user_id = ? AND log_date >= DATE_SUB(CURRENT_DATE(), INTERVAL ? DAY) AND log_date <= CURRENT_DATE()
      GROUP BY log_date
      ORDER BY log_date ASC;
    `;

    const [rows] = await pool.query(query, [userId, days - 1]);
    const dataByDate = new Map();
    for (const row of rows) {
      dataByDate.set(row.date_str, {
        coding_minutes: Number(row.coding_minutes || 0),
        problems_solved: Number(row.problems_solved || 0)
      });
    }

    // Build complete continuous date timeline
    const timeline = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateKey = formatDateKey(d);
      const existing = dataByDate.get(dateKey) || { coding_minutes: 0, problems_solved: 0 };
      timeline.push({
        date: dateKey,
        coding_minutes: existing.coding_minutes,
        problems_solved: existing.problems_solved
      });
    }

    return timeline;
  }

  /**
   * Fetch topic breakdown for authenticated user
   */
  async getTopics(userId) {
    const query = `
      SELECT 
        COALESCE(NULLIF(TRIM(topic_tag), ''), 'General') AS topic,
        COALESCE(SUM(problems_solved), 0) AS problems_solved,
        COALESCE(SUM(time_spent_minutes), 0) AS coding_minutes
      FROM coding_logs
      WHERE user_id = ?
      GROUP BY topic
      ORDER BY problems_solved DESC, coding_minutes DESC;
    `;

    const [rows] = await pool.query(query, [userId]);
    return rows.map(r => ({
      topic: r.topic,
      topic_tag: r.topic,
      problems_solved: Number(r.problems_solved || 0),
      coding_minutes: Number(r.coding_minutes || 0)
    }));
  }

  /**
   * Fetch platform breakdown for authenticated user
   */
  async getPlatforms(userId) {
    const query = `
      SELECT 
        platform,
        COALESCE(SUM(problems_solved), 0) AS problems_solved,
        COALESCE(SUM(time_spent_minutes), 0) AS coding_minutes
      FROM coding_logs
      WHERE user_id = ?
      GROUP BY platform
      ORDER BY problems_solved DESC, coding_minutes DESC;
    `;

    const [rows] = await pool.query(query, [userId]);
    return rows.map(r => ({
      platform: r.platform,
      problems_solved: Number(r.problems_solved || 0),
      coding_minutes: Number(r.coding_minutes || 0)
    }));
  }

  /**
   * Calculate current and longest coding streaks
   */
  async getStreak(userId) {
    const query = `
      SELECT DISTINCT DATE_FORMAT(log_date, '%Y-%m-%d') AS log_date_str
      FROM coding_logs
      WHERE user_id = ? AND (time_spent_minutes > 0 OR problems_solved > 0) AND log_date <= CURRENT_DATE()
      ORDER BY log_date_str ASC;
    `;

    const [rows] = await pool.query(query, [userId]);
    if (rows.length === 0) {
      return { current_streak: 0, longest_streak: 0 };
    }

    const uniqueDates = rows.map(r => r.log_date_str);
    const dateSet = new Set(uniqueDates);

    // Calculate longest consecutive streak
    let longestStreak = 0;
    let currentRun = 0;
    let prevDate = null;

    for (const dStr of uniqueDates) {
      const curDate = new Date(dStr + 'T00:00:00Z');
      if (prevDate) {
        const diffDays = Math.round((curDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays === 1) {
          currentRun++;
        } else {
          currentRun = 1;
        }
      } else {
        currentRun = 1;
      }
      prevDate = curDate;
      if (currentRun > longestStreak) {
        longestStreak = currentRun;
      }
    }

    // Calculate current streak backwards from today or yesterday
    const now = new Date();
    const todayStr = formatDateKey(now);
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = formatDateKey(yesterday);

    let currentStreak = 0;
    let checkDate = null;

    if (dateSet.has(todayStr)) {
      checkDate = new Date(now);
    } else if (dateSet.has(yesterdayStr)) {
      checkDate = new Date(yesterday);
    }

    if (checkDate) {
      while (true) {
        const key = formatDateKey(checkDate);
        if (dateSet.has(key)) {
          currentStreak++;
          checkDate.setDate(checkDate.getDate() - 1);
        } else {
          break;
        }
      }
    }

    return {
      current_streak: currentStreak,
      longest_streak: Math.max(longestStreak, currentStreak)
    };
  }
}

module.exports = new CodingRepository();
