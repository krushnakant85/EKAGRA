/**
 * EKAGRA - AI Coach API Adapter
 * Module 26: DHRUV AI Coach
 *
 * Real API adapter wrapping:
 * - Real backend /api/coach endpoints (status, chat, streaming)
 * - Real backend /api/reports/progress and /api/achievements/streaks for weekly rail
 * - Normalized source badges ("Based on your data" only when grounded in authenticated data)
 * - Strict separation: zero mock/fixture data is bundled here.
 */

import { apiClient } from '../core/apiClient.js';
import { API_BASE_URL, TOKEN_STORAGE_KEY } from '../core/config.js';

class CoachApiAdapter {
  /**
   * Fetch current AI Coach configuration status
   * @returns {Promise<object>}
   */
  async getStatus() {
    try {
      const response = await apiClient.get('/coach/status');
      return response.data || response;
    } catch (_) {
      return {
        enabled: true,
        configured: false,
        model: 'Grounded Engine',
        max_input_length: 500,
        starter_prompts: [
          'Explain my progress this week.',
          'Help me manage my study time.',
          'Explain my habit consistency.',
          'Help me understand my workout progress.',
          'Explain my calorie and nutrition logs.',
          'Help me choose my top three priorities.'
        ]
      };
    }
  }

  /**
   * Fetch 7-day stats for the "Your week at a glance" right rail
   * Reads exclusively from verified progress reports and streaks endpoints.
   * @returns {Promise<object>}
   */
  async getWeeklyOverview() {
    try {
      const [reportRes, streaksRes] = await Promise.all([
        apiClient.get('/reports/progress?period=last_7_days').catch(() => null),
        apiClient.get('/achievements/streaks').catch(() => null)
      ]);

      const m = reportRes?.data?.metrics || {};
      const learn = m.learning || {};
      const code = m.coding || {};
      const th = m.tasks_habits || {};
      const fit = m.fitness || {};
      const nut = m.nutrition || {};

      const studyMins = Number(
        learn.study_minutes?.current !== undefined
          ? learn.study_minutes.current
          : (learn.study_hours?.current ? Math.round(Number(learn.study_hours.current) * 60) : 0)
      );
      const codingMins = Number(
        code.coding_minutes?.current !== undefined
          ? code.coding_minutes.current
          : (code.coding_hours?.current ? Math.round(Number(code.coding_hours.current) * 60) : 0)
      );
      const tasksCompleted = Number(th.tasks_completed?.current || 0);
      const tasksPending = Number(th.tasks_pending?.current || 0);
      const tasksTotal = tasksCompleted + tasksPending;

      const streaks = streaksRes?.data || {};
      const habitStreak = Number(streaks.habits?.current || 0);

      // Real 7-day daily activity counts (zeros when no entries logged)
      const dailyDays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
      let dailyBreakdown = dailyDays.map((day) => ({ day, value: 0 }));

      if (Array.isArray(reportRes?.data?.daily_trend) && reportRes.data.daily_trend.length > 0) {
        dailyBreakdown = reportRes.data.daily_trend.slice(0, 7).map((item, idx) => ({
          day: dailyDays[idx] || 'D',
          value: Number(item.study_minutes || item.minutes || 0)
        }));
      }

      return {
        studyTimeFormatted: this.formatDuration(studyMins),
        studyMinutes: studyMins,
        studyHours: Math.round((studyMins / 60) * 10) / 10,
        codingTimeFormatted: this.formatDuration(codingMins),
        codingMinutes: codingMins,
        tasksDone: tasksCompleted,
        tasksTotal: tasksTotal,
        tasksCompletionRate: tasksTotal > 0 ? Math.round((tasksCompleted / tasksTotal) * 100) : 0,
        workoutsCount: Number(fit.workouts?.current || 0),
        workoutMinutes: Number(fit.duration_minutes?.current || 0),
        workoutTimeFormatted: this.formatDuration(Number(fit.duration_minutes?.current || 0)),
        avgCalories: Number(nut.average_daily_calories?.current || 0),
        proteinGrams: Number(nut.protein_g || 0),
        habitStreakDays: habitStreak,
        strongestWeekday: streaks.strongest_weekday || 'Monday',
        dailyBreakdown
      };
    } catch (_) {
      // Fallback zero/neutral state
      return {
        studyTimeFormatted: '0m',
        studyMinutes: 0,
        codingTimeFormatted: '0m',
        codingMinutes: 0,
        tasksDone: 0,
        tasksTotal: 0,
        tasksCompletionRate: 0,
        workoutsCount: 0,
        workoutMinutes: 0,
        workoutTimeFormatted: '0m',
        avgCalories: 0,
        proteinGrams: 0,
        habitStreakDays: 0,
        strongestWeekday: 'Monday',
        dailyBreakdown: [
          { day: 'M', value: 0 },
          { day: 'T', value: 0 },
          { day: 'W', value: 0 },
          { day: 'T', value: 0 },
          { day: 'F', value: 0 },
          { day: 'S', value: 0 },
          { day: 'S', value: 0 }
        ]
      };
    }
  }

  /**
   * Fetch context nudges shown above composer
   * @param {object} weeklyData
   * @returns {Array<{ id: string, label: string, query: string, icon: string }>}
   */
  getNudges(weeklyData = {}) {
    const nudges = [];

    if ((weeklyData.habitStreakDays || 0) > 0) {
      nudges.push({
        id: 'nudge-streak',
        icon: 'flame',
        label: `${weeklyData.habitStreakDays}-day habit streak active — check in to protect it`,
        query: 'Explain my habit consistency.'
      });
    } else {
      nudges.push({
        id: 'nudge-habit-start',
        icon: 'check-circle-2',
        label: 'Start a habit streak today with 1 check-in',
        query: 'How can I build a consistent morning habit?'
      });
    }

    if ((weeklyData.studyMinutes || 0) < 60) {
      nudges.push({
        id: 'nudge-study-block',
        icon: 'clock',
        label: 'Schedule a 25-minute Pomodoro study block today',
        query: 'Help me manage my study time.'
      });
    } else if ((weeklyData.workoutsCount || 0) === 0) {
      nudges.push({
        id: 'nudge-workout',
        icon: 'dumbbell',
        label: 'No workouts logged this week — plan 30m of movement',
        query: 'Help me understand my workout progress.'
      });
    } else {
      nudges.push({
        id: 'nudge-priorities',
        icon: 'target',
        label: 'Review your top academic and habit priorities',
        query: 'Help me choose my top three priorities.'
      });
    }

    return nudges.slice(0, 2);
  }

  /**
   * Send a chat message to real backend
   * @param {object} params
   * @returns {Promise<object>}
   */
  async chat({ message, history = [], domain = 'all', focus }) {
    const focusValue = focus || domain || 'all';
    const response = await apiClient.post('/coach/chat', {
      message,
      history,
      domain: focusValue,
      focus: focusValue
    });

    const payload = response.data || response;
    return this.enrichResponse(payload, message);
  }

  /**
   * Send chat message via token-by-token streaming
   * @param {object} params
   * @param {Function} onToken
   * @param {AbortSignal} [signal]
   * @returns {Promise<object>}
   */
  async chatStream({ message, history = [], domain = 'all', focus }, onToken, signal) {
    const focusValue = focus || domain || 'all';
    const url = `${API_BASE_URL}/coach/chat?stream=true`;
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);

    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'text/event-stream'
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message,
          history,
          domain: focusValue,
          focus: focusValue,
          stream: true
        }),
        signal
      });
    } catch (netErr) {
      if (netErr.name === 'AbortError') {
        throw netErr;
      }
      return this.chat({ message, history, domain, focus });
    }

    if (!response.ok) {
      let errData = null;
      try {
        errData = await response.json();
      } catch (_) {}
      const errMsg = errData?.message || errData?.error?.message || `Server error (${response.status})`;
      const err = new Error(errMsg);
      err.status = response.status;
      throw err;
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream') || !response.body) {
      const json = await response.json();
      return this.enrichResponse(json.data || json, message);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let finalPayload = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;
        if (trimmed.startsWith('data: ')) {
          try {
            const data = JSON.parse(trimmed.slice(6));
            if (data.token && typeof onToken === 'function') {
              onToken(data.token);
            }
            if (data.done) {
              finalPayload = data;
            }
            if (data.error) {
              const err = new Error(data.error);
              err.code = data.code;
              throw err;
            }
          } catch (jsonErr) {
            if (jsonErr.message && !jsonErr.message.includes('JSON')) {
              throw jsonErr;
            }
          }
        }
      }
    }

    if (!finalPayload) {
      finalPayload = {
        reply: '',
        source: 'empty',
        has_data: false
      };
    }

    return this.enrichResponse(finalPayload, message);
  }

  /**
   * Format and validate API response without injecting mock blocks into production
   * @param {object} payload
   * @param {string} userMessage
   * @returns {object}
   */
  enrichResponse(payload, userMessage = '') {
    const q = (userMessage || '').toLowerCase();
    const followUps = Array.isArray(payload.suggested_prompts) && payload.suggested_prompts.length > 0
      ? payload.suggested_prompts.slice(0, 3)
      : (Array.isArray(payload.followUps) ? payload.followUps : []);

    if (followUps.length === 0) {
      if (q.includes('progress') || q.includes('week') || q.includes('/week')) {
        followUps.push('Help me manage my study time.');
        followUps.push('Explain my habit consistency.');
        followUps.push('Help me choose my top three priorities.');
      } else if (q.includes('study') || q.includes('/study')) {
        followUps.push('How can I break down complex subjects into Pomodoros?');
        followUps.push('Explain my habit consistency.');
        followUps.push('Help me choose my top three priorities.');
      } else if (q.includes('habit') || q.includes('routine')) {
        followUps.push('What is my strongest weekday for habits?');
        followUps.push('Help me choose my top three priorities.');
        followUps.push('Help me understand my workout progress.');
      } else if (q.includes('workout') || q.includes('fitness') || q.includes('/fitness')) {
        followUps.push('Explain my calorie and nutrition logs.');
        followUps.push('How can I balance workouts with study?');
        followUps.push('Help me choose my top three priorities.');
      } else {
        followUps.push('Explain my progress this week.');
        followUps.push('Help me manage my study time.');
        followUps.push('Help me choose my top three priorities.');
      }
    }

    const replyText = payload.reply || '';
    const hasNumbers = /\d+/.test(replyText);
    const isGreetingOrHelp =
      replyText.includes('Try one of these:') ||
      payload.intent === 'greeting' ||
      payload.intent === 'unknown' ||
      /^(hi|hello|hey|thanks|thank you)[\s!.?]*$/i.test(q);

    // Show "Based on your data" ONLY when response.source === "data" AND at least one number in the reply came from a tool/aggregate.
    // Show "AI-generated" for source "ai". Greetings, help/unknown-intent replies and error messages get NO badge.
    let source = null;
    let badge = null;

    if (!payload.error && !isGreetingOrHelp) {
      if ((payload.source === 'data' || payload.source === 'deterministic') && hasNumbers && payload.has_data !== false) {
        source = 'data';
        badge = 'Based on your data';
      } else if (payload.source === 'ai' || payload.source === 'llm') {
        source = 'ai';
        badge = 'AI-generated';
      } else if (payload.source === 'demo') {
        source = 'demo';
        badge = 'Demo data';
      }
    }

    return {
      ...payload,
      source,
      badge,
      followUps,
      // Rich blocks render ONLY if the real API response sends them
      blocks: Array.isArray(payload.blocks) ? payload.blocks : []
    };
  }

  /**
   * Shared duration formatter matching EKAGRA standards
   * @param {number|string} minutes
   * @returns {string}
   */
  formatDuration(minutes) {
    const m = Math.max(0, Math.round(Number(minutes) || 0));
    if (m === 0) return '0m';
    const hrs = Math.floor(m / 60);
    const mins = m % 60;
    if (hrs === 0) return `${mins}m`;
    if (mins === 0) return `${hrs}h`;
    return `${hrs}h ${mins}m`;
  }
}

export const coachApi = new CoachApiAdapter();
export default coachApi;
