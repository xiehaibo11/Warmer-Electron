/**
 * WhatsApp Web 客户端管理器
 * 支持多账号同时运行
 */

const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const path = require('path');
const fs = require('fs');
const EventEmitter = require('events');

class WhatsAppClientManager extends EventEmitter {
  constructor() {
    super();
    this.clients = new Map(); // accountId -> { client, status, info, qr }
    this.mainWindow = null;
    this.sessionPath = path.join(
      process.env.APPDATA || 
      (process.platform === 'darwin' 
        ? process.env.HOME + '/Library/Application Support' 
        : process.env.HOME + '/.local/share'),
      'WhatsAppWarmer',
      'wwebjs_sessions'
    );
    
    // 确保会话目录存在
    if (!fs.existsSync(this.sessionPath)) {
      fs.mkdirSync(this.sessionPath, { recursive: true });
    }
    
    console.log('📦 WhatsApp Client Manager 已初始化');
    console.log(`📁 会话路径: ${this.sessionPath}`);
  }

  /**
   * 设置主窗口引用
   */
  setMainWindow(window) {
    this.mainWindow = window;
    console.log('🪟 主窗口已设置');
  }

  /**
   * 初始化账号客户端
   */
  async initializeClient(accountId, accountName) {
    console.log(`\n========== 初始化客户端 ==========`);
    console.log(`账号ID: ${accountId}`);
    console.log(`账号名: ${accountName}`);

    // 如果已存在，先销毁
    if (this.clients.has(accountId)) {
      console.log(`⚠️ 客户端已存在，先销毁...`);
      await this.destroyClient(accountId);
    }

    try {
      // 🔧 获取账号的代理配置
      const { loadSettings } = require('./settings');
      const settings = loadSettings();
      const account = settings.accounts.find(acc => acc.id === accountId);
      const proxyConfig = account?.proxy;
      
      // 🔧 构建 Puppeteer 参数
      const puppeteerArgs = [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
        '--disable-software-rasterizer'
      ];
      
      // 🔧 如果启用代理，添加代理参数
      if (proxyConfig && proxyConfig.enabled && proxyConfig.host && proxyConfig.port) {
        const proxyType = proxyConfig.type || 'http';
        const proxyServer = `${proxyType}://${proxyConfig.host}:${proxyConfig.port}`;
        
        puppeteerArgs.push(`--proxy-server=${proxyServer}`);
        
        console.log(`🌐 [${accountId}] 使用代理: ${proxyServer}`);
        
        // 如果有认证信息，记录日志
        if (proxyConfig.username && proxyConfig.password) {
          console.log(`🔐 [${accountId}] 代理认证: ${proxyConfig.username}:****`);
        }
      } else {
        console.log(`📡 [${accountId}] 不使用代理（直连）`);
      }
      
      // 🔧 构建 Puppeteer 配置
      const puppeteerConfig = {
        headless: true,
        args: puppeteerArgs
      };
      
      // 🔧 如果代理有认证，配置认证处理
      if (proxyConfig && proxyConfig.enabled && proxyConfig.username && proxyConfig.password) {
        // 注意：Puppeteer 的代理认证需要在页面级别处理
        // 我们稍后会在 client.on('ready') 之前设置
        puppeteerConfig.proxyAuthentication = {
          username: proxyConfig.username,
          password: proxyConfig.password
        };
      }
      
      // 创建客户端实例
      const client = new Client({
        authStrategy: new LocalAuth({
          clientId: accountId,
          dataPath: this.sessionPath
        }),
        puppeteer: puppeteerConfig
      });

      // 保存客户端信息（包含代理配置用于后续使用）
      const clientData = {
        client,
        accountId,
        accountName,
        status: 'initializing',
        qr: null,
        info: null,
        phoneNumber: null,
        lastActive: Date.now(),
        proxyConfig: proxyConfig // 🔧 保存代理配置
      };

      this.clients.set(accountId, clientData);

      // 🔧 如果代理需要认证，设置 Puppeteer 页面级别的认证
      if (proxyConfig && proxyConfig.enabled && proxyConfig.username && proxyConfig.password) {
        // whatsapp-web.js 初始化后会创建 Puppeteer 页面
        // 我们需要在页面创建后立即设置认证
        client.once('loading_screen', async () => {
          try {
            if (client.pupPage) {
              await client.pupPage.authenticate({
                username: proxyConfig.username,
                password: proxyConfig.password
              });
              console.log(`🔐 [${accountId}] 代理认证已设置`);
            }
          } catch (error) {
            console.error(`❌ [${accountId}] 代理认证设置失败:`, error);
          }
        });
      }

      // 注册事件监听器
      this.setupClientEvents(accountId, client);

      // 初始化客户端
      await client.initialize();

      console.log(`✅ 客户端初始化成功: ${accountId}`);
      console.log(`====================================\n`);

      return { success: true, message: '客户端初始化成功' };

    } catch (error) {
      console.error(`❌ 客户端初始化失败:`, error);
      this.clients.delete(accountId);
      return { success: false, message: error.message };
    }
  }

  /**
   * 设置客户端事件监听器
   */
  setupClientEvents(accountId, client) {
    const clientData = this.clients.get(accountId);

    // QR 码事件
    client.on('qr', async (qr) => {
      console.log(`📱 [${accountId}] QR 码已生成`);
      
      try {
        // 生成 QR 码图片（Data URL）
        const qrDataUrl = await qrcode.toDataURL(qr);
        clientData.qr = qrDataUrl;
        clientData.status = 'qr';
        
        // 发送到前端
        this.sendToRenderer('whatsapp-client-qr', {
          accountId,
          accountName: clientData.accountName,
          qr: qrDataUrl
        });
        
        this.emit('qr', accountId, qrDataUrl);
      } catch (error) {
        console.error(`❌ [${accountId}] QR 码生成失败:`, error);
      }
    });

    // 加载中事件
    client.on('loading_screen', (percent, message) => {
      console.log(`⏳ [${accountId}] 加载中: ${percent}% - ${message}`);
      clientData.status = 'loading';
      
      this.sendToRenderer('whatsapp-client-loading', {
        accountId,
        percent,
        message
      });
    });

    // 认证成功事件
    client.on('authenticated', () => {
      console.log(`🔐 [${accountId}] 认证成功`);
      clientData.status = 'authenticated';
      clientData.qr = null; // 清除 QR 码
      
      this.sendToRenderer('whatsapp-client-authenticated', { accountId });
      this.emit('authenticated', accountId);
    });

    // 认证失败事件
    client.on('auth_failure', (msg) => {
      console.error(`❌ [${accountId}] 认证失败:`, msg);
      clientData.status = 'auth_failure';
      
      this.sendToRenderer('whatsapp-client-auth-failure', {
        accountId,
        message: msg
      });
      
      this.emit('auth_failure', accountId, msg);
    });

    // 就绪事件
    client.on('ready', async () => {
      console.log(`✅ [${accountId}] 客户端就绪`);
      
      // 获取客户端信息
      const info = client.info;
      const phoneNumber = info.wid.user;
      
      clientData.status = 'ready';
      clientData.info = info;
      clientData.phoneNumber = phoneNumber;
      clientData.qr = null;
      
      console.log(`📞 [${accountId}] 号码: ${phoneNumber}`);
      console.log(`👤 [${accountId}] 昵称: ${info.pushname}`);
      
      this.sendToRenderer('whatsapp-client-ready', {
        accountId,
        phoneNumber,
        info: {
          pushname: info.pushname,
          platform: info.platform,
          phone: phoneNumber
        }
      });
      
      this.emit('ready', accountId, phoneNumber, info);
    });

    // 断开连接事件
    client.on('disconnected', (reason) => {
      console.log(`🔌 [${accountId}] 断开连接:`, reason);
      clientData.status = 'disconnected';
      
      this.sendToRenderer('whatsapp-client-disconnected', {
        accountId,
        reason
      });
      
      this.emit('disconnected', accountId, reason);
    });

    // 消息接收事件
    client.on('message', (msg) => {
      console.log(`📨 [${accountId}] 收到消息: ${msg.from}`);
      
      this.sendToRenderer('whatsapp-client-message', {
        accountId,
        message: {
          id: msg.id._serialized,
          from: msg.from,
          to: msg.to,
          body: msg.body,
          type: msg.type,
          timestamp: msg.timestamp,
          fromMe: msg.fromMe
        }
      });
      
      this.emit('message', accountId, msg);
    });

    // 消息状态变更事件（已送达、已读等）
    client.on('message_ack', (msg, ack) => {
      /*
        ACK 值:
        -1: 错误
         0: 待发送
         1: 已发送到服务器
         2: 已送达设备
         3: 已读
         4: 已播放（语音/视频）
      */
      const ackStatus = ['error', 'pending', 'sent', 'delivered', 'read', 'played'];
      const status = ackStatus[ack + 1] || 'unknown';
      
      console.log(`📊 [${accountId}] 消息状态更新: ${msg.id._serialized} -> ${status}`);
      
      this.sendToRenderer('whatsapp-client-message-ack', {
        accountId,
        messageId: msg.id._serialized,
        ack,
        status,
        to: msg.to
      });
      
      this.emit('message_ack', accountId, msg, ack, status);
    });

    // 状态变化事件
    client.on('change_state', (state) => {
      console.log(`🔄 [${accountId}] 状态变化:`, state);
      clientData.status = state;
    });

    // 错误处理
    client.on('error', (error) => {
      console.error(`❌ [${accountId}] 客户端错误:`, error);
    });
  }

  /**
   * 发送消息到渲染进程
   */
  sendToRenderer(channel, data) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, data);
    }
  }

  /**
   * 获取客户端状态
   */
  getClientStatus(accountId) {
    const clientData = this.clients.get(accountId);
    if (!clientData) {
      return { exists: false, status: 'not_initialized' };
    }

    return {
      exists: true,
      status: clientData.status,
      phoneNumber: clientData.phoneNumber,
      info: clientData.info,
      qr: clientData.qr,
      accountName: clientData.accountName,
      lastActive: clientData.lastActive
    };
  }

  /**
   * 获取所有客户端状态
   */
  getAllClientsStatus() {
    const statuses = {};
    for (const [accountId, clientData] of this.clients.entries()) {
      statuses[accountId] = {
        status: clientData.status,
        phoneNumber: clientData.phoneNumber,
        accountName: clientData.accountName,
        lastActive: clientData.lastActive,
        hasQR: !!clientData.qr
      };
    }
    return statuses;
  }

  /**
   * 获取客户端实例
   */
  getClient(accountId) {
    const clientData = this.clients.get(accountId);
    return clientData ? clientData.client : null;
  }

  /**
   * 检查客户端是否就绪
   */
  isClientReady(accountId) {
    const clientData = this.clients.get(accountId);
    return clientData && 
           clientData.status === 'ready' && 
           clientData.client && 
           clientData.client.info;
  }

  /**
   * 获取就绪的客户端列表
   */
  getReadyClients() {
    const readyClients = [];
    for (const [accountId, clientData] of this.clients.entries()) {
      if (clientData.status === 'ready') {
        readyClients.push({
          accountId,
          accountName: clientData.accountName,
          phoneNumber: clientData.phoneNumber,
          info: clientData.info
        });
      }
    }
    return readyClients;
  }

  /**
   * 发送文本消息
   */
  async sendMessage(accountId, chatId, message) {
    const client = this.getClient(accountId);
    
    if (!client) {
      throw new Error(`客户端不存在: ${accountId}`);
    }

    if (!this.isClientReady(accountId)) {
      throw new Error(`客户端未就绪: ${accountId}`);
    }

    try {
      console.log(`📤 [${accountId}] 发送消息到: ${chatId}`);
      const msg = await client.sendMessage(chatId, message);
      
      return {
        success: true,
        messageId: msg.id._serialized,
        timestamp: msg.timestamp
      };
    } catch (error) {
      console.error(`❌ [${accountId}] 发送失败:`, error);
      throw error;
    }
  }

  /**
   * 发送媒体消息
   */
  async sendMedia(accountId, chatId, media, options = {}) {
    const client = this.getClient(accountId);
    
    if (!client) {
      throw new Error(`客户端不存在: ${accountId}`);
    }

    if (!this.isClientReady(accountId)) {
      throw new Error(`客户端未就绪: ${accountId}`);
    }

    try {
      // 🎨 判断是否为 Sticker 类型
      const isSticker = options.sendMediaAsSticker || options.asSticker;
      const logType = isSticker ? '贴纸' : '媒体';
      
      console.log(`📤 [${accountId}] 发送${logType}到: ${chatId}`);
      
      let messageMedia;
      
      // 如果是 URL
      if (media.startsWith('http://') || media.startsWith('https://')) {
        messageMedia = await MessageMedia.fromUrl(media);
      }
      // 如果是本地文件路径
      else if (fs.existsSync(media)) {
        messageMedia = MessageMedia.fromFilePath(media);
      }
      // 🎨 如果是 Base64（处理 data:image 格式）
      else if (media.startsWith('data:')) {
        // 提取 MIME 类型和 base64 数据
        const matches = media.match(/^data:([^;]+);base64,(.+)$/);
        if (matches) {
          const mimetype = matches[1];
          const base64Data = matches[2];
          messageMedia = new MessageMedia(
            mimetype,
            base64Data,
            options.filename || (isSticker ? 'sticker.webp' : 'file')
          );
        } else {
          throw new Error('无效的 Base64 格式');
        }
      }
      // 纯 Base64（无 data: 前缀）
      else {
        messageMedia = new MessageMedia(
          options.mimetype || (isSticker ? 'image/webp' : 'image/jpeg'),
          media,
          options.filename || (isSticker ? 'sticker.webp' : 'file')
        );
      }

      // 🎨 发送消息（Sticker 需要特殊参数）
      const sendOptions = isSticker 
        ? { ...options, sendMediaAsSticker: true }
        : options;
      
      const msg = await client.sendMessage(chatId, messageMedia, sendOptions);
      
      console.log(`✅ [${accountId}] ${logType}发送成功`);
      
      return {
        success: true,
        messageId: msg.id._serialized,
        timestamp: msg.timestamp
      };
    } catch (error) {
      console.error(`❌ [${accountId}] 媒体发送失败:`, error);
      throw error;
    }
  }

  /**
   * 检查号码是否注册 WhatsApp
   */
  async isRegisteredUser(accountId, phoneNumber) {
    const client = this.getClient(accountId);
    
    if (!client || !this.isClientReady(accountId)) {
      throw new Error(`客户端未就绪: ${accountId}`);
    }

    try {
      // 格式化号码（添加 @c.us）
      const chatId = phoneNumber.includes('@') ? phoneNumber : `${phoneNumber}@c.us`;
      const isRegistered = await client.isRegisteredUser(chatId);
      
      return {
        success: true,
        phoneNumber,
        isRegistered
      };
    } catch (error) {
      console.error(`❌ [${accountId}] 号码检查失败:`, error);
      return {
        success: false,
        phoneNumber,
        isRegistered: false,
        error: error.message
      };
    }
  }

  /**
   * 获取聊天列表
   */
  async getChats(accountId) {
    const client = this.getClient(accountId);
    
    if (!client || !this.isClientReady(accountId)) {
      throw new Error(`客户端未就绪: ${accountId}`);
    }

    try {
      const chats = await client.getChats();
      return chats.map(chat => ({
        id: chat.id._serialized,
        name: chat.name,
        isGroup: chat.isGroup,
        unreadCount: chat.unreadCount,
        timestamp: chat.timestamp
      }));
    } catch (error) {
      console.error(`❌ [${accountId}] 获取聊天列表失败:`, error);
      throw error;
    }
  }

  /**
   * 登出账号
   */
  async logout(accountId) {
    const client = this.getClient(accountId);
    
    if (!client) {
      return { success: false, message: '客户端不存在' };
    }

    try {
      console.log(`🚪 [${accountId}] 登出中...`);
      await client.logout();
      
      console.log(`✅ [${accountId}] 登出成功`);
      return { success: true };
    } catch (error) {
      console.error(`❌ [${accountId}] 登出失败:`, error);
      return { success: false, message: error.message };
    }
  }

  /**
   * 销毁客户端
   */
  async destroyClient(accountId) {
    const clientData = this.clients.get(accountId);
    
    if (!clientData) {
      console.log(`⚠️ [${accountId}] 客户端不存在，无需销毁`);
      return { success: true };
    }

    try {
      console.log(`🗑️ [${accountId}] 销毁客户端中...`);
      
      const { client } = clientData;
      
      // 移除所有监听器
      client.removeAllListeners();
      
      // 销毁客户端
      await client.destroy();
      
      // 从管理器中移除
      this.clients.delete(accountId);
      
      console.log(`✅ [${accountId}] 客户端已销毁`);
      
      this.sendToRenderer('whatsapp-client-destroyed', { accountId });
      
      return { success: true };
    } catch (error) {
      console.error(`❌ [${accountId}] 销毁失败:`, error);
      return { success: false, message: error.message };
    }
  }

  /**
   * 销毁所有客户端
   */
  async destroyAllClients() {
    console.log('\n========== 销毁所有客户端 ==========');
    
    const accountIds = Array.from(this.clients.keys());
    
    for (const accountId of accountIds) {
      await this.destroyClient(accountId);
    }
    
    console.log(`✅ 所有客户端已销毁`);
    console.log(`=====================================\n`);
  }

  /**
   * 重启客户端
   */
  async restartClient(accountId) {
    console.log(`🔄 [${accountId}] 重启客户端...`);
    
    const clientData = this.clients.get(accountId);
    if (!clientData) {
      throw new Error(`客户端不存在: ${accountId}`);
    }

    const accountName = clientData.accountName;
    
    // 销毁现有客户端
    await this.destroyClient(accountId);
    
    // 等待一下
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // 重新初始化
    return await this.initializeClient(accountId, accountName);
  }
}

// 创建单例
const clientManager = new WhatsAppClientManager();

module.exports = clientManager;

