/**
 * 应用配置文件
 * 用于管理后端 API、探测设置、养号参数等
 */

const AppConfig = {
  // ========== 后端 API 配置 ==========
  backend: {
    enabled: false, // ⚠️ 改为 true 启用后端，false 仅使用本地缓存
    baseUrl: 'https://your-backend.example.com', // 修改为实际后端地址
    authToken: 'YOUR_BEARER_TOKEN', // 修改为实际 JWT token
    timeout: 10000, // 请求超时时间（毫秒）
    
    // API 端点
    endpoints: {
      getAllAccounts: '/api/getAllAccounts',
      logNurtureAction: '/api/logNurtureAction'
    }
  },


  // ========== 养号流程配置 ==========
  nurture: {
    // 并发控制
    maxConcurrent: 2, // 最大并发账号数
    
    // 操作间隔（毫秒）
    actionDelay: {
      min: 2000,  // 最小延迟 2 秒
      max: 8000   // 最大延迟 8 秒
    },
    
    // 单账号操作间隔
    accountInterval: {
      min: 3000,  // 最小间隔 3 秒
      max: 10000  // 最大间隔 10 秒
    },
    
    // 重试配置
    retries: {
      maxAttempts: 3,
      backoffMultiplier: 1.5
    },
    
    // 日志配置
    logging: {
      enabled: true,
      level: 'info', // 'debug' | 'info' | 'warn' | 'error'
      uploadToBackend: true
    }
  },

  // ========== 安全与合规 ==========
  security: {
    // 是否使用 HTTPS（生产环境必须为 true）
    enforceHttps: true,
    
    // 数据脱敏
    maskPhoneInLogs: true, // 日志中掩码显示手机号
    
    // 速率限制
    rateLimit: {
      requestsPerMinute: 10,
      requestsPerHour: 100
    }
  },

  // ========== 本地存储配置 ==========
  storage: {
    // localStorage 键名前缀
    prefix: 'wa_warmer_',
    
    // 是否启用本地缓存（离线模式）
    enableOfflineCache: true,
    
    // 缓存过期时间（毫秒）
    cacheExpiry: 24 * 60 * 60 * 1000 // 24 小时
  }
};

// ========== 辅助函数 ==========

/**
 * 获取随机延迟时间
 */
AppConfig.getRandomDelay = function(range) {
  const [min, max] = range;
  return Math.floor(Math.random() * (max - min + 1)) + min;
};

/**
 * 获取完整 API URL
 */
AppConfig.getApiUrl = function(endpoint) {
  return `${this.backend.baseUrl}${this.backend.endpoints[endpoint]}`;
};

/**
 * 获取请求头
 */
AppConfig.getHeaders = function() {
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${this.backend.authToken}`
  };
};

/**
 * 掩码手机号（用于日志）
 */
AppConfig.maskPhone = function(phone) {
  if (!this.security.maskPhoneInLogs || !phone) return phone;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return phone;
  return phone.replace(/\d(?=\d{4})/g, '*');
};

/**
 * 验证配置
 */
AppConfig.validate = function() {
  const errors = [];
  
  // 检查后端 URL
  if (!this.backend.baseUrl || this.backend.baseUrl.includes('example.com')) {
    errors.push('请配置实际的后端 API 地址（backend.baseUrl）');
  }
  
  // 检查 HTTPS
  if (this.security.enforceHttps && !this.backend.baseUrl.startsWith('https://')) {
    errors.push('生产环境必须使用 HTTPS（security.enforceHttps = true）');
  }
  
  // 检查 Token
  if (!this.backend.authToken || this.backend.authToken === 'YOUR_BEARER_TOKEN') {
    errors.push('请配置实际的 Bearer Token（backend.authToken）');
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
};

// 导出配置
if (typeof window !== 'undefined') {
  window.AppConfig = AppConfig;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AppConfig;
}

