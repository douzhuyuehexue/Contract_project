const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'contract_user',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'contract_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  dateStrings: true,  // 日期保持字符串格式，避免时区转换
});

// 测试连接
pool.getConnection()
  .then(conn => {
    console.log('[数据库] MySQL 连接成功');
    conn.release();
  })
  .catch(err => {
    console.error('[数据库] MySQL 连接失败:', err.message);
  });

module.exports = pool;
