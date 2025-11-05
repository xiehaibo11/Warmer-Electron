/**
 * 消息状态追踪系统
 * 追踪消息的发送状态（已发送、已送达、已读）
 */

const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');

class MessageStatusTracker extends EventEmitter {
  constructor() {
    super();
    
    // 消息状态存储
    this.messages = new Map(); // messageId -> messageData
    
    // 会话状态存储
    this.campaigns = new Map(); // campaignId -> campaignData
    
    // 统计信息
    this.stats = {
      total: 0,
      pending: 0,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      error: 0
    };
    
    console.log('📊 消息状态追踪系统已初始化');
  }

  /**
   * 创建新的活动（Campaign）
   */
  createCampaign(campaignData) {
    const campaign = {
      id: campaignData.id || `campaign_${Date.now()}`,
      name: campaignData.name || '未命名活动',
      accountId: campaignData.accountId,
      accountName: campaignData.accountName,
      totalContacts: campaignData.totalContacts || 0,
      createdAt: Date.now(),
      startedAt: null,
      completedAt: null,
      status: 'created',
      messages: [],
      stats: {
        total: 0,
        pending: 0,
        sent: 0,
        delivered: 0,
        read: 0,
        failed: 0,
        error: 0
      },
      metadata: campaignData.metadata || {}
    };
    
    this.campaigns.set(campaign.id, campaign);
    
    console.log(`📋 活动已创建: ${campaign.name} (${campaign.id})`);
    this.emit('campaign-created', campaign);
    
    return campaign;
  }

  /**
   * 开始活动
   */
  startCampaign(campaignId) {
    const campaign = this.campaigns.get(campaignId);
    
    if (!campaign) {
      throw new Error(`活动不存在: ${campaignId}`);
    }
    
    campaign.startedAt = Date.now();
    campaign.status = 'running';
    
    console.log(`▶️ 活动已开始: ${campaign.name}`);
    this.emit('campaign-started', campaign);
  }

  /**
   * 完成活动
   */
  completeCampaign(campaignId) {
    const campaign = this.campaigns.get(campaignId);
    
    if (!campaign) {
      throw new Error(`活动不存在: ${campaignId}`);
    }
    
    campaign.completedAt = Date.now();
    campaign.status = 'completed';
    
    const duration = campaign.completedAt - campaign.startedAt;
    const durationMin = Math.floor(duration / 60000);
    
    console.log(`✅ 活动已完成: ${campaign.name} (耗时: ${durationMin}分钟)`);
    this.emit('campaign-completed', campaign);
    
    return campaign;
  }

  /**
   * 添加消息追踪
   */
  trackMessage(messageData) {
    const message = {
      id: messageData.queueId || `msg_${Date.now()}`,
      messageId: messageData.messageId, // WhatsApp 消息 ID
      campaignId: messageData.campaignId,
      accountId: messageData.accountId,
      chatId: messageData.chatId,
      phoneNumber: messageData.phoneNumber,
      contactName: messageData.contactName || '',
      content: messageData.content,
      type: messageData.type || 'text',
      status: 'pending',
      createdAt: Date.now(),
      sentAt: null,
      deliveredAt: null,
      readAt: null,
      failedAt: null,
      error: null,
      ack: -1,
      metadata: messageData.metadata || {}
    };
    
    this.messages.set(message.id, message);
    
    // 更新活动统计
    if (message.campaignId) {
      const campaign = this.campaigns.get(message.campaignId);
      if (campaign) {
        campaign.messages.push(message.id);
        campaign.stats.total++;
        campaign.stats.pending++;
      }
    }
    
    // 更新全局统计
    this.stats.total++;
    this.stats.pending++;
    
    console.log(`📝 消息已追踪: ${message.id} -> ${message.chatId}`);
    this.emit('message-tracked', message);
    
    return message.id;
  }

  /**
   * 更新消息状态（发送成功）
   */
  updateMessageSent(queueId, whatsappMessageId, timestamp) {
    const message = this.messages.get(queueId);
    
    if (!message) {
      console.warn(`⚠️ 消息不存在: ${queueId}`);
      return;
    }
    
    // 更新消息
    message.status = 'sent';
    message.messageId = whatsappMessageId;
    message.sentAt = timestamp || Date.now();
    message.ack = 1;
    
    // 更新活动统计
    if (message.campaignId) {
      const campaign = this.campaigns.get(message.campaignId);
      if (campaign) {
        campaign.stats.pending--;
        campaign.stats.sent++;
      }
    }
    
    // 更新全局统计
    this.stats.pending--;
    this.stats.sent++;
    
    console.log(`✅ 消息已发送: ${queueId} (${whatsappMessageId})`);
    this.emit('message-sent', message);
    
    return message;
  }

  /**
   * 更新消息状态（已送达）
   */
  updateMessageDelivered(whatsappMessageId, timestamp) {
    // 查找消息
    const message = this.findMessageByWhatsAppId(whatsappMessageId);
    
    if (!message) {
      console.warn(`⚠️ 消息不存在: ${whatsappMessageId}`);
      return;
    }
    
    // 更新消息
    message.status = 'delivered';
    message.deliveredAt = timestamp || Date.now();
    message.ack = 2;
    
    // 更新活动统计
    if (message.campaignId) {
      const campaign = this.campaigns.get(message.campaignId);
      if (campaign) {
        campaign.stats.sent--;
        campaign.stats.delivered++;
      }
    }
    
    // 更新全局统计
    this.stats.sent--;
    this.stats.delivered++;
    
    console.log(`📬 消息已送达: ${whatsappMessageId}`);
    this.emit('message-delivered', message);
    
    return message;
  }

  /**
   * 更新消息状态（已读）
   */
  updateMessageRead(whatsappMessageId, timestamp) {
    // 查找消息
    const message = this.findMessageByWhatsAppId(whatsappMessageId);
    
    if (!message) {
      console.warn(`⚠️ 消息不存在: ${whatsappMessageId}`);
      return;
    }
    
    // 更新消息
    message.status = 'read';
    message.readAt = timestamp || Date.now();
    message.ack = 3;
    
    // 更新活动统计
    if (message.campaignId) {
      const campaign = this.campaigns.get(message.campaignId);
      if (campaign) {
        campaign.stats.delivered--;
        campaign.stats.read++;
      }
    }
    
    // 更新全局统计
    this.stats.delivered--;
    this.stats.read++;
    
    console.log(`👁️ 消息已读: ${whatsappMessageId}`);
    this.emit('message-read', message);
    
    return message;
  }

  /**
   * 更新消息状态（发送失败）
   */
  updateMessageFailed(queueId, error) {
    const message = this.messages.get(queueId);
    
    if (!message) {
      console.warn(`⚠️ 消息不存在: ${queueId}`);
      return;
    }
    
    // 更新消息
    message.status = 'failed';
    message.failedAt = Date.now();
    message.error = error;
    message.ack = -1;
    
    // 更新活动统计
    if (message.campaignId) {
      const campaign = this.campaigns.get(message.campaignId);
      if (campaign) {
        campaign.stats.pending--;
        campaign.stats.failed++;
      }
    }
    
    // 更新全局统计
    this.stats.pending--;
    this.stats.failed++;
    
    console.error(`❌ 消息发送失败: ${queueId} - ${error}`);
    this.emit('message-failed', message);
    
    return message;
  }

  /**
   * 更新消息 ACK 状态
   */
  updateMessageAck(whatsappMessageId, ack, timestamp) {
    // 查找消息
    const message = this.findMessageByWhatsAppId(whatsappMessageId);
    
    if (!message) {
      return;
    }
    
    const oldAck = message.ack;
    message.ack = ack;
    
    /*
      ACK 值:
      -1: 错误
       0: 待发送
       1: 已发送到服务器
       2: 已送达设备
       3: 已读
       4: 已播放（语音/视频）
    */
    
    switch (ack) {
      case 1:
        if (oldAck < 1) {
          this.updateMessageSent(message.id, whatsappMessageId, timestamp);
        }
        break;
      case 2:
        if (oldAck < 2) {
          this.updateMessageDelivered(whatsappMessageId, timestamp);
        }
        break;
      case 3:
      case 4:
        if (oldAck < 3) {
          this.updateMessageRead(whatsappMessageId, timestamp);
        }
        break;
      case -1:
        this.updateMessageFailed(message.id, '发送错误');
        break;
    }
  }

  /**
   * 通过 WhatsApp 消息 ID 查找消息
   */
  findMessageByWhatsAppId(whatsappMessageId) {
    for (const [id, message] of this.messages.entries()) {
      if (message.messageId === whatsappMessageId) {
        return message;
      }
    }
    return null;
  }

  /**
   * 获取消息状态
   */
  getMessageStatus(queueId) {
    return this.messages.get(queueId);
  }

  /**
   * 获取活动状态
   */
  getCampaignStatus(campaignId) {
    const campaign = this.campaigns.get(campaignId);
    
    if (!campaign) {
      return null;
    }
    
    return {
      ...campaign,
      messages: campaign.messages.map(msgId => this.messages.get(msgId))
    };
  }

  /**
   * 获取活动报告
   */
  getCampaignReport(campaignId) {
    const campaign = this.campaigns.get(campaignId);
    
    if (!campaign) {
      return null;
    }
    
    const messages = campaign.messages.map(msgId => this.messages.get(msgId));
    
    // 计算统计
    const stats = {
      total: campaign.stats.total,
      pending: 0,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      error: 0
    };
    
    messages.forEach(msg => {
      if (msg) {
        stats[msg.status]++;
      }
    });
    
    // 计算率
    const rates = {
      sentRate: stats.total > 0 ? (stats.sent / stats.total * 100).toFixed(2) : 0,
      deliveredRate: stats.sent > 0 ? (stats.delivered / stats.sent * 100).toFixed(2) : 0,
      readRate: stats.delivered > 0 ? (stats.read / stats.delivered * 100).toFixed(2) : 0,
      failedRate: stats.total > 0 ? (stats.failed / stats.total * 100).toFixed(2) : 0
    };
    
    // 计算时间
    const duration = campaign.completedAt 
      ? campaign.completedAt - campaign.startedAt 
      : Date.now() - campaign.startedAt;
    
    const durationMin = Math.floor(duration / 60000);
    const avgTimePerMessage = stats.sent > 0 ? duration / stats.sent : 0;
    
    return {
      campaign: {
        id: campaign.id,
        name: campaign.name,
        accountId: campaign.accountId,
        accountName: campaign.accountName,
        status: campaign.status,
        createdAt: campaign.createdAt,
        startedAt: campaign.startedAt,
        completedAt: campaign.completedAt,
        duration: duration,
        durationMin: durationMin
      },
      stats,
      rates,
      performance: {
        avgTimePerMessage: Math.floor(avgTimePerMessage),
        messagesPerMinute: durationMin > 0 ? (stats.sent / durationMin).toFixed(2) : 0
      },
      messages: messages.map(msg => ({
        id: msg.id,
        phoneNumber: msg.phoneNumber,
        contactName: msg.contactName,
        status: msg.status,
        sentAt: msg.sentAt,
        deliveredAt: msg.deliveredAt,
        readAt: msg.readAt,
        failedAt: msg.failedAt,
        error: msg.error
      }))
    };
  }

  /**
   * 获取所有活动
   */
  getAllCampaigns() {
    return Array.from(this.campaigns.values());
  }

  /**
   * 获取全局统计
   */
  getGlobalStats() {
    return { ...this.stats };
  }

  /**
   * 导出活动报告到 JSON
   */
  exportCampaignReport(campaignId, filePath) {
    const report = this.getCampaignReport(campaignId);
    
    if (!report) {
      throw new Error(`活动不存在: ${campaignId}`);
    }
    
    fs.writeFileSync(filePath, JSON.stringify(report, null, 2));
    console.log(`📄 报告已导出: ${filePath}`);
    
    return filePath;
  }

  /**
   * 导出活动报告到 CSV
   */
  exportCampaignReportCSV(campaignId, filePath) {
    const report = this.getCampaignReport(campaignId);
    
    if (!report) {
      throw new Error(`活动不存在: ${campaignId}`);
    }
    
    // CSV 表头
    const headers = [
      '消息ID',
      '电话号码',
      '联系人姓名',
      '状态',
      '发送时间',
      '送达时间',
      '已读时间',
      '失败时间',
      '错误信息'
    ];
    
    // CSV 数据
    const rows = report.messages.map(msg => [
      msg.id,
      msg.phoneNumber,
      msg.contactName || '',
      msg.status,
      msg.sentAt ? new Date(msg.sentAt).toLocaleString() : '',
      msg.deliveredAt ? new Date(msg.deliveredAt).toLocaleString() : '',
      msg.readAt ? new Date(msg.readAt).toLocaleString() : '',
      msg.failedAt ? new Date(msg.failedAt).toLocaleString() : '',
      msg.error || ''
    ]);
    
    // 生成 CSV 内容
    const csv = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');
    
    fs.writeFileSync(filePath, '\ufeff' + csv); // 添加 BOM 以支持 Excel 中文
    console.log(`📄 CSV 报告已导出: ${filePath}`);
    
    return filePath;
  }

  /**
   * 清理旧数据
   */
  cleanup(olderThanDays = 30) {
    const cutoffTime = Date.now() - (olderThanDays * 24 * 60 * 60 * 1000);
    let cleanedMessages = 0;
    let cleanedCampaigns = 0;
    
    // 清理旧消息
    for (const [id, message] of this.messages.entries()) {
      if (message.createdAt < cutoffTime) {
        this.messages.delete(id);
        cleanedMessages++;
      }
    }
    
    // 清理旧活动
    for (const [id, campaign] of this.campaigns.entries()) {
      if (campaign.createdAt < cutoffTime) {
        this.campaigns.delete(id);
        cleanedCampaigns++;
      }
    }
    
    console.log(`🗑️ 清理完成: ${cleanedMessages} 条消息, ${cleanedCampaigns} 个活动`);
    
    return { cleanedMessages, cleanedCampaigns };
  }

  /**
   * 重置追踪器
   */
  reset() {
    this.messages.clear();
    this.campaigns.clear();
    this.stats = {
      total: 0,
      pending: 0,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      error: 0
    };
    
    console.log('🔄 追踪器已重置');
    this.emit('reset');
  }
}

// 创建单例
const tracker = new MessageStatusTracker();

module.exports = tracker;

