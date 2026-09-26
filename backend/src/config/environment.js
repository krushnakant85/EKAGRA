const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const DEV_DEFAULT_JWT_SECRET = 'student_life_os_dev_secret_key_change_in_production';

// Production safety check: Require secure JWT secret in production mode
if (nodeEnv === 'production') {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim() === '' || process.env.JWT_SECRET === DEV_DEFAULT_JWT_SECRET) {
    throw new Error('FATAL SECURITY ERROR: A secure JWT_SECRET environment variable must be configured in production mode.');
  }
}

module.exports = {
  port: parseInt(process.env.PORT || '5001', 10),
  nodeEnv,
  cors: {
    allowedOrigins: process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim().replace(/\/+$/, '')).filter(Boolean)
      : ['http://localhost:3000', 'http://127.0.0.1:3000']
  },
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'student_life_os',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0
  },
  jwt: {
    secret: process.env.JWT_SECRET || DEV_DEFAULT_JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  },
  javaEngine: {
    url: process.env.JAVA_ENGINE_URL || 'http://localhost:8081'
  },
  ai: {
    provider: process.env.AI_PROVIDER || 'gemini',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.AI_MODEL || 'gemini-1.5-flash',
    maxMessageLength: parseInt(process.env.MAX_AI_MESSAGE_LENGTH || '4000', 10),
    maxHistoryMessages: parseInt(process.env.MAX_AI_HISTORY_MESSAGES || '15', 10)
  }
};


