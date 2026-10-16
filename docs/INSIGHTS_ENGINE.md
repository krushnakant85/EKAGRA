# Personal Insights & Recommendations Engine

## Overview

The **Personal Insights & Recommendations Engine** transforms tracked activity data across *EKAGRA* into deterministic, transparent, and actionable insights.

**Core Philosophy:**
`TRACK Ã¢â€ â€™ MEASURE Ã¢â€ â€™ ANALYZE Ã¢â€ â€™ INSIGHT Ã¢â€ â€™ ACTION`

The engine answers three fundamental questions without external AI models or non-deterministic heuristics:
1. *What does this mean?*
2. *What should I pay attention to?*
3. *What should I do next?*

---

## 1. Architecture

```
Client Browser (/insights)
       Ã¢â€â€š  (GET /api/insights?range=7|30|90)
       Ã¢â€“Â¼
insightsController.js (Validates query params: range 7, 30, 90 or start/end dates)
       Ã¢â€â€š
       Ã¢â€“Â¼
insightsService.js (Deterministic rule evaluation, deltas, consistency, report, recs)
       Ã¢â€â€š
       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€“Âº goalProgressService.js (Live progress tracking for active goals)
       Ã¢â€â€š
       Ã¢â€“Â¼
insightsRepository.js (User-scoped aggregations across 8 domain tables in MySQL)
       Ã¢â€â€š
       Ã¢â€“Â¼
MySQL Database (UTC storage, converted to Asia/Kolkata +05:30 IST)
```

### Components
- **`backend/src/controllers/insightsController.js`**: Validates request parameters and scopes queries strictly to the authenticated `req.user.id`.
- **`backend/src/services/insightsService.js`**: Core rule engine executing multi-domain evaluations, deduplication, recommendation priority ranking, and weekly report generation.
- **`backend/src/repositories/insightsRepository.js`**: Performs bounded, user-isolated aggregations (study sessions, coding logs, tasks/habits, workouts, meals, daily metrics, timeline).
- **`frontend/insights.html`**: Semantic, accessible markup for consistency score, period report, priority recommendations, cross-domain observations, and domain deep dives.
- **`frontend/js/views/insightsView.js`**: Client-side state manager and deterministic DOM renderer.
- **`frontend/css/pages/insights.css`**: Design tokens, glassmorphic dark theme, responsive grid layouts.

---

## 2. Supported Insight Categories

1. **Learning**: Study consistency, volume trends, average session duration, topic distribution (most vs least studied subjects).
2. **Coding**: Solved problems count, difficulty distribution (Easy/Medium/Hard), time spent, primary platform, active coding days.
3. **Tasks & Habits**: Task completion rate, completed count, overdue tasks count, habit streak and active days.
4. **Goals**: Live progress vs expected progress based on elapsed timeline, days remaining, on-track vs stalled status.
5. **Fitness**: Workout frequency, total duration, working sets, total volume (kg), muscle group distribution, stalled progression alerts.
6. **Nutrition**: Caloric intake vs daily target, protein intake, macro balance, food logging consistency (non-medical, neutral wording).
7. **Weight & Calories**: Initial vs latest weigh-in, net weight delta (kg), tracking regularity.
8. **Cross-Domain**: Neutral co-occurrence patterns (e.g. Study vs Coding balance, Study vs Workout consistency, Tasks vs Goal progress).
9. **Actionable Recommendations**: Prioritized deterministic action cards (max 5) with priority (`high`, `medium`, `low`), reason, supporting metric, and recommended next step.

---

## 3. Date Range & Comparison Logic

### Supported Ranges
- `7` (Default): Last 7 calendar days.
- `30`: Last 30 calendar days.
- `90`: Last 90 calendar days.
- Explicit `start` & `end` query parameters (formatted `YYYY-MM-DD`).

### Calendar Boundaries
All date calculations use application timezone **IST (`Asia/Kolkata`, `+05:30`)** while interacting with MySQL's UTC storage using `CONVERT_TZ(col, '+00:00', '+05:30')`.

### Comparison Period
Each selected period $[T_{start}, T_{end}]$ is compared against an immediately preceding equivalent period of the exact same length $D$:
- Current: $[T_{start}, T_{end}]$
- Previous: $[T_{start} - D\text{ days}, T_{start} - 1\text{ day}]$

Percentage deltas are calculated deterministically:
$$\Delta\% = \begin{cases}
\text{round}\left(\frac{\text{current} - \text{previous}}{\text{previous}} \times 100\right) & \text{if previous} > 0 \\
+100 & \text{if previous} = 0 \text{ and current} > 0 \\
\text{null} & \text{if both} = 0
\end{cases}$$

---

## 4. Consistency Score Formula

The Consistency Score is a transparent metric out of 100 with documented contributing factors:

$$\text{Consistency Score} = \min(100, P_{\text{learning}} + P_{\text{fitness}} + P_{\text{coding}} + P_{\text{tasks}} + P_{\text{general}})$$

### Factor Weights
1. **Learning Consistency (25 pts)**: $\min\left(\frac{\text{learningDays}}{\max(1, D \times 0.6)}, 1\right) \times 25$
2. **Fitness Consistency (20 pts)**: $\min\left(\frac{\text{workoutDays}}{\max(1, D \times 0.5)}, 1\right) \times 20$
3. **Coding Consistency (20 pts)**: $\min\left(\frac{\text{codingDays}}{\max(1, D \times 0.5)}, 1\right) \times 20$
4. **Task Execution (20 pts)**: $\left(\frac{\text{taskCompletionRate}}{100}\right) \times 20$
5. **General Active Days (15 pts)**: $\min\left(\frac{\text{activeDays}}{D}, 1\right) \times 15$

### Score Interpretations
- **$\ge 85$**: Exceptional consistency
- **$70 - 84$**: Good consistency
- **$50 - 69$**: Moderate consistency
- **$< 50$**: Needs attention
- **No data logged**: "Not enough data yet." (`score: null`)

---

## 5. Recommendation Rules

Recommendations are evaluated deterministically and ranked by priority (`high` $\to$ `medium` $\to$ `low`), capped at a maximum of 5 cards per response:

| Trigger Condition | Category | Priority | Recommendation |
| :--- | :--- | :--- | :--- |
| `tasksOverdue > 0` | `tasksHabits` | `high` | Clear Overdue Backlog |
| Goal progress $\ge 15\%$ behind expected timeline | `goals` | `high` | Goal Falling Behind Target |
| Exercise working weight stalled $\ge 3$ sessions | `fitness` | `medium` | Review Progressive Overload Progression |
| Study time declined $\ge 25\%$ vs previous period | `learning` | `medium` | Rebuild Study Momentum |
| Coding active days $< 2$ (with past baseline) | `coding` | `medium` | Schedule Coding Practice Sessions |
| Workout frequency $< 2$ days | `fitness` | `medium` | Schedule Regular Training Sessions |
| Food logging $< 3$ days (user tracking nutrition) | `nutrition` | `low` | Improve Food Logging Regularity |

---

## 6. How to Add a New Insight Rule

To add a new deterministic insight rule:

1. Open [`backend/src/services/insightsService.js`](file:///c:/krushnakant/Student-Life-OS/backend/src/services/insightsService.js).
2. Locate the domain evaluation method (e.g. `_generateLearningInsights`).
3. Add your rule condition checking existing aggregated metrics:
   ```javascript
   if (current.sessionCount >= 5 && previous.sessionCount < 3) {
     insights.push({
       id: 'learning-frequency-surge',
       category: 'learning',
       severity: 'positive',
       title: 'Study Frequency Increased',
       message: `You completed ${current.sessionCount} sessions, up from ${previous.sessionCount} previously.`,
       metric: { current: current.sessionCount, previous: previous.sessionCount, unit: 'sessions' }
     });
   }
   ```
4. If actionable, surface a recommendation in `_generateRecommendations`:
   ```javascript
   if (condition) {
     recs.push({
       id: 'unique-rule-id',
       category: 'category_name',
       priority: 'high' | 'medium' | 'low',
       title: 'Actionable Title',
       reason: 'Clear explanation of why this appears based on data.',
       action: 'Concrete next step for the user.',
       metric: { current: val, previous: prevVal, unit: 'units' }
     });
   }
   ```
5. Ensure rules are deduplicated by ID and run `node backend/tests/insights.test.js`.
