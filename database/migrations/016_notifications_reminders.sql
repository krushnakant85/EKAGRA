-- =============================================================================
-- Migration: 016_notifications_reminders.sql
-- Description: In-App Notifications and Scheduled Reminders (Module 13)
-- Engine: InnoDB | Character Set: utf8mb4 | Collation: utf8mb4_unicode_ci
-- Timestamps: UTC storage
-- =============================================================================

USE student_life_os;

-- 1. Create Reminders Table
CREATE TABLE IF NOT EXISTS reminders (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(150) NOT NULL,
    message TEXT NULL,
    reminder_type VARCHAR(50) NOT NULL DEFAULT 'custom',
    reference_type VARCHAR(50) NULL,
    reference_id BIGINT UNSIGNED NULL,
    scheduled_at TIMESTAMP NOT NULL,
    repeat_type ENUM('none', 'daily', 'weekly') NOT NULL DEFAULT 'none',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_reminders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_reminders_active_scheduled (is_active, scheduled_at),
    INDEX idx_reminders_user_active (user_id, is_active, scheduled_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Create Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    reminder_id BIGINT UNSIGNED NULL,
    title VARCHAR(150) NOT NULL,
    message TEXT NULL,
    notification_type VARCHAR(50) NOT NULL DEFAULT 'reminder',
    reference_type VARCHAR(50) NULL,
    reference_id BIGINT UNSIGNED NULL,
    scheduled_at TIMESTAMP NULL,
    read_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_notifications_reminder FOREIGN KEY (reminder_id) REFERENCES reminders(id) ON DELETE SET NULL,
    UNIQUE KEY uq_notification_reminder_scheduled (reminder_id, scheduled_at),
    INDEX idx_notifications_user_read (user_id, read_at, created_at DESC),
    INDEX idx_notifications_user_created (user_id, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
