const pool = require('../config/database');

/**
 * AI Assistant Repository
 * Parameterized MySQL queries for ai_conversations and ai_messages
 */
class AIRepository {
  /**
   * Create a new conversation
   * @param {number} userId
   * @param {string} title
   * @returns {Promise<object>}
   */
  async createConversation(userId, title = 'New Conversation') {
    const query = `
      INSERT INTO ai_conversations (user_id, title)
      VALUES (?, ?);
    `;
    const [result] = await pool.query(query, [userId, title]);
    return this.findConversationById(result.insertId);
  }

  /**
   * Find a conversation by ID
   * @param {number} id
   * @returns {Promise<object|null>}
   */
  async findConversationById(id) {
    const query = `
      SELECT id, user_id, title, created_at, updated_at
      FROM ai_conversations
      WHERE id = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [id]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Find a conversation by ID and user ID (ownership verification)
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<object|null>}
   */
  async findConversationByIdAndUser(id, userId) {
    const query = `
      SELECT id, user_id, title, created_at, updated_at
      FROM ai_conversations
      WHERE id = ? AND user_id = ?
      LIMIT 1;
    `;
    const [rows] = await pool.query(query, [id, userId]);
    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Get all conversations for a user
   * @param {number} userId
   * @param {number} limit
   * @param {number} offset
   * @returns {Promise<Array<object>>}
   */
  async findConversationsByUser(userId, limit = 50, offset = 0) {
    const query = `
      SELECT c.id, c.user_id, c.title, c.created_at, c.updated_at,
             (SELECT COUNT(*) FROM ai_messages m WHERE m.conversation_id = c.id) AS message_count
      FROM ai_conversations c
      WHERE c.user_id = ?
      ORDER BY c.updated_at DESC
      LIMIT ? OFFSET ?;
    `;
    const [rows] = await pool.query(query, [userId, Number(limit), Number(offset)]);
    return rows;
  }

  /**
   * Update conversation updated_at and optionally title
   * @param {number} id
   * @param {string|null} title
   * @returns {Promise<boolean>}
   */
  async updateConversation(id, title = null) {
    let query;
    let params;
    if (title) {
      query = `UPDATE ai_conversations SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?;`;
      params = [title, id];
    } else {
      query = `UPDATE ai_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?;`;
      params = [id];
    }
    const [result] = await pool.query(query, params);
    return result.affectedRows > 0;
  }

  /**
   * Delete conversation (cascades to messages)
   * @param {number} id
   * @param {number} userId
   * @returns {Promise<boolean>}
   */
  async deleteConversation(id, userId) {
    const query = `
      DELETE FROM ai_conversations
      WHERE id = ? AND user_id = ?;
    `;
    const [result] = await pool.query(query, [id, userId]);
    return result.affectedRows > 0;
  }

  /**
   * Create a message in a conversation
   * @param {number} conversationId
   * @param {string} role ('user', 'assistant', 'system')
   * @param {string} content
   * @returns {Promise<object>}
   */
  async createMessage(conversationId, role, content) {
    const query = `
      INSERT INTO ai_messages (conversation_id, role, content)
      VALUES (?, ?, ?);
    `;
    const [result] = await pool.query(query, [conversationId, role, content]);
    return {
      id: result.insertId,
      conversation_id: conversationId,
      role,
      content,
      created_at: new Date()
    };
  }

  /**
   * Get messages for a conversation in chronological order, bounded to recent limit
   * @param {number} conversationId
   * @param {number} limit
   * @returns {Promise<Array<object>>}
   */
  async getConversationMessages(conversationId, limit = 50) {
    const query = `
      SELECT id, conversation_id, role, content, created_at
      FROM (
        SELECT id, conversation_id, role, content, created_at
        FROM ai_messages
        WHERE conversation_id = ?
        ORDER BY id DESC
        LIMIT ?
      ) sub
      ORDER BY id ASC;
    `;
    const [rows] = await pool.query(query, [conversationId, Number(limit)]);
    return rows;
  }
}

module.exports = new AIRepository();
