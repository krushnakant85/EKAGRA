const pool = require('../config/database');

class CalendarRepository {
  /**
   * Fetch calendar events from multiple tables within a UTC time range.
   * @param {number} userId - The authenticated user ID.
   * @param {string} startUtcStr - The start of the range in UTC (YYYY-MM-DD HH:mm:ss).
   * @param {string} endUtcStr - The end of the range in UTC (YYYY-MM-DD HH:mm:ss).
   * @param {string} startLocalStr - The start date in local time (YYYY-MM-DD) for DATE columns.
   * @param {string} endLocalStr - The end date in local time (YYYY-MM-DD) for DATE columns.
   * @param {Array<string>} types - The types of events to fetch (tasks, habits, etc).
   */
  async getEvents(userId, startUtcStr, endUtcStr, startLocalStr, endLocalStr, types) {
    const fetchAll = !types || types.length === 0;
    const events = [];

    // 1. Tasks
    if (fetchAll || types.includes('tasks')) {
      const [tasks] = await pool.query(
        `SELECT id, title, description, category, status, due_date, completed_at
         FROM tasks 
         WHERE user_id = ? 
         AND ((due_date >= ? AND due_date <= ?) OR (completed_at >= ? AND completed_at <= ?))`,
        [userId, startUtcStr, endUtcStr, startUtcStr, endUtcStr]
      );
      tasks.forEach(t => {
        events.push({
          id: `task-${t.id}`,
          sourceType: 'task',
          sourceId: t.id,
          title: t.title,
          description: t.description,
          start: t.completed_at ? t.completed_at : t.due_date,
          end: null,
          allDay: false, // Tasks have datetime for due_date/completed_at
          status: t.status,
          category: t.category,
          colorKey: 'tasks',
          action: { type: 'task', id: t.id }
        });
      });
    }

    // 2. Habits (completed logs)
    if (fetchAll || types.includes('habits')) {
      const [logs] = await pool.query(
        `SELECT hl.id, hl.habit_id, hl.log_date, hl.status, h.title 
         FROM habit_logs hl
         JOIN habits h ON hl.habit_id = h.id
         WHERE hl.user_id = ? 
         AND hl.log_date >= ? AND hl.log_date <= ?`,
        [userId, startLocalStr, endLocalStr]
      );
      logs.forEach(l => {
        events.push({
          id: `habitlog-${l.id}`,
          sourceType: 'habit',
          sourceId: l.habit_id,
          title: l.title,
          description: `Habit marked as ${l.status}`,
          start: l.log_date, // This is a Date object from mysql2
          end: null,
          allDay: true,
          status: l.status === 'completed' ? 'completed' : 'cancelled', // simplify status
          category: 'habit',
          colorKey: 'habits',
          action: { type: 'habit', id: l.habit_id }
        });
      });
    }

    // 3. Goals (deadlines)
    if (fetchAll || types.includes('goals')) {
      const [goals] = await pool.query(
        `SELECT id, title, category, status, end_date
         FROM goals 
         WHERE user_id = ? 
         AND end_date >= ? AND end_date <= ?`,
        [userId, startLocalStr, endLocalStr]
      );
      goals.forEach(g => {
        events.push({
          id: `goal-${g.id}`,
          sourceType: 'goal',
          sourceId: g.id,
          title: `Deadline: ${g.title}`,
          description: `Target date for goal`,
          start: g.end_date,
          end: null,
          allDay: true,
          status: g.status,
          category: g.category,
          colorKey: 'goals',
          action: { type: 'goal', id: g.id }
        });
      });
    }

    // 4. Learning (Study Sessions)
    if (fetchAll || types.includes('learning')) {
      const [sessions] = await pool.query(
        `SELECT id, start_time, end_time, status, notes, subject_id,
           (SELECT name FROM subjects WHERE id = subject_id) as subject_name
         FROM study_sessions 
         WHERE user_id = ? 
         AND start_time >= ? AND start_time <= ?`,
        [userId, startUtcStr, endUtcStr]
      );
      sessions.forEach(s => {
        events.push({
          id: `learning-${s.id}`,
          sourceType: 'learning',
          sourceId: s.id,
          title: s.subject_name ? `Study: ${s.subject_name}` : 'Study Session',
          description: s.notes,
          start: s.start_time,
          end: s.end_time || null,
          allDay: false,
          status: s.status,
          category: 'academic',
          colorKey: 'learning',
          action: { type: 'learning', id: s.id }
        });
      });
    }

    // 5. Coding Logs
    if (fetchAll || types.includes('coding')) {
      const [coding] = await pool.query(
        `SELECT id, platform, topic_tag, log_date, problems_solved 
         FROM coding_logs 
         WHERE user_id = ? 
         AND log_date >= ? AND log_date <= ?`,
        [userId, startLocalStr, endLocalStr]
      );
      coding.forEach(c => {
        events.push({
          id: `coding-${c.id}`,
          sourceType: 'coding',
          sourceId: c.id,
          title: `Coding: ${c.platform || c.topic_tag || 'Practice'}`,
          description: `Solved ${c.problems_solved} problems`,
          start: c.log_date,
          end: null,
          allDay: true,
          status: 'completed',
          category: 'coding',
          colorKey: 'coding',
          action: { type: 'coding', id: c.id }
        });
      });
    }

    // 6. Fitness (Workouts)
    if (fetchAll || types.includes('fitness')) {
      const [workouts] = await pool.query(
        `SELECT id, title, workout_type, performed_at, duration_minutes 
         FROM workouts 
         WHERE user_id = ? 
         AND performed_at >= ? AND performed_at <= ?`,
        [userId, startUtcStr, endUtcStr]
      );
      workouts.forEach(w => {
        let end = null;
        if (w.performed_at && w.duration_minutes) {
          end = new Date(w.performed_at.getTime() + w.duration_minutes * 60000);
        }
        events.push({
          id: `fitness-${w.id}`,
          sourceType: 'fitness',
          sourceId: w.id,
          title: w.title || `Workout (${w.workout_type})`,
          description: '',
          start: w.performed_at,
          end: end,
          allDay: false,
          status: 'completed',
          category: 'fitness',
          colorKey: 'fitness',
          action: { type: 'fitness', id: w.id }
        });
      });
    }

    // 7. Reminders
    if (fetchAll || types.includes('reminders')) {
      const [reminders] = await pool.query(
        `SELECT id, title, message, scheduled_at, is_active 
         FROM reminders 
         WHERE user_id = ? 
         AND scheduled_at >= ? AND scheduled_at <= ?`,
        [userId, startUtcStr, endUtcStr]
      );
      reminders.forEach(r => {
        events.push({
          id: `reminder-${r.id}`,
          sourceType: 'reminder',
          sourceId: r.id,
          title: r.title,
          description: r.message,
          start: r.scheduled_at,
          end: null,
          allDay: false,
          status: r.is_active ? 'pending' : 'completed',
          category: 'admin',
          colorKey: 'reminders',
          action: { type: 'reminder', id: r.id }
        });
      });
    }

    return events;
  }
}

module.exports = new CalendarRepository();
