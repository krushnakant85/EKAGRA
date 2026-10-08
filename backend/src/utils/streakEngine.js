/**
 * Student Life OS - Deterministic Streak Engine
 *
 * Module 21: Achievements, Streaks & Milestones
 * Rules:
 * 1. Timezone: IST (+05:30) exclusively. Never raw UTC.
 * 2. 1 active calendar day per date regardless of activity count.
 * 3. Break handling: If yesterday was active and today has not yet had activity,
 *    current streak is preserved until today ends ("Keep it going today").
 * 4. Zero guilt, shaming, or manipulative language.
 */

const { getAppTodayDateString, utcToIst } = require('./date.util');

/**
 * Format a Date object as YYYY-MM-DD
 */
function toDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Decrement a YYYY-MM-DD date string by 1 day
 */
function getPreviousDayStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return toDateStr(dt);
}

/**
 * Calculate streak metrics from a collection of active date strings (YYYY-MM-DD)
 *
 * @param {Array<string>|Set<string>} dates - Array or Set of active YYYY-MM-DD date strings in IST
 * @param {string} [todayDateIST] - Optional current IST date string (defaults to current IST date)
 * @param {string} [type='general'] - Type identifier for this streak
 * @returns {{
 *   type: string,
 *   current: number,
 *   longest: number,
 *   lastActiveDate: string|null,
 *   activeToday: boolean,
 *   totalActiveDays: number
 * }}
 */
function calculateStreak(dates, todayDateIST = null, type = 'general') {
  const todayStr = todayDateIST || getAppTodayDateString();
  const datesSet = new Set(dates ? Array.from(dates).filter(Boolean) : []);
  const totalActiveDays = datesSet.size;

  if (totalActiveDays === 0) {
    return {
      type,
      current: 0,
      longest: 0,
      lastActiveDate: null,
      activeToday: false,
      totalActiveDays: 0
    };
  }

  const sortedDates = Array.from(datesSet).sort();
  const lastActiveDate = sortedDates[sortedDates.length - 1] || null;

  // 1. Current Streak calculation with midnight grace period
  let current = 0;
  let activeToday = false;

  if (datesSet.has(todayStr)) {
    activeToday = true;
    current = 1;
    let cursor = getPreviousDayStr(todayStr);
    while (datesSet.has(cursor)) {
      current++;
      cursor = getPreviousDayStr(cursor);
    }
  } else {
    // Check if yesterday was active
    const yesterdayStr = getPreviousDayStr(todayStr);
    if (datesSet.has(yesterdayStr)) {
      // Current streak is maintained based on yesterday until today ends
      current = 1;
      let cursor = getPreviousDayStr(yesterdayStr);
      while (datesSet.has(cursor)) {
        current++;
        cursor = getPreviousDayStr(cursor);
      }
    } else {
      current = 0;
    }
  }

  // 2. Longest Streak calculation
  let longest = 1;
  let running = 1;

  for (let i = 1; i < sortedDates.length; i++) {
    const prevDateParts = sortedDates[i - 1].split('-').map(Number);
    const currDateParts = sortedDates[i].split('-').map(Number);

    const prevDate = new Date(prevDateParts[0], prevDateParts[1] - 1, prevDateParts[2]);
    const currDate = new Date(currDateParts[0], currDateParts[1] - 1, currDateParts[2]);

    const diffMs = currDate.getTime() - prevDate.getTime();
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 1) {
      running++;
      if (running > longest) {
        longest = running;
      }
    } else if (diffDays > 1) {
      running = 1;
    }
  }

  longest = Math.max(longest, current);

  return {
    type,
    current,
    longest,
    lastActiveDate,
    activeToday,
    totalActiveDays
  };
}

/**
 * Convert UTC timestamp or Date object to application IST date string (YYYY-MM-DD)
 * Evaluates the 18:30:00 UTC boundary rigorously.
 *
 * @param {Date|string} utcTimestamp
 * @returns {string} YYYY-MM-DD
 */
function convertUtcToIstDate(utcTimestamp) {
  const result = utcToIst(utcTimestamp);
  return result ? result.dateStr : null;
}

module.exports = {
  calculateStreak,
  convertUtcToIstDate,
  getPreviousDayStr
};
