class WarmerManager {
  constructor() {
    // 延迟获取 ipcRenderer，避免重复声明
    this.ipcRenderer = null;
    this.isRunning = false; // 运行状态
    this.accounts = []; // 账号列表
    this.validAccounts = []; // 有效账号（已登录且未封号）
    this.settings = {}; // 设置
    this.stats = new Map(); // 统计数据
    this.messageTemplates = []; // 消息模板
    this.msgIndex = 0; // 当前消息索引
    this.startTime = null; // 开始时间
    this.endTime = null; // 结束时间
    this.sessionStartEpoch = null; // 本次会话开始时间戳（用于“养号时长模式”）
    this.intervalTimer = null; // 间隔定时器
    this.nextActionAt = 0; // 下一次行动的预期时间戳（用于倒计时）
    this.webviewMap = new Map(); // WebView 映射 (accountId -> webview)
    this.statusMonitorTimers = new Map(); // 账号状态监控定时器 (accountId -> timer)
    this.allowedAccountIds = null; // 若设置，则仅这些账号参与养号
    // 统一模板模式，不再使用旧的配对列表

    // 养号时长模式：开关与秒数、倒计时定时器
    this.durationModeEnabled = false;
    this.durationSeconds = 0;
    this.durationCountdownTimer = null;
    this.durationControlsInjected = false;

    // 轮次调度（每个账号轮流做主动方）
    this.currentRoundIndex = 0; // 当前轮次的主动账号索引（0..n-1）
    this.currentTargetIndex = 0; // 当前轮次中，与第几个对方交互（0..others.length-1）
    this.lastNonTemplateAccountsCount = 0; // 记录参与账号数量变化以便复位

    // 模板行（优先使用设置中选择的模板行）
    this.templateLines = [];
    
    // 实时报告：订阅者与日志缓冲（用于 UI 展示）
    this.reportSubscribers = [];
    this.reportLogs = [];
    
    // 获取 ipcRenderer（仅在需要时）
    if (typeof window !== 'undefined' && window.require) {
      try {
        this.ipcRenderer = window.require('electron').ipcRenderer;
      } catch (e) {
        console.warn('无法获取 ipcRenderer');
      }
    }

    // 尝试在应用加载后注入“养号时长”控件（不依赖 init）
    // 一次性 + 有限重试，避免 React 尚未渲染导致选择器找不到
    try {
      let attemptCount = 0;
      const attemptInject = () => {
        // 始终以 DOM 真实存在性为准（避免标记为真但节点已被 React 移除）
        const present = !!document.querySelector('[data-role="warming-duration"]');
        if (!present) {
          try { this.injectDurationControls(); } catch (_) {}
        }
        if (!document.querySelector('[data-role="warming-duration"]') && attemptCount < 20) {
          attemptCount++;
          setTimeout(attemptInject, 300);
        }
      };
      setTimeout(attemptInject, 0);
      // 启动长期观察器，保证后续重渲染也能恢复控件
      setTimeout(() => { try { this.startDurationControlsWatcher(); } catch(_) {} }, 2000);
    } catch (_) {}
  }

  /**
   * 设置允许参与养号的账号 ID 列表
   * @param {Array<string>|Set<string>} ids
   */
  setAllowedAccountIds(ids) {
    if (!ids) {
      this.allowedAccountIds = null;
      return;
    }
    const set = ids instanceof Set ? ids : new Set(ids.map(String));
    this.allowedAccountIds = set;
  }

  /**
   * 订阅实时报告
   */
  onReport(handler) {
    if (typeof handler === 'function') {
      this.reportSubscribers.push(handler);
    }
  }

  /**
   * 取消订阅实时报告
   */
  offReport(handler) {
    this.reportSubscribers = this.reportSubscribers.filter(h => h !== handler);
  }

  /**
   * 清空实时报告日志缓存
   */
  clearReportLogs() {
    try {
      this.reportLogs = [];
    } catch(_) {}
  }

  /**
   * 分发实时报告条目
   */
  emitReport(entry) {
    try {
      // 缓存日志（最多 1000 条）
      this.reportLogs.push(entry);
      if (this.reportLogs.length > 1000) {
        this.reportLogs.shift();
      }
    } catch (_) {}
    for (const h of this.reportSubscribers) {
      try { h(entry); } catch (_) {}
    }
  }

  

  /**
   * 初始化
   */
  async init(accounts, settings, webviewMap) {
    this.accounts = accounts;
    this.settings = settings;
    // 默认开启自动回复，除非显式关闭
    if (!this.settings || typeof this.settings.autoReplyEnabled === 'undefined') {
      this.settings = { ...(this.settings || {}), autoReplyEnabled: true };
    } else {
      this.settings.autoReplyEnabled = !!this.settings.autoReplyEnabled;
    }
    // 默认开启 Enter 发送优先以降低点击延迟（可在设置中关闭）
    if (typeof this.settings.preferEnterSend === 'undefined') {
      this.settings.preferEnterSend = true;
    } else {
      this.settings.preferEnterSend = !!this.settings.preferEnterSend;
    }
    this.webviewMap = webviewMap || new Map();
    this.loadMessageTemplates();
    this.updateValidAccounts();
    this.initStats();

    // 尝试加载上次的进度
    await this.loadProgress();

    // 初始化“养号时长模式”默认值
    if (typeof this.settings.durationModeEnabled === 'boolean') {
      this.durationModeEnabled = !!this.settings.durationModeEnabled;
    } else {
      this.settings.durationModeEnabled = false;
      this.durationModeEnabled = false;
    }
    if (typeof this.settings.durationSeconds === 'number') {
      this.durationSeconds = Math.max(0, Math.floor(this.settings.durationSeconds));
    } else {
      this.settings.durationSeconds = 0;
      this.durationSeconds = 0;
    }

    // 注入 UI 控件（Time Interval 下方），延迟 0 以等待 SettingsPanel 渲染
    setTimeout(() => {
      try { this.injectDurationControls(); } catch (e) { console.warn('injectDurationControls 失败:', e); }
    }, 0);
  }

  /**
   * 保存进度到本地存储
   */
  async saveProgress() {
    try {
      const progressData = {
        msgIndex: this.msgIndex,
        currentRoundIndex: this.currentRoundIndex,
        currentTargetIndex: this.currentTargetIndex,
        startTime: this.startTime ? this.startTime.toISOString() : null,
        isRunning: this.isRunning,
        stats: Array.from(this.stats.entries()).map(([id, stat]) => ({
          accountId: id,
          ...stat,
          lastMessageTime: stat.lastMessageTime ? stat.lastMessageTime.toISOString() : null
        })),
        timestamp: new Date().toISOString()
      };

      // 保存到主进程
      if (this.ipcRenderer) {
        await this.ipcRenderer.invoke('save-warmer-progress', progressData);
        console.log(' 进度已保存');
      }

      return { success: true };
    } catch (error) {
      console.error('保存进度失败:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * 从本地存储加载进度
   */
  async loadProgress() {
    try {
      if (!this.ipcRenderer) {
        return { success: false, error: 'ipcRenderer_not_available' };
      }

      const progressData = await this.ipcRenderer.invoke('load-warmer-progress');
      
      if (progressData) {
        this.msgIndex = progressData.msgIndex || 0;
        this.currentRoundIndex = progressData.currentRoundIndex || 0;
        // 兼容旧字段
        this.currentTargetIndex = (typeof progressData.currentTargetIndex === 'number')
          ? progressData.currentTargetIndex
          : (progressData.currentOpponentIndex || 0);
        
        if (progressData.startTime) {
          this.startTime = new Date(progressData.startTime);
        }

        // 恢复统计数据
        if (progressData.stats && Array.isArray(progressData.stats)) {
          progressData.stats.forEach(stat => {
            const existing = this.stats.get(stat.accountId);
            if (existing) {
              existing.sent = stat.sent || 0;
              existing.received = stat.received || 0;
              existing.totalTime = stat.totalTime || 0;
              if (stat.lastMessageTime) {
                existing.lastMessageTime = new Date(stat.lastMessageTime);
              }
            }
          });
        }

        console.log(' 进度已加载', {
          msgIndex: this.msgIndex,
          currentRoundIndex: this.currentRoundIndex,
          currentTargetIndex: this.currentTargetIndex,
          timestamp: progressData.timestamp
        });

        return { success: true, data: progressData };
      } else {
        console.log(' 没有找到保存的进度，从头开始');
        this.msgIndex = 0;
        this.currentRoundIndex = 0;
        this.currentTargetIndex = 0;
        return { success: true, data: null };
      }
    } catch (error) {
      console.error('加载进度失败:', error);
      this.msgIndex = 0;
      this.currentRoundIndex = 0;
      this.currentTargetIndex = 0;
      return { success: false, error: error.message };
    }
  }

  /**
   * 清除保存的进度
   */
  async clearProgress() {
    try {
      if (this.ipcRenderer) {
        await this.ipcRenderer.invoke('clear-warmer-progress');
        console.log(' 进度已清除');
      }
      
      this.msgIndex = 0;
      this.currentRoundIndex = 0;
      this.currentTargetIndex = 0;
      
      return { success: true };
    } catch (error) {
      console.error('清除进度失败:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * 更新有效账号列表（已登录且有 WebView）
   */
  updateValidAccounts() {
    // 只包含状态为在线且有对应 WebView 的账号
    this.validAccounts = this.accounts.filter(account => {
      // 排除封禁账号
      if (account.status === 'banned') {
        console.log(` 跳过封禁账号: ${account.name || account.id}`);
        return false;
      }
      const onlineAndHasWebview = account.status === 'online' && this.webviewMap.has(account.id);
      if (!onlineAndHasWebview) return false;
      if (this.allowedAccountIds && this.allowedAccountIds.size > 0) {
        return this.allowedAccountIds.has(String(account.id));
      }
      return true;
    });
    console.log(`有效账号数量: ${this.validAccounts.length}/${this.accounts.length}`);
    console.log(`已注册 WebView: ${this.webviewMap.size} 个`);
    
    // 如果没有有效账号，给出提示
    if (this.validAccounts.length === 0 && this.accounts.length > 0) {
      console.warn(' 没有可用的账号：');
      console.warn('   - 请确保至少有一个账号已登录');
      console.warn('   - 请在左侧选中账号，等待 WhatsApp Web 加载完成');
    }
  }

  /**
   * 注册 WebView
   */
  registerWebview(accountId, webview) {
    this.webviewMap.set(accountId, webview);
    console.log(`注册 WebView: ${accountId}`);

    // 注册后立即启动该账号的二维码/封禁检测
    try {
      this.monitorAccountStatus(accountId, webview);
    } catch (e) {
      console.warn(` 启动账号 ${accountId} 状态监控失败:`, e);
    }
  }

  /**
   * 注销 WebView
   */
  unregisterWebview(accountId) {
    this.webviewMap.delete(accountId);
    console.log(`注销 WebView: ${accountId}`);

    // 清理该账号的监控定时器
    const t = this.statusMonitorTimers.get(accountId);
    if (t) {
      clearInterval(t);
      this.statusMonitorTimers.delete(accountId);
    }
  }

  /**
   * 加载消息模板 - 只加载 Warmer 类型的模板
   */
  loadMessageTemplates() {
    this.messageTemplates = [];
    this.templateLines = [];
    this.selectedTemplate = null;
    const idx = (this.settings && typeof this.settings.selectedTemplateIndex === 'number')
      ? this.settings.selectedTemplateIndex
      : null;
    
    const allTemplates = (this.settings && Array.isArray(this.settings.templates))
      ? this.settings.templates
      : [];
    const templates = allTemplates.filter(tpl => 
      !tpl.type || tpl.type === 'warmer'
    );

    if (idx != null && templates[idx]) {
      const template = templates[idx];
      
      if (typeof template === 'object' && template.message) {
        this.selectedTemplate = template;
        console.log(` 加载 Warmer 模板: ${template.name || `Template ${idx + 1}`}`);
        console.log(`   类型: ${template.messageType || 'Text'}`);
        if (template.mediaUrl) console.log(`   包含媒体: 是`);
        if (template.buttonItems && template.buttonItems.length > 0) {
          console.log(`   按钮数量: ${template.buttonItems.length}`);
        }
        
        const raw = String(template.message);
        const lines = raw
          .split(/\r?\n/)
          .map(s => s.trim())
          .filter(s => s.length > 0);
        this.templateLines = lines;
      } else {
        const raw = String(template);
        const lines = raw
          .split(/\r?\n/)
          .map(s => s.trim())
          .filter(s => s.length > 0);
        this.templateLines = lines;
        console.log(` 加载 Warmer 模板: Template ${idx + 1}`);
      }
      
      console.log(` 模板消息行数: ${this.templateLines.length}`);
    }

    // 如果没有可用模板，使用内置示例消息
    if (this.templateLines.length === 0) {
      this.messageTemplates = [
        'Hi! How are you today?',
        'Hey! What\'s up?',
        'I\'m doing great, thanks!',
        'How about you?',
        'Just finished work, feeling tired.',
        'Same here! Been a long day.',
        'Did you see the news today?',
        'Yeah, quite interesting!',
        'Want to grab coffee later?',
        'Sure! What time works for you?',
        'How about 3pm?',
        'Perfect! See you then.',
        'Have a great day!',
        'You too!',
        'Talk to you later.',
        'Bye!',
        'How\'s the weather over there?',
        'It\'s sunny and warm.',
        'Nice! It\'s raining here.',
        'Oh no! Stay dry!',
        'Thanks! Will do.',
        'What are your plans for the weekend?',
        'Not sure yet, might go hiking.',
        'That sounds fun!',
        'Yeah, I love the outdoors.',
        'Me too! Enjoy!',
        'Thanks! Have a good one.',
        'You too!',
        'Catch you later!',
        'Alright, bye!'
      ];
      console.log(` 未选择模板或模板为空，使用默认示例消息 ${this.messageTemplates.length} 条`);
    }
  }

  // 旧的配对与模板计划逻辑已移除；统一使用按轮主账号往返的模板模式

  /**
   * 初始化统计数据
   */
  initStats() {
    this.stats.clear();
    
    this.accounts.forEach(account => {
      this.stats.set(account.id, {
        sent: 0,
        received: 0,
        totalTime: 0,
        lastMessageTime: null
      });
    });
  }

  /**
   * 获取下一条消息（按顺序，不随机）
   */
  getNextMessage() {
    if (this.selectedTemplate && typeof this.selectedTemplate === 'object') {
      const pool = (this.templateLines && this.templateLines.length > 0)
        ? this.templateLines
        : this.messageTemplates;
      if (!pool || pool.length === 0) {
        return this.selectedTemplate;
      }
      const message = pool[this.msgIndex % pool.length];
      this.msgIndex = (this.msgIndex + 1) % pool.length;
      
      return {
        ...this.selectedTemplate,
        message: message
      };
    }
    
    const pool = (this.templateLines && this.templateLines.length > 0)
      ? this.templateLines
      : this.messageTemplates;
    if (!pool || pool.length === 0) {
      return 'Hello!';
    }
    const message = pool[this.msgIndex % pool.length];
    this.msgIndex = (this.msgIndex + 1) % pool.length;
    return message;
  }

  /**
   * 获取自动回复的消息：优先使用模板行，否则使用通用示例消息
   */
  getAutoReplyMessage(sender, receiver, originalMessage) {
    // 统一为按顺序取下一条模板/示例消息
    return this.getNextMessage();
  }

  /**
   * 获取随机间隔（毫秒）
   */
  getRandomInterval() {
    const { minInterval, maxInterval } = this.settings;
    const min = (minInterval || 120) * 1000;
    const max = (maxInterval || 180) * 1000;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * 检查是否在运行时段内
   */
  isWithinDuration() {
    const d = this.settings && this.settings.duration;
    if (!d || typeof d !== 'string') {
      return true; // 未设置时段则不限制
    }

    // 归一化字符串：去空格、中文全角符号转半角
    const toHalf = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFF10 + 0x30));
    const normalized = toHalf(String(d).replace(/\s+/g, '').replace(/[\uFF1A]/g, ':').replace(/[\u2013\u2014\uFF0D]/g, '-'));

    const parts = String(normalized).split('-').map(s => s.trim());
    if (parts.length !== 2) {
      console.warn(` 运行时段格式异常: ${d}`);
      return true; // 失败时放行，避免误停
    }

    const [startStr, endStr] = parts;
    const parseMinutes = (t) => {
      const [hStr, mStr] = String(t).split(':');
      const h = parseInt(hStr, 10);
      const m = parseInt(mStr, 10);
      if (Number.isNaN(h) || Number.isNaN(m)) return null;
      return h * 60 + m;
    };

    const startMinutes = parseMinutes(startStr);
    const endMinutes = parseMinutes(endStr);
    if (startMinutes == null || endMinutes == null) {
      console.warn(` 运行时段解析失败: ${d}`);
      return true; // 失败时放行
    }

    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    // 普通窗口（开始 <= 结束）
    if (startMinutes <= endMinutes) {
      const inside = currentMinutes >= startMinutes && currentMinutes <= endMinutes;
      if (!inside) {
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        console.log(`⏸ 不在运行时段内，当前 ${hh}:${mm}，窗口 ${startStr}-${endStr}`);
      }
      return inside;
    }

    // 跨午夜窗口（例如 21:00-04:00）
    const endOfDay = 23 * 60 + 59;
    const insideMidnight = (currentMinutes >= startMinutes && currentMinutes <= endOfDay) || (currentMinutes >= 0 && currentMinutes <= endMinutes);
    if (!insideMidnight) {
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      console.log(`⏸ 不在运行时段内（跨午夜），当前 ${hh}:${mm}，窗口 ${startStr}-${endStr}`);
    }
    return insideMidnight;
  }

  /**
   * 严格检查是否在运行时段内（秒级，结束时间为排除边界）
   */
  isWithinDurationStrict() {
    // 当“按时段自动启停”关闭时，不做时段限制
    if (!this.settings || !this.settings.autoScheduleEnabled) {
      return true;
    }
    const d = this.settings && this.settings.duration;
    if (!d || typeof d !== 'string') return true;

    const toHalf = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFF10 + 0x30));
    const normalized = toHalf(String(d).replace(/\s+/g, '').replace(/[\uFF1A]/g, ':').replace(/[\u2013\u2014\uFF0D]/g, '-'));

    const parts = String(normalized).split('-').map(s => s.trim());
    if (parts.length !== 2) return true;
    const [startStr, endStr] = parts;

    const parseSeconds = (t) => {
      const [hStr, mStr] = String(t).split(':');
      const h = parseInt(hStr, 10);
      const m = parseInt(mStr, 10);
      if (Number.isNaN(h) || Number.isNaN(m)) return null;
      return h * 3600 + m * 60; // 秒
    };

    const sSec = parseSeconds(startStr);
    const eSec = parseSeconds(endStr);
    if (sSec == null || eSec == null) return true;

    const now = new Date();
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

    if (sSec <= eSec) {
      // 普通窗口：开始<=结束，结束为排除边界
      const inside = nowSec >= sSec && nowSec < eSec;
      if (!inside) {
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        console.log(`⏸ 不在运行时段内（严格），当前 ${hh}:${mm}:${ss}，窗口 ${startStr}-${endStr}`);
      }
      return inside;
    }

    // 跨午夜窗口：例如 21:00-04:00
    const insideMidnight = (nowSec >= sSec) || (nowSec < eSec);
    if (!insideMidnight) {
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      console.log(`⏸ 不在运行时段内（跨午夜，严格），当前 ${hh}:${mm}:${ss}，窗口 ${startStr}-${endStr}`);
    }
    return insideMidnight;
  }

  /**
   * 计算当前窗口的结束时间（Epoch 毫秒）。
   * 若未设置或解析失败，返回当前时间。
   */
  getWindowEndEpochMs() {
    const d = this.settings && this.settings.duration;
    if (!d || typeof d !== 'string') return Date.now();

    const toHalf = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFF10 + 0x30));
    const normalized = toHalf(String(d).replace(/\s+/g, '').replace(/[\uFF1A]/g, ':').replace(/[\u2013\u2014\uFF0D]/g, '-'));
    const parts = String(normalized).split('-').map(s => s.trim());
    if (parts.length !== 2) return Date.now();
    const [startStr, endStr] = parts;

    const parseMinutes = (t) => {
      const [hStr, mStr] = String(t).split(':');
      const h = parseInt(hStr, 10);
      const m = parseInt(mStr, 10);
      if (Number.isNaN(h) || Number.isNaN(m)) return null;
      return { h, m };
    };

    const s = parseMinutes(startStr);
    const e = parseMinutes(endStr);
    if (!s || !e) return Date.now();

    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const sMin = s.h * 60 + s.m;
    const eMin = e.h * 60 + e.m;

    // 生成结束时间点
    const end = new Date(now.getTime());
    end.setSeconds(0);
    end.setMilliseconds(0);
    end.setHours(e.h, e.m, 0, 0);

    if (sMin <= eMin) {
      // 普通窗口：当处于窗口中时，结束为今日的 end；否则返回最接近的结束（今日/明日）
      if (nowMin < sMin) {
        // 还未到开始，结束应是今日 end（对等待时计算并无影响）
        return end.getTime();
      }
      if (nowMin >= eMin) {
        // 已过结束，则下一次结束是明天的 end
        end.setDate(end.getDate() + 1);
        return end.getTime();
      }
      return end.getTime();
    } else {
      // 跨午夜窗口：若当前 >= start，结束为明日 end；否则为今日 end
      if (nowMin >= sMin) {
        end.setDate(end.getDate() + 1);
        return end.getTime();
      }
      return end.getTime();
    }
  }

  /**
   * 将等待时间限制在当前窗口结束之前（避免越窗）
   */
  clampWaitToWindowEnd(ms) {
    // 当“按时段自动启停”关闭时，不限制等待时间
    if (!this.settings || !this.settings.autoScheduleEnabled) {
      return ms;
    }
    const endMs = this.getWindowEndEpochMs();
    const remain = endMs - Date.now();
    if (remain <= 0) return 0;
    if (ms > remain) return remain;
    return ms;
  }

  /**
   * 发送消息（通过 WebView）
   */
  /**
   * 检查 WebView 页面中 WhatsAppWarmer API 是否已就绪
   */
  async waitForWarmerApi(webview, maxRetries = 30, delayMs = 500) {
    for (let i = 0; i < maxRetries; i++) {
      try {
        const ready = await webview.executeJavaScript(`(function(){
          return !!(window.WhatsAppWarmer && typeof window.WhatsAppWarmer.sendMessage === 'function');
        })()`);
        if (ready) {
          return true;
        }
      } catch (e) {
        // 忽略单次检测错误，继续重试
      }
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
    return false;
  }

  /**
   * 采用注入脚本直接在 WebView 中输入并发送消息
   * TypingType removed, unified fallback used
   */
  async sendTemplateMessage(webview, template) {
    try {
      const messageType = template.messageType || 'Text';
      const text = template.message || '';

      console.log(`  模板类型: ${messageType}`);
      if (template.mediaUrl) console.log(`  媒体URL: ${template.mediaUrl.substring(0, 50)}...`);
      if (template.buttonItems && template.buttonItems.length > 0) {
        console.log(`  按钮数量: ${template.buttonItems.length}`);
      }

      // 构建发送数据
      const sendData = {
        type: messageType,
        text: text
      };

      // 添加媒体相关字段
      if (template.mediaUrl) {
        sendData.mediaUrl = template.mediaUrl;
        sendData.mediaFileName = template.mediaFileName || 'media.png';
        sendData.mediaCaption = template.mediaCaption || text;
      }

      // 添加按钮相关字段（虽然 WhatsApp Web 普通用户无法发送真正的按钮消息）
      if (template.buttonItems && template.buttonItems.length > 0) {
        sendData.buttons = template.buttonItems;
      }

      // 发送消息到 preload.js
      return new Promise((resolve) => {
        webview.send('wa-send-advanced', sendData);
        
        // 等待发送完成（根据消息类型设置不同的超时时间）
        const timeout = messageType.includes('Media') ? 5000 : 2000;
        
        setTimeout(() => {
          console.log(`  ✅ ${messageType} 消息已发送到 WebView`);
          resolve({ success: true });
        }, timeout);
      });

    } catch (error) {
      console.error('发送模板消息失败:', error);
      return { success: false, error: error.message };
    }
  }

  async typeAndSendViaInjection(webview, message, deadlineEpochMs = null) {
    try {
      const result = await webview.executeJavaScript(
        `(function(){
          try {
            const deadlineMs = ${typeof deadlineEpochMs === 'number' ? deadlineEpochMs : 'null'};
            const info = {};
            info.href = String(location.href);
            info.readyState = String(document.readyState);
            const main = document.querySelector('#main');
            info.hasMain = !!main;

            // 更健壮的输入框查找逻辑
            const findComposerInput = () => {
              // 优先在 #main 区域内查找 contenteditable 输入框
              let el = (main && main.querySelector('[contenteditable="true"]')) || null;
              if (el) return el;
              // 兼容不同结构：角色为 textbox 或任意 contenteditable
              const list = [];
              list.push(...document.querySelectorAll('#main div[role="textbox"][contenteditable="true"]'));
              list.push(...document.querySelectorAll('#main div[contenteditable="true"]'));
              list.push(...document.querySelectorAll('div[role="textbox"][contenteditable="true"]'));
              list.push(...document.querySelectorAll('div[contenteditable="true"]'));
              for (const e of list) {
                try {
                  const aria = String(e.getAttribute('aria-label') || '').toLowerCase();
                  if (aria && (aria.includes('type a message') || aria.includes('message') || aria.includes('输入消息'))) return e;
                  if (e.closest && e.closest('#main')) return e;
                } catch(_) {}
              }
              // 尝试用常见 aria-label 直接选择
              if (!el) {
                const labels = ['Type a message','输入消息','Taip mesej','Ketik pesan','Gửi tin nhắn','ส่งข้อความ'];
                for (const lbl of labels) {
                  el = document.querySelector('#main [contenteditable="true"][aria-label="' + lbl + '"]') || document.querySelector('[contenteditable="true"][aria-label="' + lbl + '"]');
                  if (el) break;
                }
              }
              return el || null;
            };
            const input = findComposerInput();
            info.hasInput = !!input;
            if (!input) {
              return { success: false, error: 'input_not_found', info };
            }

            // 聚焦并清空输入框
            try { input.focus(); } catch(_) {}
            try {
              const sel = window.getSelection && window.getSelection();
              if (sel && input) {
                const range = document.createRange();
                range.selectNodeContents(input);
                sel.removeAllRanges();
                sel.addRange(range);
              }
              document.execCommand('selectAll', false, null);
              document.execCommand('delete', false, null);
            } catch(_) {}

            let wrote = false;
            // 统一改为强制覆盖写入，避免 insertText 在部分环境下追加导致重复
            try {
              // 加写入锁，避免并发写入导致重复
              try { window.__warmerWritingLock = true; } catch(_) {}
              // 更彻底的清除：删除所有子内容
              try { const rng = document.createRange(); rng.selectNodeContents(input); rng.deleteContents(); } catch(_) {}
              try { input.textContent = ''; } catch(_) {}
              // 覆盖写入目标文本
              input.textContent = ${JSON.stringify(message)};
              wrote = true;
            } catch(_) {}
            
            // 派发 InputEvent（若不可用则回退到普通 input 事件）
            try {
              const ev1 = new InputEvent('input', { bubbles: true, data: ${JSON.stringify(message)}, inputType: 'insertText' });
              input.dispatchEvent(ev1);
            } catch(_) {
              try {
                const ev2 = new Event('input', { bubbles: true });
                input.dispatchEvent(ev2);
              } catch(_) {}
            }

            // 在 #main 内优先查找发送按钮
            const footer = (main && (main.querySelector('footer') || main)) || document;
            let sendBtn = null;
            const labels = ['send', '发送', '发送消息', '發送', 'hantar', 'menghantar', 'kirim', 'mengirim', 'kirimkan', 'kirim pesan', 'ส่ง', 'gửi'];
            
            // 扩展候选范围：优先在 footer/main 内查找按钮，其次全局扫描
            const selectors = ['button[aria-label]', '[role="button"][aria-label]', 'button[title]', '[role="button"][title]'];
            const candidateNodes = [];
            for (const sel of selectors) {
              try { candidateNodes.push(...footer.querySelectorAll(sel)); } catch(_) {}
              try { candidateNodes.push(...document.querySelectorAll(sel)); } catch(_) {}
            }
            for (const el of candidateNodes) {
              const lbl = String(el.getAttribute('aria-label') || el.getAttribute('title') || '').toLowerCase();
              if (lbl && labels.some(k => lbl.includes(k))) { sendBtn = el; break; }
            }
            if (!sendBtn) {
              // 备用：根据图标查找（在 main 或全局）
              let icon = null;
              try { icon = footer.querySelector('#main [data-icon="send"]'); } catch(_) {}
              if (!icon) {
                try { icon = footer.querySelector('span[data-icon="send"], svg[data-icon="send"]'); } catch(_) {}
              }
              if (!icon) {
                try { icon = document.querySelector('span[data-icon="send"], svg[data-icon="send"]'); } catch(_) {}
              }
              if (icon) {
                sendBtn = (icon.closest && (icon.closest('button') || icon.closest('div[role="button"]'))) || null;
              }
            }
            info.hasSendButton = !!sendBtn;

            // 固定延迟 2 秒后再发送，并在发送后进行校验，必须成功才返回
            return (async function(){
              // 确保输入框处于焦点
              try { input && input.focus && input.focus(); } catch(_) {}

              const delayMs = 2000;
              await new Promise(r => setTimeout(r, delayMs));

              // 二次守卫：若已到达窗口结束时间，则不发送
              try {
                if (deadlineMs && Date.now() >= deadlineMs) {
                  return { success: false, error: 'outside_window_deadline', info };
                }
              } catch(_) {}

              // 发送前重新定位按钮（防止结构变化）
              try {
                const footer2 = (main && (main.querySelector('footer') || main)) || document;
                const labels2 = ['send', '发送', '发送消息', '發送', 'hantar', 'menghantar', 'kirim', 'mengirim', 'kirimkan', 'kirim pesan', 'ส่ง', 'gửi'];
                const selectors2 = ['button[aria-label]', '[role="button"][aria-label]', 'button[title]', '[role="button"][title]'];
                let reBtn = null;
                const nodes2 = [];
                for (const sel of selectors2) {
                  try { nodes2.push(...footer2.querySelectorAll(sel)); } catch(_) {}
                  try { nodes2.push(...document.querySelectorAll(sel)); } catch(_) {}
                }
                for (const el of nodes2) {
                  const lbl = String(el.getAttribute('aria-label') || el.getAttribute('title') || '').toLowerCase();
                  if (lbl && labels2.some(k => lbl.includes(k))) { reBtn = el; break; }
                }
                if (!reBtn) {
                  let icon = null;
                  try { icon = footer2.querySelector('#main [data-icon="send"]'); } catch(_) {}
                  if (!icon) { try { icon = footer2.querySelector('span[data-icon="send"], svg[data-icon="send"]'); } catch(_) {} }
                  if (!icon) { try { icon = document.querySelector('span[data-icon="send"], svg[data-icon="send"]'); } catch(_) {} }
                  if (icon) reBtn = (icon.closest && (icon.closest('button') || icon.closest('div[role="button"]'))) || null;
                }
                sendBtn = reBtn || sendBtn;
              } catch(_) {}

              // 执行发送
              if (sendBtn) {
                try { sendBtn.click(); } catch(_) {}
              } else {
                // 按钮缺失时回退 Enter 键发送
                const down = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true });
                const press = new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true });
                const up = new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true });
                try { input.dispatchEvent(down); input.dispatchEvent(press); input.dispatchEvent(up); } catch(_) {}
              }

              // 校验是否发送成功：输入框清空且出现一条发出消息气泡与文案匹配
              let ok = false;
              for (let i = 0; i < 16; i++) {
                try {
                  const main2 = document.querySelector('#main');
                  const input2 = main2 && main2.querySelector('[contenteditable="true"]');
                  const stillText = String(input2 && (input2.textContent || input2.innerText) || '').trim();
                  let matched = false;
                  const bubbles = main2 ? main2.querySelectorAll('div.message-out') : [];
                  if (bubbles && bubbles.length) {
                    const last = bubbles[bubbles.length - 1];
                    const txtNode = last.querySelector('.selectable-text') || last.querySelector('span[dir="auto"]') || last.querySelector('span.copyable-text');
                    const msgText = String(txtNode && txtNode.innerText || '').trim();
                    matched = !!msgText && (msgText === ${JSON.stringify(message)});
                  }
                  if (matched || !stillText) { ok = true; break; }
                } catch(_) {}
                await new Promise(r => setTimeout(r, 250));
              }
              return ok ? { success: true, info, note: 'delayed_click_2s' } : { success: false, error: 'send_not_confirmed', info };
            })();
          } catch (e) {
            return { success: false, error: (e && e.message) || String(e) };
          }
        })()`,
        true
      );

      if (result && result.success) {
        return { success: true };
      }
      return { success: false, error: (result && result.error) || 'exec_failed' };
    } catch (e) {
      return { success: false, error: (e && e.message) || 'exec_failed' };
    }
  }

  async sendMessage(senderAccount, receiverAccount, message) {
    try {
      try {
        if (window.RendererAutomation && typeof window.RendererAutomation.setActiveAccountId === 'function') {
          window.RendererAutomation.setActiveAccountId(senderAccount.id);
        }
      } catch (_) {}

      const webview = this.webviewMap.get(senderAccount.id);
      
      if (!webview) {
        console.error(`未找到账号 ${senderAccount.name} 的 WebView`);
        return { success: false, error: 'webview_not_found' };
      }
      
      const isTemplate = typeof message === 'object' && message !== null && message.messageType;
      const messageText = isTemplate ? (message.message || 'Hello') : message;
      const messageType = isTemplate ? message.messageType : 'Text';

      // 目标联系人：优先使用手机号，其次使用名称作为搜索/回退依据
      const rawPhone = receiverAccount && receiverAccount.phone;
      const normalized = rawPhone ? String(rawPhone).replace(/[^\d]/g, '') : '';
      const targetName = (receiverAccount && receiverAccount.name) ? String(receiverAccount.name).trim() : '';

      if (normalized && normalized.length >= 6) {
        // 使用 WhatsApp Web 的 send?phone= 直接导航到联系人
        const targetUrl = `https://web.whatsapp.com/send?phone=${normalized}`;
 console.log(` [${senderAccount.name}] 打开联系人: ${targetUrl}`);
        try {
          webview.loadURL(targetUrl);
        } catch (e) {
          console.error(` [${senderAccount.name}] 导航到联系人失败:`, e);
        }
      } else {
        console.warn(` [${senderAccount.name}] 对方账号缺少有效手机号，尝试通过名称打开: ${targetName || '(未提供名称)'}`);
        // 无手机号时直接走 RendererAutomation.openChat 回退流程（名称或其它标识）
        if (window.RendererAutomation && typeof window.RendererAutomation.openChat === 'function') {
          try {
            const r = await window.RendererAutomation.openChat(targetName || (receiverAccount && receiverAccount.id) || '', { accountId: senderAccount.id, timeoutMs: 20000, maxRetries: 5 });
            if (!(r && r.ok)) {
              console.warn(` [${senderAccount.name}] 通过名称打开联系人失败: ${r && r.error}`);
            }
          } catch (e) {
            console.warn(` [${senderAccount.name}] 名称打开联系人异常: ${e && e.message}`);
          }
        } else {
          console.error(` [${senderAccount.name}] 缺少 RendererAutomation.openChat，且无有效手机号`);
          return { success: false, error: 'receiver_phone_missing' };
        }
      }

      // TypingType removed, unified fallback used: 预先声明就绪变量以便在备用打开流程中赋值
      let domReady = false;
      let chatReady = false;

      // 先等待 URL 命中（避免在导航过程调用脚本导致 GUEST_VIEW_MANAGER_CALL）
      let urlReady = false;
      // 仅当存在有效手机号时才等待 send?phone URL 命中；否则依赖 openChat 名称流
      if (normalized && normalized.length >= 6) {
        for (let i = 0; i < 40; i++) {
          try {
            urlReady = await webview.executeJavaScript(`(function(){
              try {
                const href = String(location.href).toLowerCase();
                const u = new URL(location.href);
                const qPhone = (u.searchParams.get('phone') || '').replace(/[^\\d]/g, '');
                const target = '${normalized}';
                const pathOk = href.includes('/send'); // 覆盖 /send 和 /send/
                const phoneOk = qPhone ? (qPhone === target) : (href.includes('/send?phone=${normalized}') || href.includes('/send/?phone=${normalized}'));
                return pathOk && phoneOk;
              } catch(e){ return false; }
            })()`);
          } catch (e) {
            urlReady = false;
          }
          if (urlReady) break;
          await new Promise(resolve => setTimeout(resolve, 300));
        }
        if (!urlReady) {
          console.warn(` [${senderAccount.name}] 联系人 URL 尚未就绪，稍后重试`);
          // 备用方案：调用 RendererAutomation.openChat 尝试通过聊天列表/搜索打开联系人
          if (window.RendererAutomation && typeof window.RendererAutomation.openChat === 'function') {
            console.log(`↪ [${senderAccount.name}] 尝试备用打开联系人流程 openChat(${normalized})`);
            try {
              const r = await window.RendererAutomation.openChat(normalized, { accountId: senderAccount.id, timeoutMs: 20000, maxRetries: 5 });
              if (r && r.ok) {
                console.log(` [${senderAccount.name}] 备用打开联系人成功 via ${r.method || 'unknown'}`);
                // 回退成功后，短轮询确认主区域输入框（作为 chatReady）
                let checkReady = false;
                for (let j = 0; j < 10; j++) {
                  try {
                    checkReady = await webview.executeJavaScript(`(function(){ const main = document.querySelector('#main'); const input = main && main.querySelector('[contenteditable="true"]'); return !!input; })()`);
                  } catch (_) { checkReady = false; }
                  if (checkReady) break;
                  await new Promise(r => setTimeout(r, 400));
                }
                if (checkReady) {
                  domReady = true;
                  chatReady = true;
                }
              } else {
                console.warn(` [${senderAccount.name}] 备用打开联系人失败: ${r && r.error}`);
              }
            } catch (e) {
              console.warn(` [${senderAccount.name}] 备用打开联系人异常: ${e && e.message}`);
            }
          }
        }
      }

      // 再等待页面 DOM 就绪（interactive/complete），避免执行脚本期间页面切换报错
      domReady = false;
      for (let i = 0; i < 40; i++) {
        try {
          const state = await webview.executeJavaScript(`document.readyState`).catch(() => '');
          domReady = state === 'interactive' || state === 'complete';
        } catch (e) {
          domReady = false;
        }
        if (domReady) break;
        await new Promise(resolve => setTimeout(resolve, 300));
      }

      // 等待联系人页面就绪（URL 命中并且输入框存在）
      chatReady = false;
      for (let i = 0; i < 30; i++) {
        try {
          chatReady = await webview.executeJavaScript(`(function(){
            try {
              const main = document.querySelector('#main');
              const input = main && main.querySelector('[contenteditable="true"]');
              return !!input;
            } catch(e) { return false; }
          })()`);
        } catch (e) {
          chatReady = false;
        }
        if (chatReady) {
          console.log(` [${senderAccount.name}] 联系人页面已就绪`);
          break;
        }
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      if (!chatReady) {
        console.warn(` [${senderAccount.name}] 联系人页面未在预期时间内就绪，继续尝试发送`);
      }

      if (!this.isWithinDurationStrict()) {
        console.log(' 已超出运行时段，取消本次发送');
        return { success: false, error: 'outside_duration' };
      }
      
      let injRes;
      if (isTemplate && messageType !== 'Text') {
        console.log(` [${senderAccount.name}] 发送模板消息类型: ${messageType}`);
        injRes = await this.sendTemplateMessage(webview, message);
      } else {
        const deadlineMs = (this.settings && this.settings.autoScheduleEnabled) ? this.getWindowEndEpochMs() : null;
        injRes = await this.typeAndSendViaInjection(webview, messageText, deadlineMs);
      }
      
      if (injRes && injRes.success) {
        const displayMsg = isTemplate ? `[${messageType}] ${messageText}` : messageText;
        console.log(` [${senderAccount.name}] -> [${receiverAccount.name}]: ${displayMsg}`);
        // 更新统计
        const senderStats = this.stats.get(senderAccount.id);
        if (senderStats) { senderStats.sent++; senderStats.lastMessageTime = new Date(); }
        const receiverStats = this.stats.get(receiverAccount.id);
        if (receiverStats) { receiverStats.received++; receiverStats.lastMessageTime = new Date(); }
        // 保存统计到主进程（分别更新两方）
        if (this.ipcRenderer) {
          this.ipcRenderer.invoke('update-account-stats', senderAccount.id, {
            sent: senderStats?.sent || 0,
            received: senderStats?.received || 0
          });
          this.ipcRenderer.invoke('update-account-stats', receiverAccount.id, {
            sent: receiverStats?.sent || 0,
            received: receiverStats?.received || 0
          });
        }

        // 分发实时报告条目（专业版：中心报告窗使用）
        const timeStr = new Date().toLocaleTimeString('zh-CN', { hour12: false });
        const webviewName = senderAccount.name; // 使用发送方账号名称作为 WebView 标识
        this.emitReport({
          time: timeStr,
          webviewName,
          senderId: senderAccount.id,
          receiverId: receiverAccount.id,
          senderName: senderAccount.name,
          receiverName: receiverAccount.name,
          message: displayMsg // 使用格式化后的文本，而不是完整的模板对象
        });

        return { success: true };
      } else {
        console.warn(` [${senderAccount.name}] final send failed: ${injRes && injRes.error}`);
        return { success: false, error: injRes && injRes.error };
      }
    } catch (error) {
      console.error('发送消息异常:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * 执行一轮养号（按顺序配对发送）
   */
  async performWarmingRound(opts = {}) {
    if (!this.isRunning) {
      return;
    }

    // 倒计时统一负责是否到时停止，这里不再额外检查

    // 守护：若启用“养号时长”且定时器未运行，自动补启定时器
    try {
      const autoEnabled = !!(this.settings && this.settings.autoScheduleEnabled);
      if (!autoEnabled && this.durationModeEnabled && Number(this.durationSeconds || 0) > 0 && !this.durationCountdownTimer && this.sessionStartEpoch) {
        this.startDurationCountdown();
      }
    } catch(_) {}

    // 检查是否在运行时段内
    if (!this.isWithinDurationStrict()) {
      console.log('⏸ 不在运行时段内，暂停养号');
      this.nextActionAt = Date.now() + 60000;
      setTimeout(() => this.performWarmingRound(opts), 60000); // 1 分钟后重试
      return;
    }

    // 更新有效账号列表
    this.updateValidAccounts();

    // 额外过滤：仅允许在线账号参与（跳过 banned 或其它非 online 状态）
    this.validAccounts = this.validAccounts.filter(acc => acc.status === 'online');

    // 检查是否有有效账号
    if (this.validAccounts.length === 0) {
      console.log(' 没有有效账号，暂停养号');
      this.nextActionAt = Date.now() + 30000;
      setTimeout(() => this.performWarmingRound(opts), 30000); // 30 秒后重试
      return;
    }

    // 统一模板模式：按轮次调度（每个账号轮流为主动方），单步执行

    const n = this.validAccounts.length;
    if (this.lastNonTemplateAccountsCount !== n) {
      // 账号数量变化，复位当前轮次与对方索引
      this.currentRoundIndex = 0;
      this.currentTargetIndex = 0;
      this.lastNonTemplateAccountsCount = n;
    }

    // 保护：索引落在范围内
    if (this.currentRoundIndex >= n) this.currentRoundIndex = 0;

    const r = this.currentRoundIndex; // 主动方索引
    const others = [];
    for (let j = 0; j < n; j++) { if (j !== r) others.push(j); }

    if (others.length === 0) {
      // 仅一个账号，自聊模式（与原逻辑保持一致）
      const self = this.validAccounts[r];
      const msg = this.getNextMessage();
      console.log(`\n [自聊] ${self.name} -> ${self.name}`);
      
      // 格式化消息显示
      const msgDisplay = typeof msg === 'object' && msg !== null && msg.messageType
        ? `[${msg.messageType}] ${msg.message || ''}`
        : msg;
      console.log(` 消息: "${msgDisplay}"`);
      const res = await this.sendMessage(self, self, msg);
      if (!(res && res.success)) {
        console.warn(' 自聊发送未确认成功，3 秒后重试');
        this.nextActionAt = Date.now() + 3000;
        await new Promise(resolve => { this.intervalTimer = setTimeout(resolve, 3000); });
        if (!this.isRunning) return;
        setTimeout(() => { this.performWarmingRound(); }, 0);
        return;
      }
      let wait = this.getRandomInterval();
      wait = this.clampWaitToWindowEnd(wait);
      console.log(`⏳ 等待 ${Math.round(wait / 1000)} 秒，准备继续`);
      this.nextActionAt = Date.now() + wait;
      await new Promise(resolve => { this.intervalTimer = setTimeout(resolve, wait); });
      if (!this.isRunning) return;
      await this.saveProgress();
      setTimeout(() => { this.performWarmingRound(); }, 0);
      return;
    }

    // 如果当前轮的所有对方都完成，则切换到下一轮
    if (this.currentTargetIndex >= others.length) {
      console.log(` 轮次完成：主账号 ${this.validAccounts[r].name}`);
      this.currentTargetIndex = 0;
      this.currentRoundIndex = (this.currentRoundIndex + 1) % n;
      await this.saveProgress();
      let interval = this.getRandomInterval();
      interval = this.clampWaitToWindowEnd(interval);
      this.nextActionAt = Date.now() + interval;
      this.intervalTimer = setTimeout(() => this.performWarmingRound(), interval);
      return;
    }

    const otherIdx = others[this.currentTargetIndex];
    const mainAcc = this.validAccounts[r];
    const otherAcc = this.validAccounts[otherIdx];

    // 若当前配对中出现封禁账号，直接跳过该目标
    if (!mainAcc || !otherAcc || mainAcc.status !== 'online' || otherAcc.status !== 'online') {
      const ma = mainAcc ? `${mainAcc.name}(${mainAcc.status})` : 'null';
      const oa = otherAcc ? `${otherAcc.name}(${otherAcc.status})` : 'null';
      console.warn(` 跳过封号/异常账号配对: ${ma} <-> ${oa}`);
      this.currentTargetIndex += 1;
      await this.saveProgress();
      setTimeout(() => { this.performWarmingRound({ replyStage: false }); }, 0);
      return;
    }

    // 单步执行：根据是否处于回复阶段决定方向
    const inReplyStage = !!opts.replyStage;
    if (!inReplyStage) {
      // 第一步：主→对
      const message1 = this.getNextMessage();
      console.log(`\n [轮${r+1}/${n}] ${mainAcc.name} -> ${otherAcc.name}`);
      
      // 格式化消息显示
      const messageDisplay = typeof message1 === 'object' && message1 !== null && message1.messageType
        ? `[${message1.messageType}] ${message1.message || ''}`
        : message1;
      console.log(` 消息: "${messageDisplay}"`);
      const sendRes1 = await this.sendMessage(mainAcc, otherAcc, message1);
      if (!(sendRes1 && sendRes1.success)) {
        console.warn(' 发送未确认成功，3 秒后重试当前目标的第一步');
        this.nextActionAt = Date.now() + 3000;
        await new Promise(resolve => { this.intervalTimer = setTimeout(resolve, 3000); });
        if (!this.isRunning) return;
        setTimeout(() => { this.performWarmingRound({ replyStage: false }); }, 0);
        return;
      }

      // 等待 interval1，然后进入回复阶段
      let interval1 = this.getRandomInterval();
      interval1 = this.clampWaitToWindowEnd(interval1);
      console.log(`⏳ 等待 ${Math.round(interval1 / 1000)} 秒，准备接收方回复`);
      this.nextActionAt = Date.now() + interval1;
      this.intervalTimer = setTimeout(() => {
        if (!this.isRunning) return;
        this.performWarmingRound({ replyStage: true });
      }, interval1);
      return;
    } else {
      // 第二步：对→主
      const replyMsg = this.getAutoReplyMessage(otherAcc, mainAcc, null);
      console.log(`\n 回复 ${otherAcc.name} -> ${mainAcc.name}`);
      
      // 格式化回复消息显示
      const replyDisplay = typeof replyMsg === 'object' && replyMsg !== null && replyMsg.messageType
        ? `[${replyMsg.messageType}] ${replyMsg.message || ''}`
        : replyMsg;
      console.log(` 回复消息: "${replyDisplay}"`);
      const sendRes2 = await this.sendMessage(otherAcc, mainAcc, replyMsg);
      if (!(sendRes2 && sendRes2.success)) {
        console.warn(' 回复发送未确认成功，3 秒后重试当前目标的第二步');
        this.nextActionAt = Date.now() + 3000;
        await new Promise(resolve => { this.intervalTimer = setTimeout(resolve, 3000); });
        if (!this.isRunning) return;
        setTimeout(() => { this.performWarmingRound({ replyStage: true }); }, 0);
        return;
      }

      // 完成当前目标的往返，推进到下一个目标，并等待 interval2
      this.currentTargetIndex += 1;
      await this.saveProgress();

      let interval2 = this.getRandomInterval();
      interval2 = this.clampWaitToWindowEnd(interval2);
      console.log(`⏳ 等待 ${Math.round(interval2 / 1000)} 秒，准备进入下一个目标`);
      this.nextActionAt = Date.now() + interval2;
      this.intervalTimer = setTimeout(() => {
        if (!this.isRunning) return;
        this.performWarmingRound({ replyStage: false });
      }, interval2);
      return;
    }
  }

  /**
   * 开始养号
   */
  async start() {
    if (this.isRunning) {
      console.warn(' 养号已在运行中');
      return;
    }

    console.log('\n ========== 开始养号 ==========');
    console.log(` 开始时间: ${new Date().toLocaleString('zh-CN')}`);
    console.log(` 账号总数: ${this.accounts.length}`);
    console.log(` 有效账号: ${this.validAccounts.length}`);
    console.log(` 消息模板: ${this.messageTemplates.length} 条`);
    console.log(` 间隔范围: ${this.settings.minInterval}-${this.settings.maxInterval} 秒`);
    console.log(`⏱ 运行时段: ${this.settings.duration}`);
    // 统一模板模式，不再统计旧配对数量
    
    // 如果有保存的进度，显示恢复信息
    if (this.msgIndex > 0 || this.currentRoundIndex > 0 || this.currentTargetIndex > 0) {
      console.log(`\n 恢复上次进度:`);
      console.log(`   消息索引: ${this.msgIndex}`);
      console.log(`   主动方索引: ${this.currentRoundIndex}`);
      console.log(`   当前目标索引: ${this.currentTargetIndex}`);
    }
    
    console.log('================================\n');

    // 新开启一轮：仅在非自动启停模式下清空上次的实时报告缓存
    try {
      const autoEnabled = !!(this.settings && this.settings.autoScheduleEnabled);
      if (!autoEnabled) {
        this.clearReportLogs();
      }
    } catch(_) {}

    this.isRunning = true;
    
    // 本次会话开始时间戳（用于时长模式）；保留全局 startTime 既有语义
    this.sessionStartEpoch = Date.now();
    if (!this.startTime) this.startTime = new Date();

    // 启动所有已注册账号的二维码/封禁检测（每 5 秒轮询一次）
    try {
      for (const [accountId, webview] of this.webviewMap.entries()) {
        this.monitorAccountStatus(accountId, webview);
      }
    } catch (e) {
      console.warn(' 启动全局账号状态监控失败:', e);
    }
    
    // 运行：统一模板模式的按轮往返调度
    await this.performWarmingRound();

    // 养号时长模式：倒计时启动（与自动启停互斥）
    const autoEnabled = !!(this.settings && this.settings.autoScheduleEnabled);
    if (!autoEnabled && this.durationModeEnabled && Number(this.durationSeconds) > 0) {
      this.startDurationCountdown();
    }
  }

  /**
   * 停止养号
   */
  async stop(options = {}) {
    const { forceCloseReport = false } = options || {};
    if (!this.isRunning) {
      console.warn(' 养号未在运行');
      return;
    }

    console.log('\n ========== 停止养号 ==========');
    this.isRunning = false;
    this.endTime = new Date();
    
    // 清除定时器
    if (this.intervalTimer) {
      clearTimeout(this.intervalTimer);
      this.intervalTimer = null;
    }

    // 清理所有账号状态监控定时器
    try {
      for (const [id, t] of this.statusMonitorTimers.entries()) {
        clearInterval(t);
      }
      this.statusMonitorTimers.clear();
    } catch(_) {}
    // 清理养号时长倒计时并重置会话起点
    this.stopDurationCountdown({ resetEpoch: true });
    
    // 模板模式下仅清理定时器与保存进度

    // 保存最终进度
    await this.saveProgress();
    
    // 生成报告
    const report = this.generateReport();
    
    console.log(` 结束时间: ${this.endTime.toLocaleString('zh-CN')}`);
    console.log(`⏱ 运行时长: ${Math.round(report.duration)} 分钟`);
    console.log(` 总消息数: ${report.accounts.reduce((sum, acc) => sum + acc.sent, 0)} 条`);
    console.log('================================\n');

    // 普通模式或时长模式停止时关闭“实时互聊报告”；自动启停模式保持原状
    const autoEnabled = !!(this.settings && this.settings.autoScheduleEnabled);
    if (!autoEnabled || forceCloseReport) {
      this.closeReportCenterIfOpen();
    }
    
    return report;
  }

  /**
   * 注入“养号时长”控件（位于 Time Interval 下方）
   */
  injectDurationControls() {
    // 防重复：若 DOM 中已有控件，则直接去重并退出（不依赖内部标记，避免 React 重渲染导致丢失）
    const existing = Array.from(document.querySelectorAll('[data-role="warming-duration"]'));
    if (existing.length > 0) {
      for (let i = 1; i < existing.length; i++) {
        try { existing[i].parentNode && existing[i].parentNode.removeChild(existing[i]); } catch(_) {}
      }
      this.durationControlsInjected = true;
      return;
    }
    const rows = Array.from(document.querySelectorAll('.setting-row'));
    const timeRow = rows.find(r => {
      const lab = r.querySelector('label');
      return lab && String(lab.textContent || '').trim() === 'Time Interval';
    });
    if (!timeRow || !timeRow.parentNode) return;

    const container = document.createElement('div');
    container.className = 'setting-row';
    container.setAttribute('data-role', 'warming-duration');
    container.style.display = 'flex';
    container.style.alignItems = 'center';
    container.style.justifyContent = 'space-between';
    container.style.gap = '12px';

    const label = document.createElement('label');
    label.textContent = '养号时长';
    label.style.minWidth = '120px';

    const switchGroup = document.createElement('div');
    switchGroup.className = 'switch-group';
    const sw = document.createElement('label');
    sw.className = 'switch';
    const ck = document.createElement('input');
    ck.type = 'checkbox';
    ck.checked = !!this.durationModeEnabled;
    const slider = document.createElement('span');
    slider.className = 'slider round';
    sw.appendChild(ck);
    sw.appendChild(slider);
    switchGroup.appendChild(sw);

    const inputGroup = document.createElement('div');
    inputGroup.className = 'input-group';
    const secInput = document.createElement('input');
    secInput.type = 'number';
    secInput.min = '1';
    secInput.placeholder = '单位：秒';
    secInput.value = String(this.durationSeconds || 0);
    secInput.style.width = '160px';
    secInput.style.padding = '6px 8px';
    secInput.style.border = '1px solid #ddd';
    secInput.style.borderRadius = '6px';
    inputGroup.appendChild(secInput);

    const overlay = document.createElement('div');
    overlay.style.position = 'absolute';
    overlay.style.inset = '0';
    overlay.style.borderRadius = '8px';
    overlay.style.background = 'rgba(0,0,0,0.06)';
    overlay.style.pointerEvents = 'none';
    overlay.style.display = 'none';

    const wrapper = document.createElement('div');
    wrapper.style.position = 'relative';
    wrapper.style.flex = '1 1 auto';
    wrapper.style.display = 'flex';
    wrapper.style.alignItems = 'center';
    wrapper.style.justifyContent = 'flex-end';
    wrapper.style.gap = '12px';
    wrapper.appendChild(switchGroup);
    wrapper.appendChild(inputGroup);
    wrapper.appendChild(overlay);

    container.appendChild(label);
    container.appendChild(wrapper);

    timeRow.parentNode.insertBefore(container, timeRow.nextSibling);
    this.durationControlsInjected = true;

    const autoRow = rows.find(r => {
      const lab = r.querySelector('label');
      return lab && /自动启停|按时段自动启停/.test(String(lab.textContent || ''));
    });
    const autoCheckbox = autoRow ? autoRow.querySelector('input[type="checkbox"]') : null;

    const applyExclusion = () => {
      const autoEnabled = !!(this.settings && this.settings.autoScheduleEnabled);
      if (autoEnabled) {
        ck.disabled = true;
        secInput.disabled = true;
        overlay.style.display = 'block';
        switchGroup.style.opacity = '0.6';
        inputGroup.style.opacity = '0.6';
      } else {
        ck.disabled = false;
        secInput.disabled = !ck.checked;
        overlay.style.display = 'none';
        switchGroup.style.opacity = ck.checked ? '1' : '1';
        inputGroup.style.opacity = ck.checked ? '1' : '0.75';
      }
      if (autoCheckbox) {
        autoCheckbox.disabled = ck.checked;
        autoCheckbox.parentElement && (autoCheckbox.parentElement.style.opacity = ck.checked ? '0.6' : '1');
      }
    };

    ck.addEventListener('change', async () => {
      this.durationModeEnabled = !!ck.checked;
      this.settings.durationModeEnabled = this.durationModeEnabled;
      applyExclusion();
      // 运行中切换：与自动启停互斥
      const autoEnabledNow = !!(this.settings && this.settings.autoScheduleEnabled);
      if (this.isRunning) {
        if (this.durationModeEnabled && !autoEnabledNow) {
          // 立即启动/重启时长倒计时
          try { this.startDurationCountdown(); } catch (_) {}
        } else {
          // 关闭或互斥打开自动启停时，停止时长倒计时（保留会话起点）
          try { this.stopDurationCountdown({ resetEpoch: false }); } catch (_) {}
        }
      }
      try { if (!this.ipcRenderer && window.require) this.ipcRenderer = window.require('electron').ipcRenderer; } catch(_) {}
      try { if (this.ipcRenderer?.invoke) await this.ipcRenderer.invoke('save-settings', this.settings); } catch(_) {}
    });

    secInput.addEventListener('change', async () => {
      const val = Math.max(0, Math.floor(Number(secInput.value || 0)));
      this.durationSeconds = val;
      this.settings.durationSeconds = val;
      // 运行中且启用时长模式：重新计算并启动倒计时
      const autoEnabledNow2 = !!(this.settings && this.settings.autoScheduleEnabled);
      if (this.isRunning && this.durationModeEnabled && !autoEnabledNow2) {
        try { this.startDurationCountdown(); } catch (_) {}
      }
      try { if (!this.ipcRenderer && window.require) this.ipcRenderer = window.require('electron').ipcRenderer; } catch(_) {}
      try { if (this.ipcRenderer?.invoke) await this.ipcRenderer.invoke('save-settings', this.settings); } catch(_) {}
    });

    // 即时变更（不必等到失焦触发 change）
    secInput.addEventListener('input', () => {
      const val = Math.max(0, Math.floor(Number(secInput.value || 0)));
      this.durationSeconds = val;
      this.settings.durationSeconds = val;
      const autoEnabledNow3 = !!(this.settings && this.settings.autoScheduleEnabled);
      if (this.isRunning && this.durationModeEnabled && !autoEnabledNow3) {
        try { this.startDurationCountdown(); } catch (_) {}
      }
    });

    applyExclusion();

    // 监听自动启停切换，动态应用互斥规则
    if (autoCheckbox) {
      autoCheckbox.addEventListener('change', () => {
        this.settings.autoScheduleEnabled = !!autoCheckbox.checked;
        applyExclusion();
        // 若启用自动启停，则停止时长倒计时；关闭自动启停且时长模式开并在运行，启动倒计时
        if (this.settings.autoScheduleEnabled) {
          // 开启自动启停：停止时长倒计时（保留会话起点）
          try { this.stopDurationCountdown({ resetEpoch: false }); } catch(_) {}
        } else if (this.isRunning && this.durationModeEnabled) {
          try { this.startDurationCountdown(); } catch(_) {}
        }
      });
    }
  }

  /**
   * 启动控件存在性观察器：若被 React 重渲染移除，自动重新注入。
   */
  startDurationControlsWatcher() {
    try {
      if (this._durationControlsWatcher) return;
      this._durationControlsWatcher = setInterval(() => {
        try {
          const present = !!document.querySelector('[data-role="warming-duration"]');
          const rows = Array.from(document.querySelectorAll('.setting-row'));
          const timeRow = rows.find(r => {
            const lab = r.querySelector('label');
            return lab && String(lab.textContent || '').trim() === 'Time Interval';
          });
          if (!present && timeRow && timeRow.parentNode) {
            // 丢失时重注入
            this.durationControlsInjected = false; // 允许再次注入
            try { this.injectDurationControls(); } catch(_) {}
          }
        } catch(_) {}
      }, 1500);
    } catch(_) {}
  }

  /**
   * 从 UI 直接获取“养号时长”秒数。若无法获取则回退到内存值。
   */
  getDurationSecondsFromUI() {
    try {
      const el = document.querySelector('[data-role="warming-duration"] input[type="number"]');
      const v = Math.max(0, Math.floor(Number(el && el.value)));
      if (!Number.isNaN(v) && typeof v === 'number') {
        // 保持状态同步
        this.durationSeconds = v;
        if (this.settings) this.settings.durationSeconds = v;
        return v;
      }
    } catch (_) {}
    return Math.max(0, Math.floor(Number(this.durationSeconds || 0)));
  }

  /**
   * 检查是否达到“养号时长”上限，并在需要时立即停止养号。
   * 返回 true 表示已处理并停止；false 表示未达到上限或不适用。
   */
  checkDurationLimitAndStop() {
    try {
      // 与“按时段自动启停”互斥；仅在时长模式开且正在运行时触发
      const autoEnabled = !!(this.settings && this.settings.autoScheduleEnabled);
      if (autoEnabled) return false;
      if (!this.isRunning || !this.durationModeEnabled) return false;
      const limit = this.getDurationSecondsFromUI();
      if (!limit || limit <= 0) return false;
      if (!this.sessionStartEpoch) return false;
      const elapsed = Math.floor((Date.now() - this.sessionStartEpoch) / 1000);
      if (elapsed >= limit) {
        // 统一处理到时停止
        try { this.handleDurationTimeout(); } catch (_) {}
        return true;
      }
    } catch (_) {}
    return false;
  }

  /**
   * 到达“养号时长”上限时的统一处理（强制关闭报告并停止）
   */
  handleDurationTimeout() {
    try {
      // 清理倒计时并重置会话起点
      try { this.stopDurationCountdown({ resetEpoch: true }); } catch (_) {}
      // 停止养号（即使启用自动启停也强制关闭报告窗）
      this.stop({ forceCloseReport: true });
      // 再次确保报告窗关闭（双保险）
      try { this.closeReportCenterIfOpen(); } catch (_) {}
      try { alert('养号时长已结束'); } catch (_) {}
    } catch (_) {}
  }

  /**
   * 开始“养号时长”倒计时
   */
  startDurationCountdown() {
    // 先清除旧的定时器，但保留会话起点（保持同一轮的累计）
    this.stopDurationCountdown({ resetEpoch: false });
    const initialLimit = this.getDurationSecondsFromUI();
    if (!initialLimit || initialLimit <= 0) return;
    try { console.log(`[DurationMode] 启动倒计时: limit=${initialLimit}s, startEpoch=${this.sessionStartEpoch}`); } catch(_) {}
    this.durationCountdownTimer = setInterval(() => {
      if (!this.isRunning || !this.sessionStartEpoch) return;
      const limitNow = this.getDurationSecondsFromUI();
      const elapsed = Math.floor((Date.now() - this.sessionStartEpoch) / 1000);
      try { console.log(`[DurationMode] 计时: elapsed=${elapsed}s / ${limitNow}s`); } catch(_) {}
      if (elapsed >= limitNow) {
        // 到达上限：统一处理，避免重复 stop 导致中断
        try { this.handleDurationTimeout(); } catch (_) {}
      }
    }, 1000);
  }

  /**
   * 停止“养号时长”倒计时
   */
  stopDurationCountdown(options = {}) {
    const { resetEpoch = false } = options || {};
    if (this.durationCountdownTimer) {
      clearInterval(this.durationCountdownTimer);
      this.durationCountdownTimer = null;
    }
    if (resetEpoch) {
      this.sessionStartEpoch = null;
    }
  }

  /**
   * 关闭“实时互聊报告”弹窗（普通/时长模式）
   */
  closeReportCenterIfOpen() {
    const closeBtn = document.querySelector('button[title="关闭"]');
    if (closeBtn) { try { closeBtn.click(); return; } catch(_) {} }
    const panel = Array.from(document.querySelectorAll('div')).find(d => d.textContent && d.textContent.includes('实时互聊报告'));
    if (panel) panel.style.display = 'none';
  }

  /**
   * 监控账号状态（二维码出现则判定为封禁）
   * 每 5 秒检测一次 WebView 页面是否出现二维码元素
   */
  async monitorAccountStatus(accountId, webview) {
    if (!webview) return;
    // 避免重复开启定时器
    if (this.statusMonitorTimers.has(accountId)) return;

    const timer = setInterval(async () => {
      let hasQR = false;
      try {
        hasQR = await webview.executeJavaScript(`
          !!document.querySelector("canvas") ||
          !!document.querySelector("img[alt='Scan me!']")
        `).catch(() => false);
      } catch (_) {
        hasQR = false;
      }

      const acc = this.accounts.find(a => String(a.id) === String(accountId));
      if (!acc) return;

      if (hasQR) {
        if (acc.status !== 'banned') {
          acc.status = 'banned';
          this.updateAccountUI(accountId, 'banned');
          console.warn('账号被封禁: ' + accountId);
          // 重新计算有效账号列表，以便调度跳过封禁账号
          this.updateValidAccounts();
          // 同步到主进程与设置，确保 React 侧重新渲染为 banned
          try {
            if (!this.ipcRenderer && window.require) {
              this.ipcRenderer = window.require('electron').ipcRenderer;
            }
            if (this.ipcRenderer) {
              this.ipcRenderer.invoke('update-account-status', accountId, 'banned');
            }
          } catch(_) {}
        } else {
          this.updateAccountUI(accountId, 'banned');
        }
      } else {
        // 未检测到二维码：视为在线（与需求一致）。
        // 为避免覆盖其它状态，这里仅在非 online 时做恢复。
        if (acc.status !== 'online') {
          acc.status = 'online';
        }
        this.updateAccountUI(accountId, 'online');
        // 同步到主进程，保持一致
        try {
          if (!this.ipcRenderer && window.require) {
            this.ipcRenderer = window.require('electron').ipcRenderer;
          }
          if (this.ipcRenderer) {
            this.ipcRenderer.invoke('update-account-status', accountId, 'online');
          }
        } catch(_) {}
      }
    }, 5000);

    this.statusMonitorTimers.set(accountId, timer);
  }

  /**
   * 更新账号 UI：在账号头像节点内插入/刷新状态点（红/绿）
   */
  updateAccountUI(accountId, status) {
    try {
      // 头像包裹容器（用于内置徽章定位）
      const wrapper = document.querySelector(`.account-avatar-wrapper[data-account-id="${accountId}"]`) ||
                      document.querySelector(`.account-item[data-account-id="${accountId}"] .account-avatar-wrapper`);
      if (!wrapper) return;

      // 优先使用内置徽章元素；若不存在则创建一个
      let badge = wrapper.querySelector('.status-badge');
      if (!badge) {
        badge = document.createElement('div');
        badge.className = 'status-badge';
        wrapper.appendChild(badge);
      }

      // 移除我们之前可能注入的 status-dot，以免重复显示
      const oldDot = wrapper.querySelector('.status-dot');
      if (oldDot) oldDot.remove();

      // 切换类名以驱动颜色：在线=绿、封号=红；确保移除 offline 防止样式覆盖
      badge.classList.remove('online', 'banned', 'offline');
      if (status === 'banned') {
        badge.classList.add('banned');
      } else {
        badge.classList.add('online');
      }
    } catch (_) {
      // UI 更新失败不影响主流程
    }
  }

  /**
   * 生成报告
   */
  generateReport() {
    const report = {
      startTime: this.startTime,
      endTime: this.endTime,
      duration: (this.endTime - this.startTime) / 1000 / 60, // 分钟
      accounts: []
    };

    this.accounts.forEach(account => {
      const stats = this.stats.get(account.id);
      report.accounts.push({
        name: account.name,
        sent: stats.sent,
        received: stats.received
      });
    });

    console.log('养号报告:', report);
    return report;
  }

  /**
   * 获取统计数据
   */
  getStats() {
    const statsArray = [];
    
    this.accounts.forEach(account => {
      const stats = this.stats.get(account.id);
      statsArray.push({
        accountId: account.id,
        time: new Date().toISOString(),
        accountName: account.name,
        sent: stats.sent,
        received: stats.received,
        duration: this.startTime ? (new Date() - this.startTime) / 1000 : 0
      });
    });
    
    return statsArray;
  }
}

// 导出 WarmerManager 类到全局
if (typeof window !== 'undefined') {
  window.WarmerManager = WarmerManager;
}

// 导出模块（用于 Node.js）
if (typeof module !== 'undefined' && module.exports) {
  module.exports = WarmerManager;
}

