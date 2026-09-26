-- Migration 014: Personal Activity Timeline Updates
-- Support weight, goal, profile, system activity types
-- Allow NULL for reference_id (for system/manual events)
-- Add event_action for duplicate prevention
-- Add created_at timestamp and composite indexes

ALTER TABLE activity_timeline
    MODIFY COLUMN activity_type ENUM(
        'study',
        'coding',
        'task',
        'habit',
        'workout',
        'meal',
        'weight',
        'goal',
        'goal_milestone',
        'profile',
        'system'
    ) NOT NULL,
    MODIFY COLUMN reference_id BIGINT UNSIGNED NULL,
    MODIFY COLUMN summary TEXT NULL,
    ADD COLUMN event_action ENUM('created', 'completed', 'cancelled', 'reopened', 'recorded', 'updated') NOT NULL DEFAULT 'completed' AFTER reference_id,
    ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER timestamp,
    ADD INDEX idx_timeline_user_type_time (user_id, activity_type, timestamp DESC),
    ADD UNIQUE INDEX uq_timeline_dedup (user_id, activity_type, reference_id, event_action);
