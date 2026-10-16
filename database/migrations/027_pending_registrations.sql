-- =============================================================================
-- Migration 027: Pending Registrations Table for Email-First Signup Flow
-- Allows two-step account creation:
-- Step 1: Collect Name & Email -> Send OTP
-- Step 2: Verify 6-digit OTP -> Authorize Password Setup
-- Step 3: Set Password -> Finalize User Account
-- =============================================================================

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
