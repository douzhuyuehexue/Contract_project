-- ============================================
-- 合同管理系统 - 数据库初始化脚本
-- 执行: mysql -u root -p --default-character-set=utf8mb4 < init.sql
-- ============================================

CREATE DATABASE IF NOT EXISTS contract_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE contract_db;

-- --------------------------------------------
-- 1. 用户表
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE COMMENT '用户名',
  password VARCHAR(255) NOT NULL COMMENT '密码(bcrypt加密)',
  real_name VARCHAR(50) NOT NULL COMMENT '真实姓名',
  email VARCHAR(100) DEFAULT NULL COMMENT '邮箱',
  phone VARCHAR(20) DEFAULT NULL COMMENT '手机号',
  role ENUM('admin', 'editor', 'viewer') NOT NULL DEFAULT 'viewer' COMMENT '角色',
  status TINYINT NOT NULL DEFAULT 1 COMMENT '状态: 1=启用, 0=禁用',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_username (username),
  INDEX idx_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

-- --------------------------------------------
-- 2. 合同表（旧，保留兼容）
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS contracts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  contract_no VARCHAR(50) NOT NULL UNIQUE COMMENT '合同编号',
  title VARCHAR(200) NOT NULL COMMENT '合同标题',
  type ENUM('sales', 'procurement', 'service', 'employment', 'lease', 'other') NOT NULL COMMENT '合同类型',
  status ENUM('draft', 'pending_approval', 'approved', 'signed', 'terminated', 'expired') NOT NULL DEFAULT 'draft' COMMENT '合同状态',
  party_a VARCHAR(200) NOT NULL COMMENT '甲方',
  party_b VARCHAR(200) NOT NULL COMMENT '乙方',
  amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 COMMENT '合同金额',
  signing_date DATE DEFAULT NULL COMMENT '签署日期',
  start_date DATE DEFAULT NULL COMMENT '生效日期',
  end_date DATE DEFAULT NULL COMMENT '到期日期',
  description TEXT COMMENT '合同描述',
  attachment_path VARCHAR(500) DEFAULT NULL COMMENT '附件路径',
  created_by INT NOT NULL COMMENT '创建人ID',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_contract_no (contract_no),
  INDEX idx_type (type),
  INDEX idx_status (status),
  INDEX idx_created_by (created_by),
  INDEX idx_signing_date (signing_date),
  FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='合同表';

-- --------------------------------------------
-- 3. 操作日志表
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS operation_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL COMMENT '操作用户ID',
  contract_id INT DEFAULT NULL COMMENT '关联合同ID',
  action VARCHAR(50) NOT NULL COMMENT '操作类型: create/update/delete/approve/sign等',
  detail TEXT COMMENT '操作详情(JSON)',
  ip_address VARCHAR(45) DEFAULT NULL COMMENT '操作IP',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_contract_id (contract_id),
  INDEX idx_created_at (created_at),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='操作日志表';

-- --------------------------------------------
-- 4. 基站清单表
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS base_stations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  station_name VARCHAR(100) NOT NULL COMMENT '站名',
  longitude DECIMAL(11,8) DEFAULT NULL COMMENT '经度',
  latitude DECIMAL(10,8) DEFAULT NULL COMMENT '纬度',
  attribute VARCHAR(50) DEFAULT NULL COMMENT '属性',
  address VARCHAR(300) DEFAULT NULL COMMENT '站点地址',
  pole_type VARCHAR(50) DEFAULT NULL COMMENT '杆体类型',
  room_type ENUM('RRU拉远','一体化机柜','简易机房','土建机房') DEFAULT NULL COMMENT '机房类型',
  third_party_fee DECIMAL(12,2) DEFAULT 0.00 COMMENT '第三方费用服务费(元/年)',
  site_fee DECIMAL(12,2) DEFAULT 0.00 COMMENT '场地费(元/年)',
  tower_fee DECIMAL(12,2) DEFAULT 0.00 COMMENT '铁塔服务费(元/年)',
  electricity_price DECIMAL(10,4) DEFAULT NULL COMMENT '用电单价',
  power_supply_type ENUM('转供电','直供电') DEFAULT NULL COMMENT '供电类型',
  station_type VARCHAR(50) DEFAULT NULL COMMENT '基站类型',
  contract_file VARCHAR(500) DEFAULT NULL COMMENT '合同PDF路径',
  contract_file_name VARCHAR(255) DEFAULT NULL COMMENT '合同文件原始名称',
  contract_no VARCHAR(50) DEFAULT NULL COMMENT '合同编号',
  contract_id VARCHAR(50) DEFAULT NULL COMMENT '合同ID(上传时自动生成)',
  created_by INT NOT NULL COMMENT '创建人ID',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_station_name (station_name),
  INDEX idx_station_type (station_type),
  FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='基站清单表';

-- --------------------------------------------
-- 5. 机房清单表
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS server_rooms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  asset_name VARCHAR(200) NOT NULL COMMENT '资产名称',
  region VARCHAR(50) DEFAULT NULL COMMENT '区域',
  project_node VARCHAR(200) DEFAULT NULL COMMENT '类项目节名',
  asset_code VARCHAR(100) DEFAULT NULL COMMENT '资产编号',
  lease_tag_no VARCHAR(100) DEFAULT NULL COMMENT '租赁资产标签号',
  lease_start_date DATE DEFAULT NULL COMMENT '租赁开始日',
  lease_end_date DATE DEFAULT NULL COMMENT '租赁到期日',
  self_check_result ENUM('相符','不相符') DEFAULT NULL COMMENT '实物自盘结果',
  asset_status VARCHAR(20) DEFAULT NULL COMMENT '资产状态',
  review_result ENUM('相符','不相符') DEFAULT NULL COMMENT '复盘结果',
  dept_code VARCHAR(50) DEFAULT NULL COMMENT '部门代码',
  dept_name VARCHAR(100) DEFAULT NULL COMMENT '部门名称',
  responsible_name VARCHAR(50) DEFAULT NULL COMMENT '责任人姓名',
  responsible_code VARCHAR(50) DEFAULT NULL COMMENT '责任人工号',
  lease_contract_no VARCHAR(100) DEFAULT NULL COMMENT '租赁合同号',
  contract_id VARCHAR(50) DEFAULT NULL COMMENT '合同ID(上传时自动生成)',
  remark TEXT DEFAULT NULL COMMENT '备注',
  contract_file VARCHAR(500) DEFAULT NULL COMMENT '合同PDF路径',
  contract_file_name VARCHAR(255) DEFAULT NULL COMMENT '合同文件原始名称',
  created_by INT NOT NULL COMMENT '创建人ID',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_asset_name (asset_name),
  INDEX idx_region (region),
  INDEX idx_dept_name (dept_name),
  FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='机房清单表';

-- --------------------------------------------
-- 6. 相册表
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS photos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  target_type ENUM('station','room') NOT NULL COMMENT '关联类型',
  target_id INT NOT NULL COMMENT '关联ID',
  file_path VARCHAR(500) NOT NULL COMMENT '文件路径',
  file_name VARCHAR(255) DEFAULT NULL COMMENT '原始文件名',
  sort_order INT NOT NULL DEFAULT 0 COMMENT '排序',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_target (target_type, target_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='相册表';

-- --------------------------------------------
-- 插入默认管理员账号 (密码: admin123)
-- --------------------------------------------
INSERT INTO users (username, password, real_name, role)
VALUES ('admin', '$2a$10$iLJiNEQrT.R2wUlRE.XEJ.p3jnJWvu0z1I6aNpUeA.CofYhm8GAY6', '系统管理员', 'admin')
ON DUPLICATE KEY UPDATE username=username;
