import { tasksService } from './tasksService.js';
import { habitsService } from './habitsService.js';

/**
 * Unified Tasks & Habits Service
 */
export const tasksHabitsService = {
  // Tasks API
  getTasks: (filters) => tasksService.getTasks(filters),
  getTaskSummary: () => tasksService.getSummary(),
  getTask: (id) => tasksService.getTask(id),
  createTask: (data) => tasksService.createTask(data),
  updateTask: (id, data) => tasksService.updateTask(id, data),
  deleteTask: (id) => tasksService.deleteTask(id),
  completeTask: (id) => tasksService.completeTask(id),
  reopenTask: (id) => tasksService.reopenTask(id),

  // Habits API
  getHabits: (archived) => habitsService.getHabits(archived),
  getHabitSummary: () => habitsService.getSummary(),
  getHabit: (id) => habitsService.getHabit(id),
  createHabit: (data) => habitsService.createHabit(data),
  updateHabit: (id, data) => habitsService.updateHabit(id, data),
  deleteHabit: (id) => habitsService.deleteHabit(id),
  archiveHabit: (id) => habitsService.archiveHabit(id),
  unarchiveHabit: (id) => habitsService.unarchiveHabit(id),
  logHabit: (id, date, notes) => habitsService.logHabit(id, date, notes),
  unlogHabit: (id, date) => habitsService.unlogHabit(id, date),
  getStreak: (id) => habitsService.getStreak(id),
  getProgress: (id) => habitsService.getProgress(id)
};

export { tasksService, habitsService };
export default tasksHabitsService;
