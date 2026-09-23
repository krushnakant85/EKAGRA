-- =============================================================================
-- Migration: 007_coding_tracker.sql
-- Description: Expand platform column in coding_logs from ENUM to VARCHAR(50)
--              to support LeetCode, CodeChef, HackerRank, GeeksforGeeks, Codeforces,
--              AtCoder, HackerEarth, Other, and any custom platform.
-- =============================================================================

ALTER TABLE coding_logs
MODIFY COLUMN platform VARCHAR(50) NOT NULL;
