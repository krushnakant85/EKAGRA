/**
 * Student Life OS - Achievement Definitions Catalog
 *
 * Module 21: Achievements, Streaks & Milestones
 * Baseline catalog of 39 meaningful accomplishments across 8 core domains.
 */

const ACHIEVEMENT_TIERS = {
  BRONZE: 'bronze',
  SILVER: 'silver',
  GOLD: 'gold',
  MILESTONE: 'milestone'
};

const ACHIEVEMENT_CATEGORIES = {
  LEARNING: 'learning',
  CODING: 'coding',
  FITNESS: 'fitness',
  GOALS: 'goals',
  TASKS_HABITS: 'tasks_habits',
  PRODUCTIVITY: 'productivity',
  NUTRITION: 'nutrition',
  WEIGHT: 'weight'
};

const ACHIEVEMENT_CATALOG = [
  // ---------------------------------------------------------------------------
  // LEARNING (8 achievements)
  // ---------------------------------------------------------------------------
  {
    key: 'learning_sessions_1',
    title: 'First Study Session',
    description: 'Complete your first tracked study session.',
    category: ACHIEVEMENT_CATEGORIES.LEARNING,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'book-open',
    metric: 'study_sessions_count',
    threshold: 1,
    unit: 'session'
  },
  {
    key: 'learning_sessions_5',
    title: '5 Study Sessions',
    description: 'Complete 5 tracked study sessions.',
    category: ACHIEVEMENT_CATEGORIES.LEARNING,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'book-open',
    metric: 'study_sessions_count',
    threshold: 5,
    unit: 'sessions'
  },
  {
    key: 'learning_sessions_25',
    title: '25 Study Sessions',
    description: 'Complete 25 tracked study sessions.',
    category: ACHIEVEMENT_CATEGORIES.LEARNING,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'book-open',
    metric: 'study_sessions_count',
    threshold: 25,
    unit: 'sessions'
  },
  {
    key: 'learning_sessions_50',
    title: '50 Study Sessions',
    description: 'Complete 50 tracked study sessions.',
    category: ACHIEVEMENT_CATEGORIES.LEARNING,
    tier: ACHIEVEMENT_TIERS.GOLD,
    icon: 'book-open',
    metric: 'study_sessions_count',
    threshold: 50,
    unit: 'sessions'
  },
  {
    key: 'learning_hours_10',
    title: '10 Hours Learning',
    description: 'Complete 10 tracked hours (600 minutes) of learning.',
    category: ACHIEVEMENT_CATEGORIES.LEARNING,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'clock',
    metric: 'study_minutes_total',
    threshold: 600,
    unit: 'minutes'
  },
  {
    key: 'learning_hours_25',
    title: '25 Hours Learning',
    description: 'Complete 25 tracked hours (1500 minutes) of learning.',
    category: ACHIEVEMENT_CATEGORIES.LEARNING,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'clock',
    metric: 'study_minutes_total',
    threshold: 1500,
    unit: 'minutes'
  },
  {
    key: 'learning_hours_50',
    title: '50 Hours Learning',
    description: 'Complete 50 tracked hours (3000 minutes) of learning.',
    category: ACHIEVEMENT_CATEGORIES.LEARNING,
    tier: ACHIEVEMENT_TIERS.GOLD,
    icon: 'clock',
    metric: 'study_minutes_total',
    threshold: 3000,
    unit: 'minutes'
  },
  {
    key: 'learning_streak_7',
    title: '7-Day Learning Streak',
    description: 'Maintain a study streak for 7 consecutive days.',
    category: ACHIEVEMENT_CATEGORIES.LEARNING,
    tier: ACHIEVEMENT_TIERS.MILESTONE,
    icon: 'flame',
    metric: 'learning_streak_days',
    threshold: 7,
    unit: 'days'
  },

  // ---------------------------------------------------------------------------
  // CODING (6 achievements)
  // ---------------------------------------------------------------------------
  {
    key: 'coding_sessions_1',
    title: 'First Coding Session',
    description: 'Log your first coding session.',
    category: ACHIEVEMENT_CATEGORIES.CODING,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'code',
    metric: 'coding_sessions_count',
    threshold: 1,
    unit: 'session'
  },
  {
    key: 'coding_sessions_10',
    title: '10 Coding Sessions',
    description: 'Log 10 coding sessions.',
    category: ACHIEVEMENT_CATEGORIES.CODING,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'code',
    metric: 'coding_sessions_count',
    threshold: 10,
    unit: 'sessions'
  },
  {
    key: 'coding_sessions_25',
    title: '25 Coding Sessions',
    description: 'Log 25 coding sessions.',
    category: ACHIEVEMENT_CATEGORIES.CODING,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'code',
    metric: 'coding_sessions_count',
    threshold: 25,
    unit: 'sessions'
  },
  {
    key: 'coding_sessions_50',
    title: '50 Coding Sessions',
    description: 'Log 50 coding sessions.',
    category: ACHIEVEMENT_CATEGORIES.CODING,
    tier: ACHIEVEMENT_TIERS.GOLD,
    icon: 'code',
    metric: 'coding_sessions_count',
    threshold: 50,
    unit: 'sessions'
  },
  {
    key: 'coding_problems_100',
    title: '100 Problems Solved',
    description: 'Solve 100 coding or DSA problems.',
    category: ACHIEVEMENT_CATEGORIES.CODING,
    tier: ACHIEVEMENT_TIERS.MILESTONE,
    icon: 'terminal',
    metric: 'coding_problems_total',
    threshold: 100,
    unit: 'problems'
  },
  {
    key: 'coding_streak_7',
    title: '7-Day Coding Streak',
    description: 'Code for 7 consecutive days.',
    category: ACHIEVEMENT_CATEGORIES.CODING,
    tier: ACHIEVEMENT_TIERS.MILESTONE,
    icon: 'flame',
    metric: 'coding_streak_days',
    threshold: 7,
    unit: 'days'
  },

  // ---------------------------------------------------------------------------
  // FITNESS (8 achievements)
  // ---------------------------------------------------------------------------
  {
    key: 'fitness_workouts_1',
    title: 'First Workout',
    description: 'Complete and log your first workout session.',
    category: ACHIEVEMENT_CATEGORIES.FITNESS,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'activity',
    metric: 'workout_sessions_count',
    threshold: 1,
    unit: 'workout'
  },
  {
    key: 'fitness_workouts_10',
    title: '10 Workouts',
    description: 'Complete 10 workout sessions.',
    category: ACHIEVEMENT_CATEGORIES.FITNESS,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'activity',
    metric: 'workout_sessions_count',
    threshold: 10,
    unit: 'workouts'
  },
  {
    key: 'fitness_workouts_25',
    title: '25 Workouts',
    description: 'Complete 25 workout sessions.',
    category: ACHIEVEMENT_CATEGORIES.FITNESS,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'activity',
    metric: 'workout_sessions_count',
    threshold: 25,
    unit: 'workouts'
  },
  {
    key: 'fitness_workouts_50',
    title: '50 Workouts',
    description: 'Complete 50 workout sessions.',
    category: ACHIEVEMENT_CATEGORIES.FITNESS,
    tier: ACHIEVEMENT_TIERS.GOLD,
    icon: 'activity',
    metric: 'workout_sessions_count',
    threshold: 50,
    unit: 'workouts'
  },
  {
    key: 'fitness_hours_10',
    title: '10 Training Hours',
    description: 'Log 10 total hours (600 minutes) of workout training.',
    category: ACHIEVEMENT_CATEGORIES.FITNESS,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'clock',
    metric: 'workout_minutes_total',
    threshold: 600,
    unit: 'minutes'
  },
  {
    key: 'fitness_pr_1',
    title: 'First Personal Record',
    description: 'Achieve your first exercise Personal Record.',
    category: ACHIEVEMENT_CATEGORIES.FITNESS,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'award',
    metric: 'personal_records_count',
    threshold: 1,
    unit: 'PR'
  },
  {
    key: 'fitness_pr_5',
    title: '5 Personal Records',
    description: 'Set Personal Records across 5 different exercises.',
    category: ACHIEVEMENT_CATEGORIES.FITNESS,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'award',
    metric: 'personal_records_count',
    threshold: 5,
    unit: 'PRs'
  },
  {
    key: 'fitness_pr_10',
    title: '10 Personal Records',
    description: 'Set Personal Records across 10 different exercises.',
    category: ACHIEVEMENT_CATEGORIES.FITNESS,
    tier: ACHIEVEMENT_TIERS.GOLD,
    icon: 'award',
    metric: 'personal_records_count',
    threshold: 10,
    unit: 'PRs'
  },

  // ---------------------------------------------------------------------------
  // GOALS (4 achievements)
  // ---------------------------------------------------------------------------
  {
    key: 'goals_created_1',
    title: 'First Goal Created',
    description: 'Set and commit to your first target goal.',
    category: ACHIEVEMENT_CATEGORIES.GOALS,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'target',
    metric: 'goals_created_count',
    threshold: 1,
    unit: 'goal'
  },
  {
    key: 'goals_completed_1',
    title: 'First Goal Completed',
    description: 'Reach 100% completion on a target goal.',
    category: ACHIEVEMENT_CATEGORIES.GOALS,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'check-circle',
    metric: 'goals_completed_count',
    threshold: 1,
    unit: 'goal'
  },
  {
    key: 'goals_completed_5',
    title: '5 Goals Completed',
    description: 'Successfully accomplish 5 goals.',
    category: ACHIEVEMENT_CATEGORIES.GOALS,
    tier: ACHIEVEMENT_TIERS.GOLD,
    icon: 'check-circle',
    metric: 'goals_completed_count',
    threshold: 5,
    unit: 'goals'
  },
  {
    key: 'goals_completed_10',
    title: '10 Goals Completed',
    description: 'Successfully accomplish 10 goals.',
    category: ACHIEVEMENT_CATEGORIES.GOALS,
    tier: ACHIEVEMENT_TIERS.MILESTONE,
    icon: 'check-circle',
    metric: 'goals_completed_count',
    threshold: 10,
    unit: 'goals'
  },

  // ---------------------------------------------------------------------------
  // TASKS & HABITS (5 achievements)
  // ---------------------------------------------------------------------------
  {
    key: 'tasks_completed_1',
    title: 'First Task Completed',
    description: 'Check off your first completed task.',
    category: ACHIEVEMENT_CATEGORIES.TASKS_HABITS,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'check-square',
    metric: 'tasks_completed_count',
    threshold: 1,
    unit: 'task'
  },
  {
    key: 'tasks_completed_50',
    title: '50 Tasks Completed',
    description: 'Complete 50 tasks.',
    category: ACHIEVEMENT_CATEGORIES.TASKS_HABITS,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'check-square',
    metric: 'tasks_completed_count',
    threshold: 50,
    unit: 'tasks'
  },
  {
    key: 'tasks_completed_100',
    title: '100 Tasks Completed',
    description: 'Complete 100 tasks.',
    category: ACHIEVEMENT_CATEGORIES.TASKS_HABITS,
    tier: ACHIEVEMENT_TIERS.GOLD,
    icon: 'check-square',
    metric: 'tasks_completed_count',
    threshold: 100,
    unit: 'tasks'
  },
  {
    key: 'habits_streak_7',
    title: '7-Day Habit Streak',
    description: 'Keep any habit streak active for 7 consecutive days.',
    category: ACHIEVEMENT_CATEGORIES.TASKS_HABITS,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'flame',
    metric: 'habit_streak_days',
    threshold: 7,
    unit: 'days'
  },
  {
    key: 'habits_streak_30',
    title: '30-Day Habit Streak',
    description: 'Maintain a habit streak for 30 consecutive days.',
    category: ACHIEVEMENT_CATEGORIES.TASKS_HABITS,
    tier: ACHIEVEMENT_TIERS.MILESTONE,
    icon: 'zap',
    metric: 'habit_streak_days',
    threshold: 30,
    unit: 'days'
  },

  // ---------------------------------------------------------------------------
  // PRODUCTIVITY (ACTIVE DAYS) (3 achievements)
  // ---------------------------------------------------------------------------
  {
    key: 'active_days_7',
    title: '7 Active Days',
    description: 'Engage with Student Life OS across 7 active calendar days.',
    category: ACHIEVEMENT_CATEGORIES.PRODUCTIVITY,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'calendar',
    metric: 'general_active_days',
    threshold: 7,
    unit: 'days'
  },
  {
    key: 'active_days_14',
    title: '14 Active Days',
    description: 'Engage with Student Life OS across 14 active calendar days.',
    category: ACHIEVEMENT_CATEGORIES.PRODUCTIVITY,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'calendar',
    metric: 'general_active_days',
    threshold: 14,
    unit: 'days'
  },
  {
    key: 'active_days_30',
    title: '30 Active Days',
    description: 'Engage with Student Life OS across 30 active calendar days.',
    category: ACHIEVEMENT_CATEGORIES.PRODUCTIVITY,
    tier: ACHIEVEMENT_TIERS.GOLD,
    icon: 'calendar',
    metric: 'general_active_days',
    threshold: 30,
    unit: 'days'
  },

  // ---------------------------------------------------------------------------
  // NUTRITION (3 achievements)
  // ---------------------------------------------------------------------------
  {
    key: 'nutrition_logs_1',
    title: 'First Food Log',
    description: 'Log your first meal in the nutrition tracker.',
    category: ACHIEVEMENT_CATEGORIES.NUTRITION,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'utensils',
    metric: 'meals_logged_count',
    threshold: 1,
    unit: 'meal'
  },
  {
    key: 'nutrition_days_7',
    title: '7 Nutrition Logging Days',
    description: 'Track your meals on 7 distinct calendar days.',
    category: ACHIEVEMENT_CATEGORIES.NUTRITION,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'utensils',
    metric: 'nutrition_logged_days',
    threshold: 7,
    unit: 'days'
  },
  {
    key: 'nutrition_days_30',
    title: '30 Nutrition Logging Days',
    description: 'Track your meals on 30 distinct calendar days.',
    category: ACHIEVEMENT_CATEGORIES.NUTRITION,
    tier: ACHIEVEMENT_TIERS.GOLD,
    icon: 'utensils',
    metric: 'nutrition_logged_days',
    threshold: 30,
    unit: 'days'
  },

  // ---------------------------------------------------------------------------
  // WEIGHT (2 achievements)
  // ---------------------------------------------------------------------------
  {
    key: 'weight_entries_1',
    title: 'First Weight Entry',
    description: 'Log your first body weight measurement.',
    category: ACHIEVEMENT_CATEGORIES.WEIGHT,
    tier: ACHIEVEMENT_TIERS.BRONZE,
    icon: 'scale',
    metric: 'weight_entries_count',
    threshold: 1,
    unit: 'entry'
  },
  {
    key: 'weight_entries_10',
    title: '10 Weight Entries',
    description: 'Log 10 body weight measurements.',
    category: ACHIEVEMENT_CATEGORIES.WEIGHT,
    tier: ACHIEVEMENT_TIERS.SILVER,
    icon: 'scale',
    metric: 'weight_entries_count',
    threshold: 10,
    unit: 'entries'
  }
];

module.exports = {
  ACHIEVEMENT_TIERS,
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_CATALOG
};
