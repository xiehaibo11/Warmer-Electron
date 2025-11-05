/**
 * Electron 主进程入口文件
 * 负责初始化应用和注册模块
 */

const { app } = require('electron');
const path = require('path');

// ==================== 编码设置 ====================
// 强制设置 UTF-8 编码以避免 Windows 控制台乱码
if (process.platform === 'win32') {
  try {
    // 1. 设置 Node.js 标准输出和错误输出编码
    if (process.stdout && process.stdout.setDefaultEncoding) {
      process.stdout.setDefaultEncoding('utf8');
    }
    if (process.stderr && process.stderr.setDefaultEncoding) {
      process.stderr.setDefaultEncoding('utf8');
    }
    
    // 2. 设置环境变量
    process.env.PYTHONIOENCODING = 'utf-8';
    process.env.LANG = 'zh_CN.UTF-8';
    process.env.LC_ALL = 'zh_CN.UTF-8';
    process.env.NODE_OPTIONS = '--input-type=module';
    
    // 3. 尝试设置控制台代码页为 UTF-8 (65001)
    const { execSync } = require('child_process');
    try {
      // 静默执行，避免输出干扰
      execSync('chcp 65001', { 
        stdio: 'pipe',
        encoding: 'utf8',
        windowsHide: true
      });
      console.log('✓ 控制台编码已设置为 UTF-8 (CP65001)');
    } catch (e) {
      // 如果 chcp 命令失败，尝试通过环境变量设置
      console.warn('⚠ 无法通过 chcp 设置编码，使用备用方案');
    }
    
    // 4. 覆盖 console.log 以确保 UTF-8 输出
    const originalLog = console.log;
    const originalError = console.error;
    const originalWarn = console.warn;
    
    console.log = function(...args) {
      const output = args.map(arg => {
        if (typeof arg === 'string') {
          // 确保字符串以 UTF-8 编码输出
          return Buffer.from(arg, 'utf8').toString('utf8');
        }
        return arg;
      });
      originalLog.apply(console, output);
    };
    
    console.error = function(...args) {
      const output = args.map(arg => {
        if (typeof arg === 'string') {
          return Buffer.from(arg, 'utf8').toString('utf8');
        }
        return arg;
      });
      originalError.apply(console, output);
    };
    
    console.warn = function(...args) {
      const output = args.map(arg => {
        if (typeof arg === 'string') {
          return Buffer.from(arg, 'utf8').toString('utf8');
        }
        return arg;
      });
      originalWarn.apply(console, output);
    };
    
  } catch (e) {
    console.error('编码设置失败:', e.message);
  }
}

// ==================== 导入模块 ====================
const logger = require('./src/main/logger');
const { ensureDataDir } = require('./src/main/settings');
const { createWindow, createTray, createChineseMenu, setQuitting } = require('./src/main/window');
const { registerAccountHandlers } = require('./src/main/ipc-accounts');
const { registerDetectionHandlers } = require('./src/main/ipc-detection');
const { registerProxyHandlers } = require('./src/main/ipc-proxy');
const { registerReportsHandlers } = require('./src/main/ipc-reports');
const { registerConversationHandlers } = require('./src/main/conversations');
const { registerBlasterHandlers } = require('./src/main/blaster'); // initializeAliyunApi 已移除
const { registerNumberFilterHandlers } = require('./src/main/ipc-number-filter');
// ❌ 旧的 whatsapp-web.js 客户端（已被新系统替换）
// const { registerWhatsAppClientHandlers } = require('./src/main/ipc-whatsapp-client');
// ✅ 新的 WhatsApp 管理系统（客户端管理 + 消息队列 + 状态追踪）
const { registerWhatsAppManagerHandlers, initializeAllClients, cleanupAllClients } = require('./src/main/ipc-whatsapp-manager');
// ✅ Send Message 处理器（带号码验证的单条消息发送）
const { registerSendMessageHandlers } = require('./src/main/ipc-send-message');

// ==================== 禁用开发环境安全警告 ====================
// 注意：生产环境应该预编译 JSX 文件，而不是使用浏览器端 Babel
process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';

// ==================== 启动横幅 ====================
logger.banner();
logger.info('Application starting...');

// ==================== 单实例锁定 ====================
// 防止多个实例同时运行导致互相挤下线
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  if (isDev) {
    // 开发模式：通知旧实例退出，然后等待后重启新实例
    logger.warn('检测到已有实例运行（开发模式），通知旧实例退出...');
    
    // 等待旧实例退出后，自动重启新实例
    setTimeout(() => {
      logger.info('旧实例应已退出，正在启动新实例...');
      const { spawn } = require('child_process');
      
      // 重启 Electron（使用与当前相同的参数）
      const child = spawn(process.execPath, process.argv.slice(1), {
        detached: true,
        stdio: 'ignore'
      });
      
      child.unref(); // 分离子进程，使其独立运行
      
      logger.success('新实例已启动，当前实例退出');
      app.quit();
    }, 1500); // 给旧实例 1.5 秒退出时间
  } else {
    // 生产模式：直接退出新实例，保持旧实例运行
    logger.warn('已有实例正在运行，新实例将退出');
    app.quit();
  }
} else {
  // 成功获取锁
  logger.success('单实例锁定成功');
  
  // 监听第二个实例的启动请求
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    if (isDev) {
      // 开发模式：检测到新实例启动，立即退出让新实例重启
      logger.warn('检测到新实例启动（开发模式），当前实例将立即退出...');
      
      // 关闭所有窗口
      const { BrowserWindow } = require('electron');
      const windows = BrowserWindow.getAllWindows();
      windows.forEach(win => {
        try {
          win.destroy();
        } catch (e) {
          // 忽略销毁错误
        }
      });
      
      // 立即退出
      logger.info('旧实例退出，释放锁给新实例...');
      process.exit(0);
    } else {
      // 生产模式：恢复并聚焦当前窗口
      logger.info('检测到第二个实例启动，聚焦当前窗口');
      const { BrowserWindow } = require('electron');
      const windows = BrowserWindow.getAllWindows();
      if (windows.length > 0) {
        const mainWindow = windows[0];
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
    }
  });
}

// ==================== 性能优化 ====================
logger.info('Applying performance optimizations...');
app.commandLine.appendSwitch('disable-software-rasterizer');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=4096');
app.commandLine.appendSwitch('ignore-gpu-blacklist');
logger.success('Performance switches configured');

app.disableHardwareAcceleration();
logger.info('Hardware acceleration disabled for stability');

// ==================== 网络初始化 ====================
async function initializeNetworkOnStartup() {
  try {
    logger.info('Initializing network connection...');
    const https = require('https');
    
    const req = https.get('https://api.ipify.org?format=json', {
      timeout: 5000
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const result = JSON.parse(data);
          logger.success(`Network initialized. External IP: ${result.ip}`);
        } catch (e) {
          logger.warn('Network initialized (parse failed)');
        }
      });
    });
    
    req.on('error', (err) => {
      logger.warn(`Network initialization failed: ${err.message}`);
    });
    
    req.on('timeout', () => {
      logger.warn('Network initialization timeout');
      req.destroy();
    });
  } catch (error) {
    logger.warn(`Network initialization error: ${error.message}`);
  }
}

// ==================== 首次启动清理 ====================
async function cleanupOnFirstRun() {
  const fs = require('fs');
  const { session } = require('electron');
  const firstRunFlagFile = path.join(app.getPath('userData'), '.first_run_done');
  
  if (!fs.existsSync(firstRunFlagFile)) {
    logger.info('Detected first run - cleaning up cached data...');
    
    try {
      const ses = session.defaultSession;
      await ses.clearStorageData({
        storages: ['appcache', 'cookies', 'filesystem', 'indexdb', 'localstorage', 'shadercache', 'websql', 'serviceworkers', 'cachestorage']
      });
      
      await ses.clearCache();
      
      const partitionsDir = path.join(app.getPath('userData'), 'Partitions');
      if (fs.existsSync(partitionsDir)) {
        fs.rmSync(partitionsDir, { recursive: true, force: true });
        logger.info('Cleared Partitions directory');
      }
      
      logger.success('First run cleanup completed');
      fs.writeFileSync(firstRunFlagFile, new Date().toISOString());
    } catch (error) {
      logger.error(`First run cleanup failed: ${error.message}`);
    }
  }
}

// ==================== 应用就绪 ====================
app.whenReady().then(async () => {
  logger.separator();
  logger.success('Electron app ready!');
  logger.info('Initializing application...');
  
  await cleanupOnFirstRun();
  
  ensureDataDir();
  const mainWindow = createWindow();
  createChineseMenu();
  createTray();
  
  // 注册所有 IPC 处理器
  registerAccountHandlers();
  registerDetectionHandlers();
  registerProxyHandlers();
  registerReportsHandlers();
  registerConversationHandlers();
  registerBlasterHandlers();
  registerNumberFilterHandlers(mainWindow);
  
  // ✅ 注册新的 WhatsApp 管理系统处理器
  registerWhatsAppManagerHandlers(mainWindow);
  
  // ✅ 注册 Send Message 处理器（带号码验证）
  registerSendMessageHandlers(mainWindow);
  
  // ✅ 自动初始化所有账号客户端（可选，也可以手动触发）
  // 注意：首次启动会弹出 QR 码扫描，可以根据需要启用/禁用
  // setTimeout(() => {
  //   initializeAllClients();
  // }, 3000);
  
  // ❌ 已移除：阿里云 API 配置加载（备份在 备份文件/阿里云API/ 目录）
  // const { loadSettings } = require('./src/main/settings');
  // const currentSettings = loadSettings();
  // initializeAliyunApi(currentSettings);
  
  initializeNetworkOnStartup();

  app.on('activate', () => {
    const { BrowserWindow } = require('electron');
    if (BrowserWindow.getAllWindows().length === 0) {
      logger.info('Activating app window...');
      createWindow();
    }
  });
});

// ==================== 应用生命周期 ====================
app.on('before-quit', async () => {
  setQuitting(true);
  logger.info('Application is quitting...');
  
  // ✅ 清理所有 WhatsApp 客户端
  try {
    logger.info('Cleaning up WhatsApp clients...');
    await cleanupAllClients();
    logger.success('WhatsApp clients cleaned up');
  } catch (error) {
    logger.error(`Failed to cleanup WhatsApp clients: ${error.message}`);
  }
});

app.on('window-all-closed', () => {
  if (process.platform === 'darwin') {
    logger.info('All windows closed (macOS)');
  } else {
    logger.info('All windows closed, app running in tray');
  }
});

app.on('quit', () => {
  logger.separator();
  logger.info('Application terminated');
  logger.info('Goodbye!\n');
});

console.log('Electron 主进程已启动');

