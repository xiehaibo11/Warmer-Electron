/**
 * 检测相关 IPC 处理器
 * 手机号、头像、IP地址检测
 */

const { ipcMain } = require('electron');
const { loadSettings, saveSettings } = require('./settings');
const { getMainWindow } = require('./window');
const https = require('https');
const http = require('http');

// 批量检测缓存
const batchDetectionCache = {
  data: new Map(),
  TTL: 30000,
  
  get(accountId) {
    const cached = this.data.get(accountId);
    if (!cached) return null;
    if (Date.now() - cached.timestamp > this.TTL) {
      this.data.delete(accountId);
      return null;
    }
    return cached;
  },
  
  set(accountId, phone, avatar) {
    this.data.set(accountId, {
      phone,
      avatar,
      timestamp: Date.now()
    });
  },
  
  shouldUpdate(accountId, phone, avatar) {
    const cached = this.get(accountId);
    if (!cached) return true;
    if (phone && cached.phone === phone) return false;
    if (avatar && cached.avatar === avatar) return false;
    return true;
  }
};

// 异步处理队列
const asyncQueue = {
  queue: [],
  processing: false,
  MAX_CONCURRENT: 3,
  
  async add(task) {
    this.queue.push(task);
    if (!this.processing) {
      this.process();
    }
  },
  
  async process() {
    if (this.processing || this.queue.length === 0) return;
    this.processing = true;
    
    while (this.queue.length > 0) {
      const batch = this.queue.splice(0, this.MAX_CONCURRENT);
      try {
        await Promise.all(batch.map(task => task()));
      } catch (error) {
        console.error(' 队列处理失败:', error);
      }
      if (this.queue.length > 0) {
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
    
    this.processing = false;
  }
};

/**
 * 注册检测相关的 IPC 处理器
 */
function registerDetectionHandlers() {
  // 批量接收检测结果
  ipcMain.on('webview-batch-detected', (event, data) => {
    asyncQueue.add(async () => {
      try {
        const { accountId, phone, avatarUrl, timestamp } = data;
        
        if (!accountId) {
          console.warn(' [批量检测] 缺少账号ID');
          return;
        }
        
        if (!batchDetectionCache.shouldUpdate(accountId, phone, avatarUrl)) {
          console.log(`[CACHE] 账号 ${accountId} 数据未变化，跳过`);
          return;
        }
        
        console.log(` [批量检测] 账号: ${accountId}`, {
          hasPhone: !!phone,
          hasAvatar: !!avatarUrl,
          latency: Date.now() - timestamp + 'ms'
        });
        
        const settings = loadSettings();
        let acc = settings.accounts.find(a => a.id === accountId);
        
        if (!acc && accountId.startsWith('wa_unknown_') && phone) {
          const unmatchedAccounts = settings.accounts
            .filter(a => !a.phone || a.phone === '')
            .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
          
          if (unmatchedAccounts.length > 0) {
            acc = unmatchedAccounts[0];
            console.log(` 智能匹配: ${acc.name}`);
          }
        }
        
        if (!acc) {
          console.warn(` 未找到账号: ${accountId}`);
          return;
        }
        
        let updated = false;
        const updates = {};
        
        if (phone) {
          const cleanPhone = String(phone)
            .trim()
            .replace(/[\s\u00A0\u200B-\u200D\uFEFF]/g, '')
            .replace(/[^\d]/g, '');
          
          if (cleanPhone.length >= 7 && cleanPhone.length <= 15) {
            if (acc.phone !== cleanPhone) {
              acc.phone = cleanPhone;
              acc.jid = `${cleanPhone}@c.us`;
              updates.phone = cleanPhone;
              updated = true;
              console.log(` 更新手机号: ${acc.name} -> ${cleanPhone}`);
            }
          }
        }
        
        if (avatarUrl && avatarUrl.length > 20 && !avatarUrl.includes('default')) {
          if (acc.avatarUrl !== avatarUrl) {
            acc.avatarUrl = avatarUrl;
            updates.avatarUrl = avatarUrl;
            updated = true;
            console.log(` 更新头像: ${acc.name}`);
          }
        }
        
        if (updated) {
          if (saveSettings(settings)) {
            batchDetectionCache.set(accountId, phone, avatarUrl);
            
            const mainWindow = getMainWindow();
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('account-batch-updated', {
                accountId: acc.id,
                ...updates
              });
            }
          }
        }
      } catch (error) {
        console.error(' 批量检测处理失败:', error);
      }
    });
  });

  // 兼容旧版：单独接收手机号
  ipcMain.on('webview-phone-detected', (event, data) => {
    try {
      const { accountId, phone } = data;
      if (!accountId || !phone) return;

      const settings = loadSettings();
      let acc = settings.accounts.find(a => a.id === accountId);
      
      if (!acc && accountId.startsWith('wa_unknown_')) {
        const unmatchedAccounts = settings.accounts.filter(a => !a.phone || a.phone === '');
        if (unmatchedAccounts.length === 1) {
          acc = unmatchedAccounts[0];
        }
      }
      
      if (!acc) return;

      const cleanPhone = String(phone)
        .trim()
        .replace(/[\s\u00A0\u200B-\u200D\uFEFF]/g, '')
        .replace(/[^\d]/g, '');

      if (acc.phone === cleanPhone) return;

      acc.phone = cleanPhone;
      acc.jid = `${cleanPhone}@c.us`;

      if (saveSettings(settings)) {
        console.log(` 已自动更新账号 ${acc.name} 的手机号: ${cleanPhone}`);
        
        const mainWindow = getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('account-phone-updated', {
            accountId: acc.id,
            phone: cleanPhone
          });
        }
      }
    } catch (error) {
      console.error('处理手机号检测失败:', error);
    }
  });

  // 兼容旧版：单独接收头像
  ipcMain.on('webview-avatar-detected', (event, data) => {
    try {
      const { accountId, avatarUrl } = data;
      if (!accountId || !avatarUrl) return;
      
      const settings = loadSettings();
      const acc = settings.accounts.find(a => a.id === accountId);
      if (!acc) return;
      
      if (acc.avatarUrl === avatarUrl) return;
      
      acc.avatarUrl = avatarUrl;
      
      if (saveSettings(settings)) {
        console.log(` 已自动更新账号 ${acc.name} 的头像`);
        
        const mainWindow = getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('account-avatar-updated', {
            accountId: accountId,
            avatarUrl: avatarUrl
          });
        }
      }
    } catch (error) {
      console.error(' 处理头像检测失败:', error);
    }
  });

  // IP地址检测
  ipcMain.handle('get-proxy-ip', async (event, accountId) => {
    try {
      console.log(` [主进程] 开始为账号 ${accountId} 获取代理IP...`);
      
      const settings = loadSettings();
      const account = settings.accounts.find(a => a.id === accountId);
      
      if (!account) {
        return { success: false, error: '账号不存在' };
      }
      
      const hasProxy = account.proxy && account.proxy.enabled && account.proxy.host && account.proxy.port;
      
      // 优化：如果账号没有配置代理，直接返回，不进行IP检测
      if (!hasProxy) {
        console.log(` 账号 ${account.name} 未配置代理，跳过IP检测`);
        return { 
          success: true, 
          hasProxy: false,
          ip: null,
          message: '账号未配置代理' 
        };
      }
      
      const result = await detectIPWithRetry(account, hasProxy);
      
      if (result.success) {
        account.ipAddress = result.ip;
        if (result.location) {
          account.ipLocation = result.location;
        }
        
        if (saveSettings(settings)) {
          console.log(` 已保存账号 ${account.name} 的IP: ${result.ip}`);
          
          const mainWindow = getMainWindow();
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('account-ip-updated', {
              accountId: accountId,
              ipAddress: result.ip,
              ipLocation: result.location
            });
          }
        }
      }
      
      // 在返回结果中添加 hasProxy 标志
      return { ...result, hasProxy: true };
      
    } catch (error) {
      console.error(' 获取代理IP失败:', error);
      return { success: false, error: error.message, hasProxy: false };
    }
  });

  ipcMain.on('webview-ip-detected', (event, data) => {
    try {
      const { accountId, ipAddress } = data;
      if (!accountId || !ipAddress) return;
      if (accountId.startsWith('wa_unknown_')) return;
      
      const settings = loadSettings();
      const acc = settings.accounts.find(a => a.id === accountId);
      if (!acc) return;
      
      if (acc.ipAddress === ipAddress) return;
      
      acc.ipAddress = ipAddress;
      
      if (saveSettings(settings)) {
        console.log(` 已自动更新账号 ${acc.name} 的IP地址: ${ipAddress}`);
        
        const mainWindow = getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('account-ip-updated', {
            accountId: accountId,
            ipAddress: ipAddress
          });
        }
      }
    } catch (error) {
      console.error(' 处理IP检测失败:', error);
    }
  });

  ipcMain.on('debug-log', (event, message) => {
    console.log(`[DEBUG] ${message}`);
  });

  console.log(' 检测相关IPC处理器已注册');
}

/**
 * IP检测（带重试）
 */
async function detectIPWithRetry(account, hasProxy, maxRetries = 3) {
  const IP_APIS = [
    {
      name: 'ipify',
      protocol: 'https',
      hostname: 'api.ipify.org',
      path: '/?format=json',
      parse: (data) => ({ ip: JSON.parse(data).ip })
    },
    {
      name: 'ipapi.co',
      protocol: 'https',
      hostname: 'ipapi.co',
      path: '/json/',
      parse: (data) => {
        const json = JSON.parse(data);
        return {
          ip: json.ip,
          location: {
            country: json.country_name,
            countryCode: json.country_code,
            city: json.city,
            region: json.region,
            isp: json.org,
            timezone: json.timezone
          }
        };
      }
    }
  ];
  
  let agent = null;
  if (hasProxy) {
    let { type, host, port, username, password } = account.proxy;
    
    if (port && typeof port === 'string') {
      port = port.split(':')[0];
    }
    
    if (host && host.includes(':')) {
      const hostParts = host.split(':');
      host = hostParts[0];
      if (!port || port === hostParts.join(':')) {
        port = hostParts[1];
      }
    }
    
    let proxyUrl;
    if (username && password) {
      proxyUrl = `${type}://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${host}:${port}`;
    } else {
      proxyUrl = `${type}://${host}:${port}`;
    }
    
    if (type === 'http' || type === 'https') {
      const { HttpsProxyAgent } = require('https-proxy-agent');
      const { HttpProxyAgent } = require('http-proxy-agent');
      agent = {
        https: new HttpsProxyAgent(proxyUrl),
        http: new HttpProxyAgent(proxyUrl)
      };
    } else if (type === 'socks' || type === 'socks4' || type === 'socks5') {
      const { SocksProxyAgent } = require('socks-proxy-agent');
      const socksAgent = new SocksProxyAgent(proxyUrl);
      agent = { https: socksAgent, http: socksAgent };
    }
  }
  
  for (let retry = 0; retry < maxRetries; retry++) {
    for (const api of IP_APIS) {
      try {
        const result = await detectIPFromAPI(api, agent);
        if (result.success && result.ip) {
          return result;
        }
      } catch (error) {
        console.warn(` ${api.name} 失败: ${error.message}`);
      }
    }
    if (retry < maxRetries - 1) {
      await new Promise(resolve => setTimeout(resolve, (retry + 1) * 1000));
    }
  }
  
  return { 
    success: false, 
    error: `所有IP检测API均失败（已重试${maxRetries}次）` 
  };
}

function detectIPFromAPI(api, agent) {
  return new Promise((resolve, reject) => {
    const protocol = api.protocol === 'https' ? https : http;
    const currentAgent = agent ? agent[api.protocol] : null;
    
    const options = {
      hostname: api.hostname,
      path: api.path,
      method: 'GET',
      timeout: 8000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    };
    
    if (currentAgent) {
      options.agent = currentAgent;
    }
    
    const req = protocol.request(options, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = api.parse(data);
          resolve({ success: true, ...parsed });
        } catch (e) {
          reject(new Error(`解析失败: ${e.message}`));
        }
      });
    });
    
    req.on('error', (e) => {
      reject(new Error(e.message));
    });
    
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('请求超时'));
    });
    
    req.end();
  });
}

// 导出清除缓存函数
function clearCacheForAccount(accountId) {
  if (accountId) {
    batchDetectionCache.data.delete(accountId);
    console.log(` 已清除账号 ${accountId} 的检测缓存`);
  }
}

module.exports = {
  registerDetectionHandlers,
  clearCacheForAccount,
  ipcDetectionModule: {
    clearCacheForAccount
  }
};

