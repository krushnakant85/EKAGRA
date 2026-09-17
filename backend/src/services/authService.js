const authRepository = require('../repositories/authRepository');
const { hashPassword, comparePassword } = require('../utils/password.util');
const { generateToken } = require('../utils/jwt.util');
const { HTTP_STATUS } = require('../config/constants');

// Simple regex for email format validation
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/**
 * Register a new user
 * @param {object} payload - { email, password, full_name, university, major, current_semester }
 * @returns {Promise<object>} - { user, token }
 */
const registerUser = async (payload) => {
  const { email, password, full_name, university, major, current_semester } = payload;

  // 1. Validate required fields
  if (!email || !password || !full_name) {
    const error = new Error('Email, password, and full name are required');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }

  // 2. Validate email format
  const cleanEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    const error = new Error('Please provide a valid email address');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }

  // 3. Validate password length (minimum 6 characters)
  if (typeof password !== 'string' || password.length < 6) {
    const error = new Error('Password must be at least 6 characters long');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }

  // 4. Check if email is already registered
  const existingUser = await authRepository.findUserByEmail(cleanEmail);
  if (existingUser) {
    const error = new Error('An account with this email already exists');
    error.statusCode = 409; // Conflict
    throw error;
  }

  // 5. Hash password using bcryptjs
  const hashedPassword = await hashPassword(password);

  // 6. Insert user and default preferences
  const createdUser = await authRepository.createUserWithPreferences({
    email: cleanEmail,
    password_hash: hashedPassword,
    full_name: full_name.trim(),
    university: university ? university.trim() : null,
    major: major ? major.trim() : null,
    current_semester: current_semester ? parseInt(current_semester, 10) : null
  });

  // 7. Generate JWT token
  const token = generateToken({ userId: createdUser.id });

  return {
    user: createdUser,
    token
  };
};

/**
 * Authenticate existing user with email and password
 * @param {object} payload - { email, password }
 * @returns {Promise<object>} - { user, token }
 */
const loginUser = async (payload) => {
  const { email, password } = payload;

  // 1. Validate inputs
  if (!email || !password) {
    const error = new Error('Email and password are required');
    error.statusCode = HTTP_STATUS.BAD_REQUEST;
    throw error;
  }

  const cleanEmail = email.trim().toLowerCase();

  // 2. Find user by email
  const user = await authRepository.findUserByEmail(cleanEmail);
  if (!user) {
    const error = new Error('Invalid email or password');
    error.statusCode = HTTP_STATUS.UNAUTHORIZED;
    throw error;
  }

  // 3. Compare password
  const isMatch = await comparePassword(password, user.password_hash);
  if (!isMatch) {
    const error = new Error('Invalid email or password');
    error.statusCode = HTTP_STATUS.UNAUTHORIZED;
    throw error;
  }

  // 4. Generate JWT
  const token = generateToken({ userId: user.id });

  // 5. Exclude password_hash from returned user object
  const { password_hash, ...safeUser } = user;

  return {
    user: safeUser,
    token
  };
};

/**
 * Get profile data for currently authenticated user
 * @param {number|string} userId
 * @returns {Promise<object>} - Safe user profile with preferences
 */
const getCurrentUser = async (userId) => {
  const user = await authRepository.findUserById(userId);
  if (!user) {
    const error = new Error('User profile not found');
    error.statusCode = HTTP_STATUS.NOT_FOUND;
    throw error;
  }

  const preferences = await authRepository.getUserPreferences(userId);

  return {
    ...user,
    productivity_preferences: preferences
  };
};

module.exports = {
  registerUser,
  loginUser,
  getCurrentUser
};
