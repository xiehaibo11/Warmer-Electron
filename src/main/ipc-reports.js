/**
 * 报告和进度相关 IPC 处理器
 */

const { ipcMain, app, session } = require('electron');
const { loadSettings, saveSettings, PROGRESS_FILE } = require('./settings');
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

/**
 * 注册报告和进度相关的 IPC 处理器
 */
function registerReportsHandlers() {
  // 获取设置
  ipcMain.handle('get-settings', async () => {
    const settings = loadSettings();
    return settings.settings;
  });

  // 加载设置（BlasterPanel使用）
  ipcMain.handle('load-settings', async (event) => {
    try {
      const settings = loadSettings();
      return settings;
    } catch (error) {
      console.error(' 加载设置失败:', error);
      return { accounts: [], settings: {} };
    }
  });

  // 保存设置
  ipcMain.handle('save-settings', async (event, newSettings) => {
    const settings = loadSettings();
    settings.settings = { ...settings.settings, ...newSettings };
    
    if (saveSettings(settings)) {
      return { success: true };
    } else {
      return { success: false, message: '保存设置失败' };
    }
  });

  // 保存联系人列表
  ipcMain.handle('save-contact-list', async (event, listData) => {
    try {
      const settings = loadSettings();
      if (!settings.settings.contactLists) {
        settings.settings.contactLists = [];
      }
      
      // 添加新列表
      const newList = {
        id: Date.now().toString(),
        name: listData.name,
        contacts: listData.contacts,
        createdAt: new Date().toISOString()
      };
      
      settings.settings.contactLists.push(newList);
      
      if (saveSettings(settings)) {
        console.log(` 联系人列表已保存: ${listData.name} (${listData.contacts.length} 个联系人)`);
        return { success: true, list: newList };
      } else {
        return { success: false, message: '保存联系人列表失败' };
      }
    } catch (error) {
      console.error(' 保存联系人列表失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 加载联系人列表
  ipcMain.handle('load-contact-lists', async (event) => {
    try {
      const settings = loadSettings();
      return settings.settings.contactLists || [];
    } catch (error) {
      console.error(' 加载联系人列表失败:', error);
      return [];
    }
  });

  // 删除联系人列表
  ipcMain.handle('delete-contact-list', async (event, listId) => {
    try {
      const settings = loadSettings();
      if (!settings.settings.contactLists) {
        return { success: true };
      }
      
      settings.settings.contactLists = settings.settings.contactLists.filter(
        list => list.id !== listId
      );
      
      if (saveSettings(settings)) {
        console.log(` 联系人列表已删除: ${listId}`);
        return { success: true };
      } else {
        return { success: false, message: '删除联系人列表失败' };
      }
    } catch (error) {
      console.error(' 删除联系人列表失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 导出报告（养号报告）
  ipcMain.handle('export-report', async (event, reportData) => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('养号报告');

    worksheet.columns = [
      { header: '时间', key: 'time', width: 20 },
      { header: '账号名称', key: 'accountName', width: 20 },
      { header: '发送消息数', key: 'sent', width: 15 },
      { header: '接收消息数', key: 'received', width: 15 },
      { header: '运行时长（分钟）', key: 'duration', width: 20 }
    ];

    reportData.forEach(row => {
      worksheet.addRow(row);
    });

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

  // 🆕 导出群发报告（Message Report）
  ipcMain.handle('export-campaign-report', async (event, exportData) => {
    try {
      console.log('[导出群发报告] 开始导出...');
      
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('data');

      // 🔥 按照标准格式定义列
      worksheet.columns = [
        { header: 'sr_no', key: 'sr_no', width: 8 },
        { header: 'instance', key: 'instance', width: 20 },
        { header: 'instance_number', key: 'instance_number', width: 18 },
        { header: 'number', key: 'number', width: 18 },
        { header: 'type', key: 'type', width: 12 },
        { header: 'message', key: 'message', width: 30 },
        { header: 'message_type', key: 'message_type', width: 15 },
        { header: 'buttons', key: 'buttons', width: 30 },
        { header: 'menu_title', key: 'menu_title', width: 20 },
        { header: 'menu_middle', key: 'menu_middle', width: 20 },
        { header: 'menus', key: 'menus', width: 30 },
        { header: 'footer', key: 'footer', width: 20 },
        { header: 'media', key: 'media', width: 30 },
        { header: 'poll_question', key: 'poll_question', width: 30 },
        { header: 'poll_title', key: 'poll_title', width: 20 },
        { header: 'poll_multi_select', key: 'poll_multi_select', width: 15 },
        { header: 'poll_answsers', key: 'poll_answsers', width: 30 },
        { header: 'status', key: 'status', width: 15 },
        { header: 'created_at', key: 'created_at', width: 22 },
        { header: 'sent_at', key: 'sent_at', width: 22 }
      ];

      // 🔥 添加数据行
      if (exportData.details && Array.isArray(exportData.details)) {
        exportData.details.forEach(detail => {
          worksheet.addRow({
            sr_no: detail.sn || '',
            instance: detail.instance || '',
            instance_number: detail.instanceNumber || '',
            number: detail.number || '',
            type: detail.type || '',
            message: detail.message || '',
            message_type: detail.messageType || '',
            buttons: detail.buttons || '',
            menu_title: detail.menuTitle || '',
            menu_middle: detail.menuMiddle || '',
            menus: detail.menus || '',
            footer: detail.footer || '',
            media: detail.media || '',
            poll_question: detail.pollQuestion || '',
            poll_title: detail.pollTitle || '',
            poll_multi_select: detail.pollMultiSelect || '',
            poll_answsers: detail.pollAnswsers || '',
            status: detail.status || '',
            created_at: detail.createdAt || '',
            sent_at: detail.sentAt || ''
          });
        });
      }

      console.log(`[导出群发报告] 共 ${exportData.details?.length || 0} 条记录`);

      // 创建报告目录
      const reportsDir = path.join(app.getPath('userData'), 'reports');
      if (!fs.existsSync(reportsDir)) {
        fs.mkdirSync(reportsDir, { recursive: true });
      }

      // 生成文件名
      const campaignName = (exportData.campaignName || 'Campaign').replace(/[^a-zA-Z0-9_-]/g, '_');
      const timestamp = new Date().getTime();
      const fileName = `${campaignName}_${timestamp}.xlsx`;
      const filePath = path.join(reportsDir, fileName);

      // 写入文件
      await workbook.xlsx.writeFile(filePath);
      
      console.log(`[导出群发报告] ✅ 导出成功: ${filePath}`);
      
      return { 
        success: true, 
        filePath: filePath,
        fileName: fileName,
        reportsDir: reportsDir
      };
      
    } catch (error) {
      console.error('[导出群发报告] ❌ 导出失败:', error);
      return { 
        success: false, 
        message: error.message 
      };
    }
  });

  // 🆕 打开导出文件夹
  ipcMain.handle('open-reports-folder', async (event) => {
    try {
      const { shell } = require('electron');
      const reportsDir = path.join(app.getPath('userData'), 'reports');
      
      // 确保文件夹存在
      if (!fs.existsSync(reportsDir)) {
        fs.mkdirSync(reportsDir, { recursive: true });
      }
      
      // 打开文件夹
      await shell.openPath(reportsDir);
      
      console.log('[打开文件夹] ✅ 已打开:', reportsDir);
      return { success: true, path: reportsDir };
    } catch (error) {
      console.error('[打开文件夹] ❌ 失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 保存养号进度
  ipcMain.handle('save-warmer-progress', async (event, progressData) => {
    try {
      fs.writeFileSync(PROGRESS_FILE, JSON.stringify(progressData, null, 2), 'utf-8');
      console.log(' 养号进度已保存');
      return { success: true };
    } catch (error) {
      console.error('保存养号进度失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 加载养号进度
  ipcMain.handle('load-warmer-progress', async () => {
    try {
      let target = PROGRESS_FILE;
      if (!app.isPackaged && !fs.existsSync(target)) {
        target = path.join(app.getPath('userData'), 'warmer-progress.json');
      }
      if (fs.existsSync(target)) {
        const data = fs.readFileSync(target, 'utf-8');
        const progressData = JSON.parse(data);
        console.log(' 养号进度已加载');
        return progressData;
      } else {
        console.log(' 没有找到保存的进度');
        return null;
      }
    } catch (error) {
      console.error('加载养号进度失败:', error);
      return null;
    }
  });

  // 清除养号进度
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
      console.log(cleared ? ' 养号进度已清除' : ' 未找到可清除的进度文件');
      return { success: true };
    } catch (error) {
      console.error('清除养号进度失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 清除所有缓存
  ipcMain.handle('clear-all-cache', async () => {
    try {
      console.log(' 开始清除缓存...');
      
      const sessions = [session.defaultSession];
      
      for (const sess of sessions) {
        try {
          await sess.clearCache();
          await sess.clearStorageData({
            storages: ['appcache', 'cookies', 'filesystem', 'indexdb', 'localstorage', 'shadercache', 'websql', 'serviceworkers', 'cachestorage']
          });
          console.log(' Session 缓存已清除');
        } catch (e) {
          console.warn(' 清除 session 缓存失败:', e.message);
        }
      }
      
      console.log(' 缓存清除完成');
      return { success: true, message: '缓存已清除，建议重启应用' };
    } catch (error) {
      console.error(' 清除缓存失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 重启应用
  ipcMain.handle('restart-app', async () => {
    try {
      app.relaunch();
      app.exit(0);
      return { success: true };
    } catch (error) {
      console.error(' 重启失败:', error);
      return { success: false, message: error.message };
    }
  });

  console.log(' 报告和进度IPC处理器已注册');
}

module.exports = {
  registerReportsHandlers
};

