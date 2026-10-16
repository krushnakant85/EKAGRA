const mysql = require('mysql2/promise');
const { db } = require('./environment');

const poolConfig = {
  host: db.host,
  port: db.port,
  user: db.user,
  password: db.password,
  database: db.database,
  waitForConnections: db.waitForConnections,
  connectionLimit: db.connectionLimit,
  queueLimit: db.queueLimit,
  enableKeepAlive: db.enableKeepAlive,
  keepAliveInitialDelay: db.keepAliveInitialDelay,
  timezone: '+00:00'
};

if (db.ssl) {
  poolConfig.ssl = db.ssl;
}

// Create MySQL connection pool using mysql2/promise
const pool = mysql.createPool(poolConfig);

module.exports = pool;
