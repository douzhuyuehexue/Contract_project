const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const contractController = require('../controllers/contractController');
const stationController = require('../controllers/stationController');
const roomController = require('../controllers/roomController');
const taskController = require('../controllers/taskController');
const photoController = require('../controllers/photoController');
const adminController = require('../controllers/adminController');
const { auth, requireRole } = require('../middleware/auth');

// ---------- Multer 配置（PDF上传） ----------
const stationsDir = path.join(__dirname, '../../uploads/stations');
const roomsDir = path.join(__dirname, '../../uploads/rooms');
const contractsDir = path.join(__dirname, '../../uploads/contracts');
if (!fs.existsSync(stationsDir)) fs.mkdirSync(stationsDir, { recursive: true });
if (!fs.existsSync(roomsDir)) fs.mkdirSync(roomsDir, { recursive: true });
if (!fs.existsSync(contractsDir)) fs.mkdirSync(contractsDir, { recursive: true });
const pdfStorage = (dir) => multer.diskStorage({
  destination: (req, file, cb) => cb(null, dir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});
const pdfFilter = (req, file, cb) => {
  // 浏览器可能报告不同的 MIME 类型
  const allowed = ['application/pdf', 'application/octet-stream', 'binary/octet-stream'];
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowed.includes(file.mimetype) || ext === '.pdf') cb(null, true);
  else cb(new Error('仅支持 PDF 文件，当前类型: ' + file.mimetype));
};

// multer 错误包装中间件
function handleUpload(uploader) {
  return (req, res, next) => {
    uploader(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ code: 400, message: '文件大小超过限制' });
        }
        return res.status(400).json({ code: 400, message: err.message || '文件上传失败' });
      }
      next();
    });
  };
}
const uploadStation = multer({ storage: pdfStorage(stationsDir), limits: { fileSize: 50 * 1024 * 1024 }, fileFilter: pdfFilter });
const uploadRoom = multer({ storage: pdfStorage(roomsDir), limits: { fileSize: 50 * 1024 * 1024 }, fileFilter: pdfFilter });
const uploadContract = multer({ storage: pdfStorage(contractsDir), limits: { fileSize: 50 * 1024 * 1024 }, fileFilter: pdfFilter });

// 照片上传
const photosDir = path.join(__dirname, '../../uploads/photos');
if (!fs.existsSync(photosDir)) fs.mkdirSync(photosDir, { recursive: true });
const photoFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) cb(null, true);
  else cb(new Error('仅支持图片文件'));
};
const uploadPhotos = multer({
  storage: pdfStorage(photosDir),
  limits: { fileSize: 20 * 1024 * 1024 },  // 单张 20MB
  fileFilter: photoFilter,
});

// xlsx 上传（存到临时目录）
const tmpUploadDir = path.join(__dirname, '../../uploads/tmp');
if (!fs.existsSync(tmpUploadDir)) {
  fs.mkdirSync(tmpUploadDir, { recursive: true });
}
const tmpStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, tmpUploadDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}_${file.originalname}`),
});
const uploadXlsx = multer({
  storage: tmpStorage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.xlsx', '.xls'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('仅支持 xlsx/xls 文件'));
    }
  },
});

// ==================== 认证相关 ====================
router.post('/register', [
  body('username').isLength({ min: 3, max: 50 }).withMessage('用户名长度3-50位'),
  body('password').isLength({ min: 6, max: 100 }).withMessage('密码长度6-100位'),
  body('realName').notEmpty().withMessage('真实姓名不能为空'),
], authController.register);

router.post('/login', [
  body('username').notEmpty().withMessage('用户名不能为空'),
  body('password').notEmpty().withMessage('密码不能为空'),
], authController.login);

router.get('/user/info', auth, authController.getUserInfo);
router.put('/user/password', auth, authController.changePassword);
router.get('/users/search', auth, async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ code: 200, data: [] });
  const pool = require('../config/db');
  const [rows] = await pool.query(
    'SELECT id, username, real_name FROM users WHERE real_name LIKE ? LIMIT 10',
    [`%${q}%`, `%${q}%`]
  );
  res.json({ code: 200, data: rows });
});

// ==================== 合同 CRUD ====================
router.get('/contracts', auth, contractController.getAllContracts);
router.get('/contracts/expiring', auth, contractController.getExpiringContracts);
router.get('/contracts/stats', auth, contractController.getContractStats);
router.get('/contracts/todo', auth, contractController.getTodoList);
router.get('/contracts/links/search', auth, contractController.searchLinkTargets);
router.get('/contracts/links', auth, contractController.getLinks);
router.post('/contracts/links', auth, contractController.addLink);
router.delete('/contracts/links/:id', auth, contractController.removeLink);
router.get('/contracts/:id', auth, contractController.getContractById);

router.post('/contracts', [
  auth,
  handleUpload(uploadContract.single('contractFile')),
], contractController.createContract);

router.put('/contracts/:id', [
  auth,
  handleUpload(uploadContract.single('contractFile')),
], contractController.updateContract);

router.delete('/contracts/:id', auth, contractController.deleteContract);
router.delete('/contracts/:id/contract', auth, contractController.deleteContractFile);

router.post('/contracts/import', [
  auth,
  handleUpload(uploadXlsx.single('file')),
], contractController.importContracts);

// ==================== 基站清单 CRUD（所有登录用户可编辑） ====================
router.get('/stations', auth, stationController.getStations);
router.get('/stations/:id', auth, stationController.getStationById);

router.post('/stations', [
  auth,
  handleUpload(uploadStation.single('contractFile')),
  body('stationName').notEmpty().withMessage('站名不能为空'),
], stationController.createStation);

router.put('/stations/:id', [
  auth,
  handleUpload(uploadStation.single('contractFile')),
], stationController.updateStation);

router.delete('/stations/:id', auth, stationController.deleteStation);
router.delete('/stations/:id/contract', auth, stationController.deleteContract);

router.post('/stations/import', [
  auth,
  handleUpload(uploadXlsx.single('file')),
], stationController.importStations);

// ==================== 机房清单 CRUD ====================
router.get('/rooms', auth, roomController.getRooms);
router.get('/rooms/:id', auth, roomController.getRoomById);

router.post('/rooms', [
  auth,
  handleUpload(uploadRoom.single('contractFile')),
  body('assetName').notEmpty().withMessage('资产名称不能为空'),
], roomController.createRoom);

router.put('/rooms/:id', [
  auth,
  handleUpload(uploadRoom.single('contractFile')),
], roomController.updateRoom);

router.delete('/rooms/:id', auth, roomController.deleteRoom);
router.delete('/rooms/:id/contract', auth, roomController.deleteContract);

router.post('/rooms/import', [
  auth,
  handleUpload(uploadXlsx.single('file')),
], roomController.importRooms);

// ==================== 任务数据 ====================
router.get('/tasks/data', auth, taskController.getTaskList);
router.post('/tasks/batch-delete', auth, taskController.batchDelete);
router.post('/tasks/done', auth, taskController.markDone);
router.get('/tasks/done', auth, taskController.getDoneList);
router.get('/tasks/processes', auth, taskController.getProcesses);
router.post('/tasks/processes', auth, taskController.addProcess);
router.delete('/tasks/processes/:id', auth, taskController.deleteProcess);
router.post('/tasks/import-all', [
  auth,
  handleUpload(uploadXlsx.single('file')),
], taskController.importAllTasks);

router.post('/tasks/import', [
  auth,
  handleUpload(uploadXlsx.single('file')),
], taskController.importTasks);

// ==================== 相册 ====================
router.get('/photos', auth, photoController.getPhotos);
router.post('/photos', [
  auth,
  handleUpload(uploadPhotos.array('photos', 50)),
], photoController.uploadPhotos);
router.delete('/photos/:id', auth, photoController.deletePhoto);

// ==================== 管理功能 ====================
router.delete('/admin/clear-data', [
  auth,
  requireRole('admin'),
], adminController.clearAllData);

router.delete('/admin/clear-contracts', [
  auth,
  requireRole('admin'),
], adminController.clearContracts);

router.delete('/admin/clear-rooms', [auth, requireRole('admin')], adminController.clearRooms);

router.delete('/admin/clear-tasks', [
  auth,
  requireRole('admin'),
], adminController.clearTasks);

module.exports = router;
