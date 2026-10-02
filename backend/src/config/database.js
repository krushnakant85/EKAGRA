const mysql = require('mysql2/promise');
const { db } = require('./environment');

// Create MySQL connection pool using mysql2/promise
const pool = mysql.createPool({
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
});

module.exports = pool;
