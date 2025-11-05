/**
 * Settings 管理模块
 * 负责设置文件的读取和保存
 */

const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const logger = require('./logger');

const DATA_DIR = path.join(app.getPath('userData'), 'accounts');
const SETTINGS_FILE = path.join(app.getPath('userData'), 'settings.json');

function getProgressFilePath() {
  const devDir = path.join(__dirname, '..', '..', 'src', 'json');
  const devFile = path.join(devDir, 'warmer-progress.json');
  if (!app.isPackaged) {
    try {
      if (!fs.existsSync(devDir)) fs.mkdirSync(devDir, { recursive: true });
    } catch (_) {}
    return devFile;
  }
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
      
      // 🔧 修正旧配置中的代理类型（ssh → socks5）
      if (settings.accounts && Array.isArray(settings.accounts)) {
        settings.accounts.forEach(acc => {
          if (acc.proxy && acc.proxy.type) {
            acc.proxy.type = acc.proxy.type.toLowerCase();
            if (acc.proxy.type === 'ssh') {
              acc.proxy.type = 'socks5';
              console.log(` 修正账号 ${acc.name} 的代理类型: ssh → socks5`);
            }
          }
        });
      }
      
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
      // ❌ 已移除：阿里云 API 配置（备份在 备份文件/阿里云API/ 目录）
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

module.exports = {
  DATA_DIR,
  SETTINGS_FILE,
  PROGRESS_FILE,
  ensureDataDir,
  loadSettings,
  saveSettings
};

