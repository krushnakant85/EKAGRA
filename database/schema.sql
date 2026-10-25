-- =============================================================================
-- Student Life OS - MySQL 8+ Database Schema
-- Architecture: Normalized 3NF with Daily Analytics Snapshots
-- Engine: InnoDB | Character Set: utf8mb4 | Collation: utf8mb4_unicode_ci
-- =============================================================================

CREATE DATABASE IF NOT EXISTS student_life_os
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE student_life_os;

-- Disable foreign key checks during schema creation/reset
SET FOREIGN_KEY_CHECKS = 0;

-- -----------------------------------------------------------------------------
-- 1. Users
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS users;
CREATE TABLE users (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    email_verified_at TIMESTAMP NULL,
    university VARCHAR(150) NULL,
    major VARCHAR(100) NULL,
    current_semester TINYINT UNSIGNED NULL,
    target_study_hours_daily DECIMAL(4,2) NOT NULL DEFAULT 4.00,
    target_steps_daily INT UNSIGNED NOT NULL DEFAULT 8000,
    target_calories_daily INT UNSIGNED NOT NULL DEFAULT 2200,
    target_water_ml_daily INT UNSIGNED NOT NULL DEFAULT 3000,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. User Productivity Preferences
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS user_productivity_preferences;
CREATE TABLE user_productivity_preferences (
    user_id BIGINT UNSIGNED PRIMARY KEY,
    is_score_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    study_weight DECIMAL(3,2) NOT NULL DEFAULT 0.35,
    coding_weight DECIMAL(3,2) NOT NULL DEFAULT 0.25,
    habits_weight DECIMAL(3,2) NOT NULL DEFAULT 0.20,
    tasks_weight DECIMAL(3,2) NOT NULL DEFAULT 0.10,
    fitness_weight DECIMAL(3,2) NOT NULL DEFAULT 0.10,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_pref_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. Subjects
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS subjects;
CREATE TABLE subjects (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20) NULL,
    color_hex VARCHAR(7) NULL,
    target_hours_per_week DECIMAL(4,2) NOT NULL DEFAULT 5.00,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_subjects_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_subjects_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. Study Sessions
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS study_sessions;
CREATE TABLE study_sessions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    subject_id BIGINT UNSIGNED NULL,
    session_type ENUM('pomodoro', 'manual_timer', 'quick_entry') NOT NULL DEFAULT 'quick_entry',
    start_time DATETIME NOT NULL,
    end_time DATETIME NULL,
    duration_minutes INT UNSIGNED NULL,
    paused_duration_minutes INT UNSIGNED NOT NULL DEFAULT 0,
    last_heartbeat_at DATETIME NULL,
    target_duration_minutes INT UNSIGNED NULL,
    status ENUM('active', 'paused', 'completed', 'interrupted', 'cancelled') NOT NULL DEFAULT 'active',
    notes TEXT NULL,
    productivity_rating TINYINT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_study_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_study_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
    INDEX idx_study_user_time (user_id, start_time),
    INDEX idx_study_user_status (user_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4b. Study Session Pauses
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS study_session_pauses;
CREATE TABLE study_session_pauses (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    study_session_id BIGINT UNSIGNED NOT NULL,
    paused_at DATETIME NOT NULL,
    resumed_at DATETIME NULL,
    pause_type ENUM('manual', 'system_interruption') NOT NULL DEFAULT 'manual',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_session_pauses_session FOREIGN KEY (study_session_id) REFERENCES study_sessions(id) ON DELETE CASCADE,
    INDEX idx_study_session_pauses_session (study_session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. Coding Logs
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS coding_logs;
CREATE TABLE coding_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    platform VARCHAR(50) NOT NULL,
    topic_tag VARCHAR(50) NULL,
    problems_solved SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    easy_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    medium_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    hard_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    time_spent_minutes INT UNSIGNED NOT NULL,
    log_date DATE NOT NULL,
    notes TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_coding_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_coding_user_date (user_id, log_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 6. Habits
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS habits;
CREATE TABLE habits (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(100) NOT NULL,
    frequency ENUM('daily', 'weekdays', 'weekly') NOT NULL DEFAULT 'daily',
    target_days_per_week TINYINT UNSIGNED NOT NULL DEFAULT 7,
    icon VARCHAR(50) NOT NULL DEFAULT 'check-circle',
    color_hex VARCHAR(7) NULL,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_habits_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_habits_user_archive (user_id, is_archived)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 7. Habit Logs
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS habit_logs;
CREATE TABLE habit_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    habit_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    log_date DATE NOT NULL,
    status ENUM('completed', 'missed', 'skipped') NOT NULL DEFAULT 'completed',
    notes VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_habit_date UNIQUE (habit_id, log_date),
    CONSTRAINT fk_habit_logs_habit FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE,
    CONSTRAINT fk_habit_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_habit_logs_user_date (user_id, log_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 8. Tasks
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS tasks;
CREATE TABLE tasks (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(255) NOT NULL,
    category ENUM('academic', 'coding', 'fitness', 'personal', 'admin') NOT NULL DEFAULT 'academic',
    priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
    status ENUM('todo', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'todo',
    due_date DATETIME NULL,
    completed_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tasks_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_tasks_user_status_due (user_id, status, due_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 9. Goals (Activity-Linked and Manual)
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS goals;
CREATE TABLE goals (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(200) NOT NULL,
    category ENUM('academic', 'coding', 'fitness', 'nutrition', 'habit', 'general') NOT NULL,
    tracking_type ENUM('automatic', 'manual') NOT NULL DEFAULT 'automatic',
    metric_source ENUM(
        'study_hours_total',
        'study_hours_subject',
        'dsa_problems_total',
        'coding_hours_total',
        'workout_sessions_count',
        'muscle_sets_count',
        'step_count_total',
        'habit_completion_count',
        'weight_target',
        'manual_checkpoint',
        'exercise_weight_target'
    ) NOT NULL,
    filter_entity_id BIGINT UNSIGNED NULL,
    target_value DECIMAL(10,2) NOT NULL,
    cached_current_value DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    unit VARCHAR(30) NOT NULL,
    start_date DATE NOT NULL,
    target_date DATE NOT NULL,
    status ENUM('active', 'completed', 'paused', 'abandoned') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_goals_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_goals_user_status (user_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 10. Goal Milestones
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS goal_milestones;
CREATE TABLE goal_milestones (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    goal_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(150) NOT NULL,
    target_value DECIMAL(10,2) NOT NULL,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at DATETIME NULL,
    CONSTRAINT fk_milestones_goal FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE,
    INDEX idx_milestones_goal (goal_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 11. Muscle Groups
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS muscle_groups;
CREATE TABLE muscle_groups (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    body_region ENUM('upper_push', 'upper_pull', 'legs', 'core', 'full_body') NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 12. Exercises
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS exercises;
CREATE TABLE exercises (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    primary_muscle_group_id INT UNSIGNED NOT NULL,
    secondary_muscle_group_id INT UNSIGNED NULL,
    equipment_type ENUM('barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'other') NOT NULL DEFAULT 'barbell',
    is_custom BOOLEAN NOT NULL DEFAULT FALSE,
    created_by_user_id BIGINT UNSIGNED NULL,
    CONSTRAINT fk_exercise_primary_muscle FOREIGN KEY (primary_muscle_group_id) REFERENCES muscle_groups(id),
    CONSTRAINT fk_exercise_secondary_muscle FOREIGN KEY (secondary_muscle_group_id) REFERENCES muscle_groups(id),
    CONSTRAINT fk_exercise_creator FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_exercises_primary (primary_muscle_group_id),
    INDEX idx_exercises_user (created_by_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 13. Workouts
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS workouts;
CREATE TABLE workouts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(100) NOT NULL,
    workout_type ENUM('strength', 'cardio', 'calisthenics', 'sports') NOT NULL DEFAULT 'strength',
    duration_minutes INT UNSIGNED NOT NULL,
    calories_burned SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    performed_at DATETIME NOT NULL,
    notes TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_workouts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_workouts_user_time (user_id, performed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 14. Workout Exercises
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS workout_exercises;
CREATE TABLE workout_exercises (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    workout_id BIGINT UNSIGNED NOT NULL,
    exercise_id BIGINT UNSIGNED NOT NULL,
    set_number TINYINT UNSIGNED NOT NULL,
    reps SMALLINT UNSIGNED NOT NULL,
    weight_kg DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    rpe TINYINT UNSIGNED NULL,
    CONSTRAINT fk_we_workout FOREIGN KEY (workout_id) REFERENCES workouts(id) ON DELETE CASCADE,
    CONSTRAINT fk_we_exercise FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE,
    INDEX idx_we_workout_exercise (workout_id, exercise_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 15. Foods (Nutritional Catalog)
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS foods;
CREATE TABLE foods (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    brand VARCHAR(100) NULL,
    category VARCHAR(50) NULL DEFAULT NULL,
    serving_unit ENUM('g', 'ml', 'piece', 'scoop', 'cup') NOT NULL DEFAULT 'g',
    serving_quantity DECIMAL(6,2) NOT NULL DEFAULT 100.00,
    calories_per_serving DECIMAL(6,2) NOT NULL,
    protein_g_per_serving DECIMAL(5,2) NOT NULL,
    carbs_g_per_serving DECIMAL(5,2) NOT NULL,
    fat_g_per_serving DECIMAL(5,2) NOT NULL,
    fiber_g_per_serving DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    is_custom BOOLEAN NOT NULL DEFAULT FALSE,
    created_by_user_id BIGINT UNSIGNED NULL,
    CONSTRAINT fk_foods_creator FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_foods_name (name),
    INDEX idx_foods_category (category),
    INDEX idx_foods_user (created_by_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 15b. Food Aliases (Transliterations & Regional Indian Names)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS food_aliases (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    food_id BIGINT UNSIGNED NOT NULL,
    alias VARCHAR(100) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_food_aliases_food FOREIGN KEY (food_id) REFERENCES foods(id) ON DELETE CASCADE,
    UNIQUE KEY uq_food_alias (food_id, alias),
    INDEX idx_food_aliases_alias (alias)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 16. Meals
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS meals;
CREATE TABLE meals (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    meal_type ENUM('breakfast', 'lunch', 'dinner', 'snack') NOT NULL,
    consumed_at DATETIME NOT NULL,
    total_calories DECIMAL(7,2) NOT NULL DEFAULT 0.00,
    total_protein_g DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    total_carbs_g DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    total_fat_g DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    total_fiber_g DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    notes VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_meals_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_meals_user_time (user_id, consumed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 17. Meal Items
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS meal_items;
CREATE TABLE meal_items (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    meal_id BIGINT UNSIGNED NOT NULL,
    food_id BIGINT UNSIGNED NOT NULL,
    quantity DECIMAL(6,2) NOT NULL,
    calculated_calories DECIMAL(6,2) NOT NULL,
    calculated_protein_g DECIMAL(5,2) NOT NULL,
    calculated_carbs_g DECIMAL(5,2) NOT NULL,
    calculated_fat_g DECIMAL(5,2) NOT NULL,
    calculated_fiber_g DECIMAL(5,2) NOT NULL,
    CONSTRAINT fk_meal_items_meal FOREIGN KEY (meal_id) REFERENCES meals(id) ON DELETE CASCADE,
    CONSTRAINT fk_meal_items_food FOREIGN KEY (food_id) REFERENCES foods(id) ON DELETE RESTRICT,
    INDEX idx_meal_items_meal (meal_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 17b. Meal Idempotency
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS meal_idempotency;
CREATE TABLE meal_idempotency (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL,
    meal_id BIGINT UNSIGNED NOT NULL,
    request_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_meal_idemp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_meal_idemp_meal FOREIGN KEY (meal_id) REFERENCES meals(id) ON DELETE CASCADE,
    UNIQUE KEY uq_meal_idemp_user_key (user_id, idempotency_key),
    INDEX idx_meal_idemp_key (idempotency_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 18. Daily Metrics (Steps, Weight, Water, Sleep, Mood)
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS daily_metrics;
CREATE TABLE daily_metrics (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    metric_date DATE NOT NULL,
    step_count INT UNSIGNED NOT NULL DEFAULT 0,
    weight_kg DECIMAL(5,2) NULL,
    water_intake_ml INT UNSIGNED NOT NULL DEFAULT 0,
    sleep_hours DECIMAL(4,2) NULL,
    energy_level TINYINT UNSIGNED NULL,
    mood TINYINT UNSIGNED NULL,
    notes TEXT NULL,
    CONSTRAINT uk_user_metric_date UNIQUE (user_id, metric_date),
    CONSTRAINT fk_daily_metrics_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_metrics_user_date (user_id, metric_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 19. Daily Analytics Snapshots (Pre-calculated Rollups)
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS daily_analytics_snapshots;
CREATE TABLE daily_analytics_snapshots (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    snapshot_date DATE NOT NULL,
    study_minutes_total INT UNSIGNED NOT NULL DEFAULT 0,
    coding_minutes_total INT UNSIGNED NOT NULL DEFAULT 0,
    dsa_problems_total SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    tasks_completed_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    habits_completed_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    habits_total_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    step_count_total INT UNSIGNED NOT NULL DEFAULT 0,
    workout_minutes_total INT UNSIGNED NOT NULL DEFAULT 0,
    calories_consumed DECIMAL(7,2) NOT NULL DEFAULT 0.00,
    calories_burned INT UNSIGNED NOT NULL DEFAULT 0,
    protein_consumed_g DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    carbs_consumed_g DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    fat_consumed_g DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    fiber_consumed_g DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    calculated_productivity_score DECIMAL(5,2) NULL,
    calculated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uk_user_snapshot UNIQUE (user_id, snapshot_date),
    CONSTRAINT fk_snapshot_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_snapshot_user_date (user_id, snapshot_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 20. Activity Timeline
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS activity_timeline;
CREATE TABLE activity_timeline (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    activity_type ENUM('study', 'coding', 'habit', 'task', 'workout', 'meal', 'goal_milestone') NOT NULL,
    reference_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(150) NOT NULL,
    summary VARCHAR(255) NOT NULL,
    timestamp DATETIME NOT NULL,
    CONSTRAINT fk_timeline_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_timeline_user_time (user_id, timestamp DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Re-enable foreign key checks

-- -----------------------------------------------------------------------------
-- 21. Workout Templates
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS template_exercises;
DROP TABLE IF EXISTS workout_templates;

CREATE TABLE workout_templates (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(100) NOT NULL,
    description TEXT NULL,
    workout_type ENUM('strength', 'cardio', 'calisthenics', 'sports') NOT NULL DEFAULT 'strength',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_templates_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_templates_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE template_exercises (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    template_id BIGINT UNSIGNED NOT NULL,
    exercise_id BIGINT UNSIGNED NOT NULL,
    order_index INT UNSIGNED NOT NULL DEFAULT 0,
    target_sets TINYINT UNSIGNED NOT NULL DEFAULT 3,
    target_reps_min SMALLINT UNSIGNED NULL,
    target_reps_max SMALLINT UNSIGNED NULL,
    target_weight_kg DECIMAL(5,2) NULL,
    target_rpe TINYINT UNSIGNED NULL,
    CONSTRAINT fk_te_template FOREIGN KEY (template_id) REFERENCES workout_templates(id) ON DELETE CASCADE,
    CONSTRAINT fk_te_exercise FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    purpose VARCHAR(50) NOT NULL DEFAULT 'email_verification',
    attempts INT NOT NULL DEFAULT 0,
    INDEX idx_user_id (user_id),
    INDEX idx_token_hash (token_hash),
    CONSTRAINT fk_email_verification_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pending_registrations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    otp_hash VARCHAR(64) NOT NULL,
    otp_expires_at DATETIME NOT NULL,
    otp_attempts INT NOT NULL DEFAULT 0,
    otp_verified_at DATETIME NULL DEFAULT NULL,
    password_setup_token_hash VARCHAR(64) NULL DEFAULT NULL,
    password_setup_expires_at DATETIME NULL DEFAULT NULL,
    status ENUM('pending_otp', 'otp_verified', 'completed', 'expired') NOT NULL DEFAULT 'pending_otp',
    last_otp_sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_pending_email (email),
    INDEX idx_pending_setup_token (password_setup_token_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
