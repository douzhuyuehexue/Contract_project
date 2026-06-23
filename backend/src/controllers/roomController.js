const { validationResult } = require('express-validator');
const XLSX = require('xlsx');
const pool = require('../config/db');
const path = require('path');
const fs = require('fs');

function generateContractId() {
  const now = new Date();
  const YYYY = now.getFullYear();
  const MM = String(now.getMonth() + 1).padStart(2, '0');
  const DD = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `Contract-${YYYY}${MM}${DD}${hh}${mm}${ss}`;
}

// ---------- 机房列表（分页） ----------
exports.getRooms = async (req, res) => {
  const { keyword, region, page = 1, pageSize = 20,
    leaseStartFrom, leaseStartTo, leaseEndFrom, leaseEndTo } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(pageSize);

  let where = 'WHERE 1=1';
  const params = [];

  if (keyword) {
    where += ' AND (r.asset_name LIKE ? OR r.asset_code LIKE ? OR r.lease_contract_no LIKE ?)';
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (region) {
    where += ' AND r.region = ?';
    params.push(region);
  }
  if (leaseStartFrom) {
    where += ' AND r.lease_start_date >= ?';
    params.push(leaseStartFrom);
  }
  if (leaseStartTo) {
    where += ' AND r.lease_start_date <= ?';
    params.push(leaseStartTo);
  }
  if (leaseEndFrom) {
    where += ' AND r.lease_end_date >= ?';
    params.push(leaseEndFrom);
  }
  if (leaseEndTo) {
    where += ' AND r.lease_end_date <= ?';
    params.push(leaseEndTo);
  }

  try {
    const [countResult] = await pool.query(`SELECT COUNT(*) as total FROM server_rooms r ${where}`, params);
    const total = countResult[0].total;

    const [rows] = await pool.query(
      `SELECT r.*, u.real_name as creator_name
       FROM server_rooms r
       LEFT JOIN users u ON r.created_by = u.id
       ${where}
       ORDER BY r.updated_at DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(pageSize), offset]
    );
    res.json({ code: 200, data: { list: rows, total, page: parseInt(page), pageSize: parseInt(pageSize) } });
  } catch (err) {
    console.error('[机房列表错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 机房详情 ----------
exports.getRoomById = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT r.*, u.real_name as creator_name
       FROM server_rooms r LEFT JOIN users u ON r.created_by = u.id
       WHERE r.id = ?`, [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ code: 404, message: '机房不存在' });
    res.json({ code: 200, data: rows[0] });
  } catch (err) {
    console.error('[机房详情错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 创建机房 ----------
exports.createRoom = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ code: 400, message: '参数校验失败', errors: errors.array() });
  }
  const contractFile = req.file ? `/uploads/rooms/${req.file.filename}` : null;
  const contractFileName = req.file ? Buffer.from(req.file.originalname, 'latin1').toString('utf8') : null;
  const contractId = req.file ? generateContractId() : null;
  try {
    const [result] = await pool.query(
      `INSERT INTO server_rooms
       (asset_name, region, project_node, asset_code, lease_tag_no,
        lease_start_date, lease_end_date, self_check_result, asset_status,
        review_result, dept_code, dept_name, responsible_name, responsible_code,
        lease_contract_no, remark, contract_file, contract_file_name, contract_id, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        req.body.assetName, req.body.region || null, req.body.projectNode || null,
        req.body.assetCode || null, req.body.leaseTagNo || null,
        req.body.leaseStartDate || null, req.body.leaseEndDate || null,
        req.body.selfCheckResult || null, req.body.assetStatus || null,
        req.body.reviewResult || null, req.body.deptCode || null,
        req.body.deptName || null, req.body.responsibleName || null,
        req.body.responsibleCode || null, req.body.leaseContractNo || null,
        req.body.remark || null, contractFile, contractFileName, contractId, req.user.id,
      ]
    );
    await pool.query(
      'INSERT INTO operation_logs (user_id, action, detail, ip_address) VALUES (?,?,?,?)',
      [req.user.id, 'create_room', JSON.stringify({ assetName: req.body.assetName }), req.ip]
    );
    res.status(201).json({ code: 201, message: '机房创建成功', data: { id: result.insertId } });
  } catch (err) {
    console.error('[创建机房错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 更新机房 ----------
exports.updateRoom = async (req, res) => {
  try {
    const [existing] = await pool.query('SELECT * FROM server_rooms WHERE id = ?', [req.params.id]);
    if (existing.length === 0) return res.status(404).json({ code: 404, message: '机房不存在' });

    const prev = existing[0];
    let contractFile = prev.contract_file;
    let contractFileName = prev.contract_file_name;
    let contractId = prev.contract_id;
    if (req.file) {
      if (contractFile) {
        const oldPath = path.join(__dirname, '../../', contractFile);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      contractFile = `/uploads/rooms/${req.file.filename}`;
      contractFileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      contractId = generateContractId();
    }

    // 前端 FormData 未传的字段回退到数据库原值
    const val = (key, fallback) =>
      req.body[key] !== undefined && req.body[key] !== null ? req.body[key] : fallback;

    await pool.query(
      `UPDATE server_rooms SET
       asset_name=?, region=?, project_node=?, asset_code=?, lease_tag_no=?,
       lease_start_date=?, lease_end_date=?, self_check_result=?, asset_status=?,
       review_result=?, dept_code=?, dept_name=?, responsible_name=?, responsible_code=?,
       lease_contract_no=?, remark=?, contract_file=?, contract_file_name=?, contract_id=?
       WHERE id=?`,
      [
        val('assetName', prev.asset_name),
        val('region', prev.region),
        val('projectNode', prev.project_node),
        val('assetCode', prev.asset_code),
        val('leaseTagNo', prev.lease_tag_no),
        val('leaseStartDate', prev.lease_start_date),
        val('leaseEndDate', prev.lease_end_date),
        val('selfCheckResult', prev.self_check_result),
        val('assetStatus', prev.asset_status),
        val('reviewResult', prev.review_result),
        val('deptCode', prev.dept_code),
        val('deptName', prev.dept_name),
        val('responsibleName', prev.responsible_name),
        val('responsibleCode', prev.responsible_code),
        val('leaseContractNo', prev.lease_contract_no),
        val('remark', prev.remark),
        contractFile,
        contractFileName,
        contractId,
        req.params.id,
      ]
    );
    res.json({ code: 200, message: '机房更新成功' });
  } catch (err) {
    console.error('[更新机房错误]', err);
    res.status(500).json({ code: 500, message: err.message });
  }
};

// ---------- 删除机房 ----------
exports.deleteRoom = async (req, res) => {
  try {
    const [existing] = await pool.query('SELECT * FROM server_rooms WHERE id = ?', [req.params.id]);
    if (existing.length === 0) return res.status(404).json({ code: 404, message: '机房不存在' });
    if (existing[0].contract_file) {
      const fp = path.join(__dirname, '../../', existing[0].contract_file);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    // 清理关联照片
    const [photos] = await pool.query('SELECT * FROM photos WHERE target_type=? AND target_id=?', ['room', req.params.id]);
    for (const p of photos) {
      const fp = path.join(__dirname, '../../', p.file_path);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    await pool.query('DELETE FROM photos WHERE target_type=? AND target_id=?', ['room', req.params.id]);

    await pool.query('DELETE FROM server_rooms WHERE id = ?', [req.params.id]);
    res.json({ code: 200, message: '机房删除成功' });
  } catch (err) {
    console.error('[删除机房错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 删除合同文件 ----------
exports.deleteContract = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM server_rooms WHERE id=?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ code: 404, message: '机房不存在' });

    const room = rows[0];
    if (room.contract_file) {
      const fp = path.join(__dirname, '../../', room.contract_file);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    await pool.query(
      'UPDATE server_rooms SET contract_file=NULL, contract_file_name=NULL, contract_id=NULL WHERE id=?',
      [req.params.id]
    );
    res.json({ code: 200, message: '合同文件已删除' });
  } catch (err) {
    console.error('[删除机房合同错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- Excel 批量导入 ----------
exports.importRooms = async (req, res) => {
  if (!req.file) return res.status(400).json({ code: 400, message: '请上传 xlsx 文件' });

  const filePath = req.file.path;
  try {
    const workbook = XLSX.readFile(filePath);
    let successCount = 0, skipCount = 0;
    const errors = [];

    // 收集所有 sheet 中含有数据的行
    const allRows = [];
    for (const sheetName of workbook.SheetNames) {
      const ws = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
      if (rows.length === 0) continue;

      // 找数据起始行：第一个"序号"单元格的位置
      let dataStart = 0;
      for (let i = 0; i < Math.min(10, rows.length); i++) {
        const row = rows[i];
        if (!row) continue;
        if (row.some(cell => cell !== null && cell !== undefined && String(cell).trim() === '序号')) {
          // 如果有双层表头（下一行有"部门代码"等），跳过 2 行
          const nextRow = rows[i + 1] || [];
          dataStart = nextRow.some(cell => cell !== null && cell !== undefined && String(cell).includes('部门代码'))
            ? i + 2 : i + 1;
          break;
        }
      }

      if (dataStart === 0) continue; // 没找到数据，跳过此 sheet

      for (let i = dataStart; i < rows.length; i++) {
        allRows.push({ sheetName, row: rows[i], rowNum: i + 1 });
      }
    }

    for (const { sheetName, row, rowNum } of allRows) {
      if (!row || !row[1]) { skipCount++; continue; }

      const assetName = String(row[1]).trim();
      if (!assetName) { skipCount++; continue; }

      try {
        await pool.query(
          `INSERT INTO server_rooms
           (asset_name, region, project_node, asset_code, lease_tag_no,
            lease_start_date, lease_end_date, self_check_result, asset_status,
            review_result, dept_code, dept_name, responsible_name, responsible_code,
            lease_contract_no, remark, created_by)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [
            assetName,
            row[2] ? String(row[2]).trim() : null,   // 区域
            row[3] ? String(row[3]).trim() : null,   // 类项目节名
            row[5] ? String(row[5]).trim() : null,   // 资产编号
            row[6] ? String(row[6]).trim() : null,   // 租赁资产标签号
            parseDate(row[7]),                        // 租赁开始日
            parseDate(row[8]),                        // 租赁到期日
            row[9] ? String(row[9]).trim() : null,   // 实物自盘结果
            row[10] ? String(row[10]).trim() : null, // 资产状态
            row[11] ? String(row[11]).trim() : null, // 复盘结果
            row[12] ? String(row[12]).trim() : null, // 部门代码
            row[13] ? String(row[13]).trim() : null, // 部门名称
            row[15] ? String(row[15]).trim() : null, // 责任人姓名
            row[14] ? String(row[14]).trim() : null, // 责任人工号
            row[16] ? String(row[16]).trim() : null, // 租赁合同号
            row[17] ? String(row[17]).trim() : null, // 备注
            req.user.id,
          ]
        );
        successCount++;
      } catch (e) {
        errors.push(`${sheetName} 第${rowNum}行 "${assetName}": ${e.message}`);
      }
    }

    fs.unlinkSync(filePath);
    await pool.query(
      'INSERT INTO operation_logs (user_id, action, detail, ip_address) VALUES (?,?,?,?)',
      [req.user.id, 'import_rooms', JSON.stringify({ successCount, skipCount, errorCount: errors.length }), req.ip]
    );

    res.json({
      code: 200,
      message: `导入完成：成功 ${successCount} 条，跳过 ${skipCount} 条，失败 ${errors.length} 条`,
      data: { successCount, skipCount, errorCount: errors.length, errors: errors.slice(0, 10) },
    });
  } catch (err) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    console.error('[导入机房错误]', err);
    res.status(500).json({ code: 500, message: '导入失败: ' + err.message });
  }
};

function parseDate(val) {
  if (!val) return null;
  if (typeof val === 'number') {
    const d = new Date((val - 25569) * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  if (/^\d{4}\/\d{2}\/\d{2}$/.test(str)) return str.replace(/\//g, '-');
  return null;
}
