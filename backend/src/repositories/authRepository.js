const pool = require('../config/database');

/**
 * Find user by email including password hash for credential verification
 * @param {string} email
 * @returns {Promise<object|null>}
 */
const findUserByEmail = async (email) => {
  const query = `
    SELECT 
      id, 
      email, 
      password_hash, 
      full_name, 
      is_verified,
      university, 
      major, 
      current_semester,
      target_study_hours_daily,
      target_steps_daily,
      target_calories_daily,
      target_water_ml_daily,
      created_at,
      updated_at
    FROM users 
    WHERE email = ? 
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [email]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Find safe user by ID (excludes password_hash)
 * @param {number|string} id
 * @returns {Promise<object|null>}
 */
const findUserById = async (id) => {
  const query = `
    SELECT 
      id, 
      email, 
      full_name, 
      is_verified,
      university, 
      major, 
      current_semester,
      target_study_hours_daily,
      target_steps_daily,
      target_calories_daily,
      target_water_ml_daily,
      created_at,
      updated_at
    FROM users 
    WHERE id = ? 
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [id]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Create a new user and initialize their default productivity preferences within a transaction
 * @param {object} userData - { email, password_hash, full_name, university, major, current_semester }
 * @returns {Promise<object>} - Safe created user object
 */
const createUserWithPreferences = async (userData) => {
  const {
    email,
    password_hash,
    full_name,
    university = null,
    major = null,
    current_semester = null
  } = userData;

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // 1. Insert user
    const insertUserQuery = `
      INSERT INTO users (
        email, 
        password_hash, 
        full_name, 
        university, 
        major, 
        current_semester
      ) VALUES (?, ?, ?, ?, ?, ?);
    `;
    const [userResult] = await connection.query(insertUserQuery, [
      email,
      password_hash,
      full_name,
      university,
      major,
      current_semester
    ]);

    const newUserId = userResult.insertId;

    // 2. Insert default row into user_productivity_preferences
    const insertPrefQuery = `
      INSERT INTO user_productivity_preferences (
        user_id,
        is_score_enabled,
        study_weight,
        coding_weight,
        habits_weight,
        tasks_weight,
        fitness_weight
      ) VALUES (?, TRUE, 0.35, 0.25, 0.20, 0.10, 0.10);
    `;
    await connection.query(insertPrefQuery, [newUserId]);

    await connection.commit();

    // 3. Return safe created user
    const [userRows] = await connection.query(
      `SELECT 
        id, 
        email, 
        full_name, 
        is_verified,
        university, 
        major, 
        current_semester,
        target_study_hours_daily,
        target_steps_daily,
        target_calories_daily,
        target_water_ml_daily,
        created_at,
        updated_at
      FROM users WHERE id = ? LIMIT 1;`,
      [newUserId]
    );

    return userRows[0];
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Fetch productivity preferences for a user
 * @param {number|string} userId
 * @returns {Promise<object|null>}
 */
const getUserPreferences = async (userId) => {
  const query = `
    SELECT 
      user_id,
      is_score_enabled,
      study_weight,
      coding_weight,
      habits_weight,
      tasks_weight,
      fitness_weight,
      updated_at
    FROM user_productivity_preferences
    WHERE user_id = ?
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [userId]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Creates a verification token for a user
 */
const createVerificationToken = async (userId, tokenHash, expiresAt) => {
  const query = `
    INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
    VALUES (?, ?, ?)
  `;
  await pool.query(query, [userId, tokenHash, expiresAt]);
};

/**
 * Creates an OTP for a user, invalidating prior active codes for the purpose
 */
const createVerificationOtp = async (userId, otpHash, expiresAt, purpose = 'email_verification') => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Invalidate any previously active OTP for this user and purpose
    const invalidateQuery = `
      UPDATE email_verification_tokens
      SET used_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND purpose = ? AND used_at IS NULL;
    `;
    await connection.query(invalidateQuery, [userId, purpose]);

    // Insert new OTP record with 10-minute expiry relative to MySQL's clock
    const insertQuery = `
      INSERT INTO email_verification_tokens (user_id, token_hash, purpose, attempts, expires_at)
      VALUES (?, ?, ?, 0, DATE_ADD(NOW(), INTERVAL 10 MINUTE));
    `;
    const [result] = await connection.query(insertQuery, [userId, otpHash, purpose]);

    await connection.commit();
    return result.insertId;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Fetches the latest active OTP for a user and purpose
 */
const getLatestActiveOtp = async (userId, purpose = 'email_verification') => {
  const query = `
    SELECT *, (expires_at < NOW()) AS is_expired FROM email_verification_tokens
    WHERE user_id = ? AND purpose = ? AND used_at IS NULL
    ORDER BY id DESC
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [userId, purpose]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Increments failed attempt count for an OTP
 */
const recordFailedOtpAttempt = async (tokenId) => {
  const query = `UPDATE email_verification_tokens SET attempts = attempts + 1 WHERE id = ?;`;
  await pool.query(query, [tokenId]);
};

/**
 * Invalidates an OTP record (marks as used)
 */
const invalidateOtp = async (tokenId) => {
  const query = `UPDATE email_verification_tokens SET used_at = CURRENT_TIMESTAMP WHERE id = ?;`;
  await pool.query(query, [tokenId]);
};

/**
 * Gets elapsed seconds since the most recent OTP was created for a user (timezone safe)
 */
const getSecondsSinceLastOtp = async (userId, purpose = 'email_verification') => {
  const query = `
    SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) as elapsed_seconds
    FROM email_verification_tokens
    WHERE user_id = ? AND purpose = ?
    ORDER BY id DESC
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [userId, purpose]);
  return rows.length > 0 ? rows[0].elapsed_seconds : null;
};

/**
 * Gets the timestamp of the most recent OTP created for a user
 */
const getLastOtpCreatedAt = async (userId, purpose = 'email_verification') => {
  const query = `
    SELECT created_at FROM email_verification_tokens
    WHERE user_id = ? AND purpose = ?
    ORDER BY id DESC
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [userId, purpose]);
  return rows.length > 0 ? rows[0].created_at : null;
};

/**
 * Counts OTPs created for a user in the past 1 hour (for rate limiting)
 */
const getOtpCountInPastHour = async (userId, purpose = 'email_verification') => {

  const query = `
    SELECT COUNT(*) as total FROM email_verification_tokens
    WHERE user_id = ? AND purpose = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR);
  `;
  const [rows] = await pool.query(query, [userId, purpose]);
  return rows.length > 0 ? rows[0].total : 0;
};

/**
 * Finds a token by hash that hasn't been used (legacy)
 */
const findVerificationToken = async (tokenHash) => {
  const query = `
    SELECT * FROM email_verification_tokens
    WHERE token_hash = ? AND used_at IS NULL
    LIMIT 1
  `;
  const [rows] = await pool.query(query, [tokenHash]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Marks a user as verified and consumes the token
 */
const markUserVerified = async (userId, tokenId) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const updateTokenQuery = `UPDATE email_verification_tokens SET used_at = CURRENT_TIMESTAMP WHERE id = ?`;
    await connection.query(updateTokenQuery, [tokenId]);

    const updateUserQuery = `UPDATE users SET is_verified = TRUE, email_verified_at = CURRENT_TIMESTAMP WHERE id = ?`;
    await connection.query(updateUserQuery, [userId]);

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Creates or refreshes a pending registration record
 */
const createOrUpdatePendingRegistration = async ({ fullName, email, otpHash }) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Expire any existing active pending registration for this email
    const expirePriorQuery = `
      UPDATE pending_registrations
      SET status = 'expired'
      WHERE email = ? AND status IN ('pending_otp', 'otp_verified');
    `;
    await connection.query(expirePriorQuery, [email]);

    // Insert fresh pending registration with 10-minute OTP expiry
    const insertQuery = `
      INSERT INTO pending_registrations (
        full_name,
        email,
        otp_hash,
        otp_expires_at,
        otp_attempts,
        status,
        last_otp_sent_at
      ) VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE), 0, 'pending_otp', NOW());
    `;
    const [result] = await connection.query(insertQuery, [fullName, email, otpHash]);

    await connection.commit();
    return result.insertId;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Gets latest pending registration for an email waiting for OTP verification
 */
const getLatestPendingRegistration = async (email) => {
  const query = `
    SELECT *, (otp_expires_at < NOW()) AS is_otp_expired
    FROM pending_registrations
    WHERE email = ? AND status IN ('pending_otp', 'expired', 'otp_verified')
    ORDER BY id DESC
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [email]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Increments failed OTP attempt count on pending registration
 */
const recordFailedPendingOtpAttempt = async (pendingId) => {
  const query = `UPDATE pending_registrations SET otp_attempts = otp_attempts + 1 WHERE id = ?;`;
  await pool.query(query, [pendingId]);
};

/**
 * Invalidates a pending registration (status = 'expired')
 */
const invalidatePendingRegistration = async (pendingId) => {
  const query = `UPDATE pending_registrations SET status = 'expired' WHERE id = ?;`;
  await pool.query(query, [pendingId]);
};

/**
 * Marks pending registration OTP verified and issues password setup authorization token
 */
const markPendingOtpVerified = async (pendingId, setupTokenHash) => {
  const query = `
    UPDATE pending_registrations
    SET status = 'otp_verified',
        otp_verified_at = NOW(),
        password_setup_token_hash = ?,
        password_setup_expires_at = DATE_ADD(NOW(), INTERVAL 15 MINUTE)
    WHERE id = ?;
  `;
  await pool.query(query, [setupTokenHash, pendingId]);
};

/**
 * Gets pending registration by password setup token hash
 */
const getPendingRegistrationBySetupToken = async (setupTokenHash) => {
  const query = `
    SELECT *, (password_setup_expires_at < NOW()) AS is_token_expired
    FROM pending_registrations
    WHERE password_setup_token_hash = ? AND status = 'otp_verified'
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [setupTokenHash]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Gets elapsed seconds since the most recent pending registration OTP was sent
 */
const getSecondsSinceLastPendingOtp = async (email) => {
  const query = `
    SELECT TIMESTAMPDIFF(SECOND, last_otp_sent_at, NOW()) AS elapsed_seconds
    FROM pending_registrations
    WHERE email = ? AND status IN ('pending_otp', 'expired')
    ORDER BY id DESC
    LIMIT 1;
  `;
  const [rows] = await pool.query(query, [email]);
  return rows.length > 0 ? rows[0].elapsed_seconds : null;
};

/**
 * Counts pending registration OTPs sent in the past hour for an email
 */
const getPendingOtpCountInPastHour = async (email) => {
  const query = `
    SELECT COUNT(*) AS total
    FROM pending_registrations
    WHERE email = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR);
  `;
  const [rows] = await pool.query(query, [email]);
  return rows.length > 0 ? rows[0].total : 0;
};

/**
 * Updates an active pending registration with a newly re-issued OTP
 */
const updatePendingOtp = async (pendingId, newOtpHash) => {
  const query = `
    UPDATE pending_registrations
    SET otp_hash = ?,
        otp_expires_at = DATE_ADD(NOW(), INTERVAL 10 MINUTE),
        otp_attempts = 0,
        status = 'pending_otp',
        last_otp_sent_at = NOW()
    WHERE id = ?;
  `;
  await pool.query(query, [newOtpHash, pendingId]);
};

/**
 * Resets cooldown timestamp on pending registration if OTP email delivery fails
 */
const resetPendingOtpCooldown = async (pendingId) => {
  const query = `
    UPDATE pending_registrations
    SET last_otp_sent_at = DATE_SUB(NOW(), INTERVAL 70 SECOND)
    WHERE id = ?;
  `;
  await pool.query(query, [pendingId]);
};


/**
 * Finalizes registration: sets password, creates verified user account and productivity preferences
 */
const finalizeRegistrationWithPassword = async ({ pendingId, email, fullName, passwordHash }) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Ensure email is not already taken in users
    const [existing] = await connection.query('SELECT id FROM users WHERE email = ? LIMIT 1;', [email]);
    if (existing && existing.length > 0) {
      const error = new Error('An account with this email address already exists. Please sign in.');
      error.statusCode = 409;
      throw error;
    }

    // Insert verified user
    const insertUserQuery = `
      INSERT INTO users (
        email,
        password_hash,
        full_name,
        is_verified,
        email_verified_at
      ) VALUES (?, ?, ?, TRUE, CURRENT_TIMESTAMP);
    `;
    const [userResult] = await connection.query(insertUserQuery, [email, passwordHash, fullName]);
    const newUserId = userResult.insertId;

    // Insert default productivity preferences
    const insertPrefQuery = `
      INSERT INTO user_productivity_preferences (
        user_id,
        is_score_enabled,
        study_weight,
        coding_weight,
        habits_weight,
        tasks_weight,
        fitness_weight
      ) VALUES (?, TRUE, 0.35, 0.25, 0.20, 0.10, 0.10);
    `;
    await connection.query(insertPrefQuery, [newUserId]);

    // Mark pending registration completed
    const updatePendingQuery = `UPDATE pending_registrations SET status = 'completed' WHERE id = ?;`;
    await connection.query(updatePendingQuery, [pendingId]);

    await connection.commit();

    const [userRows] = await connection.query(
      `SELECT id, email, full_name, is_verified, created_at FROM users WHERE id = ? LIMIT 1;`,
      [newUserId]
    );
    return userRows[0];
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Deletes a pending registration record (used to roll back on delivery failure)
 * @param {number} pendingId
 */
const deletePendingRegistration = async (pendingId) => {
  const query = `DELETE FROM pending_registrations WHERE id = ?;`;
  await pool.query(query, [pendingId]);
};

module.exports = {
  createUserWithPreferences,
  getUserPreferences,
  createVerificationToken,
  createVerificationOtp,
  getLatestActiveOtp,
  recordFailedOtpAttempt,
  invalidateOtp,
  getSecondsSinceLastOtp,
  getLastOtpCreatedAt,
  getOtpCountInPastHour,
  findVerificationToken,
  markUserVerified,
  findUserByEmail,
  findUserById,
  createOrUpdatePendingRegistration,
  getLatestPendingRegistration,
  recordFailedPendingOtpAttempt,
  invalidatePendingRegistration,
  markPendingOtpVerified,
  getPendingRegistrationBySetupToken,
  getSecondsSinceLastPendingOtp,
  getPendingOtpCountInPastHour,
  updatePendingOtp,
  finalizeRegistrationWithPassword,
  deletePendingRegistration,
  resetPendingOtpCooldown
};
