-- =============================================================================
-- Migration: 022_achievements.sql
-- Description: Achievements, Streaks & Milestones (Module 21)
-- Engine: InnoDB | Character Set: utf8mb4 | Collation: utf8mb4_unicode_ci
-- =============================================================================

USE student_life_os;

-- 1. Create Achievements Catalog Table
CREATE TABLE IF NOT EXISTS achievements (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    `key` VARCHAR(80) NOT NULL UNIQUE,
    title VARCHAR(120) NOT NULL,
    description VARCHAR(255) NOT NULL,
    category ENUM('learning', 'coding', 'fitness', 'goals', 'tasks_habits', 'productivity', 'nutrition', 'weight') NOT NULL,
    tier ENUM('bronze', 'silver', 'gold', 'milestone') NOT NULL DEFAULT 'bronze',
    icon VARCHAR(50) NOT NULL DEFAULT 'trophy',
    metric VARCHAR(80) NOT NULL,
    threshold INT UNSIGNED NOT NULL DEFAULT 1,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_achievements_cat (category, is_active),
    INDEX idx_achievements_metric (metric)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Create User Achievements State Table
CREATE TABLE IF NOT EXISTS user_achievements (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    achievement_id BIGINT UNSIGNED NOT NULL,
    unlocked_at DATETIME NOT NULL,
    progress_snapshot JSON NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_user_achievement UNIQUE (user_id, achievement_id),
    CONSTRAINT fk_ua_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_ua_achievement FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE,
    INDEX idx_ua_user_unlocked (user_id, unlocked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Seed Initial Achievement Catalog (39 Achievements)
INSERT INTO achievements (`key`, title, description, category, tier, icon, metric, threshold, is_active)
VALUES
    -- LEARNING
    ('learning_sessions_1', 'First Study Session', 'Complete your first tracked study session.', 'learning', 'bronze', 'book-open', 'study_sessions_count', 1, TRUE),
    ('learning_sessions_5', '5 Study Sessions', 'Complete 5 tracked study sessions.', 'learning', 'bronze', 'book-open', 'study_sessions_count', 5, TRUE),
    ('learning_sessions_25', '25 Study Sessions', 'Complete 25 tracked study sessions.', 'learning', 'silver', 'book-open', 'study_sessions_count', 25, TRUE),
    ('learning_sessions_50', '50 Study Sessions', 'Complete 50 tracked study sessions.', 'learning', 'gold', 'book-open', 'study_sessions_count', 50, TRUE),
    ('learning_hours_10', '10 Hours Learning', 'Complete 10 tracked hours (600 minutes) of learning.', 'learning', 'bronze', 'clock', 'study_minutes_total', 600, TRUE),
    ('learning_hours_25', '25 Hours Learning', 'Complete 25 tracked hours (1500 minutes) of learning.', 'learning', 'silver', 'clock', 'study_minutes_total', 1500, TRUE),
    ('learning_hours_50', '50 Hours Learning', 'Complete 50 tracked hours (3000 minutes) of learning.', 'learning', 'gold', 'clock', 'study_minutes_total', 3000, TRUE),
    ('learning_streak_7', '7-Day Learning Streak', 'Maintain a study streak for 7 consecutive days.', 'learning', 'milestone', 'flame', 'learning_streak_days', 7, TRUE),

    -- CODING
    ('coding_sessions_1', 'First Coding Session', 'Log your first coding session.', 'coding', 'bronze', 'code', 'coding_sessions_count', 1, TRUE),
    ('coding_sessions_10', '10 Coding Sessions', 'Log 10 coding sessions.', 'coding', 'bronze', 'code', 'coding_sessions_count', 10, TRUE),
    ('coding_sessions_25', '25 Coding Sessions', 'Log 25 coding sessions.', 'coding', 'silver', 'code', 'coding_sessions_count', 25, TRUE),
    ('coding_sessions_50', '50 Coding Sessions', 'Log 50 coding sessions.', 'coding', 'gold', 'code', 'coding_sessions_count', 50, TRUE),
    ('coding_problems_100', '100 Problems Solved', 'Solve 100 coding or DSA problems.', 'coding', 'milestone', 'terminal', 'coding_problems_total', 100, TRUE),
    ('coding_streak_7', '7-Day Coding Streak', 'Code for 7 consecutive days.', 'coding', 'milestone', 'flame', 'coding_streak_days', 7, TRUE),

    -- FITNESS
    ('fitness_workouts_1', 'First Workout', 'Complete and log your first workout session.', 'fitness', 'bronze', 'activity', 'workout_sessions_count', 1, TRUE),
    ('fitness_workouts_10', '10 Workouts', 'Complete 10 workout sessions.', 'fitness', 'bronze', 'activity', 'workout_sessions_count', 10, TRUE),
    ('fitness_workouts_25', '25 Workouts', 'Complete 25 workout sessions.', 'fitness', 'silver', 'activity', 'workout_sessions_count', 25, TRUE),
    ('fitness_workouts_50', '50 Workouts', 'Complete 50 workout sessions.', 'fitness', 'gold', 'activity', 'workout_sessions_count', 50, TRUE),
    ('fitness_hours_10', '10 Training Hours', 'Log 10 total hours (600 minutes) of workout training.', 'fitness', 'silver', 'clock', 'workout_minutes_total', 600, TRUE),
    ('fitness_pr_1', 'First Personal Record', 'Achieve your first exercise Personal Record.', 'fitness', 'bronze', 'award', 'personal_records_count', 1, TRUE),
    ('fitness_pr_5', '5 Personal Records', 'Set Personal Records across 5 different exercises.', 'fitness', 'silver', 'award', 'personal_records_count', 5, TRUE),
    ('fitness_pr_10', '10 Personal Records', 'Set Personal Records across 10 different exercises.', 'fitness', 'gold', 'award', 'personal_records_count', 10, TRUE),

    -- GOALS
    ('goals_created_1', 'First Goal Created', 'Set and commit to your first target goal.', 'goals', 'bronze', 'target', 'goals_created_count', 1, TRUE),
    ('goals_completed_1', 'First Goal Completed', 'Reach 100% completion on a target goal.', 'goals', 'silver', 'check-circle', 'goals_completed_count', 1, TRUE),
    ('goals_completed_5', '5 Goals Completed', 'Successfully accomplish 5 goals.', 'goals', 'gold', 'check-circle', 'goals_completed_count', 5, TRUE),
    ('goals_completed_10', '10 Goals Completed', 'Successfully accomplish 10 goals.', 'goals', 'milestone', 'check-circle', 'goals_completed_count', 10, TRUE),

    -- TASKS & HABITS
    ('tasks_completed_1', 'First Task Completed', 'Check off your first completed task.', 'tasks_habits', 'bronze', 'check-square', 'tasks_completed_count', 1, TRUE),
    ('tasks_completed_50', '50 Tasks Completed', 'Complete 50 tasks.', 'tasks_habits', 'silver', 'check-square', 'tasks_completed_count', 50, TRUE),
    ('tasks_completed_100', '100 Tasks Completed', 'Complete 100 tasks.', 'tasks_habits', 'gold', 'check-square', 'tasks_completed_count', 100, TRUE),
    ('habits_streak_7', '7-Day Habit Streak', 'Keep any habit streak active for 7 consecutive days.', 'tasks_habits', 'silver', 'flame', 'habit_streak_days', 7, TRUE),
    ('habits_streak_30', '30-Day Habit Streak', 'Maintain a habit streak for 30 consecutive days.', 'tasks_habits', 'milestone', 'zap', 'habit_streak_days', 30, TRUE),

    -- PRODUCTIVITY (ACTIVE DAYS)
    ('active_days_7', '7 Active Days', 'Engage with Student Life OS across 7 active calendar days.', 'productivity', 'bronze', 'calendar', 'general_active_days', 7, TRUE),
    ('active_days_14', '14 Active Days', 'Engage with Student Life OS across 14 active calendar days.', 'productivity', 'silver', 'calendar', 'general_active_days', 14, TRUE),
    ('active_days_30', '30 Active Days', 'Engage with Student Life OS across 30 active calendar days.', 'productivity', 'gold', 'calendar', 'general_active_days', 30, TRUE),

    -- NUTRITION
    ('nutrition_logs_1', 'First Food Log', 'Log your first meal in the nutrition tracker.', 'nutrition', 'bronze', 'utensils', 'meals_logged_count', 1, TRUE),
    ('nutrition_days_7', '7 Nutrition Logging Days', 'Track your meals on 7 distinct calendar days.', 'nutrition', 'silver', 'utensils', 'nutrition_logged_days', 7, TRUE),
    ('nutrition_days_30', '30 Nutrition Logging Days', 'Track your meals on 30 distinct calendar days.', 'nutrition', 'gold', 'utensils', 'nutrition_logged_days', 30, TRUE),

    -- WEIGHT
    ('weight_entries_1', 'First Weight Entry', 'Log your first body weight measurement.', 'weight', 'bronze', 'scale', 'weight_entries_count', 1, TRUE),
    ('weight_entries_10', '10 Weight Entries', 'Log 10 body weight measurements.', 'weight', 'silver', 'scale', 'weight_entries_count', 10, TRUE)
ON DUPLICATE KEY UPDATE
    title = VALUES(title),
    description = VALUES(description),
    category = VALUES(category),
    tier = VALUES(tier),
    icon = VALUES(icon),
    metric = VALUES(metric),
    threshold = VALUES(threshold),
    is_active = VALUES(is_active);
