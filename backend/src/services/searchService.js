const searchRepository = require('../repositories/searchRepository');
const savedViewsRepository = require('../repositories/savedViewsRepository');
const { parsePagination } = require('../utils/validation.util');
const { HTTP_STATUS } = require('../config/constants');

const ALLOWED_SEARCH_TYPES = [
  'all',
  'tasks',
  'habits',
  'goals',
  'learning',
  'study_sessions',
  'coding',
  'reminders',
  'notifications',
  'fitness',
  'workouts',
  'meals',
  'nutrition',
  'activity_history',
  'timeline'
];

const VALID_SORT_ORDERS = ['asc', 'desc'];

const ALLOWED_SORT_COLUMNS = [
  'created_at',
  'due_date',
  'start_time',
  'target_date',
  'log_date',
  'performed_at',
  'consumed_at',
  'scheduled_at',
  'title',
  'priority',
  'duration_minutes',
  'problems_solved',
  'time_spent_minutes',
  'total_calories'
];

const ALLOWED_FILTER_KEYS = [
  'status',
  'priority',
  'category',
  'platform',
  'workout_type',
  'meal_type',
  'session_type',
  'activity_type',
  'entity_type',
  'startDate',
  'endDate',
  'is_archived',
  'is_active',
  'is_read'
];

/**
 * Service orchestrating validation, entity-specific querying,
 * result normalization, pagination, and user-scoped Saved Views.
 */
class SearchService {
  /**
   * Execute global or type-filtered search with advanced filters
   * @param {number} userId - Authenticated user ID
   * @param {object} params - { q, type, page, limit, startDate, endDate, status, priority, category, platform, ... }
   */
  async search(userId, params = {}) {
    const {
      q,
      type = 'all',
      page: rawPage,
      limit: rawLimit,
      startDate,
      endDate,
      status,
      priority,
      category,
      platform,
      workout_type,
      meal_type,
      session_type,
      activity_type,
      entity_type,
      sortBy,
      sortOrder,
      allowEmpty
    } = params;

    const hasFilters = Boolean(
      startDate || endDate || status || priority || category || platform ||
      workout_type || meal_type || session_type || activity_type || entity_type || allowEmpty
    );

    // 1. Validate search query (backward-compatible: required when no filters are present)
    if (q === undefined || q === null) {
      if (!hasFilters) {
        const error = new Error('Search query (q) is required');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
    } else if (typeof q !== 'string') {
      const error = new Error('Search query (q) must be a string');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    } else if (q.trim() === '') {
      if (!hasFilters) {
        const error = new Error('Search query (q) cannot be empty');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
    }

    const searchTerm = q && typeof q === 'string' ? q.trim() : '';
    if (searchTerm.length > 100) {
      const error = new Error('Search query cannot exceed 100 characters');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 2. Validate search type
    const rawType = String(type).trim().toLowerCase();
    if (!ALLOWED_SEARCH_TYPES.includes(rawType)) {
      const error = new Error(
        `Invalid search type: '${type}'. Allowed types are: ${ALLOWED_SEARCH_TYPES.join(', ')}`
      );
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Map aliases
    let searchType = rawType;
    if (rawType === 'workouts') searchType = 'fitness';
    if (rawType === 'nutrition') searchType = 'meals';
    if (rawType === 'timeline') searchType = 'activity_history';
    if (rawType === 'study_sessions') searchType = 'learning';

    // 3. Validate date formats
    if (startDate && isNaN(Date.parse(startDate))) {
      const error = new Error('Invalid startDate format. Expected YYYY-MM-DD or ISO 8601.');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    if (endDate && isNaN(Date.parse(endDate))) {
      const error = new Error('Invalid endDate format. Expected YYYY-MM-DD or ISO 8601.');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 4. Validate sort parameters
    if (sortOrder && !VALID_SORT_ORDERS.includes(String(sortOrder).toLowerCase())) {
      const error = new Error(`Invalid sortOrder: '${sortOrder}'. Allowed: asc, desc`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    if (sortBy && !ALLOWED_SORT_COLUMNS.includes(String(sortBy).toLowerCase())) {
      const error = new Error(`Invalid sortBy: '${sortBy}'. Must be an allowlisted field.`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 5. Validate pagination parameters (default 20, max 100)
    const { page, limit, offset } = parsePagination(rawPage, rawLimit, 20, 100);

    const queryOptions = {
      status,
      priority,
      category,
      platform,
      workout_type,
      meal_type,
      session_type,
      activity_type,
      entity_type,
      startDate,
      endDate,
      sortBy: sortBy ? String(sortBy).toLowerCase() : undefined,
      sortOrder: sortOrder ? String(sortOrder).toLowerCase() : undefined
    };

    let total = 0;
    let results = [];

    if (searchType === 'tasks') {
      const data = await searchRepository.searchTasks(userId, searchTerm, limit, offset, queryOptions);
      total = data.total;
      results = data.rows.map(this.normalizeTask);
    } else if (searchType === 'habits') {
      const data = await searchRepository.searchHabits(userId, searchTerm, limit, offset, queryOptions);
      total = data.total;
      results = data.rows.map(this.normalizeHabit);
    } else if (searchType === 'goals') {
      const data = await searchRepository.searchGoals(userId, searchTerm, limit, offset, queryOptions);
      total = data.total;
      results = data.rows.map(this.normalizeGoal);
    } else if (searchType === 'learning') {
      const data = await searchRepository.searchLearning(userId, searchTerm, limit, offset, queryOptions);
      total = data.total;
      const subjects = data.subjects.map(this.normalizeSubject);
      const sessions = data.sessions.map(this.normalizeStudySession);
      results = [...subjects, ...sessions].slice(0, limit);
    } else if (searchType === 'coding') {
      const data = await searchRepository.searchCoding(userId, searchTerm, limit, offset, queryOptions);
      total = data.total;
      results = data.rows.map(this.normalizeCoding);
    } else if (searchType === 'fitness') {
      const data = await searchRepository.searchFitness(userId, searchTerm, limit, offset, queryOptions);
      total = data.total;
      const workouts = data.workouts.map(this.normalizeWorkout);
      const exercises = data.exercises.map(this.normalizeExercise);
      results = [...workouts, ...exercises].slice(0, limit);
    } else if (searchType === 'meals') {
      const data = await searchRepository.searchMeals(userId, searchTerm, limit, offset, queryOptions);
      total = data.total;
      results = data.rows.map(this.normalizeMeal);
    } else if (searchType === 'activity_history') {
      const data = await searchRepository.searchActivityHistory(userId, searchTerm, limit, offset, queryOptions);
      total = data.total;
      results = data.rows.map(this.normalizeActivity);
    } else if (searchType === 'reminders') {
      const data = await searchRepository.searchReminders(userId, searchTerm, limit, offset, queryOptions);
      total = data.total;
      results = data.rows.map(this.normalizeReminder);
    } else if (searchType === 'notifications') {
      const data = await searchRepository.searchNotifications(userId, searchTerm, limit, offset, queryOptions);
      total = data.total;
      results = data.rows.map(this.normalizeNotification);
    } else {
      // type === 'all': Aggregate search across all core entities
      const [
        tasksData,
        habitsData,
        goalsData,
        learningData,
        codingData,
        remindersData,
        notificationsData,
        fitnessData,
        mealsData,
        activityData
      ] = await Promise.all([
        searchRepository.searchTasks(userId, searchTerm, limit, 0, queryOptions),
        searchRepository.searchHabits(userId, searchTerm, limit, 0, queryOptions),
        searchRepository.searchGoals(userId, searchTerm, limit, 0, queryOptions),
        searchRepository.searchLearning(userId, searchTerm, limit, 0, queryOptions),
        searchRepository.searchCoding(userId, searchTerm, limit, 0, queryOptions),
        searchRepository.searchReminders(userId, searchTerm, limit, 0, queryOptions),
        searchRepository.searchNotifications(userId, searchTerm, limit, 0, queryOptions),
        searchRepository.searchFitness(userId, searchTerm, limit, 0, queryOptions),
        searchRepository.searchMeals(userId, searchTerm, limit, 0, queryOptions),
        searchRepository.searchActivityHistory(userId, searchTerm, limit, 0, queryOptions)
      ]);

      total =
        tasksData.total +
        habitsData.total +
        goalsData.total +
        learningData.total +
        codingData.total +
        remindersData.total +
        notificationsData.total +
        fitnessData.total +
        mealsData.total +
        activityData.total;

      const combined = [
        ...tasksData.rows.map(this.normalizeTask),
        ...habitsData.rows.map(this.normalizeHabit),
        ...goalsData.rows.map(this.normalizeGoal),
        ...learningData.subjects.map(this.normalizeSubject),
        ...learningData.sessions.map(this.normalizeStudySession),
        ...codingData.rows.map(this.normalizeCoding),
        ...remindersData.rows.map(this.normalizeReminder),
        ...notificationsData.rows.map(this.normalizeNotification),
        ...fitnessData.workouts.map(this.normalizeWorkout),
        ...fitnessData.exercises.map(this.normalizeExercise),
        ...mealsData.rows.map(this.normalizeMeal),
        ...activityData.rows.map(this.normalizeActivity)
      ];

      // Sort exact or prefix matches higher if searchTerm provided
      if (searchTerm) {
        const lowerQuery = searchTerm.toLowerCase();
        combined.sort((a, b) => {
          const aTitleLower = (a.title || '').toLowerCase();
          const bTitleLower = (b.title || '').toLowerCase();
          const aExact = aTitleLower === lowerQuery;
          const bExact = bTitleLower === lowerQuery;
          if (aExact && !bExact) return -1;
          if (!aExact && bExact) return 1;

          const aStarts = aTitleLower.startsWith(lowerQuery);
          const bStarts = bTitleLower.startsWith(lowerQuery);
          if (aStarts && !bStarts) return -1;
          if (!aStarts && bStarts) return 1;

          return 0;
        });
      }

      results = combined.slice(offset, offset + limit);
    }

    return {
      query: searchTerm,
      type: rawType,
      filters: queryOptions,
      results,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

  // ===========================================================================
  // SAVED VIEWS METHODS (Module 24)
  // ===========================================================================

  /**
   * List all saved views for the user
   * @param {number} userId
   * @returns {Promise<Array<object>>}
   */
  async getSavedViews(userId) {
    return savedViewsRepository.findByUserId(userId);
  }

  /**
   * Get single saved view by ID
   * @param {number} userId
   * @param {number} id
   * @returns {Promise<object>}
   */
  async getSavedView(userId, id) {
    const view = await savedViewsRepository.findById(userId, id);
    if (!view) {
      const error = new Error('Saved view not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }
    return view;
  }

  /**
   * Create a new saved search/filter view
   * @param {number} userId
   * @param {object} data
   * @returns {Promise<object>}
   */
  async createSavedView(userId, data = {}) {
    const {
      name,
      description = null,
      searchQuery = null,
      entityType = 'all',
      filters = {},
      sortBy = 'created_at',
      sortOrder = 'desc',
      pageSize = 20
    } = data;

    // Validate Name
    if (!name || typeof name !== 'string' || name.trim() === '') {
      const error = new Error('Saved view name is required');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    const trimmedName = name.trim();
    if (trimmedName.length > 100) {
      const error = new Error('Saved view name cannot exceed 100 characters');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Duplicate name check (case-insensitive) -> 409 Conflict
    const existing = await savedViewsRepository.findByName(userId, trimmedName);
    if (existing) {
      const error = new Error(`A saved view with the name '${trimmedName}' already exists.`);
      error.statusCode = HTTP_STATUS.CONFLICT;
      throw error;
    }

    // Validate Entity Type
    const cleanType = String(entityType).trim().toLowerCase();
    if (!ALLOWED_SEARCH_TYPES.includes(cleanType)) {
      const error = new Error(`Invalid entityType: '${entityType}'`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Validate & Sanitize Filters JSON
    const sanitizedFilters = this._validateFilterJson(filters);

    // Validate Sort options
    if (sortBy && !ALLOWED_SORT_COLUMNS.includes(String(sortBy).toLowerCase())) {
      const error = new Error(`Invalid sortBy column: '${sortBy}'`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }
    if (sortOrder && !VALID_SORT_ORDERS.includes(String(sortOrder).toLowerCase())) {
      const error = new Error(`Invalid sortOrder: '${sortOrder}'`);
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Validate Page Size
    const cleanPageSize = Math.max(5, Math.min(100, parseInt(pageSize, 10) || 20));

    return savedViewsRepository.create(userId, {
      name: trimmedName,
      description: description ? String(description).slice(0, 255) : null,
      searchQuery: searchQuery ? String(searchQuery).slice(0, 100) : null,
      entityType: cleanType,
      filters: sanitizedFilters,
      sortBy: sortBy ? String(sortBy).toLowerCase() : 'created_at',
      sortOrder: sortOrder ? String(sortOrder).toLowerCase() : 'desc',
      pageSize: cleanPageSize
    });
  }

  /**
   * Update an existing saved view
   * @param {number} userId
   * @param {number} id
   * @param {object} data
   * @returns {Promise<object>}
   */
  async updateSavedView(userId, id, data = {}) {
    const existingView = await savedViewsRepository.findById(userId, id);
    if (!existingView) {
      const error = new Error('Saved view not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    const updates = {};

    if (data.name !== undefined) {
      if (typeof data.name !== 'string' || data.name.trim() === '') {
        const error = new Error('Saved view name cannot be empty');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      const trimmedName = data.name.trim();
      if (trimmedName.length > 100) {
        const error = new Error('Saved view name cannot exceed 100 characters');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }

      // Check name uniqueness excluding current ID -> 409 Conflict
      const duplicate = await savedViewsRepository.findByName(userId, trimmedName, id);
      if (duplicate) {
        const error = new Error(`A saved view with the name '${trimmedName}' already exists.`);
        error.statusCode = HTTP_STATUS.CONFLICT;
        throw error;
      }
      updates.name = trimmedName;
    }

    if (data.description !== undefined) {
      updates.description = data.description ? String(data.description).slice(0, 255) : null;
    }

    if (data.searchQuery !== undefined) {
      updates.searchQuery = data.searchQuery ? String(data.searchQuery).slice(0, 100) : null;
    }

    if (data.entityType !== undefined) {
      const cleanType = String(data.entityType).trim().toLowerCase();
      if (!ALLOWED_SEARCH_TYPES.includes(cleanType)) {
        const error = new Error(`Invalid entityType: '${data.entityType}'`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      updates.entityType = cleanType;
    }

    if (data.filters !== undefined) {
      updates.filters = this._validateFilterJson(data.filters);
    }

    if (data.sortBy !== undefined) {
      if (!ALLOWED_SORT_COLUMNS.includes(String(data.sortBy).toLowerCase())) {
        const error = new Error(`Invalid sortBy column: '${data.sortBy}'`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      updates.sortBy = String(data.sortBy).toLowerCase();
    }

    if (data.sortOrder !== undefined) {
      if (!VALID_SORT_ORDERS.includes(String(data.sortOrder).toLowerCase())) {
        const error = new Error(`Invalid sortOrder: '${data.sortOrder}'`);
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      updates.sortOrder = String(data.sortOrder).toLowerCase();
    }

    if (data.pageSize !== undefined) {
      updates.pageSize = Math.max(5, Math.min(100, parseInt(data.pageSize, 10) || 20));
    }

    return savedViewsRepository.update(userId, id, updates);
  }

  /**
   * Delete a saved view
   * @param {number} userId
   * @param {number} id
   * @returns {Promise<{ success: boolean, message: string }>}
   */
  async deleteSavedView(userId, id) {
    const existingView = await savedViewsRepository.findById(userId, id);
    if (!existingView) {
      const error = new Error('Saved view not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    await savedViewsRepository.delete(userId, id);
    return { success: true, message: 'Saved view deleted successfully' };
  }

  /**
   * Apply a saved view and return search results
   * @param {number} userId
   * @param {number} id
   * @param {object} overrideParams
   * @returns {Promise<object>}
   */
  async applySavedView(userId, id, overrideParams = {}) {
    const view = await this.getSavedView(userId, id);

    const mergedParams = {
      q: view.searchQuery || '',
      type: view.entityType || 'all',
      sortBy: view.sortBy || 'created_at',
      sortOrder: view.sortOrder || 'desc',
      limit: view.pageSize || 20,
      allowEmpty: true,
      ...(view.filters || {}),
      ...overrideParams
    };

    const searchResults = await this.search(userId, mergedParams);
    return {
      appliedView: view,
      ...searchResults
    };
  }

  /**
   * Validate filter JSON structure, rejecting arbitrary code/keys
   * @private
   */
  _validateFilterJson(rawFilters) {
    let parsed = rawFilters;
    if (typeof rawFilters === 'string') {
      try {
        parsed = JSON.parse(rawFilters);
      } catch {
        const error = new Error('Malformed filter JSON format');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }

    const clean = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (ALLOWED_FILTER_KEYS.includes(key)) {
        if (typeof val === 'string') {
          clean[key] = val.trim().slice(0, 100);
        } else if (typeof val === 'number' || typeof val === 'boolean') {
          clean[key] = val;
        }
      }
    }

    return clean;
  }

  // ===========================================================================
  // NORMALIZATION HELPERS
  // ===========================================================================

  normalizeTask(row) {
    return {
      type: 'tasks',
      id: row.id,
      title: row.title,
      description: row.description || `Priority: ${row.priority} • Status: ${row.status}`,
      url: '/tasks-habits',
      meta: {
        category: row.category,
        priority: row.priority,
        status: row.status,
        due_date: row.due_date,
        created_at: row.created_at
      }
    };
  }

  normalizeHabit(row) {
    return {
      type: 'habits',
      id: row.id,
      title: row.title,
      description: `Frequency: ${row.frequency} • Target: ${row.target_days_per_week} days/week`,
      url: '/tasks-habits',
      meta: {
        frequency: row.frequency,
        target_days_per_week: row.target_days_per_week,
        is_archived: Boolean(row.is_archived),
        created_at: row.created_at
      }
    };
  }

  normalizeGoal(row) {
    return {
      type: 'goals',
      id: row.id,
      title: row.title,
      description: `Category: ${row.category} • Target: ${row.target_value} ${row.unit || ''} • Status: ${row.status}`,
      url: '/goals',
      meta: {
        category: row.category,
        status: row.status,
        target_value: row.target_value,
        created_at: row.created_at
      }
    };
  }

  normalizeSubject(row) {
    return {
      type: 'learning',
      id: row.id,
      title: row.title + (row.code ? ` (${row.code})` : ''),
      description: `Subject • Target: ${row.target_hours_per_week} hrs/week`,
      url: '/learning',
      meta: {
        subType: 'subject',
        code: row.code,
        created_at: row.created_at
      }
    };
  }

  normalizeStudySession(row) {
    return {
      type: 'learning',
      id: row.id,
      title: row.subject_name ? `${row.subject_name} Session` : 'Study Session',
      description: row.notes || `Duration: ${row.duration_minutes || 0} mins`,
      url: '/learning',
      meta: {
        subType: 'session',
        duration_minutes: row.duration_minutes,
        subject: row.subject_name,
        created_at: row.created_at
      }
    };
  }

  normalizeCoding(row) {
    return {
      type: 'coding',
      id: row.id,
      title: `${row.platform}${row.topic_tag ? ' - ' + row.topic_tag : ''}`,
      description: row.notes || `${row.problems_solved} problems solved • ${row.time_spent_minutes} mins`,
      url: '/coding',
      meta: {
        platform: row.platform,
        topic: row.topic_tag,
        problems_solved: row.problems_solved,
        log_date: row.log_date,
        created_at: row.created_at
      }
    };
  }

  normalizeReminder(row) {
    return {
      type: 'reminders',
      id: row.id,
      title: row.title,
      description: row.message || `Type: ${row.reminder_type} • Repeat: ${row.repeat_type}`,
      url: '/dashboard',
      meta: {
        reminder_type: row.reminder_type,
        repeat_type: row.repeat_type,
        is_active: Boolean(row.is_active),
        created_at: row.created_at
      }
    };
  }

  normalizeNotification(row) {
    return {
      type: 'notifications',
      id: row.id,
      title: row.title,
      description: row.message || `Type: ${row.notification_type}`,
      url: '/dashboard',
      meta: {
        notification_type: row.notification_type,
        is_read: row.read_at !== null,
        created_at: row.created_at
      }
    };
  }

  normalizeWorkout(row) {
    return {
      type: 'fitness',
      id: row.id,
      title: row.title,
      description: row.notes || `Workout (${row.workout_type}) • ${row.duration_minutes || 0} mins`,
      url: '/fitness',
      meta: {
        subType: 'workout',
        workout_type: row.workout_type,
        duration: row.duration_minutes,
        created_at: row.created_at
      }
    };
  }

  normalizeExercise(row) {
    return {
      type: 'fitness',
      id: row.id,
      title: row.title,
      description: `Exercise • Equipment: ${row.equipment_type || 'None'}`,
      url: '/fitness',
      meta: {
        subType: 'exercise',
        equipment: row.equipment_type,
        is_custom: Boolean(row.is_custom)
      }
    };
  }

  normalizeMeal(row) {
    const mealTypeFormatted = row.meal_type ? row.meal_type.charAt(0).toUpperCase() + row.meal_type.slice(1) : 'Meal';
    return {
      type: 'meals',
      id: row.id,
      title: `${mealTypeFormatted} (${row.total_calories || 0} kcal)`,
      description: row.notes || `${row.total_protein_g || 0}g protein • ${row.total_carbs_g || 0}g carbs • ${row.total_fat_g || 0}g fat`,
      url: '/nutrition',
      meta: {
        meal_type: row.meal_type,
        total_calories: row.total_calories,
        consumed_at: row.consumed_at,
        created_at: row.created_at
      }
    };
  }

  normalizeActivity(row) {
    return {
      type: 'activity_history',
      id: row.id,
      title: row.title || `${row.activity_type || 'Activity'}`,
      description: row.summary || `Activity logged in ${row.activity_type || 'system'}`,
      url: '/history',
      meta: {
        activity_type: row.activity_type,
        event_action: row.event_action,
        created_at: row.created_at
      }
    };
  }
}

module.exports = new SearchService();
