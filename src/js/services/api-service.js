/**
 * 后端 API 服务模块
 * 功能：处理所有与后端的通信
 */

class ApiService {
  constructor(config) {
    this.config = config || window.AppConfig;
    this.requestQueue = [];
    this.isProcessing = false;
    this.rateLimiter = this.createRateLimiter();
  }

  /**
   * 创建速率限制器
   */
  createRateLimiter() {
    const { requestsPerMinute, requestsPerHour } = this.config.security.rateLimit;
    
    return {
      minuteRequests: [],
      hourRequests: [],
      
      canMakeRequest() {
        const now = Date.now();
        const oneMinuteAgo = now - 60 * 1000;
        const oneHourAgo = now - 60 * 60 * 1000;
        
        // 清理过期记录
        this.minuteRequests = this.minuteRequests.filter(t => t > oneMinuteAgo);
        this.hourRequests = this.hourRequests.filter(t => t > oneHourAgo);
        
        // 检查限制
        if (this.minuteRequests.length >= requestsPerMinute) {
          console.warn('[ApiService] 已达到每分钟请求限制');
          return false;
        }
        
        if (this.hourRequests.length >= requestsPerHour) {
          console.warn('[ApiService] 已达到每小时请求限制');
          return false;
        }
        
        return true;
      },
      
      recordRequest() {
        const now = Date.now();
        this.minuteRequests.push(now);
        this.hourRequests.push(now);
      }
    };
  }

  /**
   * 基础 HTTP 请求方法
   */
  async request(endpoint, options = {}) {
    const { method = 'GET', body = null, headers = {}, timeout = null } = options;
    
    // 检查速率限制
    if (!this.rateLimiter.canMakeRequest()) {
      throw new Error('Rate limit exceeded');
    }
    
    // 构建 URL
    const url = this.config.getApiUrl(endpoint);
    
    // 合并请求头
    const requestHeaders = {
      ...this.config.getHeaders(),
      ...headers
    };
    
    // 请求配置
    const requestConfig = {
      method,
      headers: requestHeaders,
      mode: 'cors',
      credentials: 'include'
    };
    
    if (body && method !== 'GET') {
      requestConfig.body = JSON.stringify(body);
    }
    
    console.log(`[ApiService] ${method} ${url}`);
    
    try {
      // 记录请求
      this.rateLimiter.recordRequest();
      
      // 设置超时
      const timeoutMs = timeout || this.config.backend.timeout;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
      requestConfig.signal = controller.signal;
      
      // 发起请求
      const response = await fetch(url, requestConfig);
      clearTimeout(timeoutId);
      
      // 解析响应
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }
      
      console.log(`[ApiService] ✓ ${method} ${url} 成功`);
      return data;
      
    } catch (error) {
      console.error(`[ApiService] ✗ ${method} ${url} 失败:`, error);
      throw error;
    }
  }

  /**
   * 带重试的请求
   */
  async requestWithRetry(endpoint, options = {}, retries = 3) {
    const { backoffMultiplier } = this.config.nurture.retries;
    let lastError = null;
    
    for (let i = 0; i < retries; i++) {
      try {
        return await this.request(endpoint, options);
      } catch (error) {
        lastError = error;
        
        if (i < retries - 1) {
          const delay = 1000 * Math.pow(backoffMultiplier, i);
          console.log(`[ApiService] 重试 ${i + 1}/${retries}，等待 ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    throw lastError;
  }




  /**
   * 记录养号操作日志
   */
  async logNurtureAction(accountId, phone, action, status, error = null) {
    // 检查是否启用后端和日志上传
    if (!this.config.backend.enabled || !this.config.nurture.logging.uploadToBackend) {
      return;
    }
    
    console.log(`[ApiService] 记录养号日志: ${accountId} - ${action} - ${status}`);
    
    try {
      await this.request('logNurtureAction', {
        method: 'POST',
        body: {
          accountId,
          phone: this.config.security.maskPhoneInLogs ? this.config.maskPhone(phone) : phone,
          action,
          status,
          error: error ? error.message : null,
          timestamp: new Date().toISOString()
        }
      });
    } catch (err) {
      // 日志上传失败不影响主流程
      console.warn('[ApiService] ⚠️ 日志上传失败:', err.message);
    }
  }

  // ========== 本地缓存相关（手机号逻辑已移除） ==========
}

// 导出服务类
if (typeof window !== 'undefined') {
  window.ApiService = ApiService;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ApiService;
}

