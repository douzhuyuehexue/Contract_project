const pool = require('../config/db');
const path = require('path');
const fs = require('fs');

// ---------- 照片列表 ----------
exports.getPhotos = async (req, res) => {
  const { target_type, target_id } = req.query;
  if (!target_type || !target_id) {
    return res.status(400).json({ code: 400, message: '缺少 target_type 或 target_id' });
  }
  try {
    const [rows] = await pool.query(
      'SELECT * FROM photos WHERE target_type=? AND target_id=? ORDER BY sort_order, id',
      [target_type, target_id]
    );
    res.json({ code: 200, data: rows });
  } catch (err) {
    console.error('[照片列表错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 批量上传照片 ----------
exports.uploadPhotos = async (req, res) => {
  const { target_type, target_id } = req.body;
  if (!target_type || !target_id) {
    return res.status(400).json({ code: 400, message: '缺少 target_type 或 target_id' });
  }
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ code: 400, message: '请选择照片' });
  }

  try {
    // 获取当前最大序号
    const [rows] = await pool.query(
      'SELECT COALESCE(MAX(sort_order), 0) as max_order FROM photos WHERE target_type=? AND target_id=?',
      [target_type, target_id]
    );
    let order = rows[0].max_order;

    const results = [];
    for (const file of req.files) {
      order++;
      const filePath = `/uploads/photos/${file.filename}`;
      const fileName = Buffer.from(file.originalname, 'latin1').toString('utf8');
      await pool.query(
        'INSERT INTO photos (target_type, target_id, file_path, file_name, sort_order) VALUES (?,?,?,?,?)',
        [target_type, target_id, filePath, fileName, order]
      );
      results.push({ path: filePath, name: fileName, order });
    }

    res.status(201).json({ code: 201, message: `成功上传 ${results.length} 张照片`, data: results });
  } catch (err) {
    console.error('[上传照片错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 删除单张照片 ----------
exports.deletePhoto = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM photos WHERE id=?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ code: 404, message: '照片不存在' });

    const fp = path.join(__dirname, '../../', rows[0].file_path);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);

    await pool.query('DELETE FROM photos WHERE id=?', [req.params.id]);
    res.json({ code: 200, message: '照片已删除' });
  } catch (err) {
    console.error('[删除照片错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 删除关联所有照片（供基站/机房删除时调用，也可独立调用） ----------
exports.deleteAllPhotos = async (target_type, target_id) => {
  const [rows] = await pool.query(
    'SELECT * FROM photos WHERE target_type=? AND target_id=?',
    [target_type, target_id]
  );
  for (const row of rows) {
    const fp = path.join(__dirname, '../../', row.file_path);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  }
  await pool.query('DELETE FROM photos WHERE target_type=? AND target_id=?', [target_type, target_id]);
};
