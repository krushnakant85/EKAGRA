/**
 * File: frontend/dev/coachFixtures.js
 * EKAGRA - AI Coach Developer Fixtures
 * Module 26: DHRUV AI Coach
 *
 * DEV & TEST FIXTURES ONLY.
 * This file is isolated to automated unit tests and the demo mode at /coach?demo=1.
 * Never imported or bundled into production conversation paths.
 */

export const DEMO_FIXTURE_BLOCKS = [
  {
    type: 'stat-tiles',
    items: [
      { label: 'Study Time', value: '14h 30m', delta: '+2h 30m', trend: 'up' },
      { label: 'Tasks Completed', value: '14 / 16', delta: '+3 tasks', trend: 'up' },
      { label: 'Workouts', value: '4', delta: '+1', trend: 'up' },
      { label: 'Habit Streak', value: '9 days', delta: '+2 days', trend: 'up' }
    ]
  },
  {
    type: 'mini-chart',
    title: '7-Day Study Distribution',
    unit: 'mins',
    bars: [
      { day: 'Mon', value: 60, display: '1h' },
      { day: 'Tue', value: 90, display: '1h 30m' },
      { day: 'Wed', value: 120, display: '2h' },
      { day: 'Thu', value: 45, display: '45m' },
      { day: 'Fri', value: 150, display: '2h 30m' },
      { day: 'Sat', value: 180, display: '3h' },
      { day: 'Sun', value: 125, display: '2h 5m' }
    ]
  },
  {
    type: 'checklist',
    title: 'Actionable Study Checklist',
    items: [
      { id: 'chk-1', text: '50-minute deep work on Operating Systems algorithms', tag: 'Academic' },
      { id: 'chk-2', text: 'Check in on 3 daily habits before lunch', tag: 'Habits' },
      { id: 'chk-3', text: '30-minute cardio recovery session', tag: 'Fitness' }
    ]
  },
  {
    type: 'action-card',
    title: 'Suggested Schedule Optimization',
    description: 'Shift your deep focus study block to 9:00 AM – 10:30 AM to capitalize on your peak morning consistency.',
    actionId: 'act-shift-morning-study',
    confirmLabel: 'Add to Planner',
    dismissLabel: 'Dismiss'
  }
];

export const DEMO_ZERO_CHART_BLOCK = {
  type: 'mini-chart',
  title: '7-Day Study Distribution',
  unit: 'mins',
  bars: [
    { day: 'Mon', value: 0, display: '0m' },
    { day: 'Tue', value: 0, display: '0m' },
    { day: 'Wed', value: 0, display: '0m' },
    { day: 'Thu', value: 0, display: '0m' },
    { day: 'Fri', value: 0, display: '0m' },
    { day: 'Sat', value: 0, display: '0m' },
    { day: 'Sun', value: 0, display: '0m' }
  ]
};

export const DEMO_WEEKLY_OVERVIEW = {
  studyTimeFormatted: '14h 30m',
  studyMinutes: 870,
  studyHours: 14.5,
  codingTimeFormatted: '5h 15m',
  codingMinutes: 315,
  tasksDone: 14,
  tasksTotal: 16,
  tasksCompletionRate: 88,
  workoutsCount: 4,
  workoutMinutes: 180,
  workoutTimeFormatted: '3h',
  avgCalories: 2150,
  proteinGrams: 120,
  habitStreakDays: 9,
  strongestWeekday: 'Wednesday',
  dailyBreakdown: [
    { day: 'M', value: 60 },
    { day: 'T', value: 90 },
    { day: 'W', value: 120 },
    { day: 'T', value: 45 },
    { day: 'F', value: 150 },
    { day: 'S', value: 180 },
    { day: 'S', value: 125 }
  ]
};

/**
 * Generates a mock D2 response exclusively for /coach?demo=1
 * @param {string} userMessage
 * @param {string} [focus='all']
 * @returns {object}
 */
export function getDemoResponse(userMessage = '', focus = 'all') {
  return {
    reply: `Here is a simulated D2 coaching review with rich structured cards for study pacing and priorities:\n\n• High focus consistency on Wednesday and Friday.\n• Active 9-day habit streak with 14/16 tasks completed.`,
    source: 'demo',
    badge: 'Demo data',
    blocks: DEMO_FIXTURE_BLOCKS,
    followUps: [
      'Help me manage my study time.',
      'Explain my habit consistency.',
      'Help me choose my top three priorities.'
    ]
  };
}
