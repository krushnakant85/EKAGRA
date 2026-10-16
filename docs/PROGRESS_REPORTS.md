# Module 25: Progress Reports & Period Comparisons

## 1. Overview & Objectives

Module 25 introduces an integrated **Progress Reports & Period Comparisons** engine and user interface to EKAGRA. It provides factual, user-scoped period-over-period intelligence across all core tracking domains:

- **Learning**: Study duration, session volume, daily averages, and subject breakdown.
- **Coding**: Practice duration, solved problems, active practice days, and platform breakdown.
- **Tasks & Habits**: Completed vs pending tasks, completion rate, habit logs, and consistency percentages.
- **Goals & Achievements**: Goals completed during the selected period, active target progress, achievements unlocked in period vs total all-time unlocks.
- **Fitness & Nutrition**: Workout frequency, duration, calories burned, daily average calories consumed, and bodyweight changes.
- **Transparent Scorecard**: Data-backed observations (Meaningful Improvements, Substantiated Declines, Targets Met, and Tracking Gaps) with confidence ratings without arbitrary or fabricated scores.
- **Export & Print**: Sanitized CSV export defending against spreadsheet formula injection, paired with a print-optimized stylesheet (`@media print`).

---

## 2. Architecture & Design

Following EKAGRA conventions:
```
Database (MySQL 8)
  Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ Repositories:
        Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ analyticsRepository.js (reused for domain aggregations)
        Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ reportsRepository.js (period achievements, completed goals, practice days)
        Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ goalProgressService.js (active goals calculation)
  Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ Services:
        Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ analyticsService.js (daily continuous trends reuse)
        Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ reportsService.js (period boundary resolution, delta calculations, scorecard, CSV)
  Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ Controllers:
        Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ reportsController.js
  Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ Routes:
        Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ reports.routes.js (mounted at /api/reports with JWT authMiddleware)
  Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ Frontend:
        Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ Clean routes: /reports, /progress-reports (server.js)
        Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ Template: frontend/reports.html
        Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ Styles: frontend/css/pages/reports.css (including @media print)
        Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ Service: frontend/js/services/reportsService.js
        Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ View: frontend/js/views/reportsView.js
```

No external UI frameworks (React/Vue/Angular), TypeScript, or heavy dependencies were introduced. The module strictly adheres to Vanilla ES modules, HTML5, CSS3, Express, and MySQL.

---

## 3. Reporting Period & Boundary Rules

All dates conform to ISO calendar strings (`YYYY-MM-DD`) operating in Indian Standard Time (`Asia/Kolkata`, UTC+05:30) for calendar dates and UTC for persisted timestamps.

### Supported Period Presets

1. **`this_week`**:
   - Current Period: Monday of the current week through today (1 to 7 days).
   - Preceding Period: Monday of the preceding week through the equivalent day of that week (exact same number of days).
2. **`last_week`**:
   - Current Period: Full Monday-Sunday of the preceding week (7 days).
   - Preceding Period: Full Monday-Sunday two weeks ago (7 days).
3. **`this_month`**:
   - Current Period: 1st day of the current calendar month through today ($N$ days).
   - Preceding Period: 1st day of the prior month through day $\min(N, \text{daysInPriorMonth})$ (equivalent elapsed duration).
4. **`last_month`**:
   - Current Period: 1st to last day of the prior calendar month.
   - Preceding Period: 1st to last day of the month prior to that (handles 28/29/30/31 day months cleanly).
5. **`last_7_days`**:
   - Current: `today - 6` to `today` (7 days).
   - Preceding: `today - 13` to `today - 7` (7 days).
6. **`last_30_days`**:
   - Current: `today - 29` to `today` (30 days).
   - Preceding: `today - 59` to `today - 30` (30 days).
7. **`custom`**:
   - User inputs explicit `start_date` and `end_date` ($D = \text{diffDays} + 1$).
   - Validated: `start_date <= end_date`, maximum range 366 days.
   - Preceding: $(start - D \text{ days})$ to $(start - 1 \text{ day})$ ($D$ days).

---

## 4. Metric Definitions & Delta Calculations

For every metric $M$ with current value $C$ and previous equivalent value $P$:

$$\Delta_{\text{abs}} = C - P$$

$$\Delta_{\%} = \begin{cases}
\text{round}\left(\frac{C - P}{P} \times 100, 1\right)\% & \text{if } P > 0 \\
0\% & \text{if } P = 0 \land C = 0 \\
\text{null (marked as 'New')} & \text{if } P = 0 \land C > 0 \\
\text{null (marked as 'No prior data')} & \text{if } P \text{ is untracked}
\end{cases}$$

### Improvement Direction
- **Higher is Better** (Study Hours, Coding Hours, Problems Solved, Tasks Completed, Habit Logs, Consistency Rate, Workouts, Calories Burned, Goals Completed, Achievements Unlocked):
  - $C > P \implies \text{improved}$
  - $C < P \implies \text{declined}$
  - $C = P \implies \text{neutral}$
- **Lower is Better** (Tasks Pending):
  - $C < P \implies \text{improved}$
  - $C > P \implies \text{declined}$
  - $C = P \implies \text{neutral}$
- **Informative / Neutral** (Body Weight):
  - Displays starting weight, ending weight, net delta, and measurement count without arbitrary value judgments.

---

## 5. Scorecard & Observation Rules

The scorecard provides factual, transparent insights categorized into:
- **Meaningful Improvements**: Metrics with $\Delta_{\text{abs}} \ge 1$ or $\Delta_{\%} \ge 5\%$.
- **Substantiated Declines**: Metrics with negative deltas $\ge 5\%$ or notable decreases.
- **Targets & Achievements**: Concrete milestones hit (e.g., "$N$ goals completed in this period").
- **Tracking Gaps**: Unambiguous alerts for core domains with 0 logged events in the current cycle.
- **Confidence Rating**:
  - `HIGH`: 4 to 6 domains actively logged.
  - `MODERATE`: 2 to 3 domains logged.
  - `LOW`: 0 to 1 domain logged (prompts user to record activity).

---

## 6. Export & Formula Injection Defense

### CSV Export Endpoint: `GET /api/reports/export/csv`

The exported CSV file is divided into 4 structured sections:
1. **Metadata & Period Information**: Report Title, Range, Preceding Period, Generation Timestamp, Confidence.
2. **Period-over-Period Summary Table**: Domain, Metric, Current, Previous, Absolute Change, Percentage Change, Unit, Status.
3. **Daily Activity Logs Table**: Date, Study, Coding, Problems, Tasks, Habits, Workouts, Calories, Scale Weight.
4. **Milestones in Period**: Completed Goals and Unlocked Achievements tables.

### Spreadsheet Formula Injection Protection
Spreadsheet software (Excel, LibreOffice, Google Sheets) interprets cells starting with `=`, `+`, `-`, `@`, `\t`, `\r` as executable formulas.
- Genuine numeric values (e.g. `-2.5`, `100`) are preserved cleanly as raw numeric strings.
- Any text or formula starting with dangerous characters is escaped by prefixing a single quote `'` and wrapping in escaped double quotes:
  ```
  '=cmd|' /C calc'!A0  -->  "'=cmd|' /C calc'!A0"
  ```

---

## 7. API Reference

### `GET /api/reports/progress`
- **Authentication**: Bearer JWT required.
- **Query Parameters**:
  - `period`: `this_week`, `last_week`, `this_month`, `last_month`, `last_7_days`, `last_30_days`, `today`
  - `start_date`: `YYYY-MM-DD` (optional, for custom range)
  - `end_date`: `YYYY-MM-DD` (optional, for custom range)
- **Response**:
  ```json
  {
    "success": true,
    "data": {
      "period": { "start_date": "2026-10-05", "end_date": "2026-10-09", "days": 5, "label": "This Week" },
      "previous_period": { "start_date": "2026-09-28", "end_date": "2026-10-02", "days": 5, "label": "Prior Week" },
      "generated_at": "2026-10-09T17:00:00.000Z",
      "scorecard": { ... },
      "metrics": { ... },
      "breakdowns": { ... },
      "daily_trends": [ ... ]
    }
  }
  ```

### `GET /api/reports/export/csv`
- **Authentication**: Bearer JWT required.
- **Headers**:
  - `Content-Type: text/csv; charset=utf-8`
  - `Content-Disposition: attachment; filename="progress_report_YYYY-MM-DD_to_YYYY-MM-DD.csv"`
