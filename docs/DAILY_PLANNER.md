# Smart Daily Planner & Execution System (Module 20)

## Overview

The **Smart Daily Planner & Execution System** unifies all scheduled activities across EKAGRA into a single, cohesive daily execution dashboard.

**Core Philosophy:**
`PLAN Ã¢â€ â€™ EXECUTE Ã¢â€ â€™ TRACK Ã¢â€ â€™ ADJUST Ã¢â€ â€™ COMPLETE`

The planner answers five key questions instantly:
1. *What do I need to do today?*
2. *What is most important?*
3. *What is completed, in progress, or remaining?*
4. *How much of today's plan is complete?*
5. *What should I focus on next?*

---

## 1. Architecture

```
Client Browser (/planner)
       Ã¢â€â€š  (GET /api/planner?date=YYYY-MM-DD)
       Ã¢â€â€š  (POST /api/planner/items/:id/complete)
       Ã¢â€â€š  (POST /api/planner/items/:id/reopen)
       Ã¢â€“Â¼
plannerController.js (Validates auth, YYYY-MM-DD format, bounds)
       Ã¢â€â€š
       Ã¢â€“Â¼
plannerService.js (Deterministic priority sorting, Next Action engine, progress summary)
       Ã¢â€â€š
       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€“Âº insightsService.js (Pulls top 1-3 personal recommendations for today)
       Ã¢â€â€š
       Ã¢â€“Â¼
plannerRepository.js (User-scoped aggregations across 8 domains in MySQL)
       Ã¢â€â€š
       Ã¢â€“Â¼
MySQL Database (UTC storage, converted to Asia/Kolkata +05:30 IST)
```

### Components
- **`backend/src/controllers/plannerController.js`**: Validates request parameters and scopes queries strictly to `req.user.id`.
- **`backend/src/services/plannerService.js`**: Pure deterministic sorting and prioritization logic, computes progress percentages, selects Next Best Action, and dispatches item completion/reopening.
- **`backend/src/repositories/plannerRepository.js`**: Timezone-aware queries converting UTC timestamps to IST (`+05:30`) and matching `YYYY-MM-DD`.
- **`backend/src/routes/planner.routes.js`**: Express routes protected by `authMiddleware`.
- **`frontend/planner.html`**: Responsive interface with date navigator, progress bar, Next Action hero card, priority columns, domain breakdown, and completed drawer.
- **`frontend/js/views/plannerView.js`**: Client-side state manager, interactive item toggling, and dynamic view rendering.
- **`frontend/css/pages/planner.css`**: Design tokens, dark theme styling, priority pill accents, and mobile responsiveness.

---

## 2. Next Best Action Precedence

The Next Best Action engine selects exactly one item deterministically using the following strict priority order:

1. **Overdue High-Priority Items** (highest urgency)
2. **Overdue Medium/Low Items**
3. **High-Priority Pending Items** due today (earliest due time first)
4. **Reminders scheduled soon** today (earliest trigger time first)
5. **Medium-Priority Tasks / Habits** with active streaks at risk
6. **Low-Priority Scheduled Items**

If all items are completed or none are scheduled, the hero card is hidden or states "All caught up!".

---

## 3. Priority Buckets

Items are categorized into three deterministic buckets:
- **Must Do Today (High)**: Tasks with explicit user priority `high`, overdue tasks, reminders marked urgent, critical milestones.
- **Should Do Today (Medium)**: Tasks with priority `medium`, daily recurring habits with active streaks, scheduled learning or coding sessions.
- **Nice to Do Today (Low)**: Tasks with priority `low`, non-critical routine habits, flexible workouts or reading goals.

*Rule: Explicit user priorities are always preserved and never overridden.*

---

## 4. Progress Tracking Formula

- **Total**: Count of all scheduled items for the day (tasks, habits, reminders, sessions, workouts, goal milestones).
- **Completed**: Count of items marked completed or executed.
- **Remaining**: `Total - Completed`.
- **Overdue**: Items scheduled with a past deadline or time that are still pending.
- **Completion Percentage**:
  - If `Total > 0`: `Math.round((Completed / Total) * 1000) / 10` (e.g. `66.7%`).
  - If `Total === 0`: `null` (displayed as `0%` or "No items scheduled").

### Status Badges:
- `Completed`: `CompletionPercentage === 100%`
- `In Progress` / `On Track`: `CompletionPercentage > 0%` and no critical overdue items
- `Needs Attention`: Pending items with `overdue > 0`
- `Not Started`: `Completed === 0` and `Total > 0`

---

## 5. Timezone Handling (Asia/Kolkata +05:30)

All timestamps are stored in UTC in the database.
Queries use `CONVERT_TZ(column, '+00:00', '+05:30')` to determine the target date in IST.

### Boundary Verification:
- `2026-10-07 18:29:59 UTC` = `2026-10-07 23:59:59 IST` (belongs to Oct 7)
- `2026-10-07 18:30:00 UTC` = `2026-10-08 00:00:00 IST` (belongs to Oct 8)
- `2026-10-07 18:30:01 UTC` = `2026-10-08 00:00:01 IST` (belongs to Oct 8)

---

## 6. Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/planner` | Get plan for today (`?date=YYYY-MM-DD` optional) |
| GET | `/api/planner/today` | Alias for today's plan |
| POST | `/api/planner/items/:id/complete` | Mark task or habit as completed |
| POST | `/api/planner/items/:id/reopen` | Reopen completed task or habit |

---

## 7. User Isolation

All repository queries enforce `WHERE user_id = ?` parameter binding. Cross-user access is impossible.
Testing covers multi-user segregation with zero data leaks.
