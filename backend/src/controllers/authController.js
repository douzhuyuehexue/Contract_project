const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { validationResult } = require('express-validator');
const pool = require('../config/db');
require('dotenv').config();

// ---------- 登录 ----------
exports.login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ code: 400, message: '参数校验失败', errors: errors.array() });
  }

  const { username, password } = req.body;

  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE username = ? AND status = 1', [username]);
    if (rows.length === 0) {
      return res.status(401).json({ code: 401, message: '用户名或密码错误' });
    }

    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ code: 401, message: '用户名或密码错误' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    // 记录登录日志
    await pool.query(
      'INSERT INTO operation_logs (user_id, action, detail, ip_address) VALUES (?, ?, ?, ?)',
      [user.id, 'login', JSON.stringify({ username }), req.ip]
    );

    res.json({
      code: 200,
      message: '登录成功',
      data: {
        token,
        user: {
          id: user.id,
          username: user.username,
          realName: user.real_name,
          email: user.email,
          role: user.role,
        },
      },
    });
  } catch (err) {
    console.error('[登录错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 获取当前用户信息 ----------
exports.getUserInfo = async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, username, real_name, email, phone, role, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ code: 404, message: '用户不存在' });
    }
    res.json({ code: 200, data: rows[0] });
  } catch (err) {
    console.error('[用户信息错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 注册 ----------
exports.register = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ code: 400, message: '参数校验失败', errors: errors.array() });
  }

  const { username, password, realName, email, phone } = req.body;

  try {
    // 检查用户名是否已存在
    const [existing] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
    if (existing.length > 0) {
      return res.status(400).json({ code: 400, message: '用户名已存在' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await pool.query(
      'INSERT INTO users (username, password, real_name, email, phone, role) VALUES (?, ?, ?, ?, ?, ?)',
      [username, hashedPassword, realName, email || null, phone || null, 'viewer']
    );

    // 记录操作日志
    await pool.query(
      'INSERT INTO operation_logs (user_id, action, detail, ip_address) VALUES (?, ?, ?, ?)',
      [result.insertId, 'register', JSON.stringify({ username }), req.ip]
    );

    res.status(201).json({ code: 201, message: '注册成功，请登录' });
  } catch (err) {
    console.error('[注册错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 修改密码 ----------
exports.changePassword = async (req, res) => {
  const { oldPassword, newPassword } = req.body;

  if (!oldPassword || !newPassword) {
    return res.status(400).json({ code: 400, message: '请填写旧密码和新密码' });
  }

  if (newPassword.length < 6) {
    return res.status(400).json({ code: 400, message: '新密码长度不能少于6位' });
  }

  try {
    const [rows] = await pool.query('SELECT password FROM users WHERE id = ?', [req.user.id]);
    const isMatch = await bcrypt.compare(oldPassword, rows[0].password);
    if (!isMatch) {
      return res.status(400).json({ code: 400, message: '旧密码不正确' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, req.user.id]);

    res.json({ code: 200, message: '密码修改成功' });
  } catch (err) {
    console.error('[修改密码错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};
