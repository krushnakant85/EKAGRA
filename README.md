# Ekagra (Student Life OS)

> **Track your life. Build your goals. Measure your growth.**

A centralized personal growth and activity tracking platform engineered specifically for college students balancing academics, coding practice, physical fitness, nutrition, habits, and personal wellness.

---

## 1. Overview

College students frequently struggle with fragmented productivity tooling - using separate timers for studying, spreadsheets for coding problems, fitness apps for workouts, calorie counters for meals, and generic to-do lists for tasks. This fragmentation creates data silos, cognitive overload, and prevents students from seeing how their daily habits connect to their long-term goals.

**Ekagra** (Student Life OS) unifies these domains into a single cohesive platform. Rather than serving as a basic to-do list, it establishes a continuous self-improvement feedback loop:

```text
Track Activities  ->  Plan & Set Goals  ->  Measure Daily Progress  ->  Analyze Trends  ->  Refine & Improve
```

By connecting daily tracking directly with measurable goals and multi-module analytics, Ekagra empowers students to make data-driven improvements in both their academic performance and personal well-being.

---

## 2. Features & Modules

Student Life OS comprises 11 core functional modules:

1. **Authentication & Profile**: Student registration and authentication with secure JWT tokens, bcrypt password hashing, and comprehensive profile attributes (university, major, semester, physiological metrics, and custom daily targets).
2. **Dashboard**: Central real-time overview displaying today's study duration, coding time, problems solved, completed tasks and habits, workouts, steps, calorie consumption, latest recorded weight, and daily goal targets.
3. **Learning Tracker**: Subject catalog and study session tracker supporting Pomodoro intervals, manual timers, and quick entries with pause tracking, live heartbeats, and automatic stale session recovery.
4. **Coding Tracker**: Dedicated practice logger tracking platforms (LeetCode, Codeforces, HackerRank, etc.), problems solved categorized by difficulty (easy, medium, hard), algorithmic topics, and time spent.
5. **Tasks & Habits**: Priority-based task management with due dates and completion states; recurring habit tracking with frequency targets, daily check-ins, and streak calculations.
6. **Goal Management**: Multi-category goal tracking (academic, coding, fitness, nutrition, habit) supporting automatic activity linkage (e.g., auto-updating progress from study or coding hours) and manual checkpoints with milestones.
7. **Fitness Tracker**: Workout logging with exercise catalogs, muscle group categorization, set/rep/weight tracking, and Rate of Perceived Exertion (RPE) scoring.
8. **Nutrition Tracker**: Daily meal tracking (breakfast, lunch, dinner, snacks) with integrated food catalog lookup, calorie rollups, and macronutrient breakdowns (protein, carbs, fat, fiber).
9. **Weight & Calorie Management**: Daily weigh-ins, historical weight charts, BMR and TDEE calculations, and dynamic caloric target recommendations (maintenance, moderate deficit, moderate surplus) powered by the Java SE Calculation Engine.
10. **Analytics & Reports**: Comprehensive weekly and monthly aggregation reports, category productivity breakdowns, weighted productivity score calculations, and trend analysis.
11. **Personal Activity Timeline**: Unified chronological activity stream collating study sessions, coding practice, completed tasks, workouts, and nutrition logs across the platform with date filtering and pagination.

---

## 3. Technology Stack

### Core Technologies
- **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES6+ Modules), modern responsive dark UI with centralized design system tokens (`variables.css`), modular components (navbar, buttons, forms, cards, tables, modals, alerts, empty-states, loading), and accessible mobile drawer navigation.
- **Backend**: Node.js (18+), Express.js 4, RESTful JSON API.
- **Database**: MySQL 8.0+ with InnoDB engine, utf8mb4 character set, normalized 3NF schema, and connection pooling (`mysql2/promise`).
- **Calculation Engine**: Java SE 17+ independent lightweight daemon (`com.sun.net.httpserver`, `java.util.concurrent`).
- **Version Control & Scripts**: Git, GitHub, native PowerShell automation scripts (`build.ps1`, `run.ps1`, `test.ps1`).

### Technologies Intentionally NOT Used
To ensure high architectural transparency, low runtime overhead, and maintainability without framework churn, Student Life OS intentionally avoids:
- React, Vue, Angular, or Svelte (native ES modules and semantic DOM are used).
- TypeScript or Babel (modern vanilla JavaScript standard library is used).
- TailwindCSS or CSS-in-JS (vanilla CSS custom properties and modular component stylesheets are used).
- Spring Boot or Jakarta EE (lightweight standard Java SE HttpServer is used).
- MongoDB or Firebase (strictly relational MySQL 8+ with foreign key integrity is used).

---

## 4. Architecture

Student Life OS separates client presentation, business orchestration, relational storage, and heavy numeric calculations into distinct tiers:

```text
+-----------------------------------------------------------------------+
|                         Frontend (Port 3000)                          |
|         Vanilla JavaScript ES Modules + Responsive Semantic HTML/CSS  |
+-----------------------------------------------------------------------+
                                    |
                          HTTP / REST API (JSON)
                                    v
+-----------------------------------------------------------------------+
|                     Backend API Server (Port 5001)                    |
|                         Node.js + Express.js                          |
|   [Routes]  Ã¢â€â‚¬Ã¢â€â‚¬>  [Controllers]  Ã¢â€â‚¬Ã¢â€â‚¬>  [Services]  Ã¢â€â‚¬Ã¢â€â‚¬>  [Repositories]   |
+-----------------------------------------------------------------------+
                |                                       |
     SQL / Prepared Statements                     HTTP / JSON
                v                                       v
+-------------------------------+       +-------------------------------+
|       MySQL 8+ Database       |       |  Java SE Calculation Engine   |
|          (Port 3306)          |       |          (Port 8081)          |
|  Normalized 3NF + Migrations  |       |   Mifflin-St Jeor BMR / TDEE  |
+-------------------------------+       +-------------------------------+
```

### Architectural Layer Responsibilities
- **Frontend**: Handles user interactions, local session tokens, responsive drawer navigation, and renders view components without build-step transpilation.
- **Backend Routes & Controllers**: Validate incoming HTTP requests, parse query/body payloads, and enforce JWT authentication.
- **Backend Services**: Encapsulate cross-module business rules and activity scoring algorithms.
- **Backend Repositories**: Execute parameterized SQL queries via `mysql2/promise` connection pools; manage data persistence and transactions.
- **Java Engine**: Provides deterministic physiological and metabolic calculations (Mifflin-St Jeor formula) in an isolated process to prevent CPU-bound blocking of the Node.js event loop.

---

## 5. Repository Structure

```text
Student-Life-OS/
Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ backend/
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ src/
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ config/          # Database connection, environment variables, constants
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ controllers/     # HTTP request handlers and response dispatchers
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ middlewares/     # Authentication, body limits, security, error handling
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ repositories/    # MySQL data access layer with parameterized SQL
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ routes/          # Express route declarations and endpoint mounting
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ services/        # Business logic and analytics rollups
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ utils/           # Centralized validation, JWT helpers, password hashing
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ scripts/             # Migration runner, status inspector, baseline utility
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ tests/               # 18 automated test suites and master test runner
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ package.json         # Backend scripts and dependencies
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ server.js            # Backend application entry point (Port 5001)
Ã¢â€â€š   Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ .env.example         # Environment template
Ã¢â€â€š
Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ frontend/
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ css/
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ components/      # Modular component styles (navbar, buttons, forms, cards, tables, modals, alerts, empty-states, loading)
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ pages/           # Page-specific stylesheets
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ main.css         # Central CSS foundation importing tokens and all components
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ variables.css    # Central design system tokens (colors, fonts, radii, spacing, shadows)
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ js/
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ components/      # Shared navbar and reusable UI components
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ core/            # Client router, config, API client, local state
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ services/        # Client-side API integration services
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ views/           # Page view controllers and DOM binding logic
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ utils/           # Formatters, DOM helpers, date utilities
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ *.html               # Clean HTML pages (login, dashboard, learning, etc.)
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ package.json         # Frontend development server scripts
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ server.js            # Native static development server with clean routes (Port 3000)
Ã¢â€â€š   Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ test.js              # Frontend server routing and UI consistency test suite
Ã¢â€â€š
Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ java-engine/
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ src/
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ main/java/com/studentlifeos/engine/
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ EngineServer.java           # HttpServer daemon, bounded thread pool, lifecycle
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€â€š   Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ calculator/
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€â€š       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ CalorieCalculator.java  # Mifflin-St Jeor equations and boundary validation
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€â€š       Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ CalorieResult.java      # Immutable result model and JSON serialization
Ã¢â€â€š   Ã¢â€â€š   Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ test/java/com/studentlifeos/engine/
Ã¢â€â€š   Ã¢â€â€š       Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ calculator/CalorieCalculatorTest.java  # Pure Java unit test suite
Ã¢â€â€š   Ã¢â€â€š       Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ test/EngineConcurrencyTest.java        # Multi-threaded resilience test
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ build.ps1            # Standardized PowerShell compilation script
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ run.ps1              # Standardized PowerShell runner script
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ test.ps1             # Java unit and concurrency test runner
Ã¢â€â€š   Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ README.md            # Dedicated Java Calculation Engine documentation
Ã¢â€â€š
Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ database/
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ migrations/          # Incremental, forward-only SQL migration files
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ schema.sql           # Baseline database bootstrap schema
Ã¢â€â€š   Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ seed.sql             # Reference food, muscle group, and exercise catalogs
Ã¢â€â€š
Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ docs/
Ã¢â€â€š   Ã¢â€Å“Ã¢â€â‚¬Ã¢â€â‚¬ DATABASE_MIGRATIONS.md  # Migration guide, advisory locks, and numbering policy
Ã¢â€â€š   Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ TESTING.md              # Detailed test catalog and execution instructions
Ã¢â€â€š
Ã¢â€â€Ã¢â€â‚¬Ã¢â€â‚¬ README.md                # Master repository documentation (this file)
```

---

## 6. Requirements

Before installing, ensure the following software is installed on your development machine:

- **Node.js**: Version `18.x` or newer (LTS recommended)
- **npm**: Version `9.x` or newer
- **MySQL Server**: Version `8.0` or newer (running on port `3306`)
- **Java SE Development Kit (JDK)**: Version `17` or newer (`javac` and `java` in system `PATH`)
- **Git**: Version `2.30` or newer
- **PowerShell**: Version `5.1` or newer (Windows) or standard bash terminal

---

## 7. Installation

### Step 1: Clone the Repository
Clone the repository using your Git remote:
```bash
git clone <repository-url>
cd Student-Life-OS
```

### Step 2: Install Backend Dependencies
```bash
cd backend
npm install
```

### Step 3: Frontend Setup
The frontend uses native Node.js standard libraries and resolves Express from the parent backend `node_modules`. No external dependencies or separate `npm install` are required:
```bash
cd ../frontend
# Ready immediately; no npm install needed
```

### Step 4: Configure the Database
1. Open your MySQL client and create a fresh database:
   ```sql
   CREATE DATABASE student_life_os CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Create and configure your environment file in `backend/.env`:
   ```bash
   cd ../backend
   cp .env.example .env
   ```
3. Edit `backend/.env` with your MySQL credentials (`DB_USER`, `DB_PASSWORD`).
4. Execute the automated migration runner to bootstrap tables:
   ```bash
   npm run db:migrate
   ```
5. Verify that all 13 migrations are applied:
   ```bash
   npm run db:status
   ```
6. Optionally populate reference exercise and food catalogs:
   ```bash
   mysql -u root -p student_life_os < ../database/seed.sql
   ```

---

## 8. Environment Configuration

All backend environment settings are centralized in `backend/.env`. A template is provided at [`backend/.env.example`](backend/.env.example):

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `PORT` | `5001` | Port for the Node.js API server |
| `NODE_ENV` | `development` | Runtime environment (`development` or `production`) |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Comma-separated list of allowed CORS client origins |
| `DB_HOST` | `localhost` | MySQL host address |
| `DB_PORT` | `3306` | MySQL port |
| `DB_USER` | `root` | MySQL username |
| `DB_PASSWORD` | `your_mysql_password_here` | MySQL user password |
| `DB_NAME` | `student_life_os` | Target database name |
| `JWT_SECRET` | *(Random Secret)* | Secret key used for signing JWT tokens |
| `JWT_EXPIRES_IN` | `7d` | Token expiration duration |
| `JAVA_ENGINE_URL` | `http://localhost:8081` | Base URL of the Java Calculation Engine |

### Java Engine Environment Configuration
- `JAVA_ENGINE_PORT`: Optional environment variable to override the Java Calculation Engine default port (`8081`). Can also be passed as a command-line argument (`.\run.ps1 8085`).

> **SECURITY NOTE**: `.env` is git-ignored and must **never** be committed to source control. Never store production credentials or API keys in repository files.

---

## 9. Database Migrations

Student Life OS uses a deterministic, forward-only migration system featuring MySQL advisory locking (`GET_LOCK`), baseline tracking, and SHA-256 checksum verification.

Detailed migration policies are documented in [`docs/DATABASE_MIGRATIONS.md`](docs/DATABASE_MIGRATIONS.md).

### Migration Commands (Run from `backend/`)
```bash
# Check status of all migrations (Applied vs Pending)
npm run db:status

# Execute all pending migrations deterministically
npm run db:migrate

# Baseline an existing database (records existing migrations as applied without DDL re-execution)
npm run db:baseline
```

- **Forward-Only**: Because MySQL DDL statements trigger implicit commits and cannot be rolled back in transactions, schema changes are strictly forward-only.
- **Idempotency**: Running `npm run db:migrate` repeatedly is completely safe; already-applied migrations are skipped.
- **Advisory Locks**: Prevents race conditions during concurrent deployments.

---

## 10. Running the Application

Student Life OS requires three lightweight processes during local development:

### 1. Backend API Server (Port 5001)
```bash
cd backend
npm run dev
```
- **Base URL**: `http://localhost:5001`
- **Why Port 5001?**: macOS Monterey and newer bind port 5000 to the native AirPlay/Control Center receiver. Using port 5001 avoids port collision out-of-the-box across all operating systems.

### 2. Frontend Development Server (Port 3000)
```bash
cd frontend
npm run dev
```
- **Base URL**: `http://localhost:3000`
- **Features**: Native static server providing clean routing, MIME resolution, and directory traversal protection.

### 3. Java SE Calculation Engine (Port 8081)
```powershell
cd java-engine
.\run.ps1
```
Or manually using `java`:
```bash
cd java-engine
javac -d out src/main/java/com/studentlifeos/engine/*.java src/main/java/com/studentlifeos/engine/calculator/*.java
java -cp out com.studentlifeos.engine.EngineServer
```
- **Base URL**: `http://localhost:8081`

---

## 11. Frontend Routes

The frontend server provides clean, extension-free URL routing alongside direct `.html` support:

| Clean Route | Target File | Purpose |
| :--- | :--- | :--- |
| `/` or `/dashboard` | `index.html` | Today's command center & metrics overview |
| `/login` | `login.html` | Student login page |
| `/register` | `register.html` | Student registration & onboarding |
| `/profile` | `profile.html` | Personal profile, academic details, and physiological targets |
| `/learning` | `learning.html` | Subject management and Pomodoro/timer study sessions |
| `/coding` | `coding.html` | Coding practice logger and problem counters |
| `/tasks-habits` | `tasks-habits.html` | Task tracking and recurring habit check-ins |
| `/goals` | `goals.html` | Automatic and manual goal management with milestones |
| `/fitness` | `fitness.html` | Workout logger with exercise catalog and set/rep tracking |
| `/nutrition` | `nutrition.html` | Meal logger with nutritional catalog and macro breakdowns |
| `/weight-calories` | `weight-calories.html` | Weigh-in logs, BMR/TDEE estimates, and calorie targets |
| `/analytics` | `analytics.html` | Weekly/monthly productivity reports and score breakdowns |
| `/timeline` | `timeline.html` | Unified chronological activity feed across all modules |

---

## 12. Backend API Overview

All protected endpoints require an `Authorization: Bearer <token>` header:

| Endpoint Group | Base Route | Auth Required | Description |
| :--- | :--- | :---: | :--- |
| **Authentication** | `/api/auth` | Mixed | Registration (`/register`), Login (`/login`), and Profile fetch (`/me`) |
| **Dashboard** | `/api/dashboard` | Yes | Real-time today's summary metrics (`/summary`) |
| **Profile** | `/api/profile` | Yes | Get profile (`GET /`), update profile (`PUT /`), update weight (`PUT /weight`) |
| **Learning** | `/api/learning` | Yes | Subjects (`/subjects`) and study sessions (`/sessions`) |
| **Coding** | `/api/coding` | Yes | Coding logs (`/logs`) and problem stats (`/stats`) |
| **Tasks** | `/api/tasks` | Yes | Task CRUD and status transitions |
| **Habits** | `/api/habits` | Yes | Habit definitions and daily check-in logs (`/logs`) |
| **Goals** | `/api/goals` | Yes | Goal tracking, automatic progress syncing, and milestones |
| **Fitness** | `/api/fitness` | Yes | Workouts, exercise catalog, set records, and volume stats |
| **Nutrition** | `/api/nutrition` | Yes | Meals, food catalog lookup, and daily macro totals |
| **Weight & Calories** | `/api/weight-calories` | Yes | Weigh-in entries, Java-powered calorie estimates (`/estimate`), and target selection |
| **Analytics** | `/api/analytics` | Yes | Weekly/monthly productivity rollups and category scores |
| **Timeline** | `/api/timeline` | Yes | Consolidated multi-module activity event feed with pagination |
| **Health & Diagnostics** | `/api/test` | No | API liveness check (`GET /api/test`, `GET /api/test`) |

---

## 13. Java SE Calculation Engine

The Java Calculation Engine is an independent daemon providing strictly typed, deterministic numeric calculations using the Mifflin-St Jeor formula. Complete documentation is located at [`java-engine/README.md`](java-engine/README.md).

### Endpoints
- **`GET /health`**: Lightweight health check returning `{"status":"healthy","service":"student-life-os-java-engine"}`.
- **`POST /calculate/calories`**: Computes BMR, TDEE, and targets from user physiological metrics:
  ```json
  // Request
  {
    "age": 22,
    "gender": "male",
    "height_cm": 178,
    "weight_kg": 75,
    "activity_level": "moderate"
  }

  // Response (200 OK)
  {
    "success": true,
    "data": {
      "bmr": 1758,
      "tdee": 2724,
      "maintenance_calories": 2724,
      "moderate_deficit_calories": 2424,
      "moderate_surplus_calories": 3024
    }
  }
  ```

---

## 14. Testing

Student Life OS features complete automated regression testing across all modules without third-party test runners. For detailed suite listings and individual execution commands, refer to [`docs/TESTING.md`](docs/TESTING.md).

### 1. Run Master Backend Test Suite (18 Suites)
```bash
cd backend
npm test
```
The consolidated test runner automatically discovers all `*.test.js` files and executes:
- `analytics.test.js`
- `authentication.test.js`
- `backendSecurity.test.js`
- `codingTracker.test.js`
- `dashboard.test.js`
- `deploymentSecurity.test.js`
- `fitness.test.js`
- `frontendAuthSession.test.js`
- `frontendServerRouting.test.js`
- `goals.test.js`
- `migrationRunner.test.js`
- `navigationResponsive.test.js`
- `nutrition.test.js`
- `profile.test.js`
- `studySessions.test.js`
- `tasksHabits.test.js`
- `timeline.test.js`
- `weightCalories.test.js`

### 2. Run Frontend Routing Test Suite
```bash
cd frontend
npm test
```

### 3. Run Java Calculation Engine Tests
```powershell
cd java-engine
.\test.ps1
```
Executes 34 unit tests in `CalorieCalculatorTest` and 10 multi-threaded concurrency/resilience assertions in `EngineConcurrencyTest`.

---

## 15. Security

Student Life OS incorporates layered security controls throughout the frontend, backend, database, and calculation tiers:

- **JWT Authentication & Expiration**: Signed tokens with configured expiration (`7d`). The frontend client validates payload expiration timestamps and automatically clears expired sessions.
- **Password Protection**: Passwords hashed using `bcryptjs` with salt rounds. Plaintext passwords and `password_hash` fields are strictly excluded from all user-facing responses.
- **Resource Ownership & IDOR Protection**: Every protected endpoint enforces `req.user.id === resource.user_id` at the service and repository layers. Cross-user data mutation or retrieval is rejected.
- **Parameterized SQL**: All database operations use prepared statements with placeholder parameters (`?`) via `mysql2/promise`, neutralizing SQL injection vectors.
- **Security Headers & Technology Cloaking**: Helmet middleware configures security headers; `X-Powered-By` headers are explicitly disabled across both Express backend and frontend servers.
- **CORS Protection**: Access restricted to configured trusted origins (`ALLOWED_ORIGINS`).
- **Payload Size Limits**: Request body size capped at `64 KB` across both Node.js and Java engine servers to prevent memory exhaustion and DoS attacks.
- **Production Error Sanitization**: Database schemas, raw SQL queries, and stack traces are suppressed in production mode.

---

## 16. Development Workflow

Maintain code quality and stability by following the standard development cycle:

```text
1. Make targeted changes  Ã¢â€â‚¬Ã¢â€â‚¬>  2. Run Tests (npm test)  Ã¢â€â‚¬Ã¢â€â‚¬>  3. Verify Java (test.ps1)  Ã¢â€â‚¬Ã¢â€â‚¬>  4. Check Diff Hygiene
```

### Verification Commands
```bash
# 1. Run all 19 backend test suites
cd backend
npm test

# 2. Run Java unit and concurrency suites
cd ../java-engine
.\test.ps1

# 3. Check for whitespace errors or conflict markers
git diff --check

# 4. Review changed files
git status
git diff --stat
```

---

## 17. Troubleshooting

### Port Already in Use (Windows)
If port `5001`, `3000`, or `8081` is occupied:
```powershell
# Identify process ID using the port
Get-NetTCPConnection -LocalPort 5001 -ErrorAction SilentlyContinue | Select-Object LocalPort, OwningProcess

# Terminate the lingering process
Stop-Process -Id <process-id> -Force
```

### Database Connection Failure
- Ensure MySQL 8+ service is running (`Get-Service MySQL*` or `services.msc`).
- Check that credentials in `backend/.env` match your MySQL setup.
- Verify the database exists:
  ```sql
  CREATE DATABASE IF NOT EXISTS student_life_os;
  ```
- Run `npm run db:status` from `backend/` to verify migration state.

### Java Engine Unavailable (`HTTP 503`)
- If the backend returns `Calculation engine is currently unavailable`, verify the Java daemon is running on port `8081`:
  ```powershell
  curl http://localhost:8081/health
  ```
- If not running, compile and start the engine:
  ```powershell
  cd java-engine
  .\run.ps1
  ```
- Check that `JAVA_ENGINE_URL` in `backend/.env` points to `http://localhost:8081`.

### Frontend Cannot Connect to Backend
- Confirm the backend server is running on `http://localhost:5001` by visiting `http://localhost:5001/api/test`.
- Verify `ALLOWED_ORIGINS` in `backend/.env` includes `http://localhost:3000`.
- Verify `API_BASE_URL` in `frontend/js/core/config.js` resolves to `http://localhost:5001/api`.

---

## 18. Production Deployment

For complete end-to-end cloud production deployment instructions (Vercel static frontend, Node.js persistent backend, cloud managed MySQL, and Java SE Calculation Daemon), consult the comprehensive guide:

> **[Production Deployment & Operations Guide](docs/DEPLOYMENT.md)**

Quick links:
- [Vercel Frontend Setup & Proxy Configuration](docs/DEPLOYMENT.md#4-frontend-deployment-on-vercel)
- [Backend Cloud Configuration & Environment Variables](docs/DEPLOYMENT.md#5-backend-cloud-deployment-render--railway--cloud-host)
- [Database SSL Setup & Migrations](docs/DEPLOYMENT.md#3-database-setup--migrations)
- [Java SE Calculation Engine Cloud Daemon](docs/DEPLOYMENT.md#6-java-se-calculation-engine-deployment)
- [Disaster Recovery & Rollback](docs/DEPLOYMENT.md#8-rollback-and-disaster-recovery)

