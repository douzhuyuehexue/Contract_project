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

// ---------- 基站列表（分页） ----------
exports.getStations = async (req, res) => {
  const { keyword, stationType, page = 1, pageSize = 10 } = req.query;

  const offset = (parseInt(page) - 1) * parseInt(pageSize);

  let where = 'WHERE 1=1';
  const params = [];

  if (keyword) {
    where += ' AND (s.station_name LIKE ? OR s.address LIKE ?)';
    params.push(`%${keyword}%`, `%${keyword}%`);
  }
  if (stationType) {
    where += ' AND s.station_type = ?';
    params.push(stationType);
  }

  try {
    const [countResult] = await pool.query(
      `SELECT COUNT(*) as total FROM base_stations s ${where}`,
      params
    );
    const total = countResult[0].total;

    const [rows] = await pool.query(
      `SELECT s.*, u.real_name as creator_name
       FROM base_stations s
       LEFT JOIN users u ON s.created_by = u.id
       ${where}
       ORDER BY s.updated_at DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(pageSize), offset]
    );
    res.json({
      code: 200,
      data: { list: rows, total, page: parseInt(page), pageSize: parseInt(pageSize) },
    });
  } catch (err) {
    console.error('[基站列表错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 基站详情 ----------
exports.getStationById = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.*, u.real_name as creator_name
       FROM base_stations s
       LEFT JOIN users u ON s.created_by = u.id
       WHERE s.id = ?`,
      [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ code: 404, message: '基站不存在' });
    }
    res.json({ code: 200, data: rows[0] });
  } catch (err) {
    console.error('[基站详情错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 创建基站 ----------
exports.createStation = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ code: 400, message: '参数校验失败', errors: errors.array() });
  }

  const {
    stationName, longitude, latitude, attribute, address,
    poleType, roomType, thirdPartyFee, siteFee, towerFee,
    electricityPrice, powerSupplyType, stationType,
  } = req.body;

  const contractFile = req.file ? `/uploads/stations/${req.file.filename}` : null;
  const contractFileName = req.file ? Buffer.from(req.file.originalname, 'latin1').toString('utf8') : null;
  const contractId = req.file ? generateContractId() : null;

  try {
    const [result] = await pool.query(
      `INSERT INTO base_stations
       (station_name, longitude, latitude, attribute, address, pole_type, room_type,
        third_party_fee, site_fee, tower_fee, electricity_price, power_supply_type,
        station_type, contract_file, contract_file_name, contract_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        stationName, longitude || null, latitude || null, attribute || null,
        address || null, poleType || null, roomType || null,
        thirdPartyFee || 0, siteFee || 0, towerFee || 0,
        electricityPrice || null, powerSupplyType || null, stationType || null,
        contractFile, contractFileName, contractId, req.user.id,
      ]
    );

    await pool.query(
      'INSERT INTO operation_logs (user_id, action, detail, ip_address) VALUES (?, ?, ?, ?)',
      [req.user.id, 'create_station', JSON.stringify({ stationName }), req.ip]
    );

    res.status(201).json({ code: 201, message: '基站创建成功', data: { id: result.insertId } });
  } catch (err) {
    console.error('[创建基站错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 更新基站 ----------
exports.updateStation = async (req, res) => {
  const {
    stationName, longitude, latitude, attribute, address,
    poleType, roomType, thirdPartyFee, siteFee, towerFee,
    electricityPrice, powerSupplyType, stationType,
  } = req.body;

  try {
    const [existing] = await pool.query('SELECT * FROM base_stations WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ code: 404, message: '基站不存在' });
    }

    let contractFile = existing[0].contract_file;
    let contractFileName = existing[0].contract_file_name;
    let contractId = existing[0].contract_id;
    if (req.file) {
      // 删除旧文件
      if (contractFile) {
        const oldPath = path.join(__dirname, '../../', contractFile);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      contractFile = `/uploads/stations/${req.file.filename}`;
      contractFileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      contractId = generateContractId();
    }

    await pool.query(
      `UPDATE base_stations SET
       station_name=?, longitude=?, latitude=?, attribute=?, address=?,
       pole_type=?, room_type=?, third_party_fee=?, site_fee=?, tower_fee=?,
       electricity_price=?, power_supply_type=?, station_type=?, contract_file=?,
       contract_file_name=?, contract_id=?
       WHERE id=?`,
      [
        stationName, longitude || null, latitude || null, attribute || null,
        address || null, poleType || null, roomType || null,
        thirdPartyFee || 0, siteFee || 0, towerFee || 0,
        electricityPrice || null, powerSupplyType || null, stationType || null,
        contractFile, contractFileName, contractId, req.params.id,
      ]
    );

    await pool.query(
      'INSERT INTO operation_logs (user_id, action, detail, ip_address) VALUES (?, ?, ?, ?)',
      [req.user.id, 'update_station', JSON.stringify({ stationName }), req.ip]
    );

    res.json({ code: 200, message: '基站更新成功' });
  } catch (err) {
    console.error('[更新基站错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 删除基站 ----------
exports.deleteStation = async (req, res) => {
  try {
    const [existing] = await pool.query('SELECT * FROM base_stations WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ code: 404, message: '基站不存在' });
    }

    // 删除关联的PDF文件
    if (existing[0].contract_file) {
      const filePath = path.join(__dirname, '../../', existing[0].contract_file);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    // 清理关联照片
    const [photos] = await pool.query('SELECT * FROM photos WHERE target_type=? AND target_id=?', ['station', req.params.id]);
    for (const p of photos) {
      const fp = path.join(__dirname, '../../', p.file_path);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    await pool.query('DELETE FROM photos WHERE target_type=? AND target_id=?', ['station', req.params.id]);

    await pool.query('DELETE FROM base_stations WHERE id = ?', [req.params.id]);

    await pool.query(
      'INSERT INTO operation_logs (user_id, action, detail, ip_address) VALUES (?, ?, ?, ?)',
      [req.user.id, 'delete_station', JSON.stringify({ stationName: existing[0].station_name }), req.ip]
    );

    res.json({ code: 200, message: '基站删除成功' });
  } catch (err) {
    console.error('[删除基站错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- 删除合同文件 ----------
exports.deleteContract = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM base_stations WHERE id=?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ code: 404, message: '基站不存在' });

    const station = rows[0];
    if (station.contract_file) {
      const fp = path.join(__dirname, '../../', station.contract_file);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    await pool.query(
      'UPDATE base_stations SET contract_file=NULL, contract_file_name=NULL, contract_id=NULL WHERE id=?',
      [req.params.id]
    );
    res.json({ code: 200, message: '合同文件已删除' });
  } catch (err) {
    console.error('[删除基站合同错误]', err);
    res.status(500).json({ code: 500, message: '服务器内部错误' });
  }
};

// ---------- Excel 批量导入 ----------
exports.importStations = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ code: 400, message: '请上传 xlsx 文件' });
  }

  const filePath = req.file.path;

  try {
    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

    if (rows.length < 2) {
      return res.status(400).json({ code: 400, message: 'Excel 文件中没有数据' });
    }

    // 解析数值：非数字文本（如"免租"、"合同签订中"）返回 null
    function parseNumber(val) {
      if (val === null || val === undefined || val === '') return null;
      const num = Number(val);
      return isNaN(num) ? null : num;
    }

    let successCount = 0;
    let skipCount = 0;
    const errors = [];

    // 从第 1 行开始（跳过表头 row[0]）
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row[1]) { skipCount++; continue; } // 站名为空则跳过

      const stationName = String(row[1]).trim();
      if (!stationName) { skipCount++; continue; }

      try {
        await pool.query(
          `INSERT INTO base_stations
           (station_name, longitude, latitude, attribute, address,
            pole_type, room_type, third_party_fee, site_fee, tower_fee,
            electricity_price, power_supply_type, station_type, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            stationName,
            parseNumber(row[2]),           // 经度
            parseNumber(row[3]),           // 纬度
            row[4] ? String(row[4]).trim() : null,   // 属性
            row[5] ? String(row[5]).trim() : null,   // 站点地址
            row[6] ? String(row[6]).trim() : null,   // 杆体类型
            normalizeRoomType(row[7]),      // 机房类型
            parseNumber(row[8]),            // 第三方费用服务费
            parseNumber(row[9]),            // 场地费
            parseNumber(row[10]),           // 铁塔服务费
            parseNumber(row[11]),           // 用电单价
            normalizePowerSupply(row[12]),  // 转供电/直供电
            row[13] ? String(row[13]).trim() : null,  // 基站类型
            req.user.id,
          ]
        );
        successCount++;
      } catch (err) {
        errors.push(`第${i + 1}行 "${stationName}": ${err.message}`);
      }
    }

    // 删除临时文件
    fs.unlinkSync(filePath);

    // 记录日志
    await pool.query(
      'INSERT INTO operation_logs (user_id, action, detail, ip_address) VALUES (?, ?, ?, ?)',
      [req.user.id, 'import_stations', JSON.stringify({ successCount, skipCount, errorCount: errors.length }), req.ip]
    );

    res.json({
      code: 200,
      message: `导入完成：成功 ${successCount} 条，跳过 ${skipCount} 条，失败 ${errors.length} 条`,
      data: { successCount, skipCount, errorCount: errors.length, errors: errors.slice(0, 10) },
    });
  } catch (err) {
    // 清理临时文件
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    console.error('[导入基站错误]', err);
    res.status(500).json({ code: 500, message: '导入失败: ' + err.message });
  }
};

// 规范化机房类型
function normalizeRoomType(val) {
  if (!val) return null;
  const str = String(val).trim();
  if (str.includes('RRU拉远')) return 'RRU拉远';
  if (str.includes('一体化机柜')) return '一体化机柜';
  if (str.includes('简易机房')) return '简易机房';
  if (str.includes('土建机房')) return '土建机房';
  return null;
}

// 规范化供电类型
function normalizePowerSupply(val) {
  if (!val) return null;
  const str = String(val).trim();
  if (str.includes('直供')) return '直供电';
  if (str.includes('转供')) return '转供电';
  return null;
}
