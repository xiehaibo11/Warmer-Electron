/**
 * 账号相关 IPC 处理器
 */

const { ipcMain, session } = require('electron');
const fs = require('fs');
const path = require('path');
const { loadSettings, saveSettings, DATA_DIR } = require('./settings');
const { getMainWindow } = require('./window');
const logger = require('./logger');
const ExcelJS = require('exceljs');

// 从 conversations.js 导入 webviews（循环依赖时需要动态导入）
let getWebviews;
setTimeout(() => {
  getWebviews = require('./conversations').getWebviews;
}, 100);

/**
 * 注册所有账号相关的 IPC 处理器
 */
function registerAccountHandlers() {
  // 获取所有账号
  ipcMain.handle('get-accounts', async () => {
    const settings = loadSettings();
    return settings.accounts;
  });

  // 添加账号
  ipcMain.handle('add-account', async (event, accountName) => {
    const settings = loadSettings();
    
    if (settings.accounts.length >= 100) {
      return { success: false, message: '账号数量已达上限（100个）' };
    }

    if (settings.accounts.find(acc => acc.name === accountName)) {
      return { success: false, message: '账号名已存在' };
    }

    const newAccount = {
      id: Date.now().toString(),
      name: accountName,
      status: 'offline',
      createdAt: new Date().toISOString(),
      stats: {
        sent: 0,
        received: 0,
        totalTime: 0
      },
      proxy: {
        enabled: false,
        type: 'http',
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

  // 重命名账号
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

  // 删除账号
  ipcMain.handle('delete-account', async (event, accountId) => {
    const settings = loadSettings();
    const index = settings.accounts.findIndex(acc => acc.id === accountId);
    
    if (index !== -1) {
      console.log(`正在删除账号: ${accountId}`);
      
      // 通知 WebView 停止检测
      const webviews = getWebviews ? getWebviews() : {};
      if (webviews[accountId] && !webviews[accountId].isDestroyed()) {
        try {
          webviews[accountId].send('stop-all-detection');
          console.log(`已通知 WebView ${accountId} 停止检测`);
        } catch (error) {
          console.warn(`通知 WebView 停止检测失败: ${error.message}`);
        }
      }
      
      // 清理 session
      try {
        const partitionName = `persist:account_${accountId}`;
        const ses = session.fromPartition(partitionName);
        if (ses) {
          await ses.clearStorageData();
          await ses.clearCache();
          console.log(`已清理 Session: ${partitionName}`);
        }
      } catch (error) {
        console.warn(`清理 Session 失败: ${error.message}`);
      }
      
      settings.accounts.splice(index, 1);
      
      const accountDir = path.join(DATA_DIR, accountId);
      if (fs.existsSync(accountDir)) {
        fs.rmSync(accountDir, { recursive: true, force: true });
        console.log(`已删除账号数据目录: ${accountDir}`);
      }
      
      if (saveSettings(settings)) {
        console.log(`账号 ${accountId} 删除成功`);
        
        // ✅ 清除检测缓存
        try {
          const { clearCacheForAccount } = require('./ipc-detection');
          if (clearCacheForAccount) {
            clearCacheForAccount(accountId);
          }
        } catch (e) {
          console.warn(`清除检测缓存失败:`, e);
        }
        
        // ✅ 发送通知到前端，强制刷新UI
        const mainWindow = getMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('account-deleted', { accountId });
          console.log(` 已发送账号删除通知: ${accountId}`);
        }
        
        return { success: true };
      }
    }
    
    return { success: false, message: '删除失败' };
  });

  // 清空所有账号
  ipcMain.handle('clear-accounts', async () => {
    console.log('正在清空所有账号...');
    
    const webviews = getWebviews ? getWebviews() : {};
    for (const accountId in webviews) {
      if (webviews[accountId] && !webviews[accountId].isDestroyed()) {
        try {
          webviews[accountId].send('stop-all-detection');
        } catch (error) {
          console.warn(`通知 WebView 停止检测失败: ${error.message}`);
        }
      }
    }
    
    const settings = loadSettings();
    const accountIds = settings.accounts.map(acc => acc.id);
    settings.accounts = [];
    
    for (const accountId of accountIds) {
      try {
        const partitionName = `persist:account_${accountId}`;
        const ses = session.fromPartition(partitionName);
        if (ses) {
          await ses.clearStorageData();
          await ses.clearCache();
        }
      } catch (error) {
        console.warn(`清理 Session 失败: ${error.message}`);
      }
    }
    
    if (fs.existsSync(DATA_DIR)) {
      fs.rmSync(DATA_DIR, { recursive: true, force: true });
      fs.mkdirSync(DATA_DIR, { recursive: true });
      console.log('已清空账号数据目录');
    }
    
    if (saveSettings(settings)) {
      console.log('所有账号已清空');
      return { success: true };
    } else {
      return { success: false, message: '清空失败' };
    }
  });

  // 修复手机号格式
  ipcMain.handle('fix-all-phone-numbers', async () => {
    try {
      console.log('\n ========== 开始修复手机号格式 ==========');
      const settings = loadSettings();
      let fixedCount = 0;
      
      settings.accounts.forEach(acc => {
        if (acc.phone) {
          const original = acc.phone;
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
          console.log(` 成功修复 ${fixedCount} 个账号的手机号`);
          return { success: true, fixedCount };
        } else {
          return { success: false, message: '保存失败' };
        }
      } else {
        console.log(' 所有手机号格式正确，无需修复');
        return { success: true, fixedCount: 0, message: '无需修复' };
      }
    } catch (error) {
      console.error(' 修复手机号失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 更新账号状态
  ipcMain.handle('update-account-status', async (event, accountId, status) => {
    const settings = loadSettings();
    const account = settings.accounts.find(acc => acc.id === accountId);
    
    if (account) {
      const oldStatus = account.status;
      
      // ✅ 优化：只有状态真正变化时才保存
      if (oldStatus === status) {
        console.log(` [优化] 账号 ${account.name || accountId} 状态未变化 (${status})，跳过保存`);
        return { 
          success: true, 
          message: '状态未变化', 
          skipped: true,
          status: status
        };
      }
      
      account.status = status;
      
      if (saveSettings(settings)) {
        console.log(` 账号 ${account.name || accountId} 状态更新: ${oldStatus} → ${status}`);
        
        const mainWindow = getMainWindow();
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

  // 获取账号数据目录
  ipcMain.handle('get-account-partition', async (event, accountId) => {
    return `persist:account_${accountId}`;
  });

  // 更新账号统计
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

  // 导入手机号
  ipcMain.handle('import-phone-numbers', async (event, filePath) => {
    try {
      if (!filePath || typeof filePath !== 'string') {
        return { success: false, message: '文件路径无效' };
      }

      console.log(`\n 开始导入手机号: ${filePath}`);
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(filePath);

      const worksheet = workbook.getWorksheet(1);
      if (!worksheet) {
        return { success: false, message: '未找到工作表（Sheet1）' };
      }

      const phones = [];
      worksheet.eachRow((row, rowNumber) => {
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

      console.log(` 导入完成。共读取 ${phones.length} 个手机号，已更新 ${accountsList.length} 个账号`);
      return { success: true, accounts: accountsList, importedCount: phones.length };
    } catch (error) {
      console.error('导入手机号出错:', error);
      return { success: false, message: error.message };
    }
  });

  // 导入手机号（Buffer）
  ipcMain.handle('import-phone-numbers-buffer', async (event, fileBuffer) => {
    try {
      if (!fileBuffer) {
        return { success: false, message: '文件内容为空' };
      }
      const workbook = new ExcelJS.Workbook();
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

      console.log(` 通过文件上传导入完成。共读取 ${phones.length} 个手机号，已更新 ${accountsList.length} 个账号`);
      return { success: true, accounts: accountsList, importedCount: phones.length };
    } catch (error) {
      console.error('通过缓冲导入手机号出错:', error);
      return { success: false, message: error.message };
    }
  });

  // 更新单个账号手机号
  ipcMain.handle('update-account-phone', async (event, accountId, phone) => {
    try {
      const settings = loadSettings();
      const acc = (settings.accounts || []).find(a => a.id === accountId);
      if (!acc) {
        return { success: false, message: '账号不存在' };
      }
      const clean = String(phone || '')
        .trim()
        .replace(/[\s\u00A0\u200B-\u200D\uFEFF]/g, '')
        .replace(/[^\d]/g, '');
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

  console.log(' 账号相关IPC处理器已注册');
}

module.exports = {
  registerAccountHandlers
};

