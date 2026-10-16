# Module 24: Advanced Search, Filters & Saved Views

**EKAGRA**
*Track your life. Build your goals. Measure your growth.*

---

## 1. Overview & Architecture

Module 24 extends the existing global search infrastructure in EKAGRA into a unified, paginated, multi-domain search and filter engine with custom user-scoped Saved Views.

### Product Philosophy Alignment
`TRACK Ã¢â€ â€™ PLAN Ã¢â€ â€™ EXECUTE Ã¢â€ â€™ MEASURE Ã¢â€ â€™ ANALYZE Ã¢â€ â€™ IMPROVE Ã¢â€ â€™ ACHIEVE Ã¢â€ â€™ SAFEGUARD Ã¢â€ â€™ SEARCH & DISCOVER`

Users can search across all supported personal data domains with entity-specific filters, deterministic sorting, stable offset/limit pagination, and persist frequently used search/filter configurations into reusable Saved Views.

---

## 2. Supported Search Domains & Filter Capabilities

The search engine inspects only real, meaningful text fields and applies domain-specific filters using strict parameterized queries:

| Domain Key (`type`) | Database Table | Searchable Text Fields | Supported Entity Filters | Allowlisted Sort Columns |
| :--- | :--- | :--- | :--- | :--- |
| `tasks` | `tasks` | `title`, `description` | `status` (`pending`, `completed`, `cancelled`), `priority` (`low`, `medium`, `high`), `category` (`academic`, `coding`, `fitness`, `personal`, `admin`), `startDate`, `endDate` | `created_at`, `due_date`, `title`, `priority` |
| `habits` | `habits` | `title` | `status` (`active`, `archived`), `frequency` (`daily`, `weekdays`, `weekly`), `startDate`, `endDate` | `created_at`, `title` |
| `goals` | `goals` | `title`, `category` | `status` (`active`, `completed`, `cancelled`, `paused`, `abandoned`), `category` (`academic`, `coding`, `fitness`, `personal`, `career`), `startDate`, `endDate` | `created_at`, `end_date`, `target_date`, `title` |
| `learning` | `subjects`, `study_sessions` | Subject `name`, `code`, Session `notes` | `session_type`, `status`, `startDate`, `endDate` | `created_at`, `start_time`, `name` |
| `coding` | `coding_logs` | `platform`, `topic_tag`, `notes` | `platform` (e.g. `LeetCode`, `Codeforces`), `startDate`, `endDate` | `log_date`, `created_at`, `time_spent_minutes` |
| `workouts` | `workouts` | `title`, `notes`, `workout_type` | `workout_type` (`strength`, `cardio`, `calisthenics`, `sports`), `startDate`, `endDate` | `performed_at`, `created_at`, `duration_minutes` |
| `meals` | `meals` | `notes`, `meal_type` | `meal_type` (`breakfast`, `lunch`, `dinner`, `snack`), `startDate`, `endDate` | `consumed_at`, `created_at`, `total_calories` |
| `history` | `activity_timeline` | `title`, `summary`, `activity_type`, `event_action` | `activity_type`, `event_action`, `startDate`, `endDate` | `timestamp`, `id` |
| `all` | Aggregate | All above domains | Combined multi-domain text search | Normalized result list with domain badges |

---

## 3. Database Schema: User Saved Views

User-scoped saved search and filter presets are persisted in `user_saved_views` via migration `database/migrations/024_user_saved_views.sql`:

```sql
CREATE TABLE IF NOT EXISTS user_saved_views (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  search_query VARCHAR(255) NULL,
  entity_type VARCHAR(50) NOT NULL DEFAULT 'all',
  filters_json JSON NULL,
  sort_by VARCHAR(50) NULL DEFAULT 'created_at',
  sort_order ENUM('asc', 'desc') NOT NULL DEFAULT 'desc',
  page_size SMALLINT UNSIGNED NOT NULL DEFAULT 20,
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_saved_views_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uk_user_saved_view_name (user_id, name),
  INDEX idx_saved_views_user (user_id),
  INDEX idx_saved_views_user_type (user_id, entity_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### Security & Integrity Guarantees
1. **User Isolation**: Every query (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) derives `user_id` strictly from the verified JWT payload (`req.user.id`).
2. **Case-Insensitive Duplicate Prevention**: An authenticated user cannot create duplicate view names (enforced via database unique constraint and case-insensitive check returning HTTP 409 Conflict).
3. **Safe Parameter Validation**: Filter JSON is validated on input; raw SQL strings, expressions, or unverified column names are rejected with HTTP 400 Bad Request.
4. **Sort Allowlist**: Sorting attributes are matched against strict entity allowlists. Unmatched columns trigger HTTP 400, preventing SQL injection.

---

## 4. API Endpoints

### 4.1 Advanced Search
- **`GET /api/search`**
  - **Query Parameters**:
    - `q` (string, max 100 chars, optional when filters or `allowEmpty=true` provided)
    - `type` (`all`, `tasks`, `habits`, `goals`, `learning`, `coding`, `workouts`, `meals`, `history`)
    - `status` (string, entity-appropriate)
    - `priority` (string, `low` | `medium` | `high`)
    - `category` (string, entity-appropriate)
    - `platform` (string, coding logs platform)
    - `meal_type` (string, `breakfast` | `lunch` | `dinner` | `snack`)
    - `startDate` (ISO date `YYYY-MM-DD`)
    - `endDate` (ISO date `YYYY-MM-DD`)
    - `sortBy` (allowlisted column name)
    - `sortOrder` (`asc` | `desc`, default `desc`)
    - `page` (integer >= 1, default 1)
    - `limit` (integer 1-100, default 20)
    - `allowEmpty` (boolean, default false)
  - **Response**: Standard API format with `data.results`, `data.pagination` (`page`, `limit`, `total`, `totalPages`), and `data.activeFilters`.

### 4.2 Saved Views CRUD
- **`GET /api/search/saved-views`**: Returns array of user's saved views with parsed filters.
- **`GET /api/search/saved-views/:id`**: Returns a single user-owned saved view.
- **`POST /api/search/saved-views`**: Creates a new saved view. Returns HTTP 201 Created or 409 Conflict if name exists.
- **`PUT /api/search/saved-views/:id`**: Renames or updates filter criteria for a user-owned view. Returns HTTP 200 OK.
- **`DELETE /api/search/saved-views/:id`**: Deletes a user-owned saved view. Returns HTTP 200 OK.
- **`POST /api/search/saved-views/:id/apply`**: Executes the saved view search immediately and returns results + pagination.

---

## 5. Frontend User Interface

- **Route**: `GET /search` (`frontend/search.html`, controller `frontend/js/views/searchView.js`, styles `frontend/css/pages/search.css`).
- **Features**:
  - Global Search Integration: Quick navigation from `Ctrl+K` dialog ("Advanced Search & Saved Views Ã¢â€ â€™").
  - Search Input: Debounced (300ms) with clear button.
  - Domain Tabs: Quick-switch between All, Tasks, Habits, Goals, Learning, Coding, Workouts, Meals, and History with live result counters.
  - Collapsible Filter Panel: Domain-sensitive controls for status, priority, category, platform, meal type, and date ranges.
  - Saved Views Bar: Quick chip selection, Save Current View modal, Rename/Update modal, and Delete confirmation modal.
  - Responsive Pagination: Previous / Next buttons and direct page indicator.
  - Accessible & Safe: Focus rings, keyboard shortcuts, DOM text escaping (`escapeHtml`).
