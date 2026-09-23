import { apiClient } from '../core/apiClient.js';

/**
 * Learning Service
 * Handles API calls for Academic Subjects and Study Sessions
 */
class LearningService {
  // ==========================================
  // SUBJECTS
  // ==========================================

  /**
   * Fetch all subjects for the authenticated student
   * @returns {Promise<Array<object>>}
   */
  async getSubjects() {
    const response = await apiClient.get('/learning/subjects');
    return response.data || [];
  }

  /**
   * Fetch a single subject by ID
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async getSubject(id) {
    const response = await apiClient.get(`/learning/subjects/${id}`);
    return response.data;
  }

  /**
   * Create a new subject
   * @param {object} subjectData - { name, code, color, weekly_target_hours }
   * @returns {Promise<object>}
   */
  async createSubject(subjectData) {
    const response = await apiClient.post('/learning/subjects', subjectData);
    return response.data;
  }

  /**
   * Update an existing subject
   * @param {number|string} id
   * @param {object} subjectData - { name, code, color, weekly_target_hours }
   * @returns {Promise<object>}
   */
  async updateSubject(id, subjectData) {
    const response = await apiClient.put(`/learning/subjects/${id}`, subjectData);
    return response.data;
  }

  /**
   * Delete a subject
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async deleteSubject(id) {
    const response = await apiClient.delete(`/learning/subjects/${id}`);
    return response.data;
  }

  // ==========================================
  // STUDY SESSIONS
  // ==========================================

  /**
   * Fetch study sessions with optional query filters
   * @param {object} filters - { subject_id, date, start_date, end_date }
   * @returns {Promise<Array<object>>}
   */
  async getStudySessions(filters = {}) {
    const queryParams = new URLSearchParams();

    if (filters.subject_id !== undefined && filters.subject_id !== null && filters.subject_id !== '') {
      queryParams.append('subject_id', filters.subject_id);
    }
    if (filters.date) {
      queryParams.append('date', filters.date);
    }
    if (filters.start_date) {
      queryParams.append('start_date', filters.start_date);
    }
    if (filters.end_date) {
      queryParams.append('end_date', filters.end_date);
    }

    const queryString = queryParams.toString();
    const endpoint = queryString ? `/learning/study-sessions?${queryString}` : '/learning/study-sessions';

    const response = await apiClient.get(endpoint);
    return response.data || [];
  }

  /**
   * Fetch a single study session by ID
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async getStudySession(id) {
    const response = await apiClient.get(`/learning/study-sessions/${id}`);
    return response.data;
  }

  /**
   * Create a new study session (active or completed)
   * @param {object} sessionData - { subject_id, session_type, started_at, ended_at, notes, rating }
   * @returns {Promise<object>}
   */
  async createStudySession(sessionData) {
    const response = await apiClient.post('/learning/study-sessions', sessionData);
    return response.data;
  }

  /**
   * Update an existing study session (e.g. stop active timer or edit history)
   * @param {number|string} id
   * @param {object} sessionData - { subject_id, session_type, started_at, ended_at, notes, rating }
   * @returns {Promise<object>}
   */
  async updateStudySession(id, sessionData) {
    const response = await apiClient.put(`/learning/study-sessions/${id}`, sessionData);
    return response.data;
  }

  /**
   * Send a heartbeat for an active study session
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async heartbeatStudySession(id) {
    const response = await apiClient.post(`/learning/study-sessions/${id}/heartbeat`);
    return response.data;
  }

  /**
   * Pause an active study session
   * @param {number|string} id
   * @param {'manual'|'system_interruption'} [pauseType='manual']
   * @returns {Promise<object>}
   */
  async pauseStudySession(id, pauseType = 'manual') {
    const response = await apiClient.post(`/learning/study-sessions/${id}/pause`, { pause_type: pauseType });
    return response.data;
  }

  /**
   * Resume a paused study session
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async resumeStudySession(id) {
    const response = await apiClient.post(`/learning/study-sessions/${id}/resume`);
    return response.data;
  }

  /**
   * Finish and complete an active or paused study session
   * @param {number|string} id
   * @param {object} [payload={}]
   * @returns {Promise<object>}
   */
  async finishStudySession(id, payload = {}) {
    const response = await apiClient.post(`/learning/study-sessions/${id}/finish`, payload);
    return response.data;
  }

  /**
   * Cancel an active or paused study session
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async cancelStudySession(id) {
    const response = await apiClient.post(`/learning/study-sessions/${id}/cancel`);
    return response.data;
  }

  /**
   * Delete a study session
   * @param {number|string} id
   * @returns {Promise<object>}
   */
  async deleteStudySession(id) {
    const response = await apiClient.delete(`/learning/study-sessions/${id}`);
    return response.data;
  }
}

export const learningService = new LearningService();
