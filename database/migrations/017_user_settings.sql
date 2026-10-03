-- =============================================================================
-- Migration: 017_user_settings.sql
-- Description: User Settings and Preferences (Module 17)
-- =============================================================================

USE student_life_os;

CREATE TABLE IF NOT EXISTS user_settings (
    user_id BIGINT UNSIGNED PRIMARY KEY,
    theme ENUM('system', 'light', 'dark') NOT NULL DEFAULT 'system',
    notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    calendar_default_view ENUM('day', 'week') NOT NULL DEFAULT 'day',
    calendar_week_starts_on ENUM('monday', 'sunday') NOT NULL DEFAULT 'monday',
    learning_default_session_minutes INT UNSIGNED NOT NULL DEFAULT 25,
    learning_default_break_minutes INT UNSIGNED NOT NULL DEFAULT 5,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_user_settings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
