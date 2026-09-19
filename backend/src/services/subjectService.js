const subjectRepository = require('../repositories/subjectRepository');
const { HTTP_STATUS } = require('../config/constants');

/**
 * Service handling business logic and validation for Subjects
 */
class SubjectService {
  /**
   * Create a new subject for the authenticated user
   * @param {number} userId - Authenticated user ID
   * @param {object} input - Subject input data
   * @returns {Promise<object>} Created subject
   */
  async createSubject(userId, input) {
    if (!input || typeof input !== 'object') {
      const error = new Error('Invalid request payload');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 1. Validate name (Required)
    if (!input.name || typeof input.name !== 'string' || input.name.trim().length === 0) {
      const error = new Error('Subject name is required');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const trimmedName = input.name.trim();
    if (trimmedName.length > 100) {
      const error = new Error('Subject name cannot exceed 100 characters');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // 2. Validate code (Optional)
    let code = null;
    if (input.code !== undefined && input.code !== null && String(input.code).trim() !== '') {
      const trimmedCode = String(input.code).trim();
      if (trimmedCode.length > 20) {
        const error = new Error('Subject code cannot exceed 20 characters');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      code = trimmedCode;
    }

    // 3. Validate color (Optional: accept color or color_hex)
    let color = null;
    const rawColor = input.color !== undefined ? input.color : input.color_hex;
    if (rawColor !== undefined && rawColor !== null && String(rawColor).trim() !== '') {
      const trimmedColor = String(rawColor).trim();
      if (trimmedColor.length > 20) {
        const error = new Error('Color cannot exceed 20 characters');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      color = trimmedColor;
    }

    // 4. Validate weekly_target_hours (Optional, >= 0)
    let weeklyTargetHours = 5.00;
    const rawHours = input.weekly_target_hours !== undefined ? input.weekly_target_hours : input.target_hours_per_week;
    if (rawHours !== undefined && rawHours !== null && String(rawHours).trim() !== '') {
      const hoursNum = Number(rawHours);
      if (isNaN(hoursNum) || hoursNum < 0 || hoursNum > 168) {
        const error = new Error('Weekly target hours must be a non-negative number between 0 and 168');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      weeklyTargetHours = Math.round(hoursNum * 100) / 100;
    }

    const subjectData = {
      name: trimmedName,
      code,
      color,
      weekly_target_hours: weeklyTargetHours
    };

    return subjectRepository.createSubject(userId, subjectData);
  }

  /**
   * Get all subjects belonging to the authenticated user
   * @param {number} userId - Authenticated user ID
   * @returns {Promise<Array<object>>} List of subjects
   */
  async getSubjects(userId) {
    return subjectRepository.getSubjectsByUserId(userId);
  }

  /**
   * Get a specific subject by ID for the authenticated user
   * @param {number|string} id - Subject ID
   * @param {number} userId - Authenticated user ID
   * @returns {Promise<object>} Subject
   */
  async getSubjectById(id, userId) {
    const subjectId = Number(id);
    if (!subjectId || isNaN(subjectId) || subjectId <= 0) {
      const error = new Error('Invalid subject ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const subject = await subjectRepository.getSubjectByIdAndUserId(subjectId, userId);
    if (!subject) {
      // Check if it exists for another user to enforce strict access ownership
      const existingAnyUser = await subjectRepository.getSubjectById(subjectId);
      if (existingAnyUser && Number(existingAnyUser.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to view this subject');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }

      const error = new Error('Subject not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    return subject;
  }

  /**
   * Update a subject belonging to the authenticated user
   * @param {number|string} id - Subject ID
   * @param {number} userId - Authenticated user ID
   * @param {object} input - Update fields
   * @returns {Promise<object>} Updated subject
   */
  async updateSubject(id, userId, input) {
    const subjectId = Number(id);
    if (!subjectId || isNaN(subjectId) || subjectId <= 0) {
      const error = new Error('Invalid subject ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    if (!input || typeof input !== 'object') {
      const error = new Error('Invalid request payload');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Strictly forbid updating user_id or id
    if ('user_id' in input || 'userId' in input) {
      const error = new Error('Updating subject owner is not permitted');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    // Verify ownership
    const existing = await subjectRepository.getSubjectByIdAndUserId(subjectId, userId);
    if (!existing) {
      const existingAnyUser = await subjectRepository.getSubjectById(subjectId);
      if (existingAnyUser && Number(existingAnyUser.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to modify this subject');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }

      const error = new Error('Subject not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    const fieldsToUpdate = {};

    // 1. name
    if (input.name !== undefined) {
      if (typeof input.name !== 'string' || input.name.trim().length === 0) {
        const error = new Error('Subject name cannot be empty');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      const trimmedName = input.name.trim();
      if (trimmedName.length > 100) {
        const error = new Error('Subject name cannot exceed 100 characters');
        error.statusCode = HTTP_STATUS.BAD_REQUEST;
        throw error;
      }
      fieldsToUpdate.name = trimmedName;
    }

    // 2. code
    if (input.code !== undefined) {
      if (input.code === null || String(input.code).trim() === '') {
        fieldsToUpdate.code = null;
      } else {
        const trimmedCode = String(input.code).trim();
        if (trimmedCode.length > 20) {
          const error = new Error('Subject code cannot exceed 20 characters');
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }
        fieldsToUpdate.code = trimmedCode;
      }
    }

    // 3. color
    const rawColor = input.color !== undefined ? input.color : input.color_hex;
    if (rawColor !== undefined) {
      if (rawColor === null || String(rawColor).trim() === '') {
        fieldsToUpdate.color_hex = null;
      } else {
        const trimmedColor = String(rawColor).trim();
        if (trimmedColor.length > 20) {
          const error = new Error('Color cannot exceed 20 characters');
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }
        fieldsToUpdate.color_hex = trimmedColor;
      }
    }

    // 4. weekly_target_hours
    const rawHours = input.weekly_target_hours !== undefined ? input.weekly_target_hours : input.target_hours_per_week;
    if (rawHours !== undefined) {
      if (rawHours === null || String(rawHours).trim() === '') {
        fieldsToUpdate.target_hours_per_week = 0.00;
      } else {
        const hoursNum = Number(rawHours);
        if (isNaN(hoursNum) || hoursNum < 0 || hoursNum > 168) {
          const error = new Error('Weekly target hours must be a non-negative number between 0 and 168');
          error.statusCode = HTTP_STATUS.BAD_REQUEST;
          throw error;
        }
        fieldsToUpdate.target_hours_per_week = Math.round(hoursNum * 100) / 100;
      }
    }

    return subjectRepository.updateSubject(subjectId, userId, fieldsToUpdate);
  }

  /**
   * Delete a subject belonging to the authenticated user
   * @param {number|string} id - Subject ID
   * @param {number} userId - Authenticated user ID
   * @returns {Promise<boolean>} True on success
   */
  async deleteSubject(id, userId) {
    const subjectId = Number(id);
    if (!subjectId || isNaN(subjectId) || subjectId <= 0) {
      const error = new Error('Invalid subject ID');
      error.statusCode = HTTP_STATUS.BAD_REQUEST;
      throw error;
    }

    const existing = await subjectRepository.getSubjectByIdAndUserId(subjectId, userId);
    if (!existing) {
      const existingAnyUser = await subjectRepository.getSubjectById(subjectId);
      if (existingAnyUser && Number(existingAnyUser.user_id) !== Number(userId)) {
        const error = new Error('Access denied: You do not have permission to delete this subject');
        error.statusCode = HTTP_STATUS.FORBIDDEN;
        throw error;
      }

      const error = new Error('Subject not found');
      error.statusCode = HTTP_STATUS.NOT_FOUND;
      throw error;
    }

    return subjectRepository.deleteSubject(subjectId, userId);
  }
}

module.exports = new SubjectService();
