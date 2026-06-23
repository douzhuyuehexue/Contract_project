const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

const ipWhitelist = require('./middleware/ipWhitelist');
const routes = require('./routes');

const app = express();
const PORT = process.env.PORT || 3000;

// ---------- 全局中间件 ----------
app.use(helmet());                          // 安全头
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(morgan('dev'));                     // 请求日志
app.use(express.json());                    // 解析 JSON body
app.use(express.urlencoded({ extended: true }));

// 信任代理 IP（部署在 Nginx 后时，获取真实客户端 IP）
app.set('trust proxy', 1);

// ---------- IP 白名单 ----------
app.use('/api', ipWhitelist);

// ---------- PM2 监控 ----------
app.get('/api/heartbeat', (req, res) => res.json({ status: 'ok' }));
app.post('/api/sysinfo', (req, res) => res.json({ status: 'ok' }));

// ---------- 路由 ----------
app.use('/api', routes);

// ---------- 静态文件（上传的PDF等） ----------
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// ---------- 健康检查 ----------
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ---------- 404 ----------
app.use((req, res) => {
  res.status(404).json({ code: 404, message: '接口不存在' });
});

// ---------- 全局错误处理 ----------
app.use((err, req, res, next) => {
  console.error('[错误]', err);
  res.status(500).json({
    code: 500,
    message: process.env.NODE_ENV === 'development' ? err.message : '服务器内部错误',
  });
});

// ---------- 启动服务 ----------
app.listen(PORT, () => {
  console.log(`[服务] 合同管理系统后端已启动: http://localhost:${PORT}`);
  console.log(`[服务] 环境: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
