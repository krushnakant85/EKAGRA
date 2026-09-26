const AIProvider = require('./aiProvider');

/**
 * Fallback AI Provider
 * Deterministic, factual response generator for Student Life OS data
 * Operates without external API keys or network dependencies.
 */
class FallbackProvider extends AIProvider {
  /**
   * Generate deterministic assistant response grounded in context
   * @param {object} params
   * @param {string} params.prompt
   * @param {object} params.context
   * @returns {Promise<{ content: string, provider: string, model: string }>}
   */
  async generateResponse({ prompt = '', context = {} }) {
    // Extract user question if formatted prompt was supplied, otherwise use full text
    const questionMatch = prompt.match(/USER QUESTION:\s*([\s\S]*?)(?:\nPlease answer|$)/i);
    const text = (questionMatch ? questionMatch[1] : (prompt || '')).toLowerCase().trim();
    const dateStr = context.date || new Date().toISOString().slice(0, 10);

    // 1. Daily Summary / What did I do today / Today's activity
    if (/daily summary|today.*activity|what did i do today|today.*accomplish|how did i do today/.test(text)) {
      return {
        provider: 'fallback',
        model: 'deterministic-rules',
        content: this._formatDailySummary(context, dateStr)
      };
    }

    // 2. Weekly Review / How productive was I this week / Weekly summary
    if (/weekly|how productive was i|this week.*accomplish|week.*overview|week.*review|week.*summary/.test(text)) {
      return {
        provider: 'fallback',
        model: 'deterministic-rules',
        content: this._formatWeeklyReview(context)
      };
    }


    // 3. Plan my day / What should I focus on today
    if (/focus|plan.*day|plan.*next|what should i do/.test(text)) {
      return {
        provider: 'fallback',
        model: 'deterministic-rules',
        content: this._formatPlanningSuggestion(context, dateStr)
      };
    }

    // 4. Tasks
    if (/task|todo|pending/.test(text)) {
      return {
        provider: 'fallback',
        model: 'deterministic-rules',
        content: this._formatTasksResponse(context)
      };
    }

    // 5. Goals
    if (/goal|milestone|target/.test(text) && !/weight/.test(text)) {
      return {
        provider: 'fallback',
        model: 'deterministic-rules',
        content: this._formatGoalsResponse(context)
      };
    }

    // 6. Study / Learning
    if (/stud(y|ied)|learn|subject|session/.test(text)) {
      return {
        provider: 'fallback',
        model: 'deterministic-rules',
        content: this._formatLearningResponse(context)
      };
    }

    // 7. Coding
    if (/cod(e|ing)|leetcode|problem|platform|dsa/.test(text)) {
      return {
        provider: 'fallback',
        model: 'deterministic-rules',
        content: this._formatCodingResponse(context)
      };
    }

    // 8. Fitness / Workout
    if (/workout|fitness|gym|exercise|muscle|set|rep/.test(text)) {
      return {
        provider: 'fallback',
        model: 'deterministic-rules',
        content: this._formatFitnessResponse(context)
      };
    }

    // 9. Nutrition / Calories
    if (/nutri|calor|meal|food|protein|carb|fat/.test(text)) {
      return {
        provider: 'fallback',
        model: 'deterministic-rules',
        content: this._formatNutritionResponse(context, dateStr)
      };
    }

    // 10. Weight
    if (/weight|scale|kg|bmi/.test(text)) {
      return {
        provider: 'fallback',
        model: 'deterministic-rules',
        content: this._formatWeightResponse(context)
      };
    }

    // 11. Habits
    if (/habit|streak/.test(text)) {
      return {
        provider: 'fallback',
        model: 'deterministic-rules',
        content: this._formatHabitsResponse(context)
      };
    }

    // 12. General fallback response
    return {
      provider: 'fallback',
      model: 'deterministic-rules',
      content: this._formatGeneralResponse(context)
    };
  }

  _formatDailySummary(context, dateStr) {
    const d = context.dashboard || {};
    const n = context.nutrition || {};

    const workoutText = d.workouts > 0 ? `${d.workouts} workout(s) logged` : 'No workout recorded.';
    const nutritionText = n.calories > 0
      ? `${n.calories} kcal (Protein: ${n.protein_g}g, Carbs: ${n.carbs_g}g, Fat: ${n.fat_g}g)`
      : (d.calories_consumed > 0 ? `${d.calories_consumed} kcal consumed` : 'No meals recorded.');
    const weightText = d.current_weight ? `${d.current_weight} kg` : (context.weight?.current_weight ? `${context.weight.current_weight} kg` : 'No weight logged today.');

    let content = `### Daily Summary for ${dateStr}

**Tracked Metrics:**
- **Study:** ${d.study_hours !== undefined ? d.study_hours : 0} hours
- **Coding:** ${d.coding_hours !== undefined ? d.coding_hours : 0} hours (${d.coding_problems !== undefined ? d.coding_problems : 0} problems solved)
- **Tasks Completed:** ${d.completed_tasks !== undefined ? d.completed_tasks : 0}
- **Habits Completed:** ${d.completed_habits !== undefined ? d.completed_habits : 0}
- **Workouts:** ${workoutText}
- **Steps:** ${d.steps !== undefined ? d.steps : 0}
- **Nutrition:** ${nutritionText}
- **Weight:** ${weightText}`;

    if (context.timeline && context.timeline.length > 0) {
      content += `\n\n**Recent Activity Timeline:**\n` +
        context.timeline.slice(0, 5).map(e => `- [${e.type.toUpperCase()}] ${e.title}${e.summary ? ` — ${e.summary}` : ''}`).join('\n');
    }

    content += `\n\n**Suggestions:**\nReview your pending tasks and active goals to prepare for tomorrow's schedule.`;
    return content;
  }

  _formatWeeklyReview(context) {
    const a = context.analytics || {};
    const c = context.weeklyComparison || {};
    const l = context.learning || {};
    const cod = context.coding?.week || {};

    let content = `### Weekly Performance Review

**Tracked Metrics (Last 7 Days):**
- **Study Time:** ${l.total_hours || (a.study_hours || 0)} hours (${l.total_sessions || 0} sessions)
- **Coding Practice:** ${cod.hours || (a.coding_hours || 0)} hours (${cod.problems_solved || (a.coding_problems || 0)} problems solved)
- **Tasks Completed:** ${a.completed_tasks || 0}
- **Habits Completed:** ${a.completed_habits || 0}
- **Workouts:** ${a.workouts || 0}
- **Total Steps:** ${a.steps || 0}`;

    if (c.study_hours || c.coding_hours || c.workouts) {
      content += `\n\n**Comparison vs. Previous Week:**\n`;
      if (c.study_hours) content += `- Study: ${c.study_hours.change >= 0 ? '+' : ''}${c.study_hours.change} hrs (${c.study_hours.change_percentage !== null ? `${c.study_hours.change_percentage}%` : 'N/A'})\n`;
      if (c.coding_hours) content += `- Coding: ${c.coding_hours.change >= 0 ? '+' : ''}${c.coding_hours.change} hrs\n`;
      if (c.tasks_completed) content += `- Tasks: ${c.tasks_completed.change >= 0 ? '+' : ''}${c.tasks_completed.change}\n`;
      if (c.workouts) content += `- Workouts: ${c.workouts.change >= 0 ? '+' : ''}${c.workouts.change}\n`;
    }

    content += `\n**Suggestions:**\nMaintain consistency in areas showing positive streaks and schedule focused sessions for any lagging targets.`;
    return content;
  }

  _formatPlanningSuggestion(context, dateStr) {
    const tasks = context.pendingTasks || [];
    const goals = context.goals || [];
    const habits = context.habits || [];

    const highPriorityTasks = tasks.filter(t => t.priority === 'high');
    const habitsToComplete = habits.filter(h => !h.completed_today);

    let content = `### Daily Focus & Planning (${dateStr})

**Your Tracked Status:**
- **Pending Tasks:** ${tasks.length} total (${highPriorityTasks.length} high priority)
- **Active Goals:** ${goals.length} active
- **Habits Pending Today:** ${habitsToComplete.length} remaining`;

    if (highPriorityTasks.length > 0) {
      content += `\n\n**High-Priority Tasks to Target:**\n` +
        highPriorityTasks.map(t => `- **${t.title}** (Category: ${t.category}${t.due_date ? `, Due: ${t.due_date}` : ''})`).join('\n');
    }

    if (goals.length > 0) {
      content += `\n\n**Key Active Goals:**\n` +
        goals.slice(0, 3).map(g => `- **${g.title}**: ${g.current_value}/${g.target_value} ${g.unit} (${g.progress_percentage}% completed)`).join('\n');
    }

    content += `\n\n**Suggestions:**
1. Prioritize completing your ${highPriorityTasks.length > 0 ? 'high-priority tasks' : 'first pending task'} before starting new items.
2. Check off your remaining ${habitsToComplete.length} daily habits.
3. Reserve dedicated time for your primary active goal.`;

    return content;
  }

  _formatTasksResponse(context) {
    const tasks = context.pendingTasks || [];
    const summary = context.taskSummary || {};

    if (tasks.length === 0) {
      return `### Tasks Overview\n\n**Status:** You have no pending tasks right now.\n\n**Suggestions:** Add any upcoming assignments or projects in the Tasks module to track deadlines.`;
    }

    let content = `### Pending Tasks (${tasks.length} pending)\n\n`;
    if (summary.overdue > 0) {
      content += `⚠️ **Overdue Tasks:** ${summary.overdue}\n`;
    }
    content += tasks.map(t => `- **[${t.priority.toUpperCase()}]** ${t.title} (${t.category}${t.due_date ? ` — Due: ${t.due_date}` : ''})`).join('\n');

    content += `\n\n**Suggestions:** Address high-priority and overdue tasks first to avoid backlog accumulation.`;
    return content;
  }

  _formatGoalsResponse(context) {
    const goals = context.goals || [];

    if (goals.length === 0) {
      return `### Active Goals\n\n**Status:** You do not have any active goals tracked currently.\n\n**Suggestions:** Head to Goal Management to set targets for study, coding, or fitness.`;
    }

    let content = `### Active Goals Progress\n\n` +
      goals.map(g => `- **${g.title}** [${g.category}]: ${g.current_value} / ${g.target_value} ${g.unit} (**${g.progress_percentage}%**)${g.is_overdue ? ' ⚠️ Overdue' : ''}`).join('\n');

    content += `\n\n**Suggestions:** Focus efforts on goals that are near their deadline or have lower progress percentages.`;
    return content;
  }

  _formatLearningResponse(context) {
    const l = context.learning || {};
    const d = context.dashboard || {};

    if (!l.total_hours && !d.study_hours) {
      return `### Learning & Study Activity\n\n**Data:** I don't have any study-session data recorded for this period.\n\n**Suggestions:** Use the Learning Tracker timer to log your next study session.`;
    }

    let content = `### Study & Learning Analytics\n\n` +
      `- **Today's Study Time:** ${d.study_hours || 0} hours\n` +
      `- **Past 7 Days Total:** ${l.total_hours || 0} hours across ${l.total_sessions || 0} sessions\n`;

    if (l.subjects && l.subjects.length > 0) {
      content += `\n**Subject Breakdown:**\n` +
        l.subjects.map(s => `- **${s.name}**: ${s.hours || 0} hrs (${s.sessions || 0} sessions)`).join('\n');
    }

    content += `\n\n**Suggestions:** Maintain consistent daily study blocks to meet your daily target.`;
    return content;
  }

  _formatCodingResponse(context) {
    const c = context.coding || {};
    const d = context.dashboard || {};

    const todayProb = d.coding_problems !== undefined ? d.coding_problems : (c.today?.problems_solved || 0);
    const todayHours = d.coding_hours !== undefined ? d.coding_hours : (c.today?.hours || 0);
    const weekProb = c.week?.problems_solved || 0;
    const weekHours = c.week?.hours || 0;

    if (!todayProb && !weekProb && !todayHours && !weekHours) {
      return `### Coding Activity\n\n**Data:** I don't have any coding logs recorded for this period.\n\n**Suggestions:** Log your DSA problems or project coding time in the Coding Tracker.`;
    }

    return `### Coding Tracker Stats\n\n` +
      `- **Today:** ${todayHours} hours | ${todayProb} problems solved\n` +
      `- **Past 7 Days:** ${weekHours} hours | ${weekProb} problems solved\n` +
      (c.all_time ? `- **All-Time:** ${c.all_time.total_problems || 0} problems across ${c.all_time.total_hours || 0} hours\n` : '') +
      `\n**Suggestions:** Continue regular practice to maintain problem-solving momentum.`;
  }

  _formatFitnessResponse(context) {
    const f = context.fitness || {};
    const d = context.dashboard || {};

    if (!f.total_workouts && !d.workouts) {
      return `### Fitness & Workouts\n\n**Data:** No workouts recorded for this period.\n\n**Suggestions:** Log your workout sessions in the Fitness Tracker to record volume and sets.`;
    }

    return `### Fitness Summary\n\n` +
      `- **Workouts Today:** ${d.workouts || 0}\n` +
      `- **Total Workouts Tracked:** ${f.total_workouts || 0}\n` +
      `- **Total Exercise Volume:** ${f.total_volume_kg || 0} kg\n` +
      `- **Total Sets Completed:** ${f.total_sets || 0} sets\n` +
      `- **Total Training Duration:** ${f.total_duration_minutes || 0} minutes\n\n` +
      `**Suggestions:** Consistent recovery and progressive overload lead to sustainable fitness gains.`;
  }

  _formatNutritionResponse(context, dateStr) {
    const n = context.nutrition || {};

    if (!n.calories) {
      return `### Nutrition & Calories (${dateStr})\n\n**Data:** No meals or nutrition data logged for today.\n\n**Suggestions:** Log meals in the Nutrition Tracker to monitor calorie and macronutrient intake.`;
    }

    return `### Nutrition Summary for ${dateStr}\n\n` +
      `- **Calories Consumed:** ${n.calories} kcal\n` +
      (n.target_calories ? `- **Daily Target:** ${n.target_calories} kcal\n- **Remaining:** ${n.remaining_calories !== null ? `${n.remaining_calories} kcal` : 'N/A'}\n` : '') +
      `- **Protein:** ${n.protein_g} g\n` +
      `- **Carbohydrates:** ${n.carbs_g} g\n` +
      `- **Fat:** ${n.fat_g} g\n\n` +
      `**Suggestions:** Ensure adequate protein intake throughout the day to support energy levels.`;
  }

  _formatWeightResponse(context) {
    const w = context.weight || {};

    if (!w.current_weight) {
      return `### Weight Tracking\n\n**Data:** No weight records tracked yet.\n\n**Suggestions:** Record your weight in the Weight & Calories module to monitor trends over time.`;
    }

    return `### Weight Progress\n\n` +
      `- **Current Weight:** ${w.current_weight} kg\n` +
      (w.target_weight ? `- **Target Weight:** ${w.target_weight} kg\n` : '') +
      (w.starting_weight ? `- **Starting Weight:** ${w.starting_weight} kg\n` : '') +
      (w.weight_change !== undefined ? `- **Total Change:** ${w.weight_change >= 0 ? '+' : ''}${w.weight_change} kg\n` : '') +
      `\n**Suggestions:** Weight fluctuations day-to-day are normal; rely on 7-day moving averages.`;
  }

  _formatHabitsResponse(context) {
    const habits = context.habits || [];
    const summary = context.habitSummary || {};

    if (habits.length === 0) {
      return `### Habits Tracking\n\n**Data:** No active habits found.\n\n**Suggestions:** Create daily or weekly habits in the Tasks & Habits module.`;
    }

    return `### Habits Overview\n\n` +
      `- **Active Habits:** ${summary.active_habits || habits.length}\n` +
      `- **Completed Today:** ${summary.completed_today || 0} / ${summary.total_today || habits.length}\n` +
      `- **Best Streak:** ${summary.best_current_streak || 0} days\n\n` +
      `**Habits List:**\n` +
      habits.map(h => `- **${h.title}** (${h.frequency}) — Streak: ${h.current_streak} days | ${h.completed_today ? '✅ Completed today' : '⏳ Pending'}`).join('\n') +
      `\n\n**Suggestions:** Consistency is key to building durable habits.`;
  }

  _formatGeneralResponse(context) {
    const name = context.profile?.name ? ` ${context.profile.name}` : '';
    return `Hello${name}! I am your **Student Life OS Personal Assistant**.

I analyze your tracked Student Life OS data to provide factual summaries and planning assistance:

- **Daily Summary:** "What did I do today?"
- **Weekly Review:** "How productive was I this week?"
- **Pending Tasks:** "What are my pending tasks?"
- **Active Goals:** "How are my goals progressing?"
- **Study & Coding:** "How much did I study and code this week?"
- **Fitness & Nutrition:** "How many workouts and calories have I logged?"
- **Day Planning:** "What should I focus on today?"

How can I help you today?`;
  }
}

module.exports = FallbackProvider;
