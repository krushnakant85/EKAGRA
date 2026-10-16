-- Migration 026: Extend email_verification_tokens with purpose and attempts columns for OTP verification
ALTER TABLE email_verification_tokens
    ADD COLUMN purpose VARCHAR(50) NOT NULL DEFAULT 'email_verification',
    ADD COLUMN attempts INT NOT NULL DEFAULT 0;
