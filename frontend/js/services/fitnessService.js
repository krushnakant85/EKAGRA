import { apiClient } from '../core/apiClient.js';

/**
 * Fitness Service
 * Client-side integration for Fitness Tracker API
 */
class FitnessService {
  /**
   * Fetch workouts list with optional filters
   * @param {object} filters - { workout_type, start_date, end_date, exercise_id, muscle_group_id, page, limit }
   */
  async getWorkouts(filters = {}) {
    const params = new URLSearchParams();
    if (filters.workout_type) params.append('workout_type', filters.workout_type);
    if (filters.start_date) params.append('start_date', filters.start_date);
    if (filters.end_date) params.append('end_date', filters.end_date);
    if (filters.exercise_id) params.append('exercise_id', filters.exercise_id);
    if (filters.muscle_group_id) params.append('muscle_group_id', filters.muscle_group_id);
    if (filters.page) params.append('page', filters.page);
    if (filters.limit) params.append('limit', filters.limit);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const response = await apiClient.get(`/fitness/workouts${qs}`);
    return {
      workouts: response.data || [],
      pagination: response.meta?.pagination || null
    };
  }

  /**
   * Fetch single workout details by ID (including exercises and sets)
   * @param {number|string} id
   */
  async getWorkout(id) {
    const response = await apiClient.get(`/fitness/workouts/${id}`);
    return response.data;
  }

  /**
   * Log a new workout with exercises and sets
   * @param {object} workoutData
   */
  async createWorkout(workoutData) {
    const response = await apiClient.post('/fitness/workouts', workoutData);
    return response.data;
  }

  /**
   * Update an existing workout
   * @param {number|string} id
   * @param {object} updates
   */
  async updateWorkout(id, updates) {
    const response = await apiClient.put(`/fitness/workouts/${id}`, updates);
    return response.data;
  }

  /**
   * Delete a workout
   * @param {number|string} id
   */
  async deleteWorkout(id) {
    const response = await apiClient.delete(`/fitness/workouts/${id}`);
    return response.data;
  }

  /**
   * Fetch fitness summary metrics
   */
  async getSummary() {
    const response = await apiClient.get('/fitness/summary');
    return response.data;
  }

  /**
   * Fetch exercise catalog
   * @param {object} filters - { search, muscle_group_id, equipment_type, body_region }
   */
  async getExercises(filters = {}) {
    const params = new URLSearchParams();
    if (filters.search) params.append('search', filters.search);
    if (filters.muscle_group_id) params.append('muscle_group_id', filters.muscle_group_id);
    if (filters.equipment_type) params.append('equipment_type', filters.equipment_type);
    if (filters.body_region) params.append('body_region', filters.body_region);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const response = await apiClient.get(`/fitness/exercises${qs}`);
    return response.data || [];
  }

  /**
   * Fetch exercise details
   * @param {number|string} id
   */
  async getExercise(id) {
    const response = await apiClient.get(`/fitness/exercises/${id}`);
    return response.data;
  }

  /**
   * Fetch muscle groups list
   * @param {object} filters - { body_region }
   */
  async getMuscleGroups(filters = {}) {
    const params = new URLSearchParams();
    if (filters.body_region) params.append('body_region', filters.body_region);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const response = await apiClient.get(`/fitness/muscle-groups${qs}`);
    return response.data || [];
  }

  /**
   * Fetch muscle group distribution analytics
   * @param {string} period - '7d', '30d', '90d', 'all'
   */
  async getMuscleGroupAnalytics(period = '30d') {
    const response = await apiClient.get(`/fitness/muscle-groups/analytics?period=${period}`);
    return response.data;
  }

  /**
   * Fetch historical progression for an exercise
   * @param {number|string} exerciseId
   * @param {string} period
   */
  async getExerciseProgression(exerciseId, period = 'all') {
    const response = await apiClient.get(`/fitness/exercises/${exerciseId}/progress?period=${period}`);
    return response.data;
  }

  /**
   * Fetch personal records across all exercises
   */
  async getPersonalRecords() {
    const response = await apiClient.get('/fitness/personal-records');
    return response.data;
  }

  /**
   * Fetch continuous trend timeline
   * @param {string} period - '7d', '30d', '90d'
   */
  async getTrends(period = '30d') {
    const response = await apiClient.get(`/fitness/trends?period=${period}`);
    return response.data;
  }
}

export const fitnessService = new FitnessService();
export default fitnessService;
