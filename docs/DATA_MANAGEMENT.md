# Data Quality, Activity History & Bulk Management (Module 22)

## Overview

The **Data Quality, Activity History & Bulk Management** module gives users a centralized, trustworthy way to inspect historical activity across all domains of EKAGRA, search and filter records, understand provenance, audit data health, identify questionable or duplicate records, and safely manage or delete data.

**Core Philosophy:**
`COLLECT Ã¢â€ â€™ INSPECT Ã¢â€ â€™ VERIFY Ã¢â€ â€™ CORRECT Ã¢â€ â€™ MAINTAIN`

---

## 1. Architecture

```
Client Browser (/history & /data-quality)
       Ã¢â€â€š
       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€“Âº (GET /api/activity-history)
       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€“Âº (GET /api/activity-history/:id)
       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€“Âº (DELETE /api/activity-history/:id)
       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€“Âº (POST /api/activity-history/bulk-delete)
       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€“Âº (GET /api/activity-history/export?format=csv)
       Ã¢â€â€Ã¢â€â‚¬Ã¢â€“Âº (GET /api/data-quality)
       Ã¢â€â€š
       Ã¢â€“Â¼
historyController.js & dataQualityController.js
       Ã¢â€â€š  (Strict User Scoping req.user.id, Parameter Validation)
       Ã¢â€â€š
       Ã¢â€“Â¼
historyService.js & dataQualityService.js
       Ã¢â€â€š  (Bounded Pagination, Normalization, Transparent Scoring, Safe Deletion)
       Ã¢â€â€š
       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€“Âº Domain Services (taskService, studySessionService, nutritionService, weightCaloriesService)
       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€“Âº achievementService.js (Automatic Streak & Milestone Reconciliation)
       Ã¢â€â€š
       Ã¢â€“Â¼
historyRepository.js & dataQualityRepository.js
       Ã¢â€â€š  (Single-pass multi-domain queries, IST conversions, orphan detection)
       Ã¢â€â€š
       Ã¢â€“Â¼
MySQL Database (Asia/Kolkata +05:30 IST)
```

### Components
- **`backend/src/controllers/historyController.js`**: Endpoint controller for history queries, details, deletes, bulk deletion, and export streaming.
- **`backend/src/controllers/dataQualityController.js`**: Endpoint controller for data quality scans.
- **`backend/src/services/historyService.js`**: Bounded pagination (default 25, max 100), composite ID handling (`type:sourceId`), provenance attribution, domain-level cascade deletions, and automatic achievement reconciliation.
- **`backend/src/services/dataQualityService.js`**: Pure deterministic scoring engine, categorizing findings into Duplicates, Suspicious values, Incomplete records, and Orphans.
- **`backend/src/repositories/historyRepository.js`**: Queries `activity_timeline` and 8 underlying source tables (`tasks`, `study_sessions`, `coding_logs`, `workouts`, `meals`, `daily_metrics`, `habit_logs`, `goals`) with IST calendar date conversion (`CONVERT_TZ(timestamp, '+00:00', '+05:30')`).
- **`backend/src/repositories/dataQualityRepository.js`**: Deep validation scans detecting duplicate entries, out-of-range numeric metrics, zero-duration study, empty meals, and timeline orphans.
- **`frontend/history.html` & `frontend/js/views/historyView.js`**: Interactive activity history log with instant keyword search, type dropdown, date range filters, detail modal, single delete, bulk delete bar, and CSV export.
- **`frontend/data-quality.html` & `frontend/js/views/dataQualityView.js`**: Health audit dashboard with transparent score formula, category breakdown cards, actionable findings list, and quick-resolve actions.

---

## 2. Activity History Engine

### Multi-Domain Normalization
All activities are unified under standard schema objects:
```json
{
  "id": "workout:12",
  "type": "workout",
  "displayType": "Workout",
  "title": "Leg Day Strength",
  "description": "Squats & Romanian Deadlifts",
  "timestamp": "2026-10-08T18:30:00.000Z",
  "provenance": "manual_entry",
  "canEdit": true,
  "canDelete": true,
  "editUrl": "/fitness",
  "details": {
    "totalExercises": 4,
    "durationMinutes": 60
  }
}
```

### Supported Domain Types
- `task`: Task completions and assignments
- `study`: Study sessions and focus blocks
- `coding`: GitHub & LeetCode coding logs
- `workout`: Resistance training, cardio, and bodyweight workouts
- `meal`: Nutrition logs and meals
- `weight`: Daily weigh-ins and calorie records
- `habit`: Habit streak check-ins
- `goal`: Goal milestones and targets

### Bounded Pagination & Search
- **Default limit**: 25 records
- **Maximum limit**: 100 records (requests exceeding 100 are rejected with HTTP 400)
- **Timezone handling**: All date filters evaluate using `DATE(CONVERT_TZ(timestamp, '+00:00', '+05:30'))` matching Indian Standard Time.
- **Search fields**: Substrings matched across titles, descriptions, notes, and subjects.

---

## 3. Safe Record Deletion & Reconciliation

Deleting tracked records must never leave corrupt analytics or out-of-sync streaks. EKAGRA enforces safe cascade deletions:

1. **User Isolation**:
   - `DELETE /api/activity-history/:id` parses composite IDs (`${domain}:${sourceId}`).
   - The record is verified to belong strictly to `req.user.id`.
2. **Domain Service Dispatch**:
   - Tasks: delegates to `taskService.deleteTask(id, userId)`
   - Study Sessions: delegates to `studySessionService.deleteSession(id, userId)`
   - Nutrition / Meals: delegates to `nutritionService.deleteMeal(id, userId)`
   - Weight & Calories: delegates to `weightCaloriesService.deleteDailyMetric(id, userId)`
   - Workouts, Coding Logs, Habit Logs: deleted via `historyRepository` with user scope.
   - Associated `activity_timeline` entries are automatically purged.
3. **Automatic Achievement & Streak Reconciliation**:
   - Every single or bulk deletion invokes:
     `await achievementService.reconcileUserAchievements(userId);`
   - Re-evaluates all milestone progress, streak counters, and personal records against the updated dataset.
4. **Bulk Deletion Safeguards**:
   - Batch size capped at **50 items** per request to prevent timeouts.
   - Returns a structured execution report: `{ deletedCount, failedCount, results }`.

---

## 4. Data Quality & Integrity Engine

### Transparent Quality Formula
EKAGRA avoids opaque "black-box" AI estimates. The Health Score uses a 100-point transparent deduction formula:

$$\text{Quality Score} = \max\left(0,\, 100 - (D \times 4 + S \times 5 + I \times 3 + O \times 2)\right)$$

Where:
- $D$ = **Duplicate records count** (Deduction: 4 pts each)
- $S$ = **Suspicious values count** (Deduction: 5 pts each)
- $I$ = **Incomplete records count** (Deduction: 3 pts each)
- $O$ = **Orphaned records count** (Deduction: 2 pts each)

### Honest Zero-Data Handling
If the user has 0 total activities logged:
- `score`: `null`
- `status`: `"insufficient_data"`
- `description`: `"Not enough tracking data to evaluate quality."`

### Rating Tiers
- **90 Ã¢â‚¬â€œ 100**: *Excellent* (Pristine data health)
- **75 Ã¢â‚¬â€œ 89**: *Good* (Minor inconsistencies detected)
- **50 Ã¢â‚¬â€œ 74**: *Needs Attention* (Noticeable duplicate or incomplete entries)
- **< 50**: *Critical Issues* (Multiple severe anomalies or impossible metrics)

### Validation Rules
| Category | Rule / Threshold | Severity |
| :--- | :--- | :--- |
| **Duplicates** | Tasks with identical title created on same IST calendar date | Medium |
| **Duplicates** | Meals logged on same day with identical meal type, items, and calories | Medium |
| **Duplicates** | Multiple weigh-ins logged on same IST calendar date | Medium |
| **Duplicates** | Workouts on same day with identical title and duration | Medium |
| **Suspicious** | Body weight $\le 0\text{ kg}$ or $> 300\text{ kg}$ | High |
| **Suspicious** | Meal calories $< 0\text{ kcal}$ or $> 5000\text{ kcal}$ | High |
| **Suspicious** | Workout exercises with $0$ or negative reps/weight | Medium |
| **Suspicious** | Activity timestamp in the future ($> \text{now}$) | High |
| **Incomplete** | Study sessions with $0$ minutes duration | Low |
| **Incomplete** | Meal entries with blank food items and $0$ calories | Low |
| **Incomplete** | Tasks with empty titles | Medium |
| **Incomplete** | Goals with $0$ or negative target value | Low |
| **Orphans** | `activity_timeline` records pointing to non-existent source rows | Medium |

---

## 5. API Reference

### 1. `GET /api/activity-history`
Query activity history with filters and pagination.

**Query Parameters:**
- `page` *(optional, integer, default 1)*
- `limit` *(optional, integer, default 25, max 100)*
- `type` *(optional, string: task, study, coding, workout, meal, weight, habit, goal)*
- `search` *(optional, string)*
- `startDate` *(optional, string: YYYY-MM-DD)*
- `endDate` *(optional, string: YYYY-MM-DD)*
- `sort` *(optional, string: `desc` or `asc`, default `desc`)*

**Response:**
```json
{
  "success": true,
  "data": {
    "activities": [...],
    "pagination": {
      "total": 42,
      "page": 1,
      "limit": 25,
      "totalPages": 2
    }
  }
}
```

### 2. `GET /api/activity-history/:id`
Fetch complete details for a specific activity, including domain attributes and dependency warnings.

### 3. `DELETE /api/activity-history/:id`
Permanently delete an activity record and automatically reconcile achievements and streaks.

### 4. `POST /api/activity-history/bulk-delete`
Batch delete up to 50 activities.
**Request Body:**
```json
{
  "ids": ["task:14", "meal:8", "workout:5"]
}
```

### 5. `GET /api/activity-history/export`
Stream filtered history as CSV or JSON.
**Query Parameters:**
- `format`: `csv` (default) or `json`
- Supports all filter parameters (`type`, `search`, `startDate`, `endDate`, `sort`)

### 6. `GET /api/data-quality`
Run real-time integrity scan and return quality score, category breakdown, and list of issues.

---

## 6. Verification & Test Coverage

- **Backend Suites**: 31 unit & integration tests in [`backend/tests/historyDataQuality.test.js`](file:///c:/krushnakant/Student-Life-OS/backend/tests/historyDataQuality.test.js) covering pagination bounds, search, timezones, security/user isolation, cascade deletions, batch limits, and scoring formulas.
- **Frontend Suites**: 54 UI & routing assertions in [`frontend/test.js`](file:///c:/krushnakant/Student-Life-OS/frontend/test.js) covering clean routes, DOM structure, modals, CSS rules, and view controllers.
