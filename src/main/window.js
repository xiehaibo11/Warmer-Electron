/**
 * Window 和 Tray 管理模块
 */

const { BrowserWindow, Tray, Menu, nativeImage, app } = require('electron');
const path = require('path');
const logger = require('./logger');

let mainWindow = null;
let tray = null;
let isQuitting = false;

/**
 * 创建中文应用菜单
 */
function createChineseMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        {
          label: '退出',
          accelerator: 'Alt+F4',
          click: () => {
            isQuitting = true;
            app.quit();
          }
        }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', accelerator: 'CmdOrCtrl+Z', role: 'undo' },
        { label: '重做', accelerator: 'CmdOrCtrl+Y', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', accelerator: 'CmdOrCtrl+X', role: 'cut' },
        { label: '复制', accelerator: 'CmdOrCtrl+C', role: 'copy' },
        { label: '粘贴', accelerator: 'CmdOrCtrl+V', role: 'paste' },
        { label: '全选', accelerator: 'CmdOrCtrl+A', role: 'selectAll' }
      ]
    },
    {
      label: '查看',
      submenu: [
        { label: '重新加载', accelerator: 'CmdOrCtrl+R', role: 'reload' },
        { label: '强制重新加载', accelerator: 'CmdOrCtrl+Shift+R', role: 'forceReload' },
        { type: 'separator' },
        { label: '实际大小', accelerator: 'CmdOrCtrl+0', role: 'resetZoom' },
        { label: '放大', accelerator: 'CmdOrCtrl+Plus', role: 'zoomIn' },
        { label: '缩小', accelerator: 'CmdOrCtrl+-', role: 'zoomOut' },
        { type: 'separator' },
        { label: '全屏', accelerator: 'F11', role: 'togglefullscreen' }
      ]
    },
    {
      label: '窗口',
      submenu: [
        { label: '最小化', accelerator: 'CmdOrCtrl+M', role: 'minimize' },
        { label: '关闭', accelerator: 'CmdOrCtrl+W', role: 'close' },
        { type: 'separator' },
        {
          label: '显示主窗口',
          click: () => {
            if (mainWindow) {
              mainWindow.show();
              mainWindow.focus();
            }
          }
        }
      ]
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '开发者工具',
          accelerator: 'F12',
          click: () => {
            if (mainWindow) {
              mainWindow.webContents.toggleDevTools();
            }
          }
        },
        { type: 'separator' },
        {
          label: '关于',
          click: () => {
            const { dialog } = require('electron');
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: '关于',
              message: 'WhatsApp Warmer',
              detail: '版本: 1.0.0\n多账号 WhatsApp 养号软件'
            });
          }
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
  logger.success('Chinese menu created');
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
    icon: path.join(__dirname, '..', '..', 'logopic.ico')
  });

  logger.success('Main window created (1400x900)');

  // Set Content Security Policy
  // 注意：'unsafe-eval' 是必需的，因为使用 Babel 浏览器端编译 JSX
  // 生产环境应预编译 JSX 并使用更严格的 CSP
  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': ["default-src 'self' 'unsafe-inline' 'unsafe-eval' https: data: blob:"]
      }
    });
  });
  logger.info('Content Security Policy configured (development mode)');

  // Load main page
  const indexPath = path.join(__dirname, '..', '..', 'src', 'html', 'index.html');
  mainWindow.loadFile(indexPath);
  logger.info('Loading main page: index.html');

  mainWindow.webContents.on('did-finish-load', () => {
    logger.ready('Application ready! Window loaded successfully');
    logger.separator();
  });

  // 窗口关闭事件 - 最小化到托盘而不是退出
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
      logger.info('Window hidden to tray');
    }
  });

  mainWindow.on('closed', () => {
    logger.info('Main window closed');
    mainWindow = null;
  });

  return mainWindow;
}

/**
 * 创建系统托盘图标
 */
function createTray() {
  const iconPath = path.join(__dirname, '..', '..', 'logopic-256.ico');
  
  try {
    tray = new Tray(iconPath);
    
    const contextMenu = Menu.buildFromTemplate([
      {
        label: '显示窗口',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        }
      },
      {
        label: '重启应用',
        click: () => {
          isQuitting = true;
          const { app } = require('electron');
          app.relaunch();
          app.exit(0);
        }
      },
      { type: 'separator' },
      {
        label: '退出',
        click: () => {
          isQuitting = true;
          const { app } = require('electron');
          app.quit();
        }
      }
    ]);
    
    tray.setToolTip('WASetup');
    tray.setContextMenu(contextMenu);
    
    // 双击托盘图标显示窗口
    tray.on('double-click', () => {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
    
    logger.success('System tray created');
  } catch (error) {
    logger.warn(`Failed to create tray: ${error.message}`);
  }
}

/**
 * 设置退出标志
 */
function setQuitting(value) {
  isQuitting = value;
}

/**
 * 获取主窗口
 */
function getMainWindow() {
  return mainWindow;
}

/**
 * 获取托盘
 */
function getTray() {
  return tray;
}

module.exports = {
  createWindow,
  createTray,
  createChineseMenu,
  setQuitting,
  getMainWindow,
  getTray
};

