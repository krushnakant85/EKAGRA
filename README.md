# Student Life OS

A centralized personal growth and activity tracking platform for college students.

## Architecture & Technology Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES6+ Modules)
- **Backend**: Node.js + Express.js
- **Database**: MySQL
- **Calculation & Analytics Engine**: Java SE (Independent Lightweight Daemon)
- **Version Control**: Git + GitHub

## Project Structure

```
Student-Life-OS/
├── backend/
│   └── src/
│       ├── config/          # Database, environment, and app configuration
│       ├── routes/          # Express route definitions
│       ├── controllers/     # HTTP request handlers
│       ├── services/        # Business logic and cross-module workflows
│       ├── repositories/    # MySQL query layers and prepared statements
│       ├── middlewares/     # Authentication, validation, and error middlewares
│       └── utils/           # Shared utility functions
│
├── frontend/
│   ├── css/
│   │   ├── components/      # Reusable UI component styling
│   │   └── pages/           # View-specific stylesheets
│   └── js/
│       ├── core/            # Router, state store, and API client
│       ├── services/        # Client-side API integration services
│       ├── components/      # Modular UI components
│       ├── views/           # Page view controllers
│       └── utils/           # Formatters, DOM helpers, date utilities
│
├── java-engine/
│   └── src/
│       └── main/
│           └── java/
│               └── com/
│                   └── studentlifeos/
│                       └── engine/   # Core algorithms, aggregation & analytics
│
├── database/                # Schema definitions, migrations, and seeds
├── docs/                    # Architecture diagrams and specifications
└── README.md
```

## Module 12 — AI Personal Assistant

### Purpose
The AI Personal Assistant is a context-aware assistant embedded directly into Student Life OS. Unlike generic chatbots, it is strictly grounded in the user's personal tracking data across all platform modules (study sessions, coding logs, tasks, habits, workouts, nutrition, weight, goals, timeline, and analytics). It never hallucinates personal metrics and clearly separates measured facts from planning suggestions.

### Architecture & Provider Abstraction
```
                  AIService
                      ↓
              AIProvider Interface
             /                    \
   GeminiProvider           FallbackProvider
 (Google Gemini API)     (Deterministic Rules Engine)
             \                    /
              ContextService + PromptService
```
- **`AIProvider`**: Pluggable interface defining `generateResponse({ prompt, systemPrompt, conversationHistory, context })`.
- **`GeminiProvider`**: Direct REST integration with Google Generative Language API (`gemini-1.5-flash`), with automatic graceful degradation to the FallbackProvider if API key is not configured or in case of network/API limits.
- **`FallbackProvider`**: Comprehensive deterministic rules engine that generates structured, factual responses and actionable suggestions from live Student Life OS data with zero API key or external dependency.
- **`ContextService`**: Context router that detects user query intents and selectively queries existing platform services (`dashboardService`, `analyticsService`, `taskService`, etc.) to build a bounded, user-isolated context object.
- **`PromptService`**: Enforces strict grounding rules, separates data from suggestions, prevents data hallucination, and prepares bounded conversation histories.

### Fallback Mode
When no API key is provided, the platform operates seamlessly using the `FallbackProvider`. Common student questions (daily summaries, weekly reviews, pending tasks, goal progress, study/coding logs, workout/nutrition summaries, and daily planning) receive deterministic, structured responses.

### Environment Configuration
Configure in `backend/.env`:
```env
AI_PROVIDER=gemini
GEMINI_API_KEY=
AI_MODEL=gemini-1.5-flash
MAX_AI_MESSAGE_LENGTH=4000
MAX_AI_HISTORY_MESSAGES=15
```
*(No secrets are exposed to the frontend or committed to source control).*

### API Endpoints
All endpoints require a valid JWT Bearer token:
- `POST /api/ai/chat`: Send a message and receive an assistant response (auto-creates or continues a conversation).
- `GET /api/ai/conversations`: List authenticated user's conversations.
- `GET /api/ai/conversations/:id`: Retrieve conversation details and chronological message history.
- `DELETE /api/ai/conversations/:id`: Delete conversation and its messages (enforces ownership).
- `POST /api/ai/summary/daily`: Generate factual daily summary grounded in today's activities.
- `POST /api/ai/summary/weekly`: Generate weekly performance review with comparison against previous week.

### Conversation Storage
- **`ai_conversations`**: Stores conversation metadata (`id`, `user_id`, `title`, `created_at`, `updated_at`). FK to `users(id)` ON DELETE CASCADE.
- **`ai_messages`**: Stores message items (`id`, `conversation_id`, `role`, `content`, `created_at`). FK to `ai_conversations(id)` ON DELETE CASCADE.
- Indexed by `user_id`, `conversation_id`, and `created_at`. No sensitive keys or duplicate analytics records are stored.

### Security Model
- Strictly enforces `req.user.id === conversation.user_id` on all endpoints.
- Client-supplied `user_id` overrides are strictly forbidden.
- Cross-user data retrieval is completely prevented.

### Testing
Automated test suite located at `backend/tests/aiAssistant.test.js`:
- Covers 28 verification scenarios.
- Operates deterministically without live API charges or keys.
- Run via: `node .\backend\tests\aiAssistant.test.js`

## Database Management & Migrations

Student Life OS uses a deterministic, forward-only migration system with MySQL advisory locks, automatic base schema bootstrapping, and baseline tracking.

Detailed developer documentation is available at [`docs/DATABASE_MIGRATIONS.md`](docs/DATABASE_MIGRATIONS.md).

### Prerequisites
- **MySQL 8.0+** running locally or via remote connection
- **Node.js 18+**
- Configured environment variables in `backend/.env` (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`)

### Migration Commands (Run from `backend/`)
```bash
# Check status of all migrations (Applied vs Pending)
npm run db:status

# Execute all pending migrations
npm run db:migrate

# Baseline an existing database (records historical migrations as applied without DDL execution)
npm run db:baseline
```

### Fresh Database Setup Workflow
1. Create a fresh empty database in MySQL:
   ```sql
   CREATE DATABASE student_life_os CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Configure credentials in `backend/.env`.
3. Run migrations (automatically bootstraps `database/schema.sql` and executes all migrations):
   ```bash
   cd backend
   npm run db:migrate
   ```
4. Verify migration status:
   ```bash
   npm run db:status
   ```
5. Populate reference exercise & food catalogs if desired:
   ```bash
   mysql -u root -p student_life_os < ../database/seed.sql
   ```
6. Start the application servers.

### Existing Database Setup Workflow
For databases that already contain application tables from prior manual development:
1. Ensure `backend/.env` points to the existing database.
2. Run baseline to safely record existing migrations in `schema_migrations`:
   ```bash
   cd backend
   npm run db:baseline
   ```
3. Verify status:
   ```bash
   npm run db:status
   ```

### Historical Migration Numbering Gaps
- `database/migrations/` starts at `002_add_profile_fields.sql` and has a gap at `012`.
- **Missing `001`**: Represents the initial base schema originally loaded from `database/schema.sql`.
- **Missing `012`**: Historical gap from Module 9 to 10 development.
- **Rule**: Do **NOT** rename or renumber historical migrations. New migrations must use sequential numbering starting from **`016`** (e.g. `016_add_feature.sql`).

## Development Setup & Server Commands

### 1. Backend API Server (Port 5001)
- **URL**: `http://localhost:5001`
- **Start Command**:
  ```bash
  cd backend
  npm run dev
  ```

### 2. Frontend Development Server (Port 3000)
- **URL**: `http://localhost:3000`
- **Features**: Native Node.js server with clean URL routing (`/login`, `/profile`, `/learning`, `/coding`, `/tasks-habits`, `/goals`, `/fitness`, `/nutrition`, `/weight-calories`, `/analytics`, `/timeline`, `/ai-assistant`) and direct `.html` support.
- **Start Command**:
  ```bash
  cd frontend
  npm run dev
  ```

### 3. Java SE Calculation Engine (Port 8081)
- **URL**: `http://localhost:8081`
- **Documentation**: [`java-engine/README.md`](java-engine/README.md)
- **Build & Run via PowerShell**:
  ```powershell
  cd java-engine
  .\build.ps1
  .\run.ps1
  ```
- **Manual Build & Run**:
  ```bash
  cd java-engine
  javac -d out src/main/java/com/studentlifeos/engine/*.java src/main/java/com/studentlifeos/engine/calculator/*.java
  java -cp out com.studentlifeos.engine.EngineServer
  ```

### 4. Running Automated Tests
- **Backend Test Suites (19 Suites)**:
  ```bash
  cd backend
  npm test
  ```
- **Frontend Server Routing Test Suite**:
  ```bash
  cd frontend
  npm test
  ```
- **Java Engine Test Suites (Unit & Concurrency)**:
  ```powershell
  cd java-engine
  .\test.ps1
  ```


