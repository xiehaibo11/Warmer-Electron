/**
 * WhatsApp Web 客户端管理 IPC 处理器
 * 整合客户端管理、消息队列和状态追踪
 */

const { ipcMain } = require('electron');
const clientManager = require('./whatsapp-client-manager');
const MessageQueue = require('./message-queue');
const statusTracker = require('./message-status-tracker');
const { loadSettings } = require('./settings');

// 消息队列实例
let messageQueue = null;

/**
 * 注册所有 WhatsApp 管理相关的 IPC 处理器
 */
function registerWhatsAppManagerHandlers(mainWindow) {
  console.log('\n========== 注册 WhatsApp 管理 IPC 处理器 ==========');
  
  // 设置主窗口
  clientManager.setMainWindow(mainWindow);
  
  // 创建消息队列
  messageQueue = new MessageQueue();
  
  // ========== 客户端管理 ==========
  
  /**
   * 初始化账号客户端
   */
  ipcMain.handle('wwa-init-client', async (event, { accountId, accountName }) => {
    try {
      console.log(`[IPC] 初始化客户端: ${accountId}`);
      const result = await clientManager.initializeClient(accountId, accountName);
      return result;
    } catch (error) {
      console.error(`[IPC] 初始化客户端失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 获取客户端状态
   */
  ipcMain.handle('wwa-get-client-status', async (event, accountId) => {
    try {
      const status = clientManager.getClientStatus(accountId);
      return { success: true, status };
    } catch (error) {
      console.error(`[IPC] 获取客户端状态失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 获取所有客户端状态
   */
  ipcMain.handle('wwa-get-all-clients-status', async () => {
    try {
      const statuses = clientManager.getAllClientsStatus();
      return { success: true, statuses };
    } catch (error) {
      console.error(`[IPC] 获取所有客户端状态失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 获取就绪的客户端列表
   */
  ipcMain.handle('wwa-get-ready-clients', async () => {
    try {
      const clients = clientManager.getReadyClients();
      return { success: true, clients };
    } catch (error) {
      console.error(`[IPC] 获取就绪客户端失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 检查号码是否注册 WhatsApp
   */
  ipcMain.handle('wwa-check-number', async (event, { accountId, phoneNumber }) => {
    try {
      const result = await clientManager.isRegisteredUser(accountId, phoneNumber);
      return result;
    } catch (error) {
      console.error(`[IPC] 号码检查失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 登出账号
   */
  ipcMain.handle('wwa-logout', async (event, accountId) => {
    try {
      const result = await clientManager.logout(accountId);
      return result;
    } catch (error) {
      console.error(`[IPC] 登出失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 销毁客户端
   */
  ipcMain.handle('wwa-destroy-client', async (event, accountId) => {
    try {
      const result = await clientManager.destroyClient(accountId);
      return result;
    } catch (error) {
      console.error(`[IPC] 销毁客户端失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 重启客户端
   */
  ipcMain.handle('wwa-restart-client', async (event, accountId) => {
    try {
      const result = await clientManager.restartClient(accountId);
      return result;
    } catch (error) {
      console.error(`[IPC] 重启客户端失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 获取聊天列表
   */
  ipcMain.handle('wwa-get-chats', async (event, accountId) => {
    try {
      const chats = await clientManager.getChats(accountId);
      return { success: true, chats };
    } catch (error) {
      console.error(`[IPC] 获取聊天列表失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  // ========== 消息发送 ==========
  
  /**
   * 发送单条消息（直接发送，不经过队列）
   */
  ipcMain.handle('wwa-send-message', async (event, { accountId, chatId, message }) => {
    try {
      console.log(`[IPC] 发送消息: ${accountId} -> ${chatId}`);
      const result = await clientManager.sendMessage(accountId, chatId, message);
      return result;
    } catch (error) {
      console.error(`[IPC] 发送消息失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 发送媒体消息
   */
  ipcMain.handle('wwa-send-media', async (event, { accountId, chatId, media, options }) => {
    try {
      console.log(`[IPC] 发送媒体: ${accountId} -> ${chatId}`);
      const result = await clientManager.sendMedia(accountId, chatId, media, options);
      return result;
    } catch (error) {
      console.error(`[IPC] 发送媒体失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  // ========== 消息队列 ==========
  
  /**
   * 添加消息到队列
   */
  ipcMain.handle('wwa-queue-message', async (event, messageData) => {
    try {
      const queueId = messageQueue.enqueue(messageData);
      
      // 同时添加到状态追踪
      statusTracker.trackMessage({
        queueId,
        ...messageData
      });
      
      return { success: true, queueId };
    } catch (error) {
      console.error(`[IPC] 添加消息到队列失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 批量添加消息到队列
   */
  ipcMain.handle('wwa-queue-messages', async (event, messages) => {
    try {
      const queueIds = [];
      
      for (const msg of messages) {
        const queueId = messageQueue.enqueue(msg);
        
        // 同时添加到状态追踪
        statusTracker.trackMessage({
          queueId,
          ...msg
        });
        
        queueIds.push(queueId);
      }
      
      return { success: true, queueIds };
    } catch (error) {
      console.error(`[IPC] 批量添加消息失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 开始处理队列
   */
  ipcMain.handle('wwa-start-queue', async () => {
    try {
      await messageQueue.startProcessing();
      return { success: true };
    } catch (error) {
      console.error(`[IPC] 开始队列失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 暂停队列
   */
  ipcMain.handle('wwa-pause-queue', async () => {
    try {
      messageQueue.pause();
      return { success: true };
    } catch (error) {
      console.error(`[IPC] 暂停队列失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 恢复队列
   */
  ipcMain.handle('wwa-resume-queue', async () => {
    try {
      messageQueue.resume();
      return { success: true };
    } catch (error) {
      console.error(`[IPC] 恢复队列失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 停止队列
   */
  ipcMain.handle('wwa-stop-queue', async () => {
    try {
      messageQueue.stop();
      return { success: true };
    } catch (error) {
      console.error(`[IPC] 停止队列失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 清空队列
   */
  ipcMain.handle('wwa-clear-queue', async () => {
    try {
      messageQueue.clear();
      return { success: true };
    } catch (error) {
      console.error(`[IPC] 清空队列失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 获取队列状态
   */
  ipcMain.handle('wwa-get-queue-status', async () => {
    try {
      const status = messageQueue.getStatus();
      return { success: true, status };
    } catch (error) {
      console.error(`[IPC] 获取队列状态失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 更新队列配置
   */
  ipcMain.handle('wwa-update-queue-config', async (event, config) => {
    try {
      messageQueue.updateConfig(config);
      return { success: true };
    } catch (error) {
      console.error(`[IPC] 更新队列配置失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  // ========== 状态追踪 ==========
  
  /**
   * 创建活动
   */
  ipcMain.handle('wwa-create-campaign', async (event, campaignData) => {
    try {
      const campaign = statusTracker.createCampaign(campaignData);
      return { success: true, campaign };
    } catch (error) {
      console.error(`[IPC] 创建活动失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 开始活动
   */
  ipcMain.handle('wwa-start-campaign', async (event, campaignId) => {
    try {
      statusTracker.startCampaign(campaignId);
      return { success: true };
    } catch (error) {
      console.error(`[IPC] 开始活动失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 完成活动
   */
  ipcMain.handle('wwa-complete-campaign', async (event, campaignId) => {
    try {
      const campaign = statusTracker.completeCampaign(campaignId);
      return { success: true, campaign };
    } catch (error) {
      console.error(`[IPC] 完成活动失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 获取活动状态
   */
  ipcMain.handle('wwa-get-campaign-status', async (event, campaignId) => {
    try {
      const status = statusTracker.getCampaignStatus(campaignId);
      return { success: true, status };
    } catch (error) {
      console.error(`[IPC] 获取活动状态失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 获取活动报告
   */
  ipcMain.handle('wwa-get-campaign-report', async (event, campaignId) => {
    try {
      const report = statusTracker.getCampaignReport(campaignId);
      return { success: true, report };
    } catch (error) {
      console.error(`[IPC] 获取活动报告失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 获取所有活动
   */
  ipcMain.handle('wwa-get-all-campaigns', async () => {
    try {
      const campaigns = statusTracker.getAllCampaigns();
      return { success: true, campaigns };
    } catch (error) {
      console.error(`[IPC] 获取所有活动失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 导出活动报告
   */
  ipcMain.handle('wwa-export-report', async (event, { campaignId, format, filePath }) => {
    try {
      let exportedPath;
      
      if (format === 'csv') {
        exportedPath = statusTracker.exportCampaignReportCSV(campaignId, filePath);
      } else {
        exportedPath = statusTracker.exportCampaignReport(campaignId, filePath);
      }
      
      return { success: true, filePath: exportedPath };
    } catch (error) {
      console.error(`[IPC] 导出报告失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  /**
   * 获取全局统计
   */
  ipcMain.handle('wwa-get-global-stats', async () => {
    try {
      const stats = statusTracker.getGlobalStats();
      return { success: true, stats };
    } catch (error) {
      console.error(`[IPC] 获取全局统计失败:`, error);
      return { success: false, message: error.message };
    }
  });
  
  // ========== 事件转发到渲染进程 ==========
  
  // 队列事件
  messageQueue.on('message-sent', (item, result) => {
    mainWindow.webContents.send('wwa-queue-message-sent', { item, result });
    
    // 更新状态追踪
    if (item.metadata && item.metadata.queueId) {
      statusTracker.updateMessageSent(
        item.metadata.queueId,
        result.messageId,
        result.timestamp
      );
    }
  });
  
  messageQueue.on('message-failed', (item, result) => {
    mainWindow.webContents.send('wwa-queue-message-failed', { item, result });
    
    // 更新状态追踪
    if (item.metadata && item.metadata.queueId) {
      statusTracker.updateMessageFailed(
        item.metadata.queueId,
        result.error
      );
    }
  });
  
  messageQueue.on('processing-started', () => {
    mainWindow.webContents.send('wwa-queue-processing-started');
  });
  
  messageQueue.on('processing-stopped', () => {
    mainWindow.webContents.send('wwa-queue-processing-stopped');
  });
  
  messageQueue.on('batch-rest', (data) => {
    mainWindow.webContents.send('wwa-queue-batch-rest', data);
  });
  
  // 客户端管理器事件
  clientManager.on('ready', (accountId, phoneNumber, info) => {
    mainWindow.webContents.send('wwa-client-ready', {
      accountId,
      phoneNumber,
      info
    });
  });
  
  clientManager.on('disconnected', (accountId, reason) => {
    mainWindow.webContents.send('wwa-client-disconnected', {
      accountId,
      reason
    });
  });
  
  // 消息 ACK 事件（状态变更）
  clientManager.on('message_ack', (accountId, msg, ack, status) => {
    mainWindow.webContents.send('wwa-message-ack', {
      accountId,
      messageId: msg.id._serialized,
      ack,
      status
    });
    
    // 更新状态追踪
    statusTracker.updateMessageAck(msg.id._serialized, ack, Date.now());
  });
  
  // 状态追踪事件
  statusTracker.on('message-sent', (message) => {
    mainWindow.webContents.send('wwa-status-message-sent', message);
  });
  
  statusTracker.on('message-delivered', (message) => {
    mainWindow.webContents.send('wwa-status-message-delivered', message);
  });
  
  statusTracker.on('message-read', (message) => {
    mainWindow.webContents.send('wwa-status-message-read', message);
  });
  
  statusTracker.on('campaign-completed', (campaign) => {
    mainWindow.webContents.send('wwa-campaign-completed', campaign);
  });
  
  console.log('✅ WhatsApp 管理 IPC 处理器已注册');
  console.log('====================================================\n');
}

/**
 * 初始化所有账号的客户端
 */
async function initializeAllClients() {
  console.log('\n========== 初始化所有账号客户端 ==========');
  
  const settings = loadSettings();
  const accounts = settings.accounts || [];
  
  console.log(`共有 ${accounts.length} 个账号`);
  
  for (const account of accounts) {
    try {
      console.log(`\n初始化账号: ${account.name} (${account.id})`);
      await clientManager.initializeClient(account.id, account.name);
    } catch (error) {
      console.error(`初始化账号失败: ${account.name}`, error);
    }
  }
  
  console.log('\n所有账号初始化完成');
  console.log('============================================\n');
}

/**
 * 清理所有客户端
 */
async function cleanupAllClients() {
  console.log('\n========== 清理所有客户端 ==========');
  await clientManager.destroyAllClients();
  console.log('======================================\n');
}

module.exports = {
  registerWhatsAppManagerHandlers,
  initializeAllClients,
  cleanupAllClients,
  getClientManager: () => clientManager,
  getMessageQueue: () => messageQueue,
  getStatusTracker: () => statusTracker
};

