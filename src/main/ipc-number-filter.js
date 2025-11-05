/**
 * IPC处理器 - 号码过滤
 * 使用WhatsApp Web来验证号码是否注册
 */

const { ipcMain, BrowserWindow } = require('electron');
const logger = require('./logger');

// 存储WebView引用
let mainWindow = null;

function setMainWindow(win) {
  mainWindow = win;
}

/**
 * 通过WebView验证WhatsApp号码
 * 利用已登录的WhatsApp Web会话
 */
async function checkWhatsAppNumberViaWebView(phoneNumber, accountId) {
  return new Promise(async (resolve) => {
    try {
      logger.info(`[Number Filter] Checking ${phoneNumber} via account ${accountId}`);

      if (!mainWindow) {
        logger.error('[Number Filter] Main window not found');
        resolve({ valid: false, error: 'Main window not available' });
        return;
      }

      // 查找对应账号的WebView
      const webviews = await mainWindow.webContents.executeJavaScript(`
        (function() {
          const webviews = document.querySelectorAll('webview');
          const result = [];
          webviews.forEach((wv, idx) => {
            if (wv.dataset.accountId === '${accountId}') {
              result.push({ index: idx, found: true });
            }
          });
          return result;
        })();
      `);

      if (!webviews || webviews.length === 0) {
        logger.warn(`[Number Filter] WebView for account ${accountId} not found`);
        resolve({ valid: false, error: 'Account WebView not found' });
        return;
      }

      // 在WebView中执行WhatsApp号码检查
      const checkScript = `
        (async function() {
          try {
            // 确保WhatsApp已加载
            if (!window.WWebJS && !window.Store) {
              return { valid: false, error: 'WhatsApp not loaded' };
            }

            const phoneNumber = '${phoneNumber}';
            const cleanNumber = phoneNumber.replace(/[^0-9]/g, '');
            
            // 方法1：尝试获取联系人信息
            try {
              // 格式化为WhatsApp ID
              const wid = cleanNumber + '@c.us';
              
              // 检查是否存在于WhatsApp
              const exists = await new Promise((resolve) => {
                setTimeout(async () => {
                  try {
                    // 尝试访问联系人
                    const contact = window.Store?.Contact?.get(wid);
                    if (contact) {
                      resolve(true);
                      return;
                    }
                    
                    // 尝试查询服务器
                    if (window.Store?.QueryExist) {
                      const result = await window.Store.QueryExist(wid);
                      resolve(result?.wid ? true : false);
                      return;
                    }
                    
                    resolve(false);
                  } catch (e) {
                    resolve(false);
                  }
                }, 500);
              });
              
              return { valid: exists, number: phoneNumber };
              
            } catch (error) {
              return { valid: false, error: error.message };
            }
            
          } catch (error) {
            return { valid: false, error: error.message };
          }
        })();
      `;

      // 执行检查脚本
      const result = await mainWindow.webContents.executeJavaScript(`
        (async function() {
          const webviews = document.querySelectorAll('webview');
          const targetWebview = Array.from(webviews).find(wv => wv.dataset.accountId === '${accountId}');
          
          if (!targetWebview) {
            return { valid: false, error: 'WebView not found' };
          }
          
          try {
            const result = await targetWebview.executeJavaScript(\`${checkScript}\`);
            return result;
          } catch (error) {
            return { valid: false, error: error.message };
          }
        })();
      `);

      logger.info(`[Number Filter] Result for ${phoneNumber}: ${result.valid ? 'VALID' : 'INVALID'}`);
      resolve(result);

    } catch (error) {
      logger.error(`[Number Filter] Error checking ${phoneNumber}:`, error.message);
      resolve({ valid: false, error: error.message });
    }
  });
}

/**
 * 批量检查号码（使用多个账号轮流检查，提高速度）
 */
async function batchCheckNumbers(numbers, accountIds) {
  const results = [];
  const availableAccounts = accountIds && accountIds.length > 0 ? accountIds : ['default'];
  
  logger.info(`[Number Filter] Batch checking ${numbers.length} numbers using ${availableAccounts.length} accounts`);

  for (let i = 0; i < numbers.length; i++) {
    const number = numbers[i];
    const accountId = availableAccounts[i % availableAccounts.length]; // 轮流使用账号
    
    const result = await checkWhatsAppNumberViaWebView(number, accountId);
    results.push({
      number,
      valid: result.valid,
      accountUsed: accountId,
      error: result.error
    });

    // 添加延迟，避免被WhatsApp限制
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  return results;
}

/**
 * 注册IPC处理器
 */
function registerNumberFilterHandlers(win) {
  mainWindow = win;
  
  // 单个号码检查
  ipcMain.handle('check-whatsapp-number', async (event, { phoneNumber, accountId }) => {
    try {
      const result = await checkWhatsAppNumberViaWebView(phoneNumber, accountId || 'default');
      return result;
    } catch (error) {
      logger.error('[Number Filter] IPC error:', error.message);
      return { valid: false, error: error.message };
    }
  });

  // 批量号码检查
  ipcMain.handle('batch-check-whatsapp-numbers', async (event, { numbers, accountIds }) => {
    try {
      const results = await batchCheckNumbers(numbers, accountIds);
      return { success: true, results };
    } catch (error) {
      logger.error('[Number Filter] Batch check error:', error.message);
      return { success: false, error: error.message };
    }
  });

  // 获取可用账号列表
  ipcMain.handle('get-available-accounts', async (event) => {
    try {
      const fs = require('fs');
      const path = require('path');
      const { app } = require('electron');
      
      const dataPath = path.join(app.getPath('userData'), 'accounts.json');
      
      if (!fs.existsSync(dataPath)) {
        return [];
      }
      
      const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
      const loggedInAccounts = data.filter(acc => acc.status === 'logged-in').map(acc => acc.id);
      
      logger.info(`[Number Filter] Found ${loggedInAccounts.length} logged-in accounts`);
      return loggedInAccounts;
      
    } catch (error) {
      logger.error('[Number Filter] Get accounts error:', error.message);
      return [];
    }
  });

  logger.success('[IPC] Number Filter handlers registered');
}

module.exports = {
  registerNumberFilterHandlers,
  setMainWindow
};

