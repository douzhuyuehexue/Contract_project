const pool = require('../config/db');

// ---------- 一键清空测试数据 ----------
exports.clearAllData = async (req, res) => {
  try {
    // 禁用外键检查，避免删除顺序问题
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');

    await pool.query('TRUNCATE TABLE operation_logs');
    await pool.query('TRUNCATE TABLE contracts');
    await pool.query('TRUNCATE TABLE base_stations');
    await pool.query('TRUNCATE TABLE photos');
    await pool.query('TRUNCATE TABLE server_rooms');
    await pool.query('TRUNCATE TABLE rent_overdue');
    await pool.query('TRUNCATE TABLE rent_renew');
    await pool.query('TRUNCATE TABLE elec_overdue');
    await pool.query('TRUNCATE TABLE elec_renew');

    await pool.query('SET FOREIGN_KEY_CHECKS = 1');

    // 记录日志（TRUNCATE后日志表为空，需要手动插入）
    await pool.query(
      'INSERT INTO operation_logs (user_id, action, detail, ip_address) VALUES (?, ?, ?, ?)',
      [req.user.id, 'clear_all_data', JSON.stringify({ time: new Date().toISOString() }), req.ip]
    );

    res.json({ code: 200, message: '所有数据已清空（用户表未受影响）' });
  } catch (err) {
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    console.error('[清空数据错误]', err);
    res.status(500).json({ code: 500, message: '清空失败: ' + err.message });
  }
};

// ---------- 仅清空合同数据 ----------
exports.clearContracts = async (req, res) => {
  try {
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    await pool.query('TRUNCATE TABLE contracts');
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    res.json({ code: 200, message: '合同数据已清空' });
  } catch (err) {
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    res.status(500).json({ code: 500, message: '清空失败: ' + err.message });
  }
};

// ---------- 仅清空任务数据 ----------
exports.clearTasks = async (req, res) => {
  try {
    await pool.query('TRUNCATE TABLE rent_overdue');
    await pool.query('TRUNCATE TABLE rent_renew');
    await pool.query('TRUNCATE TABLE elec_overdue');
    await pool.query('TRUNCATE TABLE elec_renew');
    res.json({ code: 200, message: '任务数据已清空' });
  } catch (err) {
    res.status(500).json({ code: 500, message: '清空失败: ' + err.message });
  }
};

exports.clearRooms = async (req, res) => {
  try {
    const [[{ cnt }]] = await pool.query('SELECT COUNT(*) as cnt FROM server_rooms');
    await pool.query('DELETE FROM photos WHERE target_type="room"');
    await pool.query('DELETE FROM server_rooms');
    res.json({ code: 200, message: `已删除 ${cnt} 条机房数据` });
  } catch (err) {
    res.status(500).json({ code: 500, message: err.message });
  }
};
