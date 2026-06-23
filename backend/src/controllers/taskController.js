const XLSX = require('xlsx');
const pool = require('../config/db');
const fs = require('fs');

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

const tableMap = {
  'rent-overdue': 'rent_overdue',
  'rent-renew': 'rent_renew',
  'elec-overdue': 'elec_overdue',
  'elec-renew': 'elec_renew',
};

// ---------- 一键导入四表 ----------
exports.importAllTasks = async (req, res) => {
  if (!req.file) return res.status(400).json({ code: 400, message: '请上传 xlsx 文件' });
  const filePath = req.file.path;
  try {
    const wb = XLSX.readFile(filePath);
    const results = {};
    const tasks = [
      { type: 'rent-overdue', sheet: 0, table: 'rent_overdue', filterCol: 6, filterVal: '江海区' },
      { type: 'rent-renew', sheet: 1, table: 'rent_renew', filterCol: 1, filterVal: '江海区' },
      { type: 'elec-overdue', sheet: 2, table: 'elec_overdue', filterCol: 6, filterVal: '江海区' },
      { type: 'elec-renew', sheet: 3, table: 'elec_renew', filterCol: 0, filterVal: '江海区' },
    ];
    for (const task of tasks) {
      const ws = wb.Sheets[wb.SheetNames[task.sheet]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
      await pool.query(`DELETE FROM ${task.table}`);
      let count = 0;
      for (let i = 1; i < rows.length; i++) { const r = rows[i]; if (!r || !r[0]) continue;
        if (task.filterCol !== null) {
          if (!r[task.filterCol] || String(r[task.filterCol]).trim() !== task.filterVal) continue;
        } else {
          if (!hasJianghai(r[1],r[2],r[0]||'',r[3]||'')) continue;
        }
        if (task.type === 'rent-overdue') { await importRentOverdue(r, task.table); }
        else if (task.type === 'rent-renew') { await importRentRenew(r, task.table); }
        else if (task.type === 'elec-overdue') { await importElecOverdue(r, task.table); }
        else if (task.type === 'elec-renew') { await importElecRenew(r, task.table); }
        count++;
      }
      results[task.type] = count;
    }
    fs.unlinkSync(filePath);
    res.json({ code: 200, message: `导入完成：${JSON.stringify(results)}`, data: results });
  } catch (err) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    res.status(500).json({ code: 500, message: err.message });
  }
};

// ---------- 单表导入 ----------
exports.importTasks = async (req, res) => {
  if (!req.file) return res.status(400).json({ code: 400, message: '请上传 xlsx 文件' });
  const filePath = req.file.path;
  const { taskType } = req.body;
  if (!taskType || !tableMap[taskType]) return res.status(400).json({ code: 400, message: '无效任务类型' });
  const table = tableMap[taskType];

  try {
    const wb = XLSX.readFile(filePath);
    const sheetName = wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
    let success = 0;
    const errors = [];

    // 清空旧数据再导入
    await pool.query(`DELETE FROM ${table}`);

    for (let i = 1; i < rows.length; i++) { // 跳过表头
      const r = rows[i];
      if (!r || !r[0]) continue;

      try {
        if (taskType === 'rent-overdue') {
          if (!hasJianghai(r[1],r[2],r[3])) continue;
          await importRentOverdue(r, table);
        } else if (taskType === 'rent-renew') {
          if (!r[1] || String(r[1]).trim() !== '江海区') continue;
          await importRentRenew(r, table);
        } else if (taskType === 'elec-overdue') {
          if (!hasJianghai(r[1],r[2],r[0])) continue;
          await importElecOverdue(r, table);
        } else if (taskType === 'elec-renew') {
          if (!r[0] || String(r[0]).trim() !== '江海区') continue;
          await importElecRenew(r, table);
        }
        success++;
      } catch (e) { errors.push(`第${i+1}行: ${e.message}`); }
    }

    fs.unlinkSync(filePath);
    res.json({ code: 200, message: `导入完成：${success} 条`, data: { successCount: success, errors: errors.slice(0, 10) } });
  } catch (err) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    res.status(500).json({ code: 500, message: err.message });
  }
};

function s(v) { return v != null ? String(v).trim() : null; }
function hasJianghai(...cols) { return cols.some(c => c != null && String(c).includes('江海')); }

async function importRentOverdue(r, table) {
  const payEnd = parseDate(r[5]);
  const od = payEnd ? Math.floor((new Date() - new Date(payEnd)) / 86400000) : null;
  await pool.query(`INSERT INTO ${table} (site_attr, site_name, account_no, related_room, pay_period, pay_end_date, overdue_days, progress, pay_plan_date, is_owner_cause, overdue_reason, planned_pay_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [s(r[0]), s(r[1]), s(r[2]), s(r[3]), s(r[4]), payEnd, od, s(r[10]), s(r[11]), s(r[12]), s(r[13]), s(r[14])]);
}

async function importRentRenew(r, table) {
  const end = parseDate(r[7]);
  const od = end ? Math.floor((new Date() - new Date(end)) / 86400000) : null;
  await pool.query(`INSERT INTO ${table} (site_attr, account_no, account_name, related_room, contract_no, annual_rent, related_zongzi_room, contract_end_date, overdue_days, progress, process_track, renew_plan) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [s(r[0]), s(r[2]), s(r[3]), s(r[4]), s(r[14]), parseFloat(r[5])||null, s(r[6]), end, od, s(r[11]), s(r[13]), s(r[15])]);
}

async function importElecOverdue(r, table) {
  const due = parseDate(r[5]);
  const od = due ? Math.floor((new Date() - new Date(due)) / 86400000) : null;
  await pool.query(`INSERT INTO ${table} (account_no, account_name, related_room, pay_period, pay_end_date, due_pay_date, overdue_days, overdue_amount, remove_date, progress, is_owner_cause, overdue_reason, planned_pay_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [s(r[0]), s(r[1]), s(r[2]), s(r[3]), parseDate(r[4]), due, od, s(r[8]), s(r[12]), s(r[13]), s(r[14]), s(r[15]), s(r[16])]);
}

async function importElecRenew(r, table) {
  const end = parseDate(r[6]);
  const od = end ? Math.floor((new Date() - new Date(end)) / 86400000) : null;
  await pool.query(`INSERT INTO ${table} (account_no, account_name, related_room, pay_end_date, contract_no, contract_end_date, overdue_days, remove_date, progress, process_track) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [s(r[1]), s(r[2]), s(r[3]), parseDate(r[4]), s(r[5]), end, od, s(r[11]), s(r[12]), s(r[14])]);
}

// ---------- 查询列表 ----------
exports.getTaskList = async (req, res) => {
  const { taskType, page = 1, pageSize = 50, keyword, progress } = req.query;
  if (!taskType || !tableMap[taskType]) return res.status(400).json({ code: 400, message: '无效任务类型' });
  const table = tableMap[taskType];
  const offset = (parseInt(page) - 1) * parseInt(pageSize);

  let where = 'WHERE 1=1';
  const params = [];

  // 模糊搜索：站点名称、报账点编码、报账点名称
  if (keyword) {
    if (taskType === 'rent-overdue') {
      where += ' AND (site_name LIKE ? OR account_no LIKE ? OR related_room LIKE ?)';
    } else if (taskType === 'rent-renew') {
      where += ' AND (account_no LIKE ? OR account_name LIKE ? OR related_room LIKE ? OR contract_no LIKE ?)';
    } else if (taskType === 'elec-overdue') {
      where += ' AND (account_no LIKE ? OR account_name LIKE ? OR related_room LIKE ?)';
    } else if (taskType === 'elec-renew') {
      where += ' AND (account_no LIKE ? OR account_name LIKE ? OR related_room LIKE ? OR contract_no LIKE ?)';
    }
    const kw = `%${keyword}%`;
    const times = where.split('?').length - 1;
    for (let i = 0; i < times; i++) params.push(kw);
  }

  // 进度筛选（支持多选，逗号分隔）
  if (progress) {
    const vals = progress.split(',').filter(Boolean);
    if (vals.length) {
      const hasEmpty = vals.includes('__empty__');
      const realVals = vals.filter(v => v !== '__empty__');
      const parts = [];
      if (hasEmpty) parts.push('(progress IS NULL OR progress = \'\')');
      if (realVals.length) {
        parts.push('progress IN (' + realVals.map(() => '?').join(',') + ')');
        params.push(...realVals);
      }
      where += ' AND (' + parts.join(' OR ') + ')';
    }
  }

  try {
    // 排除已完成的记录
    const doneWhere = `NOT EXISTS (SELECT 1 FROM task_done WHERE task_done.target_type='${taskType}' AND task_done.target_id=${table}.id)`;
    const fullWhere = `${where} AND ${doneWhere}`;
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) as total FROM ${table} ${fullWhere}`, params);
    const [rows] = await pool.query(`SELECT * FROM ${table} ${fullWhere} ORDER BY id LIMIT ? OFFSET ?`, [...params, parseInt(pageSize), offset]);
    res.json({ code: 200, data: { list: rows, total, page: parseInt(page), pageSize: parseInt(pageSize) } });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};

// ---------- 流程追踪 ----------
exports.getProcesses = async (req, res) => {
  const { target_type, target_id } = req.query;
  try {
    const [rows] = await pool.query(
      `SELECT p.*, u.real_name as creator_name FROM task_process p
       LEFT JOIN users u ON p.created_by = u.id
       WHERE p.target_type=? AND p.target_id=? ORDER BY p.created_at ASC`,
      [target_type, target_id]
    );
    res.json({ code: 200, data: rows });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};

exports.addProcess = async (req, res) => {
  const { target_type, target_id, progress_status, handler, receiver, receive_time, opinion } = req.body;
  try {
    await pool.query(
      'INSERT INTO task_process (target_type, target_id, progress_status, handler, receiver, receive_time, opinion, created_by) VALUES (?,?,?,?,?,?,?,?)',
      [target_type, target_id, progress_status, handler, receiver, receive_time, opinion, req.user.id]
    );
    res.status(201).json({ code: 201, message: '新增成功' });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};

exports.deleteProcess = async (req, res) => {
  try {
    await pool.query('DELETE FROM task_process WHERE id=?', [req.params.id]);
    res.json({ code: 200, message: '已删除' });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};

// ---------- 批量删除 ----------
exports.batchDelete = async (req, res) => {
  const { taskType, ids } = req.body;
  if (!taskType || !tableMap[taskType] || !ids || !ids.length) {
    return res.status(400).json({ code: 400, message: '参数错误' });
  }
  try {
    const table = tableMap[taskType];
    const placeholders = ids.map(() => '?').join(',');
    await pool.query(`DELETE FROM ${table} WHERE id IN (${placeholders})`, ids);
    res.json({ code: 200, message: `已删除 ${ids.length} 条` });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};

exports.markDone = async (req, res) => {
  const { target_type, target_id } = req.body;
  try {
    await pool.query(
      'INSERT INTO task_done (target_type, target_id, done_by) VALUES (?,?,?) ON DUPLICATE KEY UPDATE done_by=VALUES(done_by), done_at=NOW()',
      [target_type, target_id, req.user.id]
    );
    res.json({ code: 200, message: '已标记为完成' });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};

exports.getDoneList = async (req, res) => {
  try {
    const cfg = {
      'rent-overdue': { t: 'rent_overdue', f: 'site_name' },
      'rent-renew': { t: 'rent_renew', f: 'account_name' },
      'elec-overdue': { t: 'elec_overdue', f: 'account_name' },
      'elec-renew': { t: 'elec_renew', f: 'account_name' },
    };
    const [rows] = await pool.query('SELECT * FROM task_done ORDER BY done_at DESC');
    const results = [];
    for (const d of rows) {
      const c = cfg[d.target_type];
      if (!c) continue;
      const [r] = await pool.query(`SELECT * FROM ${c.t} WHERE id=?`, [d.target_id]);
      if (!r.length) continue;
      // 取最后一条流程的处理意见作为进度
      const [procs] = await pool.query(
        'SELECT opinion FROM task_process WHERE target_type=? AND target_id=? ORDER BY created_at DESC LIMIT 1',
        [d.target_type, d.target_id]
      );
      const lastOpinion = procs.length ? procs[0].opinion : r[0].progress;
      results.push({ ...r[0], name: r[0][c.f], target_type: d.target_type, done_at: d.done_at, last_opinion: lastOpinion });
    }
    res.json({ code: 200, data: results });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};
