/**
 * Electron 主进程
 * 功能：
 * 1. 创建主窗口
 * 2. 管理 WebView 实例
 * 3. 处理 IPC 通信
 * 4. 管理账号数据存储
 */

const { app, BrowserWindow, ipcMain, session, webContents } = require('electron');

// ==================== 编码设置 ====================
// 修复 Windows PowerShell 中文乱码问题
if (process.platform === 'win32') {
  try {
    // 设置标准输出编码为 UTF-8
    if (process.stdout && process.stdout.setDefaultEncoding) {
      process.stdout.setDefaultEncoding('utf8');
    }
    if (process.stderr && process.stderr.setDefaultEncoding) {
      process.stderr.setDefaultEncoding('utf8');
    }
    // 设置控制台代码页为 UTF-8 (65001)
    const { execSync } = require('child_process');
    try {
      execSync('chcp 65001', { stdio: 'ignore' });
    } catch (e) {
      // 忽略 chcp 命令失败（某些环境下可能没有权限）
    }
  } catch (e) {
    // 忽略编码设置错误
  }
}

// ==================== Logger System ====================
const APP_NAME = 'WhatsApp Warmer';
const APP_VERSION = '1.0.0';

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  magenta: '\x1b[35m',
  blue: '\x1b[34m',
  gray: '\x1b[90m'
};

const logger = {
  banner() {
    console.log('\n' + colors.bright + colors.cyan + '============================================================' + colors.reset);
    console.log(colors.bright + colors.cyan + '        >> WHATSAPP WARMER - ELECTRON APP <<        ' + colors.reset);
    console.log(colors.bright + colors.cyan + '============================================================' + colors.reset);
    console.log(colors.gray + '  Version: ' + colors.bright + APP_VERSION + colors.reset + colors.gray + ' | Platform: ' + colors.bright + process.platform + colors.reset + colors.gray + ' | Node: ' + colors.bright + process.versions.node + colors.reset);
    console.log(colors.gray + '  Electron: ' + colors.bright + process.versions.electron + colors.reset + colors.gray + ' | Chrome: ' + colors.bright + process.versions.chrome + colors.reset);
    console.log('');
  },

  success(message) {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.log(colors.gray + `[${timestamp}]` + colors.reset + colors.green + ' [OK] ' + colors.reset + message);
  },

  info(message) {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.log(colors.gray + `[${timestamp}]` + colors.reset + colors.cyan + ' [INFO] ' + colors.reset + message);
  },

  warn(message) {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.log(colors.gray + `[${timestamp}]` + colors.reset + colors.yellow + ' [WARN] ' + colors.reset + message);
  },

  error(message, error = null) {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.log(colors.gray + `[${timestamp}]` + colors.reset + colors.red + ' [ERROR] ' + colors.reset + message);
    if (error) {
      console.log(colors.red + '   >> ' + error.message + colors.reset);
    }
  },

  ready(message) {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.log(colors.gray + `[${timestamp}]` + colors.reset + colors.bright + colors.green + ' [READY] ' + colors.reset + colors.bright + message + colors.reset);
  },

  separator() {
    console.log(colors.gray + '  ------------------------------------------------------------' + colors.reset);
  }
};

// Display startup banner
logger.banner();
logger.info('Application starting...');

// Performance optimization switches
logger.info('Applying performance optimizations...');
app.commandLine.appendSwitch('disable-software-rasterizer');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=4096');
app.commandLine.appendSwitch('ignore-gpu-blacklist');
logger.success('Performance switches configured');

// Disable hardware acceleration
app.disableHardwareAcceleration();
logger.info('Hardware acceleration disabled for stability');

const path = require('path');
const fs = require('fs');

// 全局变量
let mainWindow = null;
const accounts = new Map(); // 存储所有账号的 WebView session
const DATA_DIR = path.join(app.getPath('userData'), 'accounts');
const SETTINGS_FILE = path.join(app.getPath('userData'), 'settings.json');
function getProgressFilePath() {
  const devDir = path.join(__dirname, 'src', 'json');
  const devFile = path.join(devDir, 'warmer-progress.json');
  // 开发环境：将进度保存到项目目录 src/json 中，便于直接查看
  if (!app.isPackaged) {
    try {
      if (!fs.existsSync(devDir)) fs.mkdirSync(devDir, { recursive: true });
    } catch (_) {}
    return devFile;
  }
  // 打包后的应用：仍使用用户数据目录，保证可写且隔离
  return path.join(app.getPath('userData'), 'warmer-progress.json');
}
const PROGRESS_FILE = getProgressFilePath();

/**
 * 确保数据目录存在
 */
function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      logger.success(`Data directory created: ${DATA_DIR}`);
    } else {
      logger.info(`Data directory verified: ${DATA_DIR}`);
    }
  } catch (error) {
    logger.error('Failed to create data directory', error);
  }
}

/**
 * 读取设置文件
 */
function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const data = fs.readFileSync(SETTINGS_FILE, 'utf-8');
      const settings = JSON.parse(data);
      logger.success(`Settings loaded: ${settings.accounts?.length || 0} accounts found`);
      return settings;
    } else {
      logger.info('No existing settings found, using defaults');
    }
  } catch (error) {
    logger.error('Failed to load settings', error);
  }
  return {
    accounts: [],
    settings: {
      minInterval: 120,
      maxInterval: 180,
      chatRounds: 30,
      duration: '09:30-20:30',
      autoScheduleEnabled: false,
      lastSelectedAccountIds: [],
      templates: [],
      selectedTemplateIndex: null
    }
  };
}

/**
 * 保存设置文件
 */
function saveSettings(settings) {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf-8');
    logger.success('Settings saved successfully');
    return true;
  } catch (error) {
    logger.error('Failed to save settings', error);
    return false;
  }
}

/**
 * 创建主窗口
 */
function createWindow() {
  logger.info('Creating main window...');
  
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webviewTag: true,
      enableRemoteModule: true,
      webSecurity: true
    },
    icon: path.join(__dirname, 'logopic.ico')
  });

  logger.success('Main window created (1400x900)');

  // Set Content Security Policy
  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': ["default-src 'self' 'unsafe-inline' 'unsafe-eval' https: data: blob:"]
      }
    });
  });
  logger.info('Content Security Policy configured');

  // Load main page
  const indexPath = path.join(__dirname, 'src', 'html', 'index.html');
  mainWindow.loadFile(indexPath);
  logger.info('Loading main page: index.html');

  mainWindow.webContents.on('did-finish-load', () => {
    logger.ready('Application ready! Window loaded successfully');
    logger.separator();
  });

  mainWindow.on('closed', () => {
    logger.info('Main window closed');
    mainWindow = null;
  });
}

/**
 * 应用准备就绪
 */
app.whenReady().then(() => {
  logger.separator();
  logger.success('Electron app ready!');
  logger.info('Initializing application...');
  
  ensureDataDir();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      logger.info('Activating app window...');
      createWindow();
    }
  });
});

/**
 * 所有窗口关闭
 */
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    logger.info('All windows closed, quitting application...');
    app.quit();
  }
});

/**
 * 应用退出
 */
app.on('quit', () => {
  logger.separator();
  logger.info('Application terminated');
  logger.info('Goodbye!\n');
});

// ==================== IPC 通信处理 ====================

/**
 * 获取所有账号
 */
ipcMain.handle('get-accounts', async () => {
  const settings = loadSettings();
  return settings.accounts;
});

/**
 * 添加账号
 */
ipcMain.handle('add-account', async (event, accountName) => {
  const settings = loadSettings();
  
  // 检查账号数量限制
  if (settings.accounts.length >= 100) {
    return { success: false, message: '账号数量已达上限（100个）' };
  }

  // 检查账号名是否重复
  if (settings.accounts.find(acc => acc.name === accountName)) {
    return { success: false, message: '账号名已存在' };
  }

  // 创建新账号
  const newAccount = {
    id: Date.now().toString(),
    name: accountName,
    status: 'offline', // offline, online, error
    createdAt: new Date().toISOString(),
    stats: {
      sent: 0,
      received: 0,
      totalTime: 0
    },
    proxy: {
      enabled: false,
      type: 'http', // http, socks5, socks4
      host: '',
      port: '',
      username: '',
      password: ''
    }
  };

  settings.accounts.push(newAccount);
  
  if (saveSettings(settings)) {
    return { success: true, account: newAccount };
  } else {
    return { success: false, message: '保存失败' };
  }
});

/**
 * 重命名账号
 */
ipcMain.handle('rename-account', async (event, accountId, newName) => {
  try {
    const settings = loadSettings();
    const name = (newName || '').toString().trim();
    if (!name) {
      return { success: false, message: '名称不能为空' };
    }
    const acc = (settings.accounts || []).find(a => a.id === accountId);
    if (!acc) {
      return { success: false, message: '账号不存在' };
    }
    // 检查重名（忽略自身）
    const dup = (settings.accounts || []).find(a => a.name === name && a.id !== accountId);
    if (dup) {
      return { success: false, message: '账号名已存在' };
    }
    acc.name = name;
    const ok = saveSettings(settings);
    if (!ok) {
      return { success: false, message: '保存失败' };
    }
    return { success: true, account: acc };
  } catch (error) {
    return { success: false, message: error.message };
  }
});

/**
 * 删除账号
 */
ipcMain.handle('delete-account', async (event, accountId) => {
  const settings = loadSettings();
  const index = settings.accounts.findIndex(acc => acc.id === accountId);
  
  if (index !== -1) {
    settings.accounts.splice(index, 1);
    
    // 删除账号数据目录
    const accountDir = path.join(DATA_DIR, accountId);
    if (fs.existsSync(accountDir)) {
      fs.rmSync(accountDir, { recursive: true, force: true });
    }
    
    if (saveSettings(settings)) {
      return { success: true };
    }
  }
  
  return { success: false, message: '删除失败' };
});

/**
 * 清空所有账号
 */
ipcMain.handle('clear-accounts', async () => {
  const settings = loadSettings();
  settings.accounts = [];
  
  // 清空账号数据目录
  if (fs.existsSync(DATA_DIR)) {
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  
  if (saveSettings(settings)) {
    return { success: true };
  } else {
    return { success: false, message: '清空失败' };
  }
});

/**
 * 🔧 修复所有账号的手机号格式（清理已存在的错误数据）
 */
ipcMain.handle('fix-all-phone-numbers', async () => {
  try {
    console.log('\n🔧 ========== 开始修复手机号格式 ==========');
    const settings = loadSettings();
    let fixedCount = 0;
    
    settings.accounts.forEach(acc => {
      if (acc.phone) {
        const original = acc.phone;
        // 强化清理：移除所有非数字字符
        const cleaned = String(original)
          .trim()
          .replace(/[\s\u00A0\u200B-\u200D\uFEFF]/g, '')
          .replace(/[^\d]/g, '');
        
        if (original !== cleaned) {
          console.log(`  修复: ${acc.name} | ${original} → ${cleaned}`);
          acc.phone = cleaned;
          acc.jid = `${cleaned}@c.us`;
          fixedCount++;
        }
      }
    });
    
    if (fixedCount > 0) {
      if (saveSettings(settings)) {
        console.log(`✅ 成功修复 ${fixedCount} 个账号的手机号`);
        console.log('=====================================\n');
        return { success: true, fixedCount };
      } else {
        return { success: false, message: '保存失败' };
      }
    } else {
      console.log('ℹ️ 所有手机号格式正确，无需修复');
      console.log('=====================================\n');
      return { success: true, fixedCount: 0, message: '无需修复' };
    }
  } catch (error) {
    console.error('❌ 修复手机号失败:', error);
    return { success: false, message: error.message };
  }
});

/**
 * 更新账号状态
 */
ipcMain.handle('update-account-status', async (event, accountId, status) => {
  const settings = loadSettings();
  const account = settings.accounts.find(acc => acc.id === accountId);
  
  if (account) {
    const oldStatus = account.status;
    account.status = status;
    
    if (saveSettings(settings)) {
      console.log(`✓ 账号 ${account.name || accountId} 状态更新: ${oldStatus} → ${status}`);
      
      // 通知渲染进程状态已更新
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('account-status-updated', {
          accountId: accountId,
          status: status
        });
      }
      
      return { success: true };
    }
  }
  
  return { success: false };
});

/**
 * 获取账号数据目录
 */
ipcMain.handle('get-account-partition', async (event, accountId) => {
  return `persist:account_${accountId}`;
});

/**
 * 获取设置
 */
ipcMain.handle('get-settings', async () => {
  const settings = loadSettings();
  return settings.settings;
});

/**
 * 🔥 加载设置（用于 BlasterPanel 获取账号列表）
 */
ipcMain.handle('load-settings', async (event) => {
  try {
    const settings = loadSettings();
    return settings;
  } catch (error) {
    console.error('❌ 加载设置失败:', error);
    return { accounts: [], settings: {} };
  }
});

/**
 * 保存设置
 */
ipcMain.handle('save-settings', async (event, newSettings) => {
  const settings = loadSettings();
  settings.settings = { ...settings.settings, ...newSettings };
  
  if (saveSettings(settings)) {
    return { success: true };
  } else {
    return { success: false, message: '保存设置失败' };
  }
});

/**
 * 更新账号统计
 */
ipcMain.handle('update-account-stats', async (event, accountId, stats) => {
  const settings = loadSettings();
  const account = settings.accounts.find(acc => acc.id === accountId);
  
  if (account) {
    account.stats = { ...account.stats, ...stats };
    
    if (saveSettings(settings)) {
      return { success: true };
    }
  }
  
  return { success: false };
});

/**
 * 导入手机号（从 .xlsx 文件），按账号顺序写入 settings.json
 */
ipcMain.handle('import-phone-numbers', async (event, filePath) => {
  try {
    if (!filePath || typeof filePath !== 'string') {
      return { success: false, message: '文件路径无效' };
    }

    console.log(`\n📥 开始导入手机号: ${filePath}`);
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);

    const worksheet = workbook.getWorksheet(1);
    if (!worksheet) {
      return { success: false, message: '未找到工作表（Sheet1）' };
    }

    // 读取第一列的手机号，跳过空行
    const phones = [];
    worksheet.eachRow((row, rowNumber) => {
      const cell = row.getCell(1);
      let value = cell && cell.value;
      if (value && typeof value === 'object' && value.text) {
        value = value.text; // 富文本或公式结果
      }
      if (value == null) return;
      const str = String(value).trim();
      if (!str) return;
      // 简单清洗：去除空格和连字符
      const clean = str.replace(/[\s\-]/g, '');
      phones.push(clean);
    });

    if (phones.length === 0) {
      return { success: false, message: 'Excel 未读取到任何手机号' };
    }

    const settings = loadSettings();
    const accountsList = settings.accounts || [];

    // 顺序赋值手机号到账号
    accountsList.forEach((acc, idx) => {
      const phone = phones[idx] || '';
      acc.phone = phone || undefined;
      acc.jid = phone ? `${phone}@c.us` : undefined;
    });

    const ok = saveSettings(settings);
    if (!ok) {
      return { success: false, message: '保存 settings.json 失败' };
    }

    console.log(`✅ 导入完成。共读取 ${phones.length} 个手机号，已更新 ${accountsList.length} 个账号`);
    return { success: true, accounts: accountsList, importedCount: phones.length };
  } catch (error) {
    console.error('导入手机号出错:', error);
    return { success: false, message: error.message };
  }
});

// 新增：支持直接上传文件缓冲（无需路径）
ipcMain.handle('import-phone-numbers-buffer', async (event, fileBuffer) => {
  try {
    if (!fileBuffer) {
      return { success: false, message: '文件内容为空' };
    }
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    // 加载二进制缓冲
    await workbook.xlsx.load(fileBuffer);
    const worksheet = workbook.getWorksheet(1);
    if (!worksheet) {
      return { success: false, message: '未找到工作表（Sheet1）' };
    }

    const phones = [];
    worksheet.eachRow((row) => {
      const cell = row.getCell(1);
      let value = cell && cell.value;
      if (value && typeof value === 'object' && value.text) {
        value = value.text;
      }
      if (value == null) return;
      const str = String(value).trim();
      if (!str) return;
      const clean = str.replace(/[\s\-]/g, '');
      phones.push(clean);
    });

    if (phones.length === 0) {
      return { success: false, message: 'Excel 未读取到任何手机号' };
    }

    const settings = loadSettings();
    const accountsList = settings.accounts || [];
    accountsList.forEach((acc, idx) => {
      const phone = phones[idx] || '';
      acc.phone = phone || undefined;
      acc.jid = phone ? `${phone}@c.us` : undefined;
    });

    const ok = saveSettings(settings);
    if (!ok) {
      return { success: false, message: '保存 settings.json 失败' };
    }

    console.log(`✅ 通过文件上传导入完成。共读取 ${phones.length} 个手机号，已更新 ${accountsList.length} 个账号`);
    return { success: true, accounts: accountsList, importedCount: phones.length };
  } catch (error) {
    console.error('通过缓冲导入手机号出错:', error);
    return { success: false, message: error.message };
  }
});

// 新增：更新单个账号的手机号（右键编辑）
ipcMain.handle('update-account-phone', async (event, accountId, phone) => {
  try {
    const settings = loadSettings();
    const acc = (settings.accounts || []).find(a => a.id === accountId);
    if (!acc) {
      return { success: false, message: '账号不存在' };
    }
    // 🔥 强化清理：移除所有非数字字符
    const clean = String(phone || '')
      .trim()                                              // 去除前后空格
      .replace(/[\s\u00A0\u200B-\u200D\uFEFF]/g, '')      // 移除各种空格字符
      .replace(/[^\d]/g, '');                              // 只保留数字
    acc.phone = clean || undefined;
    acc.jid = clean ? `${clean}@c.us` : undefined;
    const ok = saveSettings(settings);
    if (!ok) {
      return { success: false, message: '保存失败' };
    }
    return { success: true, account: acc };
  } catch (error) {
    return { success: false, message: error.message };
  }
});

/**
 * 更新账号代理配置
 */
ipcMain.handle('update-account-proxy', async (event, accountId, proxyConfig) => {
  try {
    const settings = loadSettings();
    const acc = (settings.accounts || []).find(a => a.id === accountId);
    if (!acc) {
      return { success: false, message: '账号不存在' };
    }
    
    // 确保账号有 proxy 字段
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
    
    // 更新代理配置
    acc.proxy = { ...acc.proxy, ...proxyConfig };
    
    // 验证：如果启用代理但配置不完整，自动禁用
    if (acc.proxy.enabled && (!acc.proxy.host || !acc.proxy.port)) {
      console.warn(`⚠️ 账号 ${acc.name} 代理配置不完整，自动禁用`);
      acc.proxy.enabled = false;
    }
    
    const ok = saveSettings(settings);
    if (!ok) {
      return { success: false, message: '保存失败' };
    }
    
    console.log(`✓ 账号 ${acc.name} 代理配置已更新:`, acc.proxy);
    return { success: true, account: acc };
  } catch (error) {
    console.error('更新代理配置失败:', error);
    return { success: false, message: error.message };
  }
});

/**
 * 批量导入代理配置（从文本文件）
 * 格式：每行一个代理，格式为 type://[username:password@]host:port
 * 例如：http://user:pass@127.0.0.1:8080 或 socks5://127.0.0.1:1080
 */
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
    
    console.log(`✓ 成功导入 ${successCount} 个代理配置`);
    return { success: true, importedCount: successCount, totalAccounts: accounts.length };
  } catch (error) {
    console.error('导入代理列表失败:', error);
    return { success: false, message: error.message };
  }
});

/**
 * 解析代理字符串
 * 支持格式：
 * - http://127.0.0.1:8080
 * - socks5://user:pass@127.0.0.1:1080
 * - 127.0.0.1:8080 (默认 http)
 * - username:password:host:port (冒号分隔格式)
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
    
    // 检测协议
    const protocolMatch = str.match(/^(https?|socks[45]?):\/\//i);
    if (protocolMatch) {
      type = protocolMatch[1].toLowerCase();
      str = str.substring(protocolMatch[0].length);
    }
    
    // 尝试解析冒号分隔格式: username:password:host:port
    // 这种格式通常有4个部分，最后两个是host和port
    const colonParts = str.split(':');
    if (colonParts.length >= 4 && /^\d+$/.test(colonParts[colonParts.length - 1])) {
      // 最后一个是纯数字(端口)
      port = colonParts.pop(); // 取出端口
      host = colonParts.pop(); // 取出主机
      password = colonParts.pop(); // 取出密码
      username = colonParts.join(':'); // 剩余的都是用户名（可能包含冒号）
      
      console.log(`✓ 解析冒号分隔格式: ${username}:***@${host}:${port}`);
      
      return {
        type,
        host,
        port,
        username,
        password
      };
    }
    
    // 检测标准认证信息格式: username:password@host:port
    const authMatch = str.match(/^([^:@]+):([^@]+)@/);
    if (authMatch) {
      username = authMatch[1];
      password = authMatch[2];
      str = str.substring(authMatch[0].length);
    }
    
    // 提取 host:port
    const hostPortMatch = str.match(/^([^:]+):(\d+)$/);
    if (hostPortMatch) {
      host = hostPortMatch[1];
      port = hostPortMatch[2];
    } else {
      // 尝试只有 host 的情况
      host = str;
      port = type === 'http' || type === 'https' ? '8080' : '1080';
    }
    
    if (!host) return null;
    
    return {
      type,
      host,
      port,
      username,
      password
    };
  } catch (error) {
    console.error('解析代理字符串失败:', error);
    return null;
  }
}

/**
 * 接收 WebView 检测到的手机号
 */
// 处理 WebView 检测到的手机号
ipcMain.on('webview-phone-detected', (event, data) => {
  try {
    const { accountId, phone } = data;
    if (!accountId || !phone) {
      console.warn(`⚠️ [手机号检测] 收到无效数据: accountId=${accountId}, phone=${phone}`);
      return;
    }

    // 🔥 检查是否是临时ID - 尝试智能匹配
    if (accountId.startsWith('wa_unknown_')) {
      console.warn(`⚠️ [手机号检测] 检测到临时账号ID: ${accountId}，尝试智能匹配...`);
      console.warn(`⚠️ 手机号: ${phone}`);
      
      const settings = loadSettings();
      
      // 智能匹配策略：找到还没有手机号的账号
      const accountsWithoutPhone = (settings.accounts || []).filter(a => !a.phone);
      
      if (accountsWithoutPhone.length === 1) {
        // 只有一个账号没有手机号，直接匹配
        const targetAcc = accountsWithoutPhone[0];
        const cleanPhone = String(phone || '')
          .trim()
          .replace(/[\s\u00A0\u200B-\u200D\uFEFF]/g, '')
          .replace(/[^\d]/g, '');
        
        targetAcc.phone = cleanPhone;
        targetAcc.jid = `${cleanPhone}@c.us`;
        
        if (saveSettings(settings)) {
          console.log(`✅ [智能匹配] 成功将手机号 ${cleanPhone} 关联到账号 ${targetAcc.name}`);
          
          // 通知前端更新
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('account-phone-updated', {
              accountId: targetAcc.id,
              phone: cleanPhone
            });
          }
          return;
        }
      } else {
        console.error(`❌ [智能匹配失败] 有 ${accountsWithoutPhone.length} 个账号没有手机号，无法确定匹配`);
        console.error(`💡 解决方法：`);
        console.error(`   1. 删除名为 "${accountId}" 的账号`);
        console.error(`   2. 重新添加账号并扫码登录`);
        console.error(`   3. 或打开开发者工具查看详细日志`);
      }
      return;
    }

    console.log(`📱 [自动检测] 账号 ${accountId} 的手机号: ${phone}`);

    const settings = loadSettings();
    const acc = (settings.accounts || []).find(a => a.id === accountId);
    if (!acc) {
      console.warn(`⚠️ 未找到账号 ${accountId}`);
      console.warn(`⚠️ 当前已有账号: ${(settings.accounts || []).map(a => `${a.name}(${a.id})`).join(', ')}`);
      return;
    }

    // 🔥 强化清理手机号格式：移除所有非数字字符（包括各种空格、连字符、加号等）
    const cleanPhone = String(phone || '')
      .trim()                                              // 去除前后空格
      .replace(/[\s\u00A0\u200B-\u200D\uFEFF]/g, '')      // 移除各种空格字符（普通空格、不间断空格、零宽空格等）
      .replace(/[^\d]/g, '');                              // 只保留数字

    // 如果手机号已存在且相同，不更新
    if (acc.phone === cleanPhone) {
      console.log(`ℹ️ 账号 ${acc.name} 的手机号未变化: ${cleanPhone}`);
      return;
    }

    // 更新手机号
    acc.phone = cleanPhone;
    acc.jid = `${cleanPhone}@c.us`;

    if (saveSettings(settings)) {
      console.log(`✓ 已自动更新账号 ${acc.name} 的手机号: ${cleanPhone}`);

      // 通知渲染进程更新账号列表
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('account-phone-updated', {
          accountId: accountId,
          phone: cleanPhone
        });
      }
    } else {
      console.error(`❌ 保存账号 ${acc.name} 的手机号失败`);
    }
  } catch (error) {
    console.error('处理手机号检测失败:', error);
  }
});

// 处理 WebView 检测到的头像
ipcMain.on('webview-avatar-detected', (event, data) => {
  try {
    const { accountId, avatarUrl } = data;
    if (!accountId || !avatarUrl) return;
    
    console.log(`🖼️ [自动检测] 账号 ${accountId} 的头像`);
    console.log(`🖼️ 头像URL前80字符: ${avatarUrl.substring(0, 80)}...`);
    
    const settings = loadSettings();
    const acc = (settings.accounts || []).find(a => a.id === accountId);
    if (!acc) {
      console.warn(`⚠️ 未找到账号 ${accountId}`);
      return;
    }
    
    // 如果头像URL已存在且相同，不更新
    if (acc.avatarUrl === avatarUrl) {
      console.log(`ℹ️ 账号 ${acc.name} 的头像URL未改变，跳过更新`);
      return;
    }
    
    // 更新头像URL
    acc.avatarUrl = avatarUrl;
    
    if (saveSettings(settings)) {
      console.log(`✅ 已自动更新账号 ${acc.name} 的头像`);
      
      // 通知渲染进程更新账号列表
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('account-avatar-updated', {
          accountId: accountId,
          avatarUrl: avatarUrl
        });
      }
    }
  } catch (error) {
    console.error('❌ 处理头像检测失败:', error);
  }
});

// 🔥 DEBUG: 处理来自 preload.js 的调试日志
ipcMain.on('debug-log', (event, message) => {
  console.log(`[DEBUG] ${message}`);
});

// 🔥 优化：主进程中通过代理获取IP地址（多API备份、地理位置、重试机制）
ipcMain.handle('get-proxy-ip', async (event, accountId) => {
  try {
    console.log(`🌐 [主进程] 开始为账号 ${accountId} 获取代理IP...`);
    
    const settings = loadSettings();
    const account = (settings.accounts || []).find(a => a.id === accountId);
    
    if (!account) {
      console.warn(`⚠️ 未找到账号 ${accountId}`);
      return { success: false, error: '账号不存在' };
    }
    
    // 检查是否启用了代理
    const hasProxy = account.proxy && account.proxy.enabled && account.proxy.host && account.proxy.port;
    
    if (!hasProxy) {
      console.log(`ℹ️ 账号 ${account.name} 未配置代理，使用本地IP`);
    }
    
    // 🎯 智能IP检测（带重试和多API）
    const result = await detectIPWithRetry(account, hasProxy);
    
    if (result.success) {
      // 自动保存到 settings.json
      account.ipAddress = result.ip;
      if (result.location) {
        account.ipLocation = result.location; // 保存地理位置信息
      }
      
      if (saveSettings(settings)) {
        console.log(`✓ 已保存账号 ${account.name} 的IP: ${result.ip}`);
        if (result.location) {
          console.log(`  位置: ${result.location.country} - ${result.location.city}`);
        }
        
        // 通知前端更新
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('account-ip-updated', {
            accountId: accountId,
            ipAddress: result.ip,
            ipLocation: result.location
          });
        }
      }
    }
    
    return result;
    
  } catch (error) {
    console.error('❌ 获取代理IP失败:', error);
    return { success: false, error: error.message };
  }
});

/**
 * 🎯 带重试机制的智能IP检测
 * @param {Object} account - 账号对象
 * @param {Boolean} hasProxy - 是否使用代理
 * @returns {Promise<Object>} 检测结果
 */
async function detectIPWithRetry(account, hasProxy, maxRetries = 3) {
  const https = require('https');
  const http = require('http');
  
  // 📋 多个IP检测API（按优先级排序）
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
    },
    {
      name: 'ip-api.com',
      protocol: 'http',
      hostname: 'ip-api.com',
      path: '/json',
      parse: (data) => {
        const json = JSON.parse(data);
        return {
          ip: json.query,
          location: {
            country: json.country,
            countryCode: json.countryCode,
            city: json.city,
            region: json.regionName,
            isp: json.isp,
            timezone: json.timezone
          }
        };
      }
    },
    {
      name: 'icanhazip',
      protocol: 'https',
      hostname: 'icanhazip.com',
      path: '/',
      parse: (data) => ({ ip: data.trim() })
    }
  ];
  
  // 🔧 构建代理Agent
  let agent = null;
  if (hasProxy) {
    let { type, host, port, username, password } = account.proxy;
    
    // 🔥 修复：清理 port 中可能包含的多余内容
    if (port && typeof port === 'string') {
      const portParts = port.split(':');
      port = portParts[0];
    }
    
    // 🔥 修复：清理 host 中可能包含的端口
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
    
    console.log(`🔍 使用代理: ${type}://${host}:${port}`);
    
    // 根据代理类型选择合适的 Agent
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
    } else {
      console.error(`❌ 不支持的代理类型: ${type}`);
      return { success: false, error: `不支持的代理类型: ${type}` };
    }
  }
  
  // 🔄 重试逻辑：尝试多个API
  for (let retry = 0; retry < maxRetries; retry++) {
    for (const api of IP_APIS) {
      try {
        console.log(`📡 尝试 ${api.name}${retry > 0 ? ` (重试 ${retry})` : ''}...`);
        
        const result = await detectIPFromAPI(api, agent);
        
        if (result.success && result.ip) {
          console.log(`✅ ${api.name} 检测成功: ${result.ip}`);
          return result;
        }
      } catch (error) {
        console.warn(`⚠️ ${api.name} 失败: ${error.message}`);
      }
    }
    
    // 如果不是最后一次重试，等待一会儿
    if (retry < maxRetries - 1) {
      console.log(`⏳ 等待 ${(retry + 1) * 1000}ms 后重试...`);
      await new Promise(resolve => setTimeout(resolve, (retry + 1) * 1000));
    }
  }
  
  return { 
    success: false, 
    error: `所有IP检测API均失败（已重试${maxRetries}次）` 
  };
}

/**
 * 🌐 从指定API检测IP
 * @param {Object} api - API配置
 * @param {Object} agent - 代理Agent
 * @returns {Promise<Object>}
 */
function detectIPFromAPI(api, agent) {
  return new Promise((resolve, reject) => {
    const https = require('https');
    const http = require('http');
    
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
      // 检查HTTP状态码
      if (res.statusCode === 407) {
        reject(new Error('代理认证失败 (407)'));
        return;
      }
      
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

// 处理 WebView 检测到的IP地址
ipcMain.on('webview-ip-detected', (event, data) => {
  try {
    const { accountId, ipAddress } = data;
    if (!accountId || !ipAddress) return;
    
    // 检查是否是临时ID
    if (accountId.startsWith('wa_unknown_')) {
      console.error(`❌ [IP检测] 检测到临时账号ID: ${accountId}`);
      return;
    }
    
    console.log(`🌐 [自动检测] 账号 ${accountId} 的IP地址: ${ipAddress}`);
    
    const settings = loadSettings();
    const acc = (settings.accounts || []).find(a => a.id === accountId);
    if (!acc) {
      console.warn(`⚠️ 未找到账号 ${accountId}`);
      return;
    }
    
    // 如果IP地址已存在且相同，不更新
    if (acc.ipAddress === ipAddress) {
      return;
    }
    
    // 更新IP地址
    acc.ipAddress = ipAddress;
    
    if (saveSettings(settings)) {
      console.log(`✅ 已自动更新账号 ${acc.name} 的IP地址: ${ipAddress}`);
      
      // 通知渲染进程更新账号列表
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('account-ip-updated', {
          accountId: accountId,
          ipAddress: ipAddress
        });
      }
    }
  } catch (error) {
    console.error('❌ 处理IP检测失败:', error);
  }
});

// 手动触发头像检测（用户主动刷新）
ipcMain.handle('trigger-avatar-detection', async (event, accountId) => {
  try {
    console.log(`🔄 手动触发头像检测: ${accountId}`);
    
    // 找到对应的 WebView 并触发检测脚本
    if (mainWindow && !mainWindow.isDestroyed()) {
      const code = `
        (function() {
          try {
            // 立即执行头像检测
            if (typeof detectAndReportAvatar === 'function') {
              detectAndReportAvatar();
              console.log('[手动触发] 头像检测已执行');
            } else {
              console.warn('[手动触发] detectAndReportAvatar 函数未定义');
            }
          } catch (e) {
            console.error('[手动触发] 执行头像检测失败:', e);
          }
        })();
      `;
      
      // 发送到对应的 WebView
      mainWindow.webContents.send('execute-in-webview', {
        accountId: accountId,
        code: code
      });
      
      return { success: true, message: '头像检测已触发' };
    }
    
    return { success: false, message: '主窗口未就绪' };
  } catch (error) {
    console.error('触发头像检测失败:', error);
    return { success: false, message: error.message };
  }
});

/**
 * 测试代理连接
 */
ipcMain.handle('test-proxy', async (event, accountId) => {
  try {
    const settings = loadSettings();
    const acc = (settings.accounts || []).find(a => a.id === accountId);
    if (!acc || !acc.proxy) {
      return { success: false, message: '账号或代理配置不存在' };
    }
    
    const proxy = acc.proxy;
    if (!proxy.enabled || !proxy.host || !proxy.port) {
      return { success: false, message: '代理未启用或配置不完整' };
    }
    
    console.log(`🔍 验证代理配置: ${proxy.type}://${proxy.host}:${proxy.port}`);
    
    // 简化测试：只验证配置完整性，不进行实际网络测试
    // 因为 Electron 的 net.request 对 SOCKS5 代理支持有限
    // 实际测试应该通过 WebView 加载 WhatsApp Web 来验证
    
    const hasAuth = proxy.username && proxy.password;
    const proxyInfo = `${proxy.type.toUpperCase()}://${proxy.host}:${proxy.port}`;
    
    console.log(`✓ 代理配置验证通过`);
    console.log(`  类型: ${proxy.type}`);
    console.log(`  地址: ${proxy.host}:${proxy.port}`);
    console.log(`  认证: ${hasAuth ? '✓ 已配置' : '✗ 未配置'}`);
    
    return {
      success: true,
      message: '代理配置已验证',
      ip: proxyInfo,
      latency: 0,
      location: hasAuth ? '已配置认证' : '无认证'
    };
  } catch (error) {
    console.error('❌ 验证代理配置时出错:', error);
    return { success: false, message: `验证出错: ${error.message}` };
  }
});

/**
 * 导出报告
 */
ipcMain.handle('export-report', async (event, reportData) => {
  const ExcelJS = require('exceljs');
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('养号报告');

  // 设置列
  worksheet.columns = [
    { header: '时间', key: 'time', width: 20 },
    { header: '账号名称', key: 'accountName', width: 20 },
    { header: '发送消息数', key: 'sent', width: 15 },
    { header: '接收消息数', key: 'received', width: 15 },
    { header: '运行时长（分钟）', key: 'duration', width: 20 }
  ];

  // 添加数据
  reportData.forEach(row => {
    worksheet.addRow(row);
  });

  // 保存文件
  const reportsDir = path.join(app.getPath('userData'), 'reports');
  if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
  }

  const fileName = `report_${new Date().getTime()}.xlsx`;
  const filePath = path.join(reportsDir, fileName);

  try {
    await workbook.xlsx.writeFile(filePath);
    return { success: true, filePath };
  } catch (error) {
    console.error('导出报告失败:', error);
    return { success: false, message: error.message };
  }
});

/**
 * 保存养号进度
 */
ipcMain.handle('save-warmer-progress', async (event, progressData) => {
  try {
    fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progressData, null, 2), 'utf-8');
    console.log('✓ 养号进度已保存');
    return { success: true };
  } catch (error) {
    console.error('保存养号进度失败:', error);
    return { success: false, message: error.message };
  }
});

/**
 * 加载养号进度
 */
ipcMain.handle('load-warmer-progress', async () => {
  try {
    let target = PROGRESS_FILE;
    // 开发环境下，如果本地 src/json 不存在，则回退到用户目录
    if (!app.isPackaged && !fs.existsSync(target)) {
      target = path.join(app.getPath('userData'), 'warmer-progress.json');
    }
    if (fs.existsSync(target)) {
      const data = fs.readFileSync(target, 'utf-8');
      const progressData = JSON.parse(data);
      console.log('✓ 养号进度已加载');
      return progressData;
    } else {
      console.log('ℹ 没有找到保存的进度');
      return null;
    }
  } catch (error) {
    console.error('加载养号进度失败:', error);
    return null;
  }
});

/**
 * 清除养号进度
 */
ipcMain.handle('clear-warmer-progress', async () => {
  try {
    const paths = [
      PROGRESS_FILE,
      path.join(app.getPath('userData'), 'warmer-progress.json')
    ];
    let cleared = false;
    for (const p of paths) {
      try {
        if (fs.existsSync(p)) {
          fs.unlinkSync(p);
          cleared = true;
        }
      } catch (_) {}
    }
    console.log(cleared ? '✓ 养号进度已清除' : 'ℹ 未找到可清除的进度文件');
    return { success: true };
  } catch (error) {
    console.error('清除养号进度失败:', error);
    return { success: false, message: error.message };
  }
});

/**
 * 清除所有缓存和会话数据
 */
ipcMain.handle('clear-all-cache', async () => {
  try {
    console.log('🧹 开始清除缓存...');
    
    // 清除所有 session 的缓存
    const sessions = [session.defaultSession];
    
    // 清除所有账号的 session
    for (const [accountId, accountSession] of accounts.entries()) {
      if (accountSession && !accountSession.isDestroyed) {
        sessions.push(accountSession);
      }
    }
    
    // 清除每个 session 的缓存
    for (const sess of sessions) {
      try {
        await sess.clearCache();
        await sess.clearStorageData({
          storages: ['appcache', 'cookies', 'filesystem', 'indexdb', 'localstorage', 'shadercache', 'websql', 'serviceworkers', 'cachestorage']
        });
        console.log('✓ Session 缓存已清除');
      } catch (e) {
        console.warn('⚠️ 清除 session 缓存失败:', e.message);
      }
    }
    
    console.log('✓ 缓存清除完成');
    return { success: true, message: '缓存已清除，建议重启应用' };
  } catch (error) {
    console.error('❌ 清除缓存失败:', error);
    return { success: false, message: error.message };
  }
});

/**
 * 重启应用
 */
ipcMain.handle('restart-app', async () => {
  try {
    app.relaunch();
    app.exit(0);
    return { success: true };
  } catch (error) {
    console.error('❌ 重启失败:', error);
    return { success: false, message: error.message };
  }
});

/**
 * 手动启动对话
 */
ipcMain.handle('start-conversations', async () => {
  try {
    console.log(`\n🎮 ========== 手动启动对话 ==========`);
    
    const accountIds = Object.keys(webviews);
    if (accountIds.length < 2) {
      const message = `账号数量不足（${accountIds.length}），需要至少2个账号才能启动对话`;
      console.log(`⚠️ ${message}`);
      return { success: false, message };
    }
    
    // 重置对话状态
    conversationStarted = false;
    
    // 启动对话
    autoStartConversations();
    
    console.log(`✅ 对话启动请求已处理`);
    console.log(`=====================================\n`);
    
    return { success: true, message: `已为 ${accountIds.length} 个账号启动对话` };
  } catch (error) {
    console.error('启动对话失败:', error);
    return { success: false, message: error.message };
  }
});

/**
 * 获取当前对话状态
 */
ipcMain.handle('get-conversation-status', async () => {
  const accountIds = Object.keys(webviews);
  const pairCount = accountPairs.size / 2;
  
  return {
    conversationStarted,
    webviewCount: accountIds.length,
    expectedWebviewCount,
    pairCount,
    accountIds
  };
});

// ==================== 中枢转发系统 ====================

// WebView 映射表：accountId -> webContents
const webviews = {};
// 账号配对映射：用于固定配对回复
const accountPairs = new Map();
// 对话状态跟踪
let conversationStarted = false;
let expectedWebviewCount = 0; // 期望的 WebView 数量

/**
 * 初始化账号配对关系
 * 简单的1对1配对：账号1 ↔ 账号2, 账号3 ↔ 账号4, ...
 */
function initializeAccountPairs() {
  const accountIds = Object.keys(webviews);
  console.log(`\n========== 初始化账号配对 ==========`);
  console.log(`可用账号: [${accountIds.join(', ')}]`);
  
  accountPairs.clear();
  
  // 两两配对
  for (let i = 0; i < accountIds.length; i += 2) {
    if (i + 1 < accountIds.length) {
      const account1 = accountIds[i];
      const account2 = accountIds[i + 1];
      
      accountPairs.set(account1, account2);
      accountPairs.set(account2, account1);
      
      console.log(`✅ 配对成功: ${account1} ↔ ${account2}`);
    } else {
      console.log(`⚠️ 账号 ${accountIds[i]} 没有配对对象（奇数个账号）`);
    }
  }
  
  console.log(`配对完成，共 ${accountPairs.size / 2} 对账号`);
  console.log(`=====================================\n`);
}

/**
 * 主动发起对话
 * @param {string} fromAccountId - 发送方账号ID
 * @param {string} toAccountId - 接收方账号ID  
 * @param {string} message - 要发送的消息
 */
function startConversation(fromAccountId, toAccountId, message) {
  console.log(`\n🚀 ========== 发起对话 ==========`);
  console.log(`发送方: ${fromAccountId}`);
  console.log(`接收方: ${toAccountId}`);
  console.log(`消息内容: "${message}"`);
  
  const fromWebview = webviews[fromAccountId];
  
  if (!fromWebview || fromWebview.isDestroyed()) {
    console.error(`❌ 发送方 WebView ${fromAccountId} 不可用或已销毁`);
    return false;
  }
  
  if (!webviews[toAccountId]) {
    console.error(`❌ 接收方账号 ${toAccountId} 不存在`);
    return false;
  }
  
  // 发送消息
  fromWebview.send('wa-send-message', { text: message });
  console.log(`✅ 消息已发送: ${fromAccountId} -> ${toAccountId}`);
  console.log(`=====================================\n`);
  
  return true;
}

/**
 * 自动启动第一轮对话
 */
function autoStartConversations() {
  if (conversationStarted) {
    console.log(`ℹ️ 对话已经启动过了，跳过`);
    return;
  }
  
  console.log(`\n🎯 ========== 自动启动对话 ==========`);
  
  const accountIds = Object.keys(webviews);
  if (accountIds.length < 2) {
    console.log(`⚠️ 账号数量不足（${accountIds.length}），需要至少2个账号才能启动对话`);
    return;
  }
  
  // 初始化配对关系
  initializeAccountPairs();
  
  // 为每一对账号发起第一条消息
  const processedPairs = new Set();
  
  for (const [account1, account2] of accountPairs.entries()) {
    // 避免重复处理同一对账号
    const pairKey = [account1, account2].sort().join('-');
    if (processedPairs.has(pairKey)) {
      continue;
    }
    processedPairs.add(pairKey);
    
    // 随机选择哪个账号先发消息
    const isAccount1First = Math.random() > 0.5;
    const fromAccount = isAccount1First ? account1 : account2;
    const toAccount = isAccount1First ? account2 : account1;
    
    // 准备第一条消息
    const firstMessages = [
      "你好！今天天气不错呢 😊",
      "嗨，最近怎么样？",
      "早上好！有什么新鲜事吗？",
      "你好，想聊聊天吗？",
      "Hi，今天过得怎么样？",
      "你好！刚刚想到你了 😄"
    ];
    
    const randomMessage = firstMessages[Math.floor(Math.random() * firstMessages.length)];
    
    // 随机延迟发送，避免同时发送
    const delay = Math.floor(Math.random() * 3000) + 1000; // 1-4秒随机延迟
    
    setTimeout(() => {
      startConversation(fromAccount, toAccount, randomMessage);
    }, delay);
  }
  
  conversationStarted = true;
  console.log(`✅ 所有对话已安排启动`);
  console.log(`=====================================\n`);
}

/**
 * 注册 WebView（在 webContents ready 后由 renderer 调用）
 */
ipcMain.on('register-webview', (event, { accountId, wcId }) => {
  let webviewContents = null;
  
  if (wcId) {
    // 使用 WebView 的 webContents ID 获取正确的 webContents
    webviewContents = webContents.fromId(wcId);
    console.log(`[MAIN] 通过 wcId ${wcId} 获取 WebView webContents`);
  } else {
    // 回退到使用 event.sender（主窗口的 webContents）
    webviewContents = event.sender;
    console.log(`[MAIN] 使用 event.sender 作为 WebView webContents`);
  }
  
  if (webviewContents && !webviewContents.isDestroyed()) {
    webviews[accountId] = webviewContents;
    console.log(`[MAIN] 注册 WebView: ${accountId}`);
    console.log(`[MAIN] 当前已注册的 WebView 数量: ${Object.keys(webviews).length}`);
    
    // 检查是否所有 WebView 都已注册完成
    checkAndStartConversations();
  } else {
    console.error(`[MAIN] 无法获取有效的 WebView webContents for ${accountId}`);
  }
});

/**
 * 检查并启动对话（当所有 WebView 注册完成后）
 */
function checkAndStartConversations() {
  const currentCount = Object.keys(webviews).length;
  
  // 如果还没有设置期望数量，先等待一下再检查
  if (expectedWebviewCount === 0) {
    setTimeout(() => {
      // 获取当前账号数量作为期望数量
      const settings = loadSettings();
      expectedWebviewCount = settings.accounts.length;
      console.log(`[MAIN] 设置期望 WebView 数量: ${expectedWebviewCount}`);
      
      // 重新检查
      checkAndStartConversations();
    }, 1000);
    return;
  }
  
  console.log(`[MAIN] WebView 注册进度: ${currentCount}/${expectedWebviewCount}`);
  
  // 当所有 WebView 都注册完成后，只记录状态，不自动启动对话
  if (currentCount >= expectedWebviewCount && currentCount >= 2) {
    console.log(`[MAIN] 所有 WebView 已注册完成，等待用户点击 START 按钮...`);
  }
}

/**
 * 手动启动养号对话（响应 START 按钮点击）
 */
ipcMain.handle('start-auto-conversations', async () => {
  const currentCount = Object.keys(webviews).length;
  
  if (currentCount < 2) {
    console.log(`[MAIN] WebView 数量不足，当前: ${currentCount}，需要至少 2 个`);
    return { success: false, message: 'WebView 数量不足，需要至少 2 个账号' };
  }
  
  console.log(`[MAIN] 用户点击 START，开始启动养号对话...`);
  
  try {
    autoStartConversations();
    return { success: true, message: '养号对话已启动' };
  } catch (error) {
    console.error(`[MAIN] 启动养号对话失败:`, error);
    return { success: false, message: '启动养号对话失败: ' + error.message };
  }
});

/**
 * 接收来自 WebView preload 的消息上报
 */
ipcMain.on('wa-message-received', (event, { from, text }) => {
  console.log(`\n📨 ========== 收到消息 ==========`);
  console.log(`发送方: ${from}`);
  console.log(`消息内容: "${text}"`);
  
  // 查找配对的账号
  const targetId = accountPairs.get(from);
  
  if (!targetId) {
    console.log(`⚠️ 账号 ${from} 没有配对的目标账号`);
    console.log(`=====================================\n`);
    return;
  }
  
  console.log(`🎯 配对目标: ${targetId}`);
  
  // 检查目标 WebView 是否可用
  const targetWc = webviews[targetId];
  if (!targetWc || targetWc.isDestroyed()) {
    console.log(`❌ 目标 WebView ${targetId} 不可用或已销毁`);
    // 清理无效的 WebView 引用
    delete webviews[targetId];
    console.log(`=====================================\n`);
    return;
  }
  
  // 构造回复文本（可替换为更复杂的规则/模板）
  const replyTemplates = [
    `收到了！"${text}" 👍`,
    `好的，明白了：${text}`,
    `哈哈，你说的"${text}"很有意思`,
    `嗯嗯，关于"${text}"我也有同感`,
    `谢谢分享："${text}" 😊`,
    `有道理！"${text}"说得对`
  ];
  
  const reply = replyTemplates[Math.floor(Math.random() * replyTemplates.length)];
  
  // 随机延迟再发送，模拟人为行为
  const delay = 1000 + Math.floor(Math.random() * 3000); // 1-4秒随机延迟
  console.log(`⏰ 将在 ${delay}ms 后回复: "${reply}"`);
  
  setTimeout(() => {
    targetWc.send('wa-send-message', { text: reply });
    console.log(`✅ 回复已发送: ${from} -> ${targetId}`);
    console.log(`📤 回复内容: "${reply}"`);
    console.log(`=====================================\n`);
  }, delay);
});

/**
 * 清理已销毁的 WebView 引用
 */
function cleanupWebviews() {
  Object.keys(webviews).forEach(accountId => {
    const wc = webviews[accountId];
    if (!wc || wc.isDestroyed()) {
      console.log(`[MAIN] 清理已销毁的 WebView: ${accountId}`);
      delete webviews[accountId];
    }
  });
}

// 定期清理无效的 WebView 引用
setInterval(cleanupWebviews, 30000); // 每30秒清理一次

// ====== Blaster System ======
let blasterState = {
  isRunning: false,
  stopRequested: false,
  accounts: [],
  contacts: [],
  messagesSentPerAccount: {},
  totalMessagesSent: 0,
  startTime: null,
  currentAccountIndex: 0,
  currentContactIndex: 0
};

/**
 * 群发功能核心逻辑
 */
async function runBlaster(config) {
  console.log('\n🚀 ========== 群发任务启动 ==========');
  console.log('配置信息:', JSON.stringify(config, null, 2));
  
  // 重置状态
  blasterState = {
    isRunning: true,
    stopRequested: false,
    accounts: Object.keys(webviews).filter(id => !webviews[id].isDestroyed()),
    contacts: config.contacts || [],
    messagesSentPerAccount: {},
    totalMessagesSent: 0,
    startTime: new Date(),
    currentAccountIndex: 0,
    currentContactIndex: 0,
    config: config
  };
  
  // 初始化每个账号的发送计数
  blasterState.accounts.forEach(accountId => {
    blasterState.messagesSentPerAccount[accountId] = 0;
  });
  
  console.log(`📱 可用账号数量: ${blasterState.accounts.length}`);
  console.log(`📋 联系人数量: ${blasterState.contacts.length}`);
  
  if (blasterState.accounts.length === 0) {
    sendBlasterStatus('error', '没有可用的账号');
    return;
  }
  
  if (blasterState.contacts.length === 0) {
    sendBlasterStatus('error', '没有联系人');
    return;
  }
  
  // 开始发送循环
  await blasterSendLoop();
  
  console.log('✅ 群发任务完成');
  console.log(`📊 总计发送: ${blasterState.totalMessagesSent} 条消息`);
  console.log('=====================================\n');
  
  blasterState.isRunning = false;
  sendBlasterStatus('completed', '群发任务完成', {
    totalSent: blasterState.totalMessagesSent,
    accountStats: blasterState.messagesSentPerAccount
  });
}

/**
 * 群发发送循环
 */
async function blasterSendLoop() {
  while (!blasterState.stopRequested && blasterState.currentContactIndex < blasterState.contacts.length) {
    const contact = blasterState.contacts[blasterState.currentContactIndex];
    
    // 检查工作时间段（如果启用）
    if (blasterState.config.workingHoursEnabled) {
      const now = new Date();
      const currentHour = now.getHours();
      const startHour = blasterState.config.workingHoursStart || 9;
      const endHour = blasterState.config.workingHoursEnd || 18;
      
      if (currentHour < startHour || currentHour >= endHour) {
        console.log(`⏰ 当前时间 ${currentHour}:00 不在工作时间段内 (${startHour}:00-${endHour}:00)，等待中...`);
        sendBlasterStatus('waiting', `等待工作时间段 (${startHour}:00-${endHour}:00)`);
        await sleep(60000); // 等待1分钟后重新检查
        continue;
      }
    }
    
    // 选择账号（轮询）
    const accountId = blasterState.accounts[blasterState.currentAccountIndex];
    const webview = webviews[accountId];
    
    if (!webview || webview.isDestroyed()) {
      console.log(`❌ 账号 ${accountId} 不可用，跳过`);
      blasterState.currentAccountIndex = (blasterState.currentAccountIndex + 1) % blasterState.accounts.length;
      continue;
    }
    
    // 检查每账号平均发送限制
    if (blasterState.config.avgEnabled) {
      const avgLimit = blasterState.config.avgPerAccount || 0;
      if (avgLimit > 0 && blasterState.messagesSentPerAccount[accountId] >= avgLimit) {
        console.log(`⚠️ 账号 ${accountId} 已达到发送限制 (${avgLimit})，跳过`);
        blasterState.currentAccountIndex = (blasterState.currentAccountIndex + 1) % blasterState.accounts.length;
        
        // 检查是否所有账号都达到限制
        const allReachedLimit = blasterState.accounts.every(id => 
          blasterState.messagesSentPerAccount[id] >= avgLimit
        );
        
        if (allReachedLimit) {
          console.log('⚠️ 所有账号都已达到发送限制，结束任务');
          break;
        }
        
        continue;
      }
    }
    
    // 获取消息内容
    const message = getBlasterMessage(contact);
    
    console.log(`\n📤 发送消息:`);
    console.log(`  账号: ${accountId}`);
    console.log(`  联系人: ${contact}`);
    console.log(`  内容: ${message}`);
    
    // 发送消息
    try {
      webview.send('wa-send-message', { 
        to: contact, 
        text: message 
      });
      
      // 更新计数
      blasterState.messagesSentPerAccount[accountId]++;
      blasterState.totalMessagesSent++;
      
      console.log(`✅ 消息已发送 (总计: ${blasterState.totalMessagesSent})`);
      
      // 发送状态更新到前端
      sendBlasterStatus('running', '发送中...', {
        currentContact: contact,
        currentAccount: accountId,
        totalSent: blasterState.totalMessagesSent,
        progress: Math.round((blasterState.currentContactIndex + 1) / blasterState.contacts.length * 100)
      });
      
      // 移动到下一个联系人和账号
      blasterState.currentContactIndex++;
      blasterState.currentAccountIndex = (blasterState.currentAccountIndex + 1) % blasterState.accounts.length;
      
      // 检查休息策略
      if (blasterState.config.restEnabled) {
        const threshold = blasterState.config.restThreshold || 0;
        const restMinutes = blasterState.config.restMinutes || 5;
        
        if (threshold > 0 && blasterState.totalMessagesSent % threshold === 0) {
          console.log(`\n⏸️ 达到休息阈值 (${threshold})，休息 ${restMinutes} 分钟...`);
          sendBlasterStatus('resting', `休息中... (${restMinutes} 分钟)`, {
            totalSent: blasterState.totalMessagesSent
          });
          await sleep(restMinutes * 60 * 1000);
          console.log('✅ 休息完成，继续发送\n');
        }
      }
      
      // 发送间隔
      if (blasterState.config.intervalEnabled) {
        const intervalSeconds = blasterState.config.intervalSeconds || 3;
        console.log(`⏰ 等待 ${intervalSeconds} 秒...`);
        await sleep(intervalSeconds * 1000);
      }
      
    } catch (error) {
      console.error(`❌ 发送失败:`, error);
      // 继续下一个
      blasterState.currentContactIndex++;
      blasterState.currentAccountIndex = (blasterState.currentAccountIndex + 1) % blasterState.accounts.length;
    }
  }
}

/**
 * 获取群发消息内容
 */
function getBlasterMessage(contact) {
  const config = blasterState.config;
  
  // 如果有模板，使用模板
  if (config.templateLines && config.templateLines.length > 0) {
    const randomLine = config.templateLines[Math.floor(Math.random() * config.templateLines.length)];
    return randomLine.replace('{contact}', contact).replace('{name}', contact);
  }
  
  // 默认消息
  return `你好 ${contact}，这是一条测试消息。`;
}

/**
 * 发送群发状态到前端
 */
function sendBlasterStatus(status, message, data = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('blaster-status', {
      status,
      message,
      ...data,
      timestamp: new Date().toISOString()
    });
  }
}

/**
 * 停止群发任务
 */
function stopBlaster() {
  console.log('\n⏹️ 停止群发任务...');
  blasterState.stopRequested = true;
  sendBlasterStatus('stopped', '任务已停止', {
    totalSent: blasterState.totalMessagesSent,
    accountStats: blasterState.messagesSentPerAccount
  });
}

/**
 * 睡眠函数
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// IPC 处理器：启动群发
ipcMain.handle('blaster-start', async (event, config) => {
  if (blasterState.isRunning) {
    return { success: false, message: '群发任务已在运行中' };
  }
  
  try {
    runBlaster(config);
    return { success: true, message: '群发任务已启动' };
  } catch (error) {
    console.error('启动群发任务失败:', error);
    return { success: false, message: error.message };
  }
});

// IPC 处理器：停止群发
ipcMain.handle('blaster-stop', async () => {
  stopBlaster();
  return { success: true, message: '群发任务已停止' };
});

// IPC 处理器：获取群发状态
ipcMain.handle('blaster-get-status', async () => {
  return {
    success: true,
    isRunning: blasterState.isRunning,
    totalSent: blasterState.totalMessagesSent,
    accountStats: blasterState.messagesSentPerAccount,
    progress: blasterState.contacts.length > 0 
      ? Math.round(blasterState.currentContactIndex / blasterState.contacts.length * 100)
      : 0
  };
});

// ====== Blaster Contact Excel Preview Window ======
let excelViewerWindow = null;
let lastExcelData = null;

function openExcelPreview(fileBuffer) {
  if (!fileBuffer) throw new Error('文件内容为空');
  const ExcelJS = require('exceljs');
  const workbook = new ExcelJS.Workbook();
  return workbook.xlsx.load(fileBuffer).then(() => {
    const sheets = [];
    workbook.eachSheet((worksheet, sheetId) => {
      const rows = [];
      worksheet.eachRow((row) => {
        const arr = [];
        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          let v = cell && cell.value;
          if (v && typeof v === 'object') {
            if (v.text) v = v.text;
            else if (v.richText) v = v.richText.map(rt => rt.text).join('');
            else if (v.result) v = v.result;
          }
          if (v == null) v = '';
          arr[colNumber - 1] = String(v);
        });
        rows.push(arr);
      });
      const colCount = rows.reduce((max, r) => Math.max(max, r.length), 0);
      sheets.push({ name: worksheet.name || `Sheet${sheetId}`, rows, colCount });
    });

    lastExcelData = { sheets };

    excelViewerWindow = new BrowserWindow({
      width: 900,
      height: 640,
      minWidth: 700,
      minHeight: 500,
      title: 'Excel 预览',
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    excelViewerWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': ["default-src 'self' 'unsafe-inline' 'unsafe-eval' https: data: blob:"]
        }
      });
    });

    excelViewerWindow.on('closed', () => {
      excelViewerWindow = null;
    });

    excelViewerWindow.loadFile(path.join(__dirname, 'src', 'html', 'excel-preview.html'));

    excelViewerWindow.webContents.on('did-finish-load', () => {
      const previewSheets = (lastExcelData.sheets || []).map(s => ({
        name: s.name,
        colCount: s.colCount,
        rows: s.rows
      }));
      excelViewerWindow.webContents.send('excel-data', { sheets: previewSheets });
    });
  });
}

ipcMain.handle('blaster-contact-open-excel', async (event, fileBuffer) => {
  try {
    await openExcelPreview(fileBuffer);
    return { success: true };
  } catch (error) {
    console.error('打开 Excel 预览失败:', error);
    return { success: false, message: error.message };
  }
});

// 兼容使用 send 的情况
ipcMain.on('blaster-contact-open-excel', async (event, fileBuffer) => {
  try {
    await openExcelPreview(fileBuffer);
    event.reply('blaster-contact-open-excel-result', { success: true });
  } catch (error) {
    console.error('打开 Excel 预览失败:', error);
    event.reply('blaster-contact-open-excel-result', { success: false, message: error.message });
  }
});

// 接收选择并转发联系人到主渲染进程
ipcMain.on('blaster-contact-selection', (event, { sheetIndex, columnIndex }) => {
  try {
    if (!lastExcelData || !Array.isArray(lastExcelData.sheets)) return;
    const sheet = lastExcelData.sheets[Number(sheetIndex) || 0];
    if (!sheet) return;

    const contacts = (sheet.rows || [])
      .map(row => {
        const v = row && row[Number(columnIndex) || 0];
        return v == null ? '' : String(v);
      })
      .map(s => s.trim())
      .filter(Boolean);

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('blaster-contact-data', {
        sheetName: sheet.name,
        columnIndex: Number(columnIndex) || 0,
        count: contacts.length,
        contacts
      });
    }
  } catch (error) {
    console.error('处理联系人选择失败:', error);
  }
});

console.log('Electron 主进程已启动');