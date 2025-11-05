/**
 * WhatsApp Client IPC 处理器
 * 使用 whatsapp-web.js 库
 */

const { ipcMain } = require('electron');
const clientManager = require('./whatsapp-client');
const qrcode = require('qrcode');

/**
 * 注册 WhatsApp 客户端相关的 IPC 处理器
 */
function registerWhatsAppClientHandlers(mainWindow) {
  
  // ✅ 创建客户端
  ipcMain.handle('wwebjs-create-client', async (event, { accountId, options }) => {
    try {
      console.log(`[IPC] 创建 WhatsApp 客户端: ${accountId}`);
      
      const client = await clientManager.createClient(accountId, options || {});
      
      return { success: true, accountId };
    } catch (error) {
      console.error(`[IPC] 创建客户端失败:`, error);
      return { success: false, error: error.message };
    }
  });

  // ✅ 初始化客户端（扫码登录）
  ipcMain.handle('wwebjs-initialize-client', async (event, { accountId }) => {
    try {
      console.log(`[IPC] 初始化 WhatsApp 客户端: ${accountId}`);
      
      await clientManager.initializeClient(accountId);
      
      return { success: true, accountId };
    } catch (error) {
      console.error(`[IPC] 初始化客户端失败:`, error);
      return { success: false, error: error.message };
    }
  });

  // ✅ 发送文本消息
  ipcMain.handle('wwebjs-send-message', async (event, { accountId, phoneNumber, text }) => {
    try {
      console.log(`[IPC] ${accountId} 发送消息到 ${phoneNumber}`);
      
      const result = await clientManager.sendMessage(accountId, phoneNumber, text);
      
      return result;
    } catch (error) {
      console.error(`[IPC] 发送消息失败:`, error);
      return { success: false, error: error.message };
    }
  });

  // ✅ 检查号码是否注册
  ipcMain.handle('wwebjs-check-number', async (event, { accountId, phoneNumber }) => {
    try {
      console.log(`[IPC] ${accountId} 检查号码 ${phoneNumber}`);
      
      const result = await clientManager.checkNumberExists(accountId, phoneNumber);
      
      return result;
    } catch (error) {
      console.error(`[IPC] 检查号码失败:`, error);
      return { exists: false, error: error.message };
    }
  });

  // ✅ 发送媒体消息
  ipcMain.handle('wwebjs-send-media', async (event, { accountId, phoneNumber, mediaOptions }) => {
    try {
      console.log(`[IPC] ${accountId} 发送媒体到 ${phoneNumber}`);
      
      const result = await clientManager.sendMedia(accountId, phoneNumber, mediaOptions);
      
      return result;
    } catch (error) {
      console.error(`[IPC] 发送媒体失败:`, error);
      return { success: false, error: error.message };
    }
  });

  // ✅ 获取客户端状态
  ipcMain.handle('wwebjs-get-client-state', async (event, { accountId }) => {
    try {
      const state = clientManager.getClientState(accountId);
      
      return { success: true, state };
    } catch (error) {
      console.error(`[IPC] 获取状态失败:`, error);
      return { success: false, error: error.message };
    }
  });

  // ✅ 获取客户端信息
  ipcMain.handle('wwebjs-get-client-info', async (event, { accountId }) => {
    try {
      const info = await clientManager.getClientInfo(accountId);
      
      return { success: true, info };
    } catch (error) {
      console.error(`[IPC] 获取信息失败:`, error);
      return { success: false, error: error.message };
    }
  });

  // ✅ 登出客户端
  ipcMain.handle('wwebjs-logout-client', async (event, { accountId }) => {
    try {
      console.log(`[IPC] 登出客户端: ${accountId}`);
      
      const result = await clientManager.logoutClient(accountId);
      
      return { success: result };
    } catch (error) {
      console.error(`[IPC] 登出失败:`, error);
      return { success: false, error: error.message };
    }
  });

  // ✅ 销毁客户端
  ipcMain.handle('wwebjs-destroy-client', async (event, { accountId }) => {
    try {
      console.log(`[IPC] 销毁客户端: ${accountId}`);
      
      const result = await clientManager.destroyClient(accountId);
      
      return { success: result };
    } catch (error) {
      console.error(`[IPC] 销毁失败:`, error);
      return { success: false, error: error.message };
    }
  });

  // ✅ 获取所有客户端ID
  ipcMain.handle('wwebjs-get-all-clients', async () => {
    try {
      const clientIds = clientManager.getAllClientIds();
      
      return { success: true, clientIds };
    } catch (error) {
      console.error(`[IPC] 获取客户端列表失败:`, error);
      return { success: false, error: error.message };
    }
  });

  // ========== 事件转发到渲染进程 ==========

  // QR 码事件
  clientManager.on('qr', async ({ accountId, qr }) => {
    console.log(`[IPC] 账号 ${accountId} 生成 QR 码`);
    
    try {
      // 生成 QR 码图片的 Data URL
      const qrDataUrl = await qrcode.toDataURL(qr);
      
      // 发送到渲染进程
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('wwebjs-qr', { accountId, qr, qrDataUrl });
      }
    } catch (error) {
      console.error(`[IPC] 生成 QR 码失败:`, error);
    }
  });

  // 认证成功事件
  clientManager.on('authenticated', ({ accountId }) => {
    console.log(`[IPC] 账号 ${accountId} 认证成功`);
    
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('wwebjs-authenticated', { accountId });
    }
  });

  // 就绪事件
  clientManager.on('ready', ({ accountId, phone, name }) => {
    console.log(`[IPC] 账号 ${accountId} 已就绪`);
    
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('wwebjs-ready', { accountId, phone, name });
    }
  });

  // 断开连接事件
  clientManager.on('disconnected', ({ accountId, reason }) => {
    console.log(`[IPC] 账号 ${accountId} 已断开`);
    
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('wwebjs-disconnected', { accountId, reason });
    }
  });

  // 认证失败事件
  clientManager.on('auth_failure', ({ accountId, message }) => {
    console.log(`[IPC] 账号 ${accountId} 认证失败`);
    
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('wwebjs-auth-failure', { accountId, message });
    }
  });

  // 收到消息事件
  clientManager.on('message', ({ accountId, message }) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      // 转换消息格式
      const msgData = {
        accountId,
        id: message.id._serialized,
        body: message.body,
        from: message.from,
        to: message.to,
        timestamp: message.timestamp,
        type: message.type,
        isForwarded: message.isForwarded,
        hasMedia: message.hasMedia
      };
      
      mainWindow.webContents.send('wwebjs-message', msgData);
    }
  });

  console.log('[IPC] WhatsApp 客户端处理器已注册');
}

module.exports = {
  registerWhatsAppClientHandlers
};

