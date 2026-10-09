const pool = require('../config/database');

/**
 * Repository handling user-scoped database persistence for Saved Views (Module 24).
 * Enforces strict user isolation and parameter binding.
 */
class SavedViewsRepository {
  /**
   * Create a new saved view for the user
   * @param {number} userId
   * @param {object} data
   * @returns {Promise<object>}
   */
  async create(userId, data) {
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

    const filtersJson = typeof filters === 'string' ? filters : JSON.stringify(filters);

    const [result] = await pool.query(
      `INSERT INTO user_saved_views
       (user_id, name, description, search_query, entity_type, filters, sort_by, sort_order, page_size)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, name, description, searchQuery, entityType, filtersJson, sortBy, sortOrder, pageSize]
    );

    return this.findById(userId, result.insertId);
  }

  /**
   * Find all saved views for the user
   * @param {number} userId
   * @returns {Promise<Array<object>>}
   */
  async findByUserId(userId) {
    const [rows] = await pool.query(
      `SELECT id, user_id, name, description, search_query, entity_type, filters, sort_by, sort_order, page_size, created_at, updated_at
       FROM user_saved_views
       WHERE user_id = ?
       ORDER BY updated_at DESC`,
      [userId]
    );

    return rows.map(this._formatRow);
  }

  /**
   * Find a saved view by user ID and view ID
   * @param {number} userId
   * @param {number} id
   * @returns {Promise<object|null>}
   */
  async findById(userId, id) {
    const [rows] = await pool.query(
      `SELECT id, user_id, name, description, search_query, entity_type, filters, sort_by, sort_order, page_size, created_at, updated_at
       FROM user_saved_views
       WHERE user_id = ? AND id = ?`,
      [userId, id]
    );

    if (rows.length === 0) return null;
    return this._formatRow(rows[0]);
  }

  /**
   * Find a saved view by user ID and case-insensitive name
   * @param {number} userId
   * @param {string} name
   * @param {number} [excludeId]
   * @returns {Promise<object|null>}
   */
  async findByName(userId, name, excludeId = null) {
    let query = `SELECT id, user_id, name, description, search_query, entity_type, filters, sort_by, sort_order, page_size, created_at, updated_at
                 FROM user_saved_views
                 WHERE user_id = ? AND LOWER(name) = LOWER(?)`;
    const params = [userId, name.trim()];

    if (excludeId) {
      query += ` AND id != ?`;
      params.push(excludeId);
    }

    const [rows] = await pool.query(query, params);
    if (rows.length === 0) return null;
    return this._formatRow(rows[0]);
  }

  /**
   * Update an existing saved view
   * @param {number} userId
   * @param {number} id
   * @param {object} data
   * @returns {Promise<object|null>}
   */
  async update(userId, id, data) {
    const updates = [];
    const params = [];

    if (data.name !== undefined) {
      updates.push('name = ?');
      params.push(data.name);
    }
    if (data.description !== undefined) {
      updates.push('description = ?');
      params.push(data.description);
    }
    if (data.searchQuery !== undefined) {
      updates.push('search_query = ?');
      params.push(data.searchQuery);
    }
    if (data.entityType !== undefined) {
      updates.push('entity_type = ?');
      params.push(data.entityType);
    }
    if (data.filters !== undefined) {
      updates.push('filters = ?');
      params.push(typeof data.filters === 'string' ? data.filters : JSON.stringify(data.filters));
    }
    if (data.sortBy !== undefined) {
      updates.push('sort_by = ?');
      params.push(data.sortBy);
    }
    if (data.sortOrder !== undefined) {
      updates.push('sort_order = ?');
      params.push(data.sortOrder);
    }
    if (data.pageSize !== undefined) {
      updates.push('page_size = ?');
      params.push(data.pageSize);
    }

    if (updates.length === 0) {
      return this.findById(userId, id);
    }

    params.push(userId, id);
    const [result] = await pool.query(
      `UPDATE user_saved_views SET ${updates.join(', ')} WHERE user_id = ? AND id = ?`,
      params
    );

    if (result.affectedRows === 0) {
      return null;
    }

    return this.findById(userId, id);
  }

  /**
   * Delete a saved view
   * @param {number} userId
   * @param {number} id
   * @returns {Promise<boolean>}
   */
  async delete(userId, id) {
    const [result] = await pool.query(
      `DELETE FROM user_saved_views WHERE user_id = ? AND id = ?`,
      [userId, id]
    );

    return result.affectedRows > 0;
  }

  /**
   * Format database row, safely parsing and validating filters JSON on read
   * @private
   */
  _formatRow(row) {
    let parsedFilters = {};
    if (row.filters) {
      try {
        parsedFilters = typeof row.filters === 'string' ? JSON.parse(row.filters) : row.filters;
      } catch {
        parsedFilters = {};
      }
    }

    const safeFilters = {};
    if (parsedFilters && typeof parsedFilters === 'object' && !Array.isArray(parsedFilters)) {
      const ALLOWED_FILTER_KEYS = [
        'status', 'priority', 'category', 'platform', 'workout_type',
        'meal_type', 'session_type', 'activity_type', 'entity_type',
        'startDate', 'endDate', 'is_archived', 'is_active', 'is_read'
      ];
      for (const [key, val] of Object.entries(parsedFilters)) {
        if (ALLOWED_FILTER_KEYS.includes(key)) {
          if (typeof val === 'string') {
            safeFilters[key] = val.trim().slice(0, 100);
          } else if (typeof val === 'number' || typeof val === 'boolean') {
            safeFilters[key] = val;
          }
        }
      }
    }

    return {
      id: row.id,
      userId: row.user_id,
      name: row.name,
      description: row.description,
      searchQuery: row.search_query,
      entityType: row.entity_type,
      filters: safeFilters,
      sortBy: row.sort_by,
      sortOrder: row.sort_order,
      pageSize: row.page_size,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}

module.exports = new SavedViewsRepository();
