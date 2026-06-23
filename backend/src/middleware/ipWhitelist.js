/**
 * IP 白名单中间件
 * 生产环境仅允许白名单 IP/网段访问 API
 *
 * 编辑 ALLOWED_CIDR 数组添加你的内网网段，例如：
 *   '192.168.1.0/24'   — 允许 192.168.1.1 ~ 192.168.1.254
 *   '10.0.0.0/8'       — 允许 10.x.x.x 全部
 *   '172.16.0.0/12'    — 允许 172.16.x.x ~ 172.31.x.x
 */

const ALLOWED_CIDR = [
  '127.0.0.0/8',        // 本地回环
  '::1/128',            // IPv6 本地
  // ↓↓↓ 取消注释并修改为你的内网段 ↓↓↓
  // '192.168.1.0/24',
  // '10.0.0.0/8',
  // '172.16.0.0/12',
];

// ---------- CIDR 匹配 ----------
function ip4ToInt(ip) {
  return ip.split('.').reduce((sum, octet) => (sum << 8) + parseInt(octet, 10), 0) >>> 0;
}

function matchCIDR(ip, cidr) {
  const [range, bits] = cidr.split('/');
  const mask = ~(2 ** (32 - parseInt(bits)) - 1) >>> 0;
  return (ip4ToInt(ip) & mask) === (ip4ToInt(range) & mask);
}

function ipWhitelist(req, res, next) {
  // 开发环境不限制
  if (process.env.NODE_ENV !== 'production') {
    return next();
  }

  let clientIP = req.ip || req.connection.remoteAddress || req.socket.remoteAddress || '';
  clientIP = clientIP.replace('::ffff:', '');       // IPv4-mapped IPv6 → 纯 IPv4

  const allowed = ALLOWED_CIDR.some(cidr => {
    if (cidr.includes(':')) {
      return clientIP === cidr.split('/')[0] || clientIP === '::1';
    }
    return matchCIDR(clientIP, cidr);
  });

  if (allowed) return next();

  console.warn(`[安全] 拒绝未授权 IP: ${clientIP} -> ${req.originalUrl}`);
  return res.status(403).json({ code: 403, message: 'Access Denied: 当前设备未被授权访问此系统' });
}

module.exports = ipWhitelist;
