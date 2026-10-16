# Achievements, Streaks & Milestones (Module 21)

## Overview

The **Achievements, Streaks & Milestones** module turns meaningful user activities into visible accomplishments across EKAGRA.

**Core Philosophy:**
`ACTIVITY Ã¢â€ â€™ MILESTONE Ã¢â€ â€™ ACHIEVEMENT Ã¢â€ â€™ MOTIVATION`

This is **not** a generic gamification system:
- **No** arbitrary XP, coins, or virtual currency
- **No** loot boxes or gambling mechanics
- **No** leaderboards or social competition
- **No** fake progress or badge spam
- **100% data-backed**: Every milestone and streak is verified against real historical database records.

---

## 1. Architecture

```
Client Browser (/achievements)
       Ã¢â€â€š  (GET /api/achievements)
       Ã¢â€â€š  (GET /api/achievements/summary)
       Ã¢â€â€š  (GET /api/achievements/streaks)
       Ã¢â€â€š  (POST /api/achievements/reconcile)
       Ã¢â€“Â¼
achievementController.js (User-scoped via req.user.id)
       Ã¢â€â€š
       Ã¢â€“Â¼
achievementService.js (Reconciliation engine, streak evaluation, progress computation)
       Ã¢â€â€š
       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€“Âº streakEngine.js (IST +05:30 deterministic streak algorithm)
       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€“Âº achievements.js (Catalog constants, definitions, thresholds, tiers)
       Ã¢â€â€š
       Ã¢â€“Â¼
achievementRepository.js (Single-pass aggregated queries across all 8 modules)
       Ã¢â€â€š
       Ã¢â€“Â¼
MySQL 8+ Database (`achievements`, `user_achievements` with UNIQUE (user_id, achievement_id))
```

### Components
- **`backend/src/constants/achievements.js`**: Baseline catalog defining all 39 achievements with keys, categories, tiers, metrics, thresholds, and descriptions.
- **`backend/src/utils/streakEngine.js`**: Deterministic streak calculation engine operating in Asia/Kolkata (`+05:30`) IST.
- **`backend/src/repositories/achievementRepository.js`**: Single-pass aggregated query fetching metrics and activity dates across all 8 domains without N+1 patterns.
- **`backend/src/services/achievementService.js`**: Evaluates achievement criteria against user metrics, reconciles historical data safely, and calculates progress.
- **`backend/src/controllers/achievementController.js`**: User-scoped HTTP endpoints.
- **`backend/src/routes/achievement.routes.js`**: Express route definitions protected by `authMiddleware`.
- **`frontend/achievements.html`**: Responsive interface with mastery progress overview, active streaks grid, recently unlocked showcase, category filter pills, and in-app toast notification.
- **`frontend/js/views/achievementsView.js`**: Client-side state manager and dynamic renderer.
- **`frontend/css/pages/achievements.css`**: Design tokens, tier accents (bronze, silver, gold, milestone), glowing borders, streak flame indicators, and responsive media queries.

---

## 2. Achievement Definitions & Baseline Catalog

The catalog consists of **39 achievements** spanning 8 domains:

### Learning (8 Achievements)
1. `learning_first_session`: First Study Session (1 session) [Bronze]
2. `learning_sessions_5`: 5 Study Sessions (5 sessions) [Bronze]
3. `learning_sessions_25`: 25 Study Sessions (25 sessions) [Silver]
4. `learning_sessions_50`: 50 Study Sessions (50 sessions) [Gold]
5. `learning_hours_10`: 10 Hours Learning (600 minutes) [Bronze]
6. `learning_hours_25`: 25 Hours Learning (1,500 minutes) [Silver]
7. `learning_hours_50`: 50 Hours Learning (3,000 minutes) [Gold]
8. `learning_streak_7`: 7-Day Learning Streak (7 consecutive days) [Milestone]

### Coding (6 Achievements)
1. `coding_first_session`: First Coding Session (1 session) [Bronze]
2. `coding_sessions_10`: 10 Coding Sessions (10 sessions) [Bronze]
3. `coding_sessions_25`: 25 Coding Sessions (25 sessions) [Silver]
4. `coding_sessions_50`: 50 Coding Sessions (50 sessions) [Gold]
5. `coding_problems_100`: 100 Coding Problems (100 problems solved) [Gold]
6. `coding_streak_7`: 7-Day Coding Streak (7 consecutive days) [Milestone]

### Fitness & Personal Records (8 Achievements)
1. `fitness_first_workout`: First Workout (1 workout) [Bronze]
2. `fitness_workouts_10`: 10 Workouts (10 workouts) [Bronze]
3. `fitness_workouts_25`: 25 Workouts (25 workouts) [Silver]
4. `fitness_workouts_50`: 50 Workouts (50 workouts) [Gold]
5. `fitness_hours_10`: 10 Training Hours (600 workout minutes) [Bronze]
6. `fitness_first_pr`: First Personal Record (1 PR recorded) [Bronze]
7. `fitness_prs_5`: 5 Personal Records (5 PRs recorded) [Silver]
8. `fitness_prs_10`: 10 Personal Records (10 PRs recorded) [Gold]

### Goals (4 Achievements)
1. `goals_first_created`: First Goal Created (1 goal created) [Bronze]
2. `goals_first_completed`: First Goal Completed (1 goal achieved) [Bronze]
3. `goals_completed_5`: 5 Goals Completed (5 goals achieved) [Silver]
4. `goals_completed_10`: 10 Goals Completed (10 goals achieved) [Gold]

### Tasks & Habits (5 Achievements)
1. `tasks_first_completed`: First Task Completed (1 task) [Bronze]
2. `tasks_completed_50`: 50 Tasks Completed (50 tasks) [Silver]
3. `tasks_completed_100`: 100 Tasks Completed (100 tasks) [Gold]
4. `habits_streak_7`: 7-Day Habit Streak (7 consecutive days) [Silver]
5. `habits_streak_30`: 30-Day Habit Streak (30 consecutive days) [Milestone]

### Productivity & Consistency (3 Achievements)
1. `active_days_7`: 7 Active Days (7 lifetime active calendar days) [Bronze]
2. `active_days_14`: 14 Active Days (14 lifetime active calendar days) [Silver]
3. `active_days_30`: 30 Active Days (30 lifetime active calendar days) [Gold]

### Nutrition (3 Achievements)
1. `nutrition_first_log`: First Food Log (1 meal logged) [Bronze]
2. `nutrition_logging_days_7`: 7 Nutrition Logging Days (7 active food logging days) [Silver]
3. `nutrition_logging_days_30`: 30 Nutrition Logging Days (30 active food logging days) [Milestone]

### Weight (2 Achievements)
1. `weight_first_entry`: First Weight Entry (1 weight check-in) [Bronze]
2. `weight_entries_10`: 10 Weight Entries (10 weight check-ins) [Silver]

---

## 3. Streak Calculation Engine

A streak represents **consecutive application-calendar days** containing qualified activity.

### Rules & Edge Cases:
1. **Timezone Awareness**: All UTC timestamps are transformed to Asia/Kolkata (`+05:30`) IST before grouping by day.
   - Example: `2026-10-07 18:29:59 UTC` = `2026-10-07 23:59:59 IST` (belongs to Oct 7).
   - Example: `2026-10-07 18:30:00 UTC` = `2026-10-08 00:00:00 IST` (belongs to Oct 8).
2. **Duplicate Activities**: Multiple activities on the same calendar day count as **1 active day**, never multiple streak days.
3. **Midnight Grace Period**:
   - If yesterday was active and today has no activity yet, the active streak remains intact during the current day (`activeToday = false`).
   - Copy provides non-manipulative guidance: *"Study today to keep your streak alive."*
   - Only after today concludes without activity does the streak break and reset to 0.
4. **No Shaming / Guilt**: When a streak is broken, the UI neutrally displays: *"Your previous streak was X days."*

---

## 4. Personal Record (PR) Integration

PR milestones reuse the existing fitness PR calculation engine from `fitnessRepository.getPersonalRecords(userId)`:
- Only genuine PRs recognized by the fitness module are counted.
- Arbitrary heavy sets that do not exceed the historical personal best for an exercise are excluded.

---

## 5. Persistence & Database Schema

Migration `022_achievements.sql`:

```sql
-- Achievement catalog definitions
CREATE TABLE IF NOT EXISTS achievements (
    id INT AUTO_INCREMENT PRIMARY KEY,
    `key` VARCHAR(100) NOT NULL UNIQUE,
    title VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(50) NOT NULL,
    tier VARCHAR(20) NOT NULL DEFAULT 'bronze',
    icon VARCHAR(50) DEFAULT NULL,
    threshold INT NOT NULL DEFAULT 1,
    metric VARCHAR(50) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Persisted user unlocks
CREATE TABLE IF NOT EXISTS user_achievements (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    achievement_id INT NOT NULL,
    unlocked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    progress_snapshot INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ua_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_ua_achievement FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE,
    UNIQUE KEY uq_user_achievement (user_id, achievement_id)
);
```

---

## 6. Historical Reconciliation

The reconciliation process (`reconcileUserAchievements(userId)`) guarantees:
1. **Historical Recognition**: Evaluates all past tracking records since account creation. Users with pre-existing data unlock qualified achievements automatically upon first access.
2. **Idempotency & Duplicate Prevention**: The `UNIQUE KEY (user_id, achievement_id)` constraint combined with `INSERT IGNORE` ensures achievements are unlocked exactly once.
3. **Snapshot Preservation**: Previously unlocked milestones retain their original `unlocked_at` timestamp and status.

---

## 7. Performance Considerations

- **Single-Pass Aggregation**: `achievementRepository.getAggregatedUserMetrics` executes a single multi-subquery SQL statement returning counts and durations across all 8 modules in milliseconds.
- **In-Memory Rule Evaluation**: The service evaluates 39 achievement definitions against the aggregated metrics in memory, eliminating N+1 database queries.
- **Target Response Time**: GET `/api/achievements` and `/api/achievements/summary` execute in < 25ms under standard database loads.

---

## 8. Adding a New Achievement

To introduce a new milestone:
1. Add the definition to `backend/src/constants/achievements.js` with a unique key, category, tier, metric name, and threshold.
2. Add an insert entry to the next database migration or seed file.
3. If introducing a new metric, add the corresponding aggregation expression to `getAggregatedUserMetrics` or `getUserActivityDates` in `achievementRepository.js`.
4. Add a test case to `backend/tests/achievements.test.js` validating the threshold transition (e.g. N-1 locked, N unlocked).
