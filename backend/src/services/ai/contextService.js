const profileService = require('../profileService');
const dashboardService = require('../dashboardService');
const goalService = require('../goalService');
const taskService = require('../taskService');
const habitService = require('../habitService');
const codingService = require('../codingService');
const fitnessService = require('../fitnessService');
const nutritionService = require('../nutritionService');
const weightCaloriesService = require('../weightCaloriesService');
const analyticsService = require('../analyticsService');
const timelineService = require('../timelineService');

/**
 * Context Service
 * Intent detection and contextual data retrieval from Student Life OS modules.
 */
class ContextService {
  /**
   * Detect query intent from user message
   * @param {string} message
   * @returns {Set<string>}
   */
  detectIntents(message = '') {
    const text = String(message).toLowerCase();
    const intents = new Set();

    // Specific domain keywords
    if (/stud(y|ied)|learn|subject|session|exam|academic|lecture/.test(text)) intents.add('learning');
    if (/cod(e|ing)|leetcode|dsa|problem|platform|programming|bug|algorithm/.test(text)) intents.add('coding');
    if (/task|todo|pending|due|priority|deadline/.test(text)) intents.add('tasks');
    if (/habit|streak|routine/.test(text)) intents.add('habits');
    if (/workout|fitness|gym|exercise|muscle|set|rep|cardio|lift/.test(text)) intents.add('fitness');
    if (/nutri|calor|meal|food|diet|protein|carb|fat|eat/.test(text)) intents.add('nutrition');
    if (/weight|scale|target weight|kg|bmi|weigh/.test(text)) intents.add('weight');
    if (/goal|target|milestone|objective/.test(text)) intents.add('goals');
    if (/today|recent|yesterday|did i do|activity|timeline/.test(text)) intents.add('timeline');
    if (/week|month|analytic|report|review|trend|progress|productiv|compare|overview/.test(text)) intents.add('analytics');
    if (/focus|plan|suggest|prioriti|next|schedule|advice/.test(text)) intents.add('planning');

    // If empty or broad greeting/general inquiry, include general overview
    if (intents.size === 0 || /summary|hello|hi|help|dashboard|everything|all/.test(text)) {
      intents.add('general');
    }

    return intents;
  }

  /**
   * Format today's date as YYYY-MM-DD
   */
  getTodayDateString() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  /**
   * Gather structured contextual data for authenticated user
   * @param {number} userId - Authenticated user ID
   * @param {string} message - User query message
   * @returns {Promise<object>}
   */
  async buildContext(userId, message = '') {
    const intents = this.detectIntents(message);
    const isGeneral = intents.has('general') || intents.has('planning') || intents.has('analytics');
    const todayDate = this.getTodayDateString();

    const context = {
      date: todayDate,
      intents: Array.from(intents),
      profile: null,
      dashboard: null,
      goals: null,
      pendingTasks: null,
      taskSummary: null,
      habits: null,
      habitSummary: null,
      learning: null,
      coding: null,
      fitness: null,
      nutrition: null,
      weight: null,
      timeline: null,
      analytics: null,
      weeklyComparison: null
    };

    // Always fetch profile safely
    try {
      const prof = await profileService.getProfile(userId);
      context.profile = {
        name: prof.full_name,
        major: prof.major,
        university: prof.university,
        dailyTargets: {
          studyHours: prof.target_study_hours,
          steps: prof.target_steps,
          calories: prof.target_calories
        }
      };
    } catch {
      context.profile = null;
    }

    const tasksToRun = [];

    // Dashboard summary
    if (isGeneral || intents.has('timeline') || intents.has('tasks')) {
      tasksToRun.push(
        dashboardService.getDashboardSummary(userId)
          .then((res) => { context.dashboard = res?.summary || null; })
          .catch(() => { context.dashboard = null; })
      );
    }

    // Active goals
    if (isGeneral || intents.has('goals') || intents.has('planning') || intents.has('learning') || intents.has('coding') || intents.has('weight')) {
      tasksToRun.push(
        goalService.getGoals(userId, { status: 'active' })
          .then((res) => {
            context.goals = (res || []).slice(0, 10).map((g) => ({
              id: g.id,
              title: g.title,
              category: g.category,
              target_value: g.target_value,
              current_value: g.current_value,
              unit: g.unit,
              progress_percentage: g.progress_percentage,
              end_date: g.end_date,
              is_overdue: g.is_overdue
            }));
          })
          .catch(() => { context.goals = null; })
      );
    }

    // Pending tasks & task summary
    if (isGeneral || intents.has('tasks') || intents.has('planning')) {
      tasksToRun.push(
        taskService.getTasks(userId, { status: 'pending' })
          .then((res) => {
            context.pendingTasks = (res || []).slice(0, 10).map((t) => ({
              id: t.id,
              title: t.title,
              category: t.category,
              priority: t.priority,
              due_date: t.due_date
            }));
          })
          .catch(() => { context.pendingTasks = null; })
      );

      tasksToRun.push(
        taskService.getSummary(userId)
          .then((res) => { context.taskSummary = res || null; })
          .catch(() => { context.taskSummary = null; })
      );
    }

    // Habits
    if (isGeneral || intents.has('habits') || intents.has('planning')) {
      tasksToRun.push(
        habitService.getSummary(userId)
          .then((res) => { context.habitSummary = res || null; })
          .catch(() => { context.habitSummary = null; })
      );
      tasksToRun.push(
        habitService.getHabits(userId)
          .then((res) => {
            context.habits = (res || []).slice(0, 10).map((h) => ({
              id: h.id,
              title: h.title,
              frequency: h.frequency,
              current_streak: h.current_streak,
              completed_today: h.completed_today
            }));
          })
          .catch(() => { context.habits = null; })
      );
    }

    // Learning / Study
    if (isGeneral || intents.has('learning') || intents.has('analytics')) {
      tasksToRun.push(
        analyticsService.getLearningAnalytics(userId, { period: 'last_7_days' })
          .then((res) => {
            context.learning = {
              period: res?.period || 'last_7_days',
              total_hours: res?.total_hours || 0,
              total_sessions: res?.total_sessions || 0,
              subjects: res?.subjects || []
            };
          })
          .catch(() => { context.learning = null; })
      );
    }

    // Coding
    if (isGeneral || intents.has('coding') || intents.has('analytics')) {
      tasksToRun.push(
        codingService.getStats(userId)
          .then((res) => {
            context.coding = {
              today: res?.today || null,
              week: res?.week || null,
              all_time: res?.all_time || null
            };
          })
          .catch(() => { context.coding = null; })
      );
    }

    // Fitness
    if (isGeneral || intents.has('fitness')) {
      tasksToRun.push(
        fitnessService.getSummary(userId)
          .then((res) => { context.fitness = res || null; })
          .catch(() => { context.fitness = null; })
      );
    }

    // Nutrition
    if (isGeneral || intents.has('nutrition')) {
      tasksToRun.push(
        nutritionService.getDailyNutrition(userId, todayDate)
          .then((res) => {
            context.nutrition = {
              date: todayDate,
              calories: res?.total_calories || 0,
              protein_g: res?.total_protein || 0,
              carbs_g: res?.total_carbs || 0,
              fat_g: res?.total_fat || 0,
              target_calories: res?.target_calories || null,
              remaining_calories: res?.remaining_calories || null
            };
          })
          .catch(() => { context.nutrition = null; })
      );
    }

    // Weight
    if (isGeneral || intents.has('weight') || intents.has('goals')) {
      tasksToRun.push(
        weightCaloriesService.getWeightSummary(userId)
          .then((res) => { context.weight = res || null; })
          .catch(() => { context.weight = null; })
      );
    }

    // Timeline / Recent activities
    if (isGeneral || intents.has('timeline')) {
      tasksToRun.push(
        timelineService.getTimeline(userId, { limit: 8 })
          .then((res) => {
            context.timeline = (res?.events || []).map((e) => ({
              type: e.activity_type,
              title: e.title,
              summary: e.summary,
              timestamp: e.timestamp
            }));
          })
          .catch(() => { context.timeline = null; })
      );
    }

    // Weekly Analytics & Comparison
    if (isGeneral || intents.has('analytics')) {
      tasksToRun.push(
        analyticsService.getSummary(userId, { period: 'last_7_days' })
          .then((res) => { context.analytics = res || null; })
          .catch(() => { context.analytics = null; })
      );

      tasksToRun.push(
        analyticsService.getWeeklyComparison(userId)
          .then((res) => { context.weeklyComparison = res || null; })
          .catch(() => { context.weeklyComparison = null; })
      );
    }

    await Promise.allSettled(tasksToRun);
    return context;
  }
}

module.exports = new ContextService();
