# Automated Testing Guide — Student Life OS

This document outlines the testing architecture, test suites, and instructions for running automated regression tests across Student Life OS.

---

## 1. Overview & Test Architecture

Student Life OS uses a lightweight, dependency-free testing architecture built natively on Node.js and Java SE without heavyweight testing frameworks (no Jest, Mocha, JUnit, or Spring Test).

### Core Principles
- **Zero Framework Bloat**: Node tests execute via native Node.js sub-processes; Java tests execute via pure Java `main` runners.
- **Strict Data Isolation**: Each test suite manages its own synthetic test accounts and cleans up created database rows in `finally` blocks via foreign key cascading.
- **Deterministic Assertions**: Tests assert specific response structures, HTTP status codes, calculations, and security constraints without arbitrary timeouts.
- **Regression Safety**: All suites run automatically via master test runners.

---

## 2. Test Execution Commands

### Run All Backend Test Suites (19 Suites)
Run from the `backend/` directory:
```bash
cd backend
npm test
```
Or directly using Node:
```bash
node tests/runAllTests.js
```

### Run Frontend Routing Test Suite
Run from the `frontend/` directory:
```bash
cd frontend
npm test
```

### Run Java Engine Test Suites
Run from the `java-engine/` directory:
```powershell
cd java-engine
.\test.ps1
```

---

## 3. Backend Test Suite Catalog (19 Suites)

| # | Test Suite | File | Scenarios Covered |
| :-: | :--- | :--- | :--- |
| 1 | **AI Personal Assistant** | [`tests/aiAssistant.test.js`](../backend/tests/aiAssistant.test.js) | Provider abstraction, Gemini integration, Fallback deterministic engine, query intent detection, context grounding, conversation persistence, ownership security. |
| 2 | **Analytics & Reports** | [`tests/analytics.test.js`](../backend/tests/analytics.test.js) | Weekly/monthly aggregation, productivity scores, activity weight distributions, date filtering, user isolation. |
| 3 | **Authentication** | [`tests/authentication.test.js`](../backend/tests/authentication.test.js) | User registration, login, JWT issuance, password hashing, validation, auth middleware, token expiry, user isolation, stack trace sanitization. |
| 4 | **Backend Security** | [`tests/backendSecurity.test.js`](../backend/tests/backendSecurity.test.js) | IDOR protection, body size limits, helmet headers, SQL injection immunity, non-integer ID validation, credential isolation. |
| 5 | **Coding Tracker** | [`tests/codingTracker.test.js`](../backend/tests/codingTracker.test.js) | Platform logging, problem counts, difficulty tiers (easy/medium/hard), time spent, date querying, CRUD operations. |
| 6 | **Dashboard Summary** | [`tests/dashboard.test.js`](../backend/tests/dashboard.test.js) | Today's metric aggregation, study hours, coding time, completed tasks/habits, workouts, steps, calories, empty state, date boundaries. |
| 7 | **Deployment Security** | [`tests/deploymentSecurity.test.js`](../backend/tests/deploymentSecurity.test.js) | CORS origins, X-Powered-By disabling, environment variable isolation, sensitive endpoint protection. |
| 8 | **Fitness Tracker** | [`tests/fitness.test.js`](../backend/tests/fitness.test.js) | Workout logging, exercise catalog, set/rep/weight tracking, RPE ratings, muscle groups, volume calculations. |
| 9 | **Frontend Auth & Session** | [`tests/frontendAuthSession.test.js`](../backend/tests/frontendAuthSession.test.js) | Client-side JWT expiration checking, session cleanup, logout event bindings, unauthenticated redirect handling. |
| 10 | **Frontend Server Routing** | [`tests/frontendServerRouting.test.js`](../backend/tests/frontendServerRouting.test.js) | Clean URL resolution (`/login`, `/profile`, etc.), static asset delivery, dotfile protection, path traversal blocks. |
| 11 | **Goal Management** | [`tests/goals.test.js`](../backend/tests/goals.test.js) | Activity-linked automatic goals, manual checkpoints, milestone tracking, target progress, status updates. |
| 12 | **Migration Runner** | [`tests/migrationRunner.test.js`](../backend/tests/migrationRunner.test.js) | Advisory locking, idempotent execution, migration ordering, tracking table integrity, baseline recording. |
| 13 | **Mobile Navigation** | [`tests/navigationResponsive.test.js`](../backend/tests/navigationResponsive.test.js) | Mobile navigation drawer, hamburger button state, responsive breakpoints, active route styling across all HTML views. |
| 14 | **Nutrition Tracker** | [`tests/nutrition.test.js`](../backend/tests/nutrition.test.js) | Meal logging, food catalog lookup, calorie calculations, macronutrient breakdowns (protein, carbs, fats, fiber). |
| 15 | **Profile Management** | [`tests/profile.test.js`](../backend/tests/profile.test.js) | Profile retrieval, field updates (academics, metrics, targets), validation bounds, current weight tracking, IDOR isolation. |
| 16 | **Study Sessions** | [`tests/studySessions.test.js`](../backend/tests/studySessions.test.js) | Subject management, timer sessions, pause/resume, heartbeat tracking, stale session auto-recovery, rating. |
| 17 | **Tasks & Habits** | [`tests/tasksHabits.test.js`](../backend/tests/tasksHabits.test.js) | Task prioritization and completion, recurring habit frequencies, daily check-in logs, streak calculations. |
| 18 | **Activity Timeline** | [`tests/timeline.test.js`](../backend/tests/timeline.test.js) | Unified multi-module event collation, chronological sorting, pagination, date filtering, user event isolation. |
| 19 | **Weight & Calories** | [`tests/weightCalories.test.js`](../backend/tests/weightCalories.test.js) | Daily weight logs, Java engine integration, BMR/TDEE calculations, caloric adjustment targets, target modes. |

---

## 4. Running Individual Test Suites

To execute any individual test file in isolation:
```bash
cd backend
node tests/authentication.test.js
node tests/profile.test.js
node tests/dashboard.test.js
```

Each suite boots an ephemeral test server instance on port 5001 if the server is not already active, executes all test assertions, prints pass/fail results, cleans up database records, and terminates cleanly.

---

## 5. Java SE Engine Tests

The Java Calculation Engine includes two standalone test suites located under `java-engine/src/test/`:

1. **`CalorieCalculatorTest` (34 Assertions)**:
   - Tests Mifflin-St Jeor formula calculations for male and female baselines.
   - Tests all 5 physical activity multipliers (`sedentary`, `light`, `moderate`, `very_active`, `extremely_active`).
   - Verifies input validation limits (age 13–100, height 50–250 cm, weight 20–300 kg).
   - Rejects `NaN`, `Infinity`, negative, null, and empty inputs.
   - Asserts deterministic serialization and value equality.

2. **`EngineConcurrencyTest` (10 Assertions)**:
   - Starts an isolated ephemeral `HttpServer` on port 0.
   - Dispatches 20 concurrent valid requests and verifies concurrent `200 OK` JSON responses.
   - Dispatches 15 concurrent malformed requests (bad JSON, missing fields, out-of-range parameters, invalid methods) and verifies `400 Bad Request` or `405 Method Not Allowed`.
   - Verifies that the engine remains alive, resilient, and responsive following errors.
   - Validates graceful shutdown.

Run via PowerShell:
```powershell
cd java-engine
.\test.ps1
```
