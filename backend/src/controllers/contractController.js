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

// ---------- 合同列表（分页） ----------
exports.getAllContracts = async (req, res) => {
  const { page = 1, pageSize = 20, keyword, type, contractStatus } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(pageSize);
  let where = 'WHERE 1=1';
  const params = [];
  if (keyword) {
    where += ' AND (contract_name LIKE ? OR contract_no LIKE ? OR site_name LIKE ?)';
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (type) { where += ' AND type=?'; params.push(type); }
  if (contractStatus) { where += ' AND contract_status=?'; params.push(contractStatus); }

  try {
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) as total FROM contracts ${where}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM contracts ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(pageSize), offset]
    );
    res.json({ code: 200, data: { list: rows, total, page: parseInt(page), pageSize: parseInt(pageSize) } });
  } catch (err) {
    console.error('[合同列表错误]', err);
    res.status(500).json({ code: 500, message: err.message });
  }
};

// ---------- 合同详情 ----------
exports.getContractById = async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM contracts WHERE id=?', [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ code: 404, message: '合同不存在' });
  res.json({ code: 200, data: rows[0] });
};

// ---------- 创建合同 ----------
exports.createContract = async (req, res) => {
  const contractFile = req.file ? `/uploads/contracts/${req.file.filename}` : null;
  const contractFileName = req.file ? Buffer.from(req.file.originalname, 'latin1').toString('utf8') : null;
  const contractId = req.file ? generateContractId() : null;
  try {
    await pool.query('INSERT INTO contracts (contract_name, contract_no, contract_file, contract_file_name, contract_id) VALUES (?,?,?,?,?)',
      [req.body.contractName || null, req.body.contractNo || null, contractFile, contractFileName, contractId]);
    res.status(201).json({ code: 201, message: '创建成功' });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};

// ---------- 更新合同 ----------
exports.updateContract = async (req, res) => {
  const [prev] = await pool.query('SELECT * FROM contracts WHERE id=?', [req.params.id]);
  if (prev.length === 0) return res.status(404).json({ code: 404, message: '合同不存在' });

  let contractFile = prev[0].contract_file;
  let contractFileName = prev[0].contract_file_name;
  let contractId = prev[0].contract_id;
  if (req.file) {
    if (contractFile) {
      const oldPath = path.join(__dirname, '../../', contractFile);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
    contractFile = `/uploads/contracts/${req.file.filename}`;
    contractFileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    contractId = generateContractId();
  }
  try {
    const val = (k, fb) => req.body[k] !== undefined && req.body[k] !== null ? req.body[k] : fb;
    await pool.query(
      `UPDATE contracts SET
       contract_name=?, contract_no=?, type=?, site_attribution=?, site_type=?, site_name=?,
       account_no=?, address=?, price=?, supplier=?, contact_person=?, contact_phone=?,
       contract_start=?, contract_end=?, region=?, new_owner=?, contract_status=?,
       site_survey=?, site_situation=?, pay_start=?, pay_end=?, pay_period=?, is_overdue=?,
       contract_file=?, contract_file_name=?, contract_id=?, pay_status=?
       WHERE id=?`,
      [val('contractName', prev[0].contract_name), val('contractNo', prev[0].contract_no),
       val('type', prev[0].type), val('siteAttribution', prev[0].site_attribution),
       val('siteType', prev[0].site_type), val('siteName', prev[0].site_name),
       val('accountNo', prev[0].account_no), val('address', prev[0].address),
       val('price', prev[0].price), val('supplier', prev[0].supplier),
       val('contactPerson', prev[0].contact_person), val('contactPhone', prev[0].contact_phone),
       val('contractStart', prev[0].contract_start), val('contractEnd', prev[0].contract_end),
       val('region', prev[0].region), val('newOwner', prev[0].new_owner),
       val('contractStatus', prev[0].contract_status), val('siteSurvey', prev[0].site_survey),
       val('siteSituation', prev[0].site_situation),
       val('payStart', prev[0].pay_start), val('payEnd', prev[0].pay_end),
       val('payPeriod', prev[0].pay_period), val('isOverdue', prev[0].is_overdue),
       contractFile, contractFileName, contractId, val('payStatus', prev[0].pay_status), req.params.id]
    );
    res.json({ code: 200, message: '更新成功' });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};

// ---------- 删除合同 ----------
exports.deleteContract = async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM contracts WHERE id=?', [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ code: 404, message: '合同不存在' });
  if (rows[0].contract_file) {
    const fp = path.join(__dirname, '../../', rows[0].contract_file);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  }
  await pool.query('DELETE FROM contracts WHERE id=?', [req.params.id]);
  res.json({ code: 200, message: '删除成功' });
};

// ---------- 删除合同文件 ----------
exports.deleteContractFile = async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM contracts WHERE id=?', [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ code: 404, message: '合同不存在' });
  if (rows[0].contract_file) {
    const fp = path.join(__dirname, '../../', rows[0].contract_file);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  }
  await pool.query('UPDATE contracts SET contract_file=NULL, contract_file_name=NULL, contract_id=NULL WHERE id=?', [req.params.id]);
  res.json({ code: 200, message: '合同文件已删除' });
};

// ---------- Excel 导入 ----------
exports.importContracts = async (req, res) => {
  if (!req.file) return res.status(400).json({ code: 400, message: '请上传 xlsx 文件' });
  const filePath = req.file.path;
  try {
    const wb = XLSX.readFile(filePath);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
    // 跳过前2行标题，从第3行(index 2)开始
    const months = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
    let success = 0; let skipEmpty = 0; let skipDup = 0;
    const errors = [];
    const skipped = [];

    for (let i = 2; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r[8]) { skipEmpty++; continue; }
      const cname = String(r[8]).trim();
      const cno = r[7] ? String(r[7]).trim() : null;
      const ctype = r[2] ? String(r[2]).trim() : null;
      if (cno && ctype) {
        const [[{ cnt }]] = await pool.query('SELECT COUNT(*) as cnt FROM contracts WHERE contract_no=? AND type=?', [cno, ctype]);
        if (cnt > 0) { skipDup++; skipped.push(cname); continue; }
      }
      try {
        const signStatus = {};
        const payStatus = {};
        for (let m = 0; m < 12; m++) {
          if (r[24 + m] !== undefined && r[24 + m] !== null) signStatus[months[m]] = String(r[24 + m]);
          const payCol = 41 + m; // 支付情况从第41列开始
          if (r[payCol] !== undefined && r[payCol] !== null) payStatus[months[m]] = String(r[payCol]);
        }
        await pool.query(
          `INSERT INTO contracts (seq_no, region2, type, site_attribution, site_type, site_name,
           account_no, contract_no, contract_name, address, price, bill_type, contract_agree_type,
           tax_rate, supplier, contact_person, contact_phone, contract_start, contract_end,
           region, new_owner, contract_status, site_survey, site_situation, sign_status,
           pay_start, pay_end, pay_period, is_overdue, pay_status)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [parseInt(r[0]) || null, r[1] ? String(r[1]).trim() : null,
           r[2] ? String(r[2]).trim() : null, r[3] ? String(r[3]).trim() : null,
           r[4] ? String(r[4]).trim() : null, r[5] ? String(r[5]).trim() : null,
           r[6] ? String(r[6]).trim() : null, r[7] ? String(r[7]).trim() : null,
           r[8] ? String(r[8]).trim() : null, r[9] ? String(r[9]).trim() : null,
           r[10] ? parseFloat(r[10]) : null, r[11] ? String(r[11]).trim() : null,
           r[12] ? String(r[12]).trim() : null, r[13] ? String(r[13]).trim() : null,
           r[14] ? String(r[14]).trim() : null, r[15] ? String(r[15]).trim() : null,
           r[16] ? String(r[16]).trim() : null, parseDate(r[17]), parseDate(r[18]),
           r[19] ? String(r[19]).trim() : null, r[20] ? String(r[20]).trim() : null,
           r[21] ? String(r[21]).trim() : null, r[22] ? String(r[22]).trim() : null,
           r[23] ? String(r[23]).trim() : null, JSON.stringify(signStatus),
           parseDate(r[36]), parseDate(r[37]),
           r[38] ? String(r[38]).trim() : null, r[39] ? String(r[39]).trim() : null,
           JSON.stringify(payStatus),
          ]
        );
        success++;
      } catch (e) { errors.push(`第${i+1}行: ${e.message}`); }
    }
    fs.unlinkSync(filePath);
    res.json({ code: 200, message: `导入完成：成功 ${success} 条，跳过 ${skipDup} 条（重复）+ ${skipEmpty} 条（空行），失败 ${errors.length} 条`, data: { successCount: success, skipCount: skipDup + skipEmpty, skipped, errors: errors.slice(0, 10) } });
  } catch (err) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    res.status(500).json({ code: 500, message: err.message });
  }
};

// ---------- 合同到期清单 ----------
exports.getExpiringContracts = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, contract_name, contract_no, contract_end FROM contracts
       WHERE contract_end IS NOT NULL AND DATEDIFF(contract_end, CURDATE()) < 183 AND DATEDIFF(contract_end, CURDATE()) >= 0
       ORDER BY contract_end ASC`
    );
    res.json({ code: 200, data: rows });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};

// ---------- 待办清单 ----------
exports.getTodoList = async (req, res) => {
  try {
    const [userRows] = await pool.query('SELECT real_name FROM users WHERE id=?', [req.user.id]);
    const realName = userRows.length ? userRows[0].real_name : '';
    const [rows] = await pool.query(
      `SELECT * FROM (
         SELECT tp.target_type, tp.target_id, COALESCE(NULLIF(tp.opinion,''), tp.progress_status) as progress_status, tp.handler, tp.opinion, tp.receiver, tp.created_at,
                COALESCE(ro.site_name, rr.account_name, eo.account_name, er.account_name) as display_name,
                ROW_NUMBER() OVER (PARTITION BY tp.target_type, tp.target_id ORDER BY tp.created_at DESC) as rn
         FROM task_process tp
         LEFT JOIN rent_overdue ro ON tp.target_type='rent-overdue' AND tp.target_id=ro.id
         LEFT JOIN rent_renew rr ON tp.target_type='rent-renew' AND tp.target_id=rr.id
         LEFT JOIN elec_overdue eo ON tp.target_type='elec-overdue' AND tp.target_id=eo.id
         LEFT JOIN elec_renew er ON tp.target_type='elec-renew' AND tp.target_id=er.id
         WHERE NOT EXISTS (SELECT 1 FROM task_done td WHERE td.target_type=tp.target_type AND td.target_id=tp.target_id)
       ) t WHERE t.rn = 1 AND ((t.receiver=? AND t.receiver!='') OR (t.handler=? AND t.handler!='' AND t.receiver=''))
       ORDER BY t.created_at DESC`,
      [realName, realName]
    );
    res.json({ code: 200, data: rows });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};

// ---------- 关联基站/机房 ----------
exports.searchLinkTargets = async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json({ code: 200, data: [] });
  const kw = `%${q}%`;
  const [stations] = await pool.query(
    'SELECT id, station_name as name, "station" as link_type FROM base_stations WHERE station_name LIKE ? LIMIT 8', [kw]
  );
  const [rooms] = await pool.query(
    'SELECT id, asset_name as name, "room" as link_type FROM server_rooms WHERE asset_name LIKE ? LIMIT 8', [kw]
  );
  res.json({ code: 200, data: [...stations, ...rooms] });
};

exports.getLinks = async (req, res) => {
  const { contract_id } = req.query;
  const [rows] = await pool.query('SELECT * FROM contract_links WHERE contract_id=?', [contract_id]);
  // 填充名称
  const results = [];
  for (const r of rows) {
    let name = '';
    if (r.link_type === 'station') {
      const [s] = await pool.query('SELECT station_name FROM base_stations WHERE id=?', [r.link_id]);
      name = s.length ? s[0].station_name : '';
    } else {
      const [rm] = await pool.query('SELECT asset_name FROM server_rooms WHERE id=?', [r.link_id]);
      name = rm.length ? rm[0].asset_name : '';
    }
    results.push({ ...r, name, label: r.link_type === 'station' ? '基站' : '机房' });
  }
  res.json({ code: 200, data: results });
};

exports.addLink = async (req, res) => {
  const { contract_id, link_type, link_id } = req.body;
  try {
    await pool.query('INSERT IGNORE INTO contract_links (contract_id, link_type, link_id) VALUES (?,?,?)', [contract_id, link_type, link_id]);
    res.json({ code: 200, message: '关联成功' });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};

exports.removeLink = async (req, res) => {
  await pool.query('DELETE FROM contract_links WHERE id=?', [req.params.id]);
  res.json({ code: 200, message: '已取消关联' });
};

// ---------- 统计 ----------
exports.getContractStats = async (req, res) => {
  const [[{ totalCount }]] = await pool.query('SELECT COUNT(*) as totalCount FROM contracts');
  const [[{ stationCount }]] = await pool.query('SELECT COUNT(*) as stationCount FROM base_stations');
  const [[{ roomCount }]] = await pool.query('SELECT COUNT(*) as roomCount FROM server_rooms');
  res.json({ code: 200, data: { totalCount, stationCount, roomCount } });
};

// 兼容旧接口
exports.getContracts = async (req, res) => res.status(404).json({ code: 404, message: '已废弃' });
