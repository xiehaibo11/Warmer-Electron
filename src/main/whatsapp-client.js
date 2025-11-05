/**
 * WhatsApp Client Manager - 基于 whatsapp-web.js
 * 管理多个 WhatsApp 客户端实例
 */

const { Client, LocalAuth } = require('whatsapp-web.js');
const path = require('path');
const fs = require('fs');
const EventEmitter = require('events');

class WhatsAppClientManager extends EventEmitter {
  constructor() {
    super();
    this.clients = new Map(); // accountId -> Client instance
    this.authDir = path.join(__dirname, '../../.wwebjs_auth');
    this.initAuthDir();
  }

  /**
   * 初始化认证目录
   */
  initAuthDir() {
    if (!fs.existsSync(this.authDir)) {
      fs.mkdirSync(this.authDir, { recursive: true });
    }
  }

  /**
   * 创建或获取客户端
   * @param {string} accountId - 账号ID (如 "m1", "m2")
   * @param {Object} options - 配置选项
   * @returns {Client}
   */
  async createClient(accountId, options = {}) {
    // 如果客户端已存在，返回现有实例
    if (this.clients.has(accountId)) {
      console.log(`[WhatsApp客户端] 账号 ${accountId} 的客户端已存在`);
      return this.clients.get(accountId);
    }

    console.log(`[WhatsApp客户端] 为账号 ${accountId} 创建新客户端...`);

    const client = new Client({
      authStrategy: new LocalAuth({
        clientId: accountId,
        dataPath: this.authDir
      }),
      puppeteer: {
        headless: false, // 设为 true 可隐藏浏览器窗口
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu'
        ],
        ...options.puppeteer
      },
      // 自定义用户代理（可选）
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    });

    // ✅ 设置事件监听器
    this.setupClientEvents(client, accountId);

    // 保存客户端实例
    this.clients.set(accountId, client);

    return client;
  }

  /**
   * 设置客户端事件监听
   */
  setupClientEvents(client, accountId) {
    // QR 码生成
    client.on('qr', (qr) => {
      console.log(`[WhatsApp客户端] 账号 ${accountId} QR 码已生成`);
      this.emit('qr', { accountId, qr });
    });

    // 认证成功
    client.on('authenticated', () => {
      console.log(`[WhatsApp客户端] 账号 ${accountId} 认证成功`);
      this.emit('authenticated', { accountId });
    });

    // 客户端就绪
    client.on('ready', async () => {
      console.log(`[WhatsApp客户端] 账号 ${accountId} 已就绪`);
      
      // 获取账号信息
      const info = client.info;
      console.log(`[WhatsApp客户端] 账号信息:`, {
        wid: info.wid._serialized,
        pushname: info.pushname,
        platform: info.platform
      });

      this.emit('ready', { 
        accountId, 
        phone: info.wid.user,
        name: info.pushname 
      });
    });

    // 收到消息
    client.on('message', async (msg) => {
      this.emit('message', { accountId, message: msg });
    });

    // 消息已创建（发送）
    client.on('message_create', (msg) => {
      this.emit('message_create', { accountId, message: msg });
    });

    // 断开连接
    client.on('disconnected', (reason) => {
      console.log(`[WhatsApp客户端] 账号 ${accountId} 已断开:`, reason);
      this.emit('disconnected', { accountId, reason });
    });

    // 认证失败
    client.on('auth_failure', (msg) => {
      console.error(`[WhatsApp客户端] 账号 ${accountId} 认证失败:`, msg);
      this.emit('auth_failure', { accountId, message: msg });
    });

    // 加载中
    client.on('loading_screen', (percent, message) => {
      console.log(`[WhatsApp客户端] 账号 ${accountId} 加载中: ${percent}% - ${message}`);
    });
  }

  /**
   * 初始化客户端
   * @param {string} accountId 
   */
  async initializeClient(accountId) {
    const client = this.clients.get(accountId);
    if (!client) {
      throw new Error(`客户端 ${accountId} 不存在`);
    }

    console.log(`[WhatsApp客户端] 初始化账号 ${accountId}...`);
    await client.initialize();
  }

  /**
   * 发送文本消息
   * @param {string} accountId - 账号ID
   * @param {string} phoneNumber - 接收者号码（含国家码，如 60123456789）
   * @param {string} text - 消息内容
   * @returns {Promise<Object>}
   */
  async sendMessage(accountId, phoneNumber, text) {
    const client = this.clients.get(accountId);
    if (!client) {
      throw new Error(`客户端 ${accountId} 不存在`);
    }

    // 格式化号码
    const chatId = phoneNumber.includes('@') ? phoneNumber : `${phoneNumber}@c.us`;

    console.log(`[WhatsApp客户端] ${accountId} 发送消息到 ${chatId}: ${text.substring(0, 50)}...`);

    try {
      const result = await client.sendMessage(chatId, text);
      
      console.log(`[WhatsApp客户端] ✅ 消息发送成功，ID: ${result.id._serialized}`);
      
      return {
        success: true,
        messageId: result.id._serialized,
        timestamp: result.timestamp
      };
    } catch (error) {
      console.error(`[WhatsApp客户端] ❌ 发送失败:`, error.message);
      
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 检查号码是否注册 WhatsApp
   * @param {string} accountId 
   * @param {string} phoneNumber 
   * @returns {Promise<Object>}
   */
  async checkNumberExists(accountId, phoneNumber) {
    const client = this.clients.get(accountId);
    if (!client) {
      throw new Error(`客户端 ${accountId} 不存在`);
    }

    const chatId = phoneNumber.includes('@') ? phoneNumber : `${phoneNumber}@c.us`;

    try {
      const isRegistered = await client.isRegisteredUser(chatId);
      
      console.log(`[WhatsApp客户端] 号码 ${phoneNumber} ${isRegistered ? '✅ 已注册' : '❌ 未注册'}`);
      
      return {
        exists: isRegistered,
        phoneNumber: phoneNumber
      };
    } catch (error) {
      console.error(`[WhatsApp客户端] 检查号码失败:`, error.message);
      
      return {
        exists: false,
        error: error.message
      };
    }
  }

  /**
   * 发送媒体消息
   * @param {string} accountId 
   * @param {string} phoneNumber 
   * @param {Object} mediaOptions - { url, caption, filename }
   * @returns {Promise<Object>}
   */
  async sendMedia(accountId, phoneNumber, mediaOptions) {
    const client = this.clients.get(accountId);
    if (!client) {
      throw new Error(`客户端 ${accountId} 不存在`);
    }

    const chatId = phoneNumber.includes('@') ? phoneNumber : `${phoneNumber}@c.us`;
    const { MessageMedia } = require('whatsapp-web.js');

    try {
      // 从 URL 获取媒体
      const media = await MessageMedia.fromUrl(mediaOptions.url);
      
      const result = await client.sendMessage(chatId, media, {
        caption: mediaOptions.caption || '',
        ...(mediaOptions.filename && { sendMediaAsDocument: true, fileName: mediaOptions.filename })
      });

      console.log(`[WhatsApp客户端] ✅ 媒体消息发送成功`);

      return {
        success: true,
        messageId: result.id._serialized
      };
    } catch (error) {
      console.error(`[WhatsApp客户端] ❌ 发送媒体失败:`, error.message);
      
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 获取客户端状态
   * @param {string} accountId 
   * @returns {string} - 'CONNECTED', 'DISCONNECTED', 'NOT_FOUND'
   */
  getClientState(accountId) {
    const client = this.clients.get(accountId);
    if (!client) {
      return 'NOT_FOUND';
    }

    // 检查客户端是否已初始化和连接
    if (client.pupPage) {
      return 'CONNECTED';
    }

    return 'DISCONNECTED';
  }

  /**
   * 获取客户端信息
   * @param {string} accountId 
   * @returns {Object|null}
   */
  async getClientInfo(accountId) {
    const client = this.clients.get(accountId);
    if (!client) {
      return null;
    }

    try {
      const info = client.info;
      return {
        wid: info.wid._serialized,
        phone: info.wid.user,
        pushname: info.pushname,
        platform: info.platform,
        battery: info.battery,
        plugged: info.plugged
      };
    } catch (error) {
      console.error(`[WhatsApp客户端] 获取信息失败:`, error.message);
      return null;
    }
  }

  /**
   * 登出客户端
   * @param {string} accountId 
   */
  async logoutClient(accountId) {
    const client = this.clients.get(accountId);
    if (!client) {
      return false;
    }

    console.log(`[WhatsApp客户端] 登出账号 ${accountId}...`);

    try {
      await client.logout();
      this.clients.delete(accountId);
      
      console.log(`[WhatsApp客户端] ✅ 账号 ${accountId} 已登出`);
      return true;
    } catch (error) {
      console.error(`[WhatsApp客户端] 登出失败:`, error.message);
      return false;
    }
  }

  /**
   * 销毁客户端
   * @param {string} accountId 
   */
  async destroyClient(accountId) {
    const client = this.clients.get(accountId);
    if (!client) {
      return false;
    }

    console.log(`[WhatsApp客户端] 销毁账号 ${accountId}...`);

    try {
      await client.destroy();
      this.clients.delete(accountId);
      
      console.log(`[WhatsApp客户端] ✅ 账号 ${accountId} 已销毁`);
      return true;
    } catch (error) {
      console.error(`[WhatsApp客户端] 销毁失败:`, error.message);
      return false;
    }
  }

  /**
   * 获取所有客户端ID
   * @returns {string[]}
   */
  getAllClientIds() {
    return Array.from(this.clients.keys());
  }
}

// 创建单例
const clientManager = new WhatsAppClientManager();

module.exports = clientManager;

