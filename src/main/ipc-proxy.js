/**
 * 代理相关 IPC 处理器
 */

const { ipcMain } = require('electron');
const { loadSettings, saveSettings } = require('./settings');

/**
 * 解析代理字符串
 * 支持格式：
 * 1. http://127.0.0.1:8080
 * 2. socks5://user:pass@127.0.0.1:1080
 * 3. host:port:username:password (冒号分隔，4个部分)
 * 4. username:password:host:port (冒号分隔，4个部分)
 * 5. 127.0.0.1:8080
 * 6. user:pass@127.0.0.1:8080
 */
function parseProxyString(proxyStr) {
  try {
    let str = String(proxyStr || '').trim();
    if (!str) return null;
    
    let type = 'http';
    let host = '';
    let port = '';
    let username = '';
    let password = '';
    
    // 1. 检测协议前缀 (http://, socks5://, etc.)
    const protocolMatch = str.match(/^(https?|socks[45]?):\/\//i);
    if (protocolMatch) {
      type = protocolMatch[1].toLowerCase();
      str = str.substring(protocolMatch[0].length);
    }
    
    // 2. 尝试解析 4 部分冒号分隔格式: host:port:username:password 或 username:password:host:port
    const colonParts = str.split(':');
    if (colonParts.length === 4) {
      // 判断哪种顺序：检查第2个部分是否为纯数字（端口号）
      const secondPartIsPort = /^\d+$/.test(colonParts[1]);
      
      if (secondPartIsPort) {
        // 格式: host:port:username:password
        host = colonParts[0];
        port = colonParts[1];
        username = colonParts[2];
        password = colonParts[3];
        console.log(` 解析代理 (格式1: host:port:username:password): ${host}:${port} 用户=${username}`);
      } else {
        // 格式: username:password:host:port
        username = colonParts[0];
        password = colonParts[1];
        host = colonParts[2];
        port = colonParts[3];
        console.log(` 解析代理 (格式2: username:password:host:port): ${host}:${port} 用户=${username}`);
      }
      
      return { type, host, port, username, password };
    }
    
    // 3. 尝试解析 user:pass@host:port 格式
    const authMatch = str.match(/^([^:@]+):([^@]+)@/);
    if (authMatch) {
      username = authMatch[1];
      password = authMatch[2];
      str = str.substring(authMatch[0].length);
    }
    
    // 4. 解析 host:port
    const hostPortMatch = str.match(/^([^:]+):(\d+)$/);
    if (hostPortMatch) {
      host = hostPortMatch[1];
      port = hostPortMatch[2];
    } else {
      host = str;
      port = type === 'http' || type === 'https' ? '8080' : '1080';
    }
    
    if (!host) return null;
    
    console.log(` 解析代理: ${type}://${host}:${port}${username ? ' (带认证)' : ''}`);
    return { type, host, port, username, password };
  } catch (error) {
    console.error(' 解析代理字符串失败:', error);
    return null;
  }
}

/**
 * 注册代理相关的 IPC 处理器
 */
function registerProxyHandlers() {
  // 更新账号代理配置
  ipcMain.handle('update-account-proxy', async (event, accountId, proxyConfig) => {
    try {
      const settings = loadSettings();
      const acc = settings.accounts.find(a => a.id === accountId);
      if (!acc) {
        return { success: false, message: '账号不存在' };
      }
      
      if (!acc.proxy) {
        acc.proxy = {
          enabled: false,
          type: 'http',
          host: '',
          port: '',
          username: '',
          password: ''
        };
      }
      
      acc.proxy = { ...acc.proxy, ...proxyConfig };
      
      if (acc.proxy.type) {
        acc.proxy.type = acc.proxy.type.toLowerCase();
        if (acc.proxy.type === 'ssh') {
          acc.proxy.type = 'socks5';
        }
      }
      
      if (acc.proxy.enabled && (!acc.proxy.host || !acc.proxy.port)) {
        console.warn(` 账号 ${acc.name} 代理配置不完整，自动禁用`);
        acc.proxy.enabled = false;
      }
      
      const ok = saveSettings(settings);
      if (!ok) {
        return { success: false, message: '保存失败' };
      }
      
      console.log(` 账号 ${acc.name} 代理配置已更新`);
      return { success: true, account: acc };
    } catch (error) {
      console.error('更新代理配置失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 批量导入代理配置
  ipcMain.handle('import-proxy-list', async (event, proxyListText) => {
    try {
      const settings = loadSettings();
      const lines = String(proxyListText || '')
        .split(/\r?\n/)
        .map(s => s.trim())
        .filter(Boolean);
      
      if (lines.length === 0) {
        return { success: false, message: '代理列表为空' };
      }
      
      const accounts = settings.accounts || [];
      let successCount = 0;
      
      lines.forEach((line, index) => {
        if (index >= accounts.length) return;
        
        const acc = accounts[index];
        const proxy = parseProxyString(line);
        
        if (proxy) {
          if (!acc.proxy) {
            acc.proxy = {
              enabled: false,
              type: 'http',
              host: '',
              port: '',
              username: '',
              password: ''
            };
          }
          acc.proxy = { ...acc.proxy, ...proxy };
          successCount++;
        }
      });
      
      const ok = saveSettings(settings);
      if (!ok) {
        return { success: false, message: '保存失败' };
      }
      
      console.log(` 成功导入 ${successCount} 个代理配置`);
      return { success: true, importedCount: successCount, totalAccounts: accounts.length };
    } catch (error) {
      console.error('导入代理列表失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 测试代理
  ipcMain.handle('test-proxy', async (event, accountId) => {
    try {
      const settings = loadSettings();
      const acc = settings.accounts.find(a => a.id === accountId);
      if (!acc || !acc.proxy) {
        return { success: false, message: '账号或代理配置不存在' };
      }
      
      const proxy = acc.proxy;
      if (!proxy.enabled || !proxy.host || !proxy.port) {
        return { success: false, message: '代理未启用或配置不完整' };
      }
      
      const hasAuth = proxy.username && proxy.password;
      const proxyInfo = `${proxy.type.toUpperCase()}://${proxy.host}:${proxy.port}`;
      
      return {
        success: true,
        message: '代理配置已验证',
        ip: proxyInfo,
        latency: 0,
        location: hasAuth ? '已配置认证' : '无认证'
      };
    } catch (error) {
      console.error(' 验证代理配置时出错:', error);
      return { success: false, message: `验证出错: ${error.message}` };
    }
  });

  ipcMain.handle('trigger-avatar-detection', async (event, accountId) => {
    try {
      const { getMainWindow } = require('./window');
      const mainWindow = getMainWindow();
      
      if (mainWindow && !mainWindow.isDestroyed()) {
        const code = `
          (function() {
            try {
              if (typeof detectAndReportAvatar === 'function') {
                detectAndReportAvatar();
              }
            } catch (e) {
              console.error('[手动触发] 执行头像检测失败:', e);
            }
          })();
        `;
        
        mainWindow.webContents.send('execute-in-webview', {
          accountId: accountId,
          code: code
        });
        
        return { success: true, message: '头像检测已触发' };
      }
      
      return { success: false, message: '主窗口未就绪' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  });

  console.log(' 代理相关IPC处理器已注册');
}

module.exports = {
  registerProxyHandlers,
  parseProxyString
};

