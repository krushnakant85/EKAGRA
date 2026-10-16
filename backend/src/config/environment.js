const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const DEV_DEFAULT_JWT_SECRET = 'student_life_os_dev_secret_key_change_in_production';

// Production safety check: Require secure JWT secret in production mode
if (nodeEnv === 'production') {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim() === '' || process.env.JWT_SECRET === DEV_DEFAULT_JWT_SECRET) {
    throw new Error('FATAL SECURITY ERROR: A secure JWT_SECRET environment variable must be configured in production mode.');
  }
  const requiredConfig = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
  for (const v of requiredConfig) {
    if (!process.env[v]) {
      throw new Error(`FATAL CONFIGURATION ERROR: ${v} environment variable is required in production mode.`);
    }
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
    connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT || '10', 10),
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    ssl: process.env.DB_SSL === 'true'
      ? {
          rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
          ca: process.env.DB_SSL_CA || undefined
        }
      : undefined
  },
  jwt: {
    secret: process.env.JWT_SECRET || DEV_DEFAULT_JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  },
  javaEngine: {
    url: process.env.JAVA_ENGINE_URL || 'http://localhost:8081',
    secret: process.env.JAVA_ENGINE_SECRET || ''
  },
  aiCoach: {
    enabled: process.env.AI_COACH_ENABLED === 'true',
    apiKey: process.env.AI_COACH_API_KEY || '',
    baseUrl: process.env.AI_COACH_BASE_URL || 'https://api.openai.com/v1',
    model: process.env.AI_COACH_MODEL || 'gpt-4o-mini',
    timeoutMs: parseInt(process.env.AI_COACH_TIMEOUT_MS || '20000', 10),
    maxTokens: parseInt(process.env.AI_COACH_MAX_TOKENS || '600', 10),
    maxInputLength: parseInt(process.env.AI_COACH_MAX_INPUT_LENGTH || '500', 10),
    temperature: parseFloat(process.env.AI_COACH_TEMPERATURE || '0.7'),
    rateLimitWindowMs: parseInt(process.env.AI_COACH_RATE_LIMIT_WINDOW_MS || '60000', 10),
    rateLimitMaxRequests: parseInt(process.env.AI_COACH_RATE_LIMIT_MAX_REQUESTS || '20', 10)
  }
};


