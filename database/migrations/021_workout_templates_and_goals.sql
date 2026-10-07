CREATE TABLE IF NOT EXISTS workout_templates (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(100) NOT NULL,
    description TEXT NULL,
    workout_type ENUM('strength', 'cardio', 'calisthenics', 'sports') NOT NULL DEFAULT 'strength',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_templates_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_templates_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS template_exercises (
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

-- Add new goal metric types for progressive overload
ALTER TABLE goals MODIFY COLUMN metric_source ENUM(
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
) NOT NULL;
