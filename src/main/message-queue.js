/**
 * 消息队列系统
 * 防止发送过快导致封号
 */

const EventEmitter = require('events');

class MessageQueue extends EventEmitter {
  constructor(options = {}) {
    super();
    
    // 配置选项
    this.config = {
      // 每条消息间隔（毫秒）
      messageInterval: options.messageInterval || 3000,
      
      // 每批消息数量
      batchSize: options.batchSize || 50,
      
      // 批次间休息时间（毫秒）
      batchRestTime: options.batchRestTime || 300000, // 5分钟
      
      // 每个账号每分钟最大发送数
      maxMessagesPerMinute: options.maxMessagesPerMinute || 20,
      
      // 是否启用智能延迟（随机化间隔）
      smartDelay: options.smartDelay !== false,
      
      // 智能延迟范围（毫秒）
      smartDelayMin: options.smartDelayMin || 2000,
      smartDelayMax: options.smartDelayMax || 5000,
      
      // 最大重试次数
      maxRetries: options.maxRetries || 3,
      
      // 重试延迟（毫秒）
      retryDelay: options.retryDelay || 10000
    };
    
    // 队列状态
    this.queue = [];
    this.isProcessing = false;
    this.isPaused = false;
    this.stopRequested = false;
    
    // 统计信息
    this.stats = {
      total: 0,
      sent: 0,
      failed: 0,
      pending: 0,
      startTime: null,
      lastSentTime: null
    };
    
    // 账号发送记录（用于限流）
    this.accountStats = new Map(); // accountId -> { count, window, lastReset }
    
    console.log('📬 消息队列系统已初始化');
    console.log('⚙️ 配置:', this.config);
  }

  /**
   * 更新配置
   */
  updateConfig(newConfig) {
    this.config = { ...this.config, ...newConfig };
    console.log('⚙️ 配置已更新:', this.config);
    this.emit('config-updated', this.config);
  }

  /**
   * 添加消息到队列
   */
  enqueue(message) {
    const queueItem = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      accountId: message.accountId,
      chatId: message.chatId,
      content: message.content,
      type: message.type || 'text',
      options: message.options || {},
      priority: message.priority || 0,
      retries: 0,
      maxRetries: message.maxRetries || this.config.maxRetries,
      addedAt: Date.now(),
      status: 'pending',
      metadata: message.metadata || {}
    };

    this.queue.push(queueItem);
    this.stats.total++;
    this.stats.pending++;

    console.log(`📝 消息已加入队列: ${queueItem.id} (队列长度: ${this.queue.length})`);
    
    this.emit('enqueued', queueItem);

    // 如果不在处理中，开始处理
    if (!this.isProcessing && !this.isPaused) {
      this.startProcessing();
    }

    return queueItem.id;
  }

  /**
   * 批量添加消息
   */
  enqueueBatch(messages) {
    const ids = messages.map(msg => this.enqueue(msg));
    console.log(`📝 批量添加 ${ids.length} 条消息到队列`);
    return ids;
  }

  /**
   * 开始处理队列
   */
  async startProcessing() {
    if (this.isProcessing) {
      console.log('⚠️ 队列已在处理中');
      return;
    }

    this.isProcessing = true;
    this.stopRequested = false;
    this.stats.startTime = Date.now();

    console.log('\n========== 开始处理消息队列 ==========');
    console.log(`队列长度: ${this.queue.length}`);
    console.log(`=======================================\n`);

    this.emit('processing-started');

    try {
      await this.processQueue();
    } catch (error) {
      console.error('❌ 队列处理错误:', error);
      this.emit('error', error);
    } finally {
      this.isProcessing = false;
      this.emit('processing-stopped');
      
      console.log('\n========== 队列处理完成 ==========');
      console.log(`总计: ${this.stats.total}`);
      console.log(`成功: ${this.stats.sent}`);
      console.log(`失败: ${this.stats.failed}`);
      console.log(`待发: ${this.stats.pending}`);
      console.log(`====================================\n`);
    }
  }

  /**
   * 处理队列
   */
  async processQueue() {
    let batchCount = 0;

    while (this.queue.length > 0 && !this.stopRequested) {
      // 检查是否暂停
      if (this.isPaused) {
        console.log('⏸️ 队列已暂停');
        await this.waitForResume();
      }

      // 获取下一条消息（按优先级排序）
      this.queue.sort((a, b) => b.priority - a.priority);
      const item = this.queue.shift();

      if (!item) continue;

      // 更新统计
      this.stats.pending--;

      console.log(`\n📤 处理消息: ${item.id}`);
      console.log(`   账号: ${item.accountId}`);
      console.log(`   目标: ${item.chatId}`);
      console.log(`   类型: ${item.type}`);
      console.log(`   重试: ${item.retries}/${item.maxRetries}`);

      // 检查账号限流
      if (!this.checkRateLimit(item.accountId)) {
        console.log(`⚠️ 账号 ${item.accountId} 超过限流，延迟处理`);
        
        // 重新加入队列
        this.queue.unshift(item);
        this.stats.pending++;
        
        // 等待一段时间
        await this.sleep(10000);
        continue;
      }

      // 发送消息
      const result = await this.sendMessage(item);

      if (result.success) {
        // 发送成功
        item.status = 'sent';
        item.sentAt = Date.now();
        item.messageId = result.messageId;
        
        this.stats.sent++;
        this.stats.lastSentTime = Date.now();
        
        console.log(`✅ 消息发送成功: ${item.id}`);
        this.emit('message-sent', item, result);
        
        // 记录账号发送统计
        this.recordAccountSend(item.accountId);
        
        // 批次计数
        batchCount++;
        
        // 检查是否需要批次休息
        if (this.config.batchSize > 0 && batchCount >= this.config.batchSize) {
          console.log(`\n⏳ 已发送 ${batchCount} 条消息，休息 ${this.config.batchRestTime / 1000} 秒...`);
          this.emit('batch-rest', { batchCount, restTime: this.config.batchRestTime });
          
          await this.sleep(this.config.batchRestTime);
          batchCount = 0;
        }
        
        // 消息间隔
        const delay = this.config.smartDelay 
          ? this.getSmartDelay() 
          : this.config.messageInterval;
        
        console.log(`⏱️ 等待 ${delay / 1000} 秒后发送下一条...`);
        await this.sleep(delay);
        
      } else {
        // 发送失败
        item.retries++;
        
        if (item.retries < item.maxRetries) {
          // 重新加入队列
          console.log(`⚠️ 消息发送失败，将重试: ${item.id} (${item.retries}/${item.maxRetries})`);
          
          item.status = 'retrying';
          item.lastError = result.error;
          
          // 降低优先级并重新加入队列
          item.priority -= 1;
          this.queue.push(item);
          this.stats.pending++;
          
          this.emit('message-retry', item, result);
          
          // 等待重试延迟
          await this.sleep(this.config.retryDelay);
          
        } else {
          // 超过重试次数
          console.error(`❌ 消息发送失败（已达最大重试次数）: ${item.id}`);
          
          item.status = 'failed';
          item.failedAt = Date.now();
          item.lastError = result.error;
          
          this.stats.failed++;
          
          this.emit('message-failed', item, result);
        }
      }
    }
  }

  /**
   * 发送消息（实际发送逻辑）
   */
  async sendMessage(item) {
    try {
      this.emit('message-sending', item);
      
      // 获取客户端管理器
      const clientManager = require('./whatsapp-client-manager');
      
      let result;
      
      if (item.type === 'text') {
        // 发送文本消息
        result = await clientManager.sendMessage(
          item.accountId,
          item.chatId,
          item.content
        );
      } else if (item.type === 'media') {
        // 发送媒体消息
        result = await clientManager.sendMedia(
          item.accountId,
          item.chatId,
          item.content,
          item.options
        );
      } else {
        throw new Error(`不支持的消息类型: ${item.type}`);
      }
      
      return {
        success: true,
        messageId: result.messageId,
        timestamp: result.timestamp
      };
      
    } catch (error) {
      console.error(`❌ 发送消息失败:`, error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 智能延迟（随机化间隔，更像真人）
   */
  getSmartDelay() {
    const min = this.config.smartDelayMin;
    const max = this.config.smartDelayMax;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * 检查账号限流
   */
  checkRateLimit(accountId) {
    const now = Date.now();
    const windowMs = 60000; // 1分钟窗口
    
    if (!this.accountStats.has(accountId)) {
      this.accountStats.set(accountId, {
        count: 0,
        lastReset: now
      });
    }
    
    const stats = this.accountStats.get(accountId);
    
    // 检查是否需要重置窗口
    if (now - stats.lastReset >= windowMs) {
      stats.count = 0;
      stats.lastReset = now;
    }
    
    // 检查是否超过限制
    if (stats.count >= this.config.maxMessagesPerMinute) {
      return false;
    }
    
    return true;
  }

  /**
   * 记录账号发送统计
   */
  recordAccountSend(accountId) {
    const stats = this.accountStats.get(accountId);
    if (stats) {
      stats.count++;
    }
  }

  /**
   * 暂停队列
   */
  pause() {
    if (this.isPaused) {
      console.log('⚠️ 队列已经暂停');
      return;
    }
    
    this.isPaused = true;
    console.log('⏸️ 队列已暂停');
    this.emit('paused');
  }

  /**
   * 恢复队列
   */
  resume() {
    if (!this.isPaused) {
      console.log('⚠️ 队列未暂停');
      return;
    }
    
    this.isPaused = false;
    console.log('▶️ 队列已恢复');
    this.emit('resumed');
  }

  /**
   * 停止队列
   */
  stop() {
    this.stopRequested = true;
    console.log('🛑 队列停止请求已发送');
    this.emit('stop-requested');
  }

  /**
   * 清空队列
   */
  clear() {
    const count = this.queue.length;
    this.queue = [];
    this.stats.pending = 0;
    
    console.log(`🗑️ 队列已清空 (${count} 条消息)`);
    this.emit('cleared', count);
  }

  /**
   * 获取队列状态
   */
  getStatus() {
    return {
      isProcessing: this.isProcessing,
      isPaused: this.isPaused,
      queueLength: this.queue.length,
      stats: { ...this.stats },
      config: { ...this.config }
    };
  }

  /**
   * 获取队列中的消息
   */
  getQueue() {
    return [...this.queue];
  }

  /**
   * 等待恢复
   */
  waitForResume() {
    return new Promise((resolve) => {
      const check = () => {
        if (!this.isPaused) {
          resolve();
        } else {
          setTimeout(check, 100);
        }
      };
      check();
    });
  }

  /**
   * 睡眠函数
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 重置统计
   */
  resetStats() {
    this.stats = {
      total: 0,
      sent: 0,
      failed: 0,
      pending: this.queue.length,
      startTime: null,
      lastSentTime: null
    };
    
    this.accountStats.clear();
    
    console.log('📊 统计已重置');
    this.emit('stats-reset');
  }
}

module.exports = MessageQueue;

