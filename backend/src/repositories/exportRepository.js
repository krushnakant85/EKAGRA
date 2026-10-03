const pool = require('../config/database');

class ExportRepository {
  async getFullExport(userId) {
    const data = {};

    // 1. User and Profile
    const [users] = await pool.execute('SELECT id, full_name, email, created_at FROM users WHERE id = ?', [userId]);
    
    data.user = users[0] || {};

    // 2. Learning
    const [subjects] = await pool.execute('SELECT * FROM subjects WHERE user_id = ?', [userId]);
    const [studySessions] = await pool.execute('SELECT * FROM study_sessions WHERE user_id = ?', [userId]);
    
    data.learning = {
      subjects,
      studySessions
    };

    // 3. Coding
    const [coding] = await pool.execute('SELECT * FROM coding_logs WHERE user_id = ?', [userId]);
    data.coding = coding;

    // 4. Tasks, Habits, Goals
    const [tasks] = await pool.execute('SELECT * FROM tasks WHERE user_id = ?', [userId]);
    data.tasks = tasks;

    const [habits] = await pool.execute('SELECT * FROM habits WHERE user_id = ?', [userId]);
    data.habits = habits;

    const [goals] = await pool.execute('SELECT * FROM goals WHERE user_id = ?', [userId]);
    data.goals = goals;

    // 5. Fitness & Nutrition
    const [fitness] = await pool.execute('SELECT * FROM workouts WHERE user_id = ?', [userId]);
    data.fitness = fitness;

    const [nutrition] = await pool.execute('SELECT * FROM meals WHERE user_id = ?', [userId]);
    data.nutrition = nutrition;

    const [weightCalories] = await pool.execute('SELECT * FROM daily_metrics WHERE user_id = ?', [userId]);
    data.weightCalories = weightCalories;

    // 6. Timeline
    const [timeline] = await pool.execute('SELECT * FROM activity_timeline WHERE user_id = ?', [userId]);
    data.timeline = timeline;

    // 7. Reminders & Notifications
    const [reminders] = await pool.execute('SELECT * FROM reminders WHERE user_id = ?', [userId]);
    data.reminders = reminders;

    const [notifications] = await pool.execute('SELECT * FROM notifications WHERE user_id = ?', [userId]);
    data.notifications = notifications;

    return data;
  }

  async getDataset(userId, datasetName) {
    let query = '';
    
    switch(datasetName) {
      case 'tasks':
        query = 'SELECT * FROM tasks WHERE user_id = ?';
        break;
      case 'habits':
        query = 'SELECT * FROM habits WHERE user_id = ?';
        break;
      case 'goals':
        query = 'SELECT * FROM goals WHERE user_id = ?';
        break;
      case 'learning':
        // Joining subjects for CSV clarity might be nice, but simple export is fine too.
        query = `
          SELECT ss.*, s.name as subject_name 
          FROM study_sessions ss 
          LEFT JOIN subjects s ON ss.subject_id = s.id 
          WHERE ss.user_id = ?
        `;
        break;
      case 'coding':
        query = 'SELECT * FROM coding_logs WHERE user_id = ?';
        break;
      case 'fitness':
        query = 'SELECT * FROM workouts WHERE user_id = ?';
        break;
      case 'nutrition':
        query = 'SELECT * FROM meals WHERE user_id = ?';
        break;
      case 'weight':
        query = 'SELECT * FROM daily_metrics WHERE user_id = ?';
        break;
      case 'timeline':
        query = 'SELECT * FROM activity_timeline WHERE user_id = ?';
        break;
      case 'reminders':
        query = 'SELECT * FROM reminders WHERE user_id = ?';
        break;
      default:
        return null; // Invalid dataset
    }

    const [rows] = await pool.execute(query, [userId]);
    return rows;
  }
}

module.exports = new ExportRepository();
