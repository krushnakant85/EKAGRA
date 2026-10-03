const searchRepository = require('../repositories/searchRepository');
const { parsePagination } = require('../utils/validation.util');
const { HTTP_STATUS } = require('../config/constants');

const ALLOWED_SEARCH_TYPES = [
  'all',
  'tasks',
  'habits',
  'goals',
  'learning',
  'coding',
  'reminders',
  'notifications',
  'fitness'
];

/**
 * Service orchestrating validation, entity-specific querying,
 * result normalization, and pagination for Global Search.
 */
class SearchService {
  /**
   * Execute global or type-filtered search
   * @param {number} userId - Authenticated user ID
   * @param {object} params - { q, type, page, limit }
   */
  async search(userId, params = {}) {
    const { q, type = 'all', page: rawPage, limit: rawLimit } = params;

    // 1. Validate search query
    if (q === undefined || q === null) {
      const error = new Error('Search query (q) is required');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (typeof q !== 'string' || q.trim() === '') {
      const error = new Error('Search query (q) cannot be empty');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const searchTerm = q.trim();
    if (searchTerm.length > 100) {
      const error = new Error('Search query cannot exceed 100 characters');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 2. Validate search type
    const searchType = String(type).trim().toLowerCase();
    if (!ALLOWED_SEARCH_TYPES.includes(searchType)) {
      const error = new Error(
        `Invalid search type: '${type}'. Allowed types are: ${ALLOWED_SEARCH_TYPES.join(', ')}`
      );
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 3. Validate pagination parameters (default 20, max 100)
    const { page, limit, offset } = parsePagination(rawPage, rawLimit, 20, 100);

    let total = 0;
    let results = [];

    if (searchType === 'tasks') {
      const data = await searchRepository.searchTasks(userId, searchTerm, limit, offset);
      total = data.total;
      results = data.rows.map(this.normalizeTask);
    } else if (searchType === 'habits') {
      const data = await searchRepository.searchHabits(userId, searchTerm, limit, offset);
      total = data.total;
      results = data.rows.map(this.normalizeHabit);
    } else if (searchType === 'goals') {
      const data = await searchRepository.searchGoals(userId, searchTerm, limit, offset);
      total = data.total;
      results = data.rows.map(this.normalizeGoal);
    } else if (searchType === 'learning') {
      const data = await searchRepository.searchLearning(userId, searchTerm, limit, offset);
      total = data.total;
      const subjects = data.subjects.map(this.normalizeSubject);
      const sessions = data.sessions.map(this.normalizeStudySession);
      results = [...subjects, ...sessions].slice(0, limit);
    } else if (searchType === 'coding') {
      const data = await searchRepository.searchCoding(userId, searchTerm, limit, offset);
      total = data.total;
      results = data.rows.map(this.normalizeCoding);
    } else if (searchType === 'reminders') {
      const data = await searchRepository.searchReminders(userId, searchTerm, limit, offset);
      total = data.total;
      results = data.rows.map(this.normalizeReminder);
    } else if (searchType === 'notifications') {
      const data = await searchRepository.searchNotifications(userId, searchTerm, limit, offset);
      total = data.total;
      results = data.rows.map(this.normalizeNotification);
    } else if (searchType === 'fitness') {
      const data = await searchRepository.searchFitness(userId, searchTerm, limit, offset);
      total = data.total;
      const workouts = data.workouts.map(this.normalizeWorkout);
      const exercises = data.exercises.map(this.normalizeExercise);
      results = [...workouts, ...exercises].slice(0, limit);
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
        fitnessData
      ] = await Promise.all([
        searchRepository.searchTasks(userId, searchTerm, limit, 0),
        searchRepository.searchHabits(userId, searchTerm, limit, 0),
        searchRepository.searchGoals(userId, searchTerm, limit, 0),
        searchRepository.searchLearning(userId, searchTerm, limit, 0),
        searchRepository.searchCoding(userId, searchTerm, limit, 0),
        searchRepository.searchReminders(userId, searchTerm, limit, 0),
        searchRepository.searchNotifications(userId, searchTerm, limit, 0),
        searchRepository.searchFitness(userId, searchTerm, limit, 0)
      ]);

      total =
        tasksData.total +
        habitsData.total +
        goalsData.total +
        learningData.total +
        codingData.total +
        remindersData.total +
        notificationsData.total +
        fitnessData.total;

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
        ...fitnessData.exercises.map(this.normalizeExercise)
      ];

      // Sort exact or prefix matches higher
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

      results = combined.slice(offset, offset + limit);
    }

    return {
      query: searchTerm,
      type: searchType,
      results,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1
      }
    };
  }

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
        due_date: row.due_date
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
        is_archived: Boolean(row.is_archived)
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
        target_value: row.target_value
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
        code: row.code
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
        subject: row.subject_name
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
        log_date: row.log_date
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
        is_active: Boolean(row.is_active)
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
        is_read: row.read_at !== null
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
        duration: row.duration_minutes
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
}

module.exports = new SearchService();
