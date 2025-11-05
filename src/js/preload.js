// preload.js
const { contextBridge, ipcRenderer } = require('electron');

// 用于存储账号 ID 的变量（在 preload 上下文中）
let PRELOAD_ACCOUNT_ID = null;

contextBridge.exposeInMainWorld('waBridge', {
  sendToMain: (msg) => ipcRenderer.send('wa-message-received', msg),
  
  // 新增：允许主上下文设置账号 ID
  setAccountId: (accountId) => {
 console.log(`[PRELOAD] 通过 contextBridge 接收到账号ID: ${accountId}`);
    PRELOAD_ACCOUNT_ID = accountId;
    return true;
  },
  
  // 新增：允许主上下文获取账号 ID
  getAccountId: () => {
    return PRELOAD_ACCOUNT_ID;
  }
});

// Number Filter API
contextBridge.exposeInMainWorld('electronAPI', {
  // 通过WebView验证WhatsApp号码（使用已登录账号）
  checkWhatsAppNumber: async (phoneNumber, accountId) => {
    try {
      console.log('[Number Filter] Checking WhatsApp number:', phoneNumber);
      
      // 使用真实的WhatsApp验证
      const result = await ipcRenderer.invoke('check-whatsapp-number', { 
        phoneNumber, 
        accountId: accountId || 'default' 
      });
      
      console.log('[Number Filter] Validation result:', phoneNumber, result.valid ? 'VALID' : 'INVALID');
      return result.valid;
      
    } catch (error) {
      console.error('[Number Filter] Error checking number:', error);
      return false;
    }
  },
  
  // 批量验证号码（使用多个账号轮流检查，提高速度）
  batchCheckWhatsAppNumbers: async (numbers, accountIds) => {
    try {
      console.log('[Number Filter] Batch checking', numbers.length, 'numbers');
      
      const result = await ipcRenderer.invoke('batch-check-whatsapp-numbers', { 
        numbers, 
        accountIds 
      });
      
      console.log('[Number Filter] Batch check completed:', result.results?.length || 0, 'results');
      return result;
      
    } catch (error) {
      console.error('[Number Filter] Batch check error:', error);
      return { success: false, error: error.message };
    }
  },
  
  // 获取可用的已登录账号列表
  getAvailableAccounts: async () => {
    try {
      const accounts = await ipcRenderer.invoke('get-available-accounts');
      console.log('[Number Filter] Available accounts:', accounts.length);
      return accounts;
    } catch (error) {
      console.error('[Number Filter] Get accounts error:', error);
      return [];
    }
  }
});

(() => {
  console.log('[PRELOAD] ==================== PRELOAD 开始执行 ====================');
  
  // 方法1：从命令行参数获取（最可靠）
  let WA_ID = null;
  try {
    const args = process.argv || [];
    console.log('[PRELOAD] 所有命令行参数:', args);
    
    const accountArg = args.find(arg => arg && (arg.startsWith('--account-id=') || arg.includes('account-id')));
    console.log('[PRELOAD] 找到的账号参数:', accountArg);
    
    if (accountArg) {
      if (accountArg.startsWith('--account-id=')) {
        WA_ID = accountArg.replace('--account-id=', '');
      } else {
        // 尝试其他格式
        const match = accountArg.match(/account-id[=:](\S+)/);
        if (match) WA_ID = match[1];
      }
      console.log('[PRELOAD] 从命令行参数解析账号ID:', WA_ID);
    } else {
      console.warn('[PRELOAD] 未在命令行参数中找到 --account-id');
    }
  } catch (e) {
    console.error('[PRELOAD] 从命令行参数获取失败:', e);
  }
  
  // 方法2：从 window 对象获取（兜底）
  if (!WA_ID || WA_ID === 'undefined') {
    console.log('[PRELOAD] 尝试从 window 对象获取...');
    WA_ID = window.WA_ACCOUNT_ID;
    if (WA_ID && WA_ID !== 'undefined') {
      console.log('[PRELOAD] 从 window.WA_ACCOUNT_ID 获取账号ID:', WA_ID);
    } else {
      console.warn('[PRELOAD] window.WA_ACCOUNT_ID 也未获取到');
    }
  }
  
  console.log('[PRELOAD] 最终账号ID:', WA_ID, '类型:', typeof WA_ID);
  
  // 新策略：不阻塞等待账号ID，而是异步后台获取
  // 这样即使账号ID晚到，也不会影响其他功能的初始化
  if (!WA_ID || WA_ID === 'undefined') {
    console.warn('[PRELOAD] 账号ID未立即获取到，将异步后台获取');
    console.warn('[PRELOAD] 将检查 contextBridge 和 window 两种途径');
    
    // 立即注册WebView（使用临时ID或无ID）
    registerWebView();
    
    // 后台异步等待账号ID
    let attempts = 0;
    const maxAttempts = 50; // 最多等待5秒（缩短时间）
    
    const waitForId = () => {
      // 修复：同时检查 contextBridge (PRELOAD_ACCOUNT_ID) 和 window.WA_ACCOUNT_ID
      const bridgeId = PRELOAD_ACCOUNT_ID;
      const windowId = window.WA_ACCOUNT_ID;
      const currentId = bridgeId || windowId;
      
      attempts++;
      
      if (attempts % 10 === 0 && attempts < maxAttempts) {
        // 每10次（1秒）输出一次日志，避免日志过多
        console.log(`[PRELOAD] 后台轮询... 尝试 ${attempts}/${maxAttempts}，bridge=${bridgeId}, window=${windowId}`);
      }
      
      if (currentId && currentId !== 'undefined') {
        WA_ID = currentId;
        const source = bridgeId ? 'contextBridge' : 'window';
        console.log(`[PRELOAD] 后台获取到账号ID: ${WA_ID} (尝试 ${attempts} 次，来源: ${source})`);
        // 账号ID获取成功，无需再做什么，getAccountId() 会自动使用新的ID
      } else if (attempts < maxAttempts) {
        setTimeout(waitForId, 100);
      } else {
        // 超时但不报错，因为可能后续通过 contextBridge 设置成功
        console.log(`[PRELOAD] 后台轮询结束，将继续监听 contextBridge 更新`);
      }
    };
    
    // 延迟100ms后开始后台轮询（给早期注入一点时间）
    setTimeout(waitForId, 100);
  } else {
    // 立即可用
    console.log(`[PRELOAD] 账号ID立即可用: ${WA_ID}`);
    registerWebView();
  }
  
  // 注意：不要在 preload.js 中注册 WebView！
  // 原因：preload.js 运行在隔离上下文中，ipcRenderer.send 的 event.sender 
  // 会指向错误的 webContents，导致主进程无法正确获取 WebView
  // 
  // 正确的注册由 ChatArea.jsx 在 renderer 进程中完成，它可以传递正确的 wcId
  function registerWebView() {
    try {
      // 直接使用 WA_ID，避免在 getAccountId 定义之前调用
      const finalAccountId = WA_ID || PRELOAD_ACCOUNT_ID || 'wa_unknown';
      console.log(`[PRELOAD] 当前账号ID: ${finalAccountId}`);
      console.log(`[PRELOAD] WebView 注册由 ChatArea.jsx 负责，preload.js 不再重复注册`);
      
      // 已禁用：会导致使用错误的 event.sender
      // ipcRenderer.send('register-webview', { accountId: finalAccountId });
    } catch (e) {
      console.log('[PRELOAD] registerWebView 异常:', e.message);
    }
  }

  // ==================== Webhook 监听方案 ====================
  // 监听 WhatsApp Web 内部的用户信息变化事件
  function setupWhatsAppWebhook() {
    console.log('[WEBHOOK] 开始设置 WhatsApp Web 事件监听...');
    
    // 等待 WhatsApp Web 完全加载
    const checkInterval = setInterval(() => {
      try {
        // 检查 window.Store 是否可用
        if (window.Store && window.Store.Conn) {
          console.log('[WEBHOOK] WhatsApp Store 已加载');
          clearInterval(checkInterval);
          hookWhatsAppStore();
        }
      } catch (e) {
        // 继续等待
      }
    }, 500);
    
    // 30秒后超时
    setTimeout(() => {
      clearInterval(checkInterval);
      console.log('[WEBHOOK] WhatsApp Store 加载超时，尝试备用方案');
    }, 30000);
  }
  
  function hookWhatsAppStore() {
    try {
 console.log('[WEBHOOK] 开始 hook WhatsApp Store...');
      
      // 方案1：监听 Conn（连接信息）的变化
      if (window.Store && window.Store.Conn) {
        const originalConn = window.Store.Conn;
        
        // 立即尝试获取当前连接信息（手机号 + 头像）
        setTimeout(() => {
          try {
            const connInfo = window.Store.Conn;
            if (connInfo && connInfo.wid) {
              const phoneNumber = connInfo.wid.user || connInfo.wid._serialized;
              console.log('[WEBHOOK] 从 Store.Conn 获取到手机号:', phoneNumber);
              reportPhoneNumber(phoneNumber);
              
              // 同时尝试获取头像
              if (connInfo.profilePicThumb) {
 console.log('[WEBHOOK] 从 Store.Conn 获取到头像');
                const currentAccountId = getAccountId();
                ipcRenderer.send('webview-avatar-detected', {
                  accountId: currentAccountId,
                  avatarUrl: connInfo.profilePicThumb
                });
              }
            }
          } catch (e) {
            console.warn('[WEBHOOK] 从 Store.Conn 获取失败:', e);
          }
        }, 1000);
      }
      
      // 方案2：监听 Stream 事件
      if (window.Store && window.Store.Stream) {
        console.log('[WEBHOOK] 监听 Store.Stream 事件...');
        
        // Hook Stream 的 on 方法来捕获所有事件
        const originalOn = window.Store.Stream.on;
        if (originalOn && typeof originalOn === 'function') {
          window.Store.Stream.on = function(event, callback) {
            if (event === 'change:info' || event === 'change:stream') {
 console.log('[WEBHOOK] 捕获到 Stream 事件:', event);
              
              // 包装回调以提取信息
              const wrappedCallback = function(...args) {
                try {
                  console.log('[WEBHOOK] Stream 事件数据:', args);
                  extractPhoneFromEvent(args);
                } catch (e) {
                  console.warn('[WEBHOOK] 提取数据失败:', e);
                }
                return callback.apply(this, args);
              };
              
              return originalOn.call(this, event, wrappedCallback);
            }
            return originalOn.apply(this, arguments);
          };
        }
      }
      
      // 方案3：定期轮询 Me（当前用户信息）
      setupMePolling();
      
      // 方案4：监听 localStorage 变化
      setupLocalStorageMonitor();
      
    } catch (e) {
      console.error('[WEBHOOK] Hook 失败:', e);
    }
  }
  
  function setupMePolling() {
    console.log('[WEBHOOK] 开始轮询 Store.Me（手机号 + 头像）...');
    
    let pollCount = 0;
    const maxPolls = 60; // 最多轮询60次（30秒）
    let phoneReported = false;
    let avatarReported = false;
    
    const pollInterval = setInterval(() => {
      pollCount++;
      
      try {
        if (window.Store && window.Store.Me) {
          const me = window.Store.Me;
          
          // 检测手机号
          if (!phoneReported && me.wid && me.wid.user) {
            const phoneNumber = me.wid.user;
            console.log('[WEBHOOK] 从 Store.Me 获取到手机号:', phoneNumber);
            reportPhoneNumber(phoneNumber);
            phoneReported = true;
          }
          
          // 检测头像
          if (!avatarReported && me.profilePicThumb) {
 console.log('[WEBHOOK] 从 Store.Me 获取到头像');
            const currentAccountId = getAccountId();
            ipcRenderer.send('webview-avatar-detected', {
              accountId: currentAccountId,
              avatarUrl: me.profilePicThumb
            });
            avatarReported = true;
          }
          
          // 两者都检测到后停止轮询
          if (phoneReported && avatarReported) {
            console.log('[WEBHOOK] 手机号和头像都已检测完成，停止轮询');
            clearInterval(pollInterval);
            return;
          }
        }
      } catch (e) {
        // 继续轮询
      }
      
      if (pollCount >= maxPolls) {
        console.warn('[WEBHOOK] Store.Me 轮询超时');
        clearInterval(pollInterval);
      }
    }, 500);
  }
  
  function setupLocalStorageMonitor() {
    console.log('[WEBHOOK] 开始监听 localStorage 变化...');
    
    // 监听 storage 事件
    window.addEventListener('storage', (e) => {
      if (e.key === 'last-wid-md' || e.key === 'WASecretBundle') {
        console.log('[WEBHOOK] localStorage 变化:', e.key, e.newValue);
        
        if (e.newValue) {
          try {
            // 🌍 支持全球手机号格式（7-15位数字）
            const match = e.newValue.match(/(\d{7,15})@/);
            if (match && match[1]) {
              console.log('[WEBHOOK] 从 localStorage 事件获取到手机号:', match[1], `(${match[1].length}位)`);
              reportPhoneNumber(match[1]);
            }
          } catch (err) {
            console.warn('[WEBHOOK] 解析 localStorage 失败:', err);
          }
        }
      }
    });
    
    // 立即检查当前 localStorage
    setTimeout(() => {
      try {
        const widMd = localStorage.getItem('last-wid-md');
        if (widMd) {
          // 🌍 支持全球手机号格式（7-15位数字）
          const match = widMd.match(/(\d{7,15})@/);
          if (match && match[1]) {
            console.log('[WEBHOOK] 从 localStorage 直接读取到手机号:', match[1], `(${match[1].length}位)`);
            reportPhoneNumber(match[1]);
          }
        }
      } catch (e) {
        console.warn('[WEBHOOK] 读取 localStorage 失败:', e);
      }
    }, 2000);
  }
  
  function extractPhoneFromEvent(eventData) {
    try {
      // 尝试从事件数据中提取手机号
      const dataStr = JSON.stringify(eventData);
      // 🌍 支持全球手机号格式（7-15位数字）
      const phoneMatch = dataStr.match(/(\d{7,15})@c\.us/);
      
      if (phoneMatch && phoneMatch[1]) {
        console.log('[WEBHOOK] 从事件数据提取到手机号:', phoneMatch[1], `(${phoneMatch[1].length}位)`);
        reportPhoneNumber(phoneMatch[1]);
      }
    } catch (e) {
      console.warn('[WEBHOOK] 提取事件数据失败:', e);
    }
  }
  
  // 优化：缓存机制 + 批量队列
  const detectionCache = {
    phone: null,
    avatar: null,
    phoneTimestamp: 0,
    avatarTimestamp: 0,
    CACHE_TTL: 30000  // 缓存30秒
  };
  
  // 批量发送队列
  const batchQueue = {
    pending: {},  // { accountId: { phone, avatar, timestamp } }
    timer: null,
    BATCH_DELAY: 100  // 100ms内的请求合并
  };
  
  /**
   * 批量发送队列处理
   */
  function processBatchQueue() {
    if (Object.keys(batchQueue.pending).length === 0) return;
    
    const currentAccountId = getAccountId();
    const data = batchQueue.pending[currentAccountId];
    
    if (data) {
      console.log(` [批量发送] Phone: ${!!data.phone}, Avatar: ${!!data.avatar}, Cached: ${Date.now() - data.timestamp}ms`);
      
      ipcRenderer.send('webview-batch-detected', {
        accountId: currentAccountId,
        phone: data.phone,
        avatarUrl: data.avatar,
        timestamp: data.timestamp
      });
    }
    
    // 清空队列
    batchQueue.pending = {};
  }
  
  /**
   * 添加到批量队列（防抖）
   */
  function addToBatchQueue(phone, avatar) {
    const currentAccountId = getAccountId();
    const now = Date.now();
    
    // 合并同一账号的多次检测
    if (!batchQueue.pending[currentAccountId]) {
      batchQueue.pending[currentAccountId] = { timestamp: now };
    }
    
    if (phone) batchQueue.pending[currentAccountId].phone = phone;
    if (avatar) batchQueue.pending[currentAccountId].avatar = avatar;
    
    // 防抖：100ms内的请求合并
    if (batchQueue.timer) {
      clearTimeout(batchQueue.timer);
    }
    
    batchQueue.timer = setTimeout(() => {
      processBatchQueue();
      batchQueue.timer = null;
    }, batchQueue.BATCH_DELAY);
  }
  
  let reportedPhone = null;
  function reportPhoneNumber(phone) {
    // 强化清理：移除所有非数字字符（包括普通空格、不间断空格、零宽空格等）
    // 先转字符串，再去除前后空格，最后只保留数字
    let cleanPhone = String(phone || '')
      .trim()                           // 去除前后空格
      .replace(/[\s\u00A0\u200B-\u200D\uFEFF]/g, '')  // 移除各种空格字符
      .replace(/[^\d]/g, '');           // 只保留数字
    
    // 🌍 全球手机号验证规则
    if (cleanPhone.length < 7 || cleanPhone.length > 15) {
      console.warn('[WEBHOOK] 手机号长度无效:', cleanPhone.length);
      return;
    }
    
    // 验证：不能全是相同数字
    if (/^(\d)\1+$/.test(cleanPhone)) {
      console.warn('[WEBHOOK] 手机号格式异常（全相同数字）');
      return;
    }
    
    // 缓存检查：避免重复上报
    const now = Date.now();
    if (detectionCache.phone === cleanPhone && 
        (now - detectionCache.phoneTimestamp) < detectionCache.CACHE_TTL) {
      console.log('[CACHE] 手机号已缓存，跳过:', cleanPhone);
      return;
    }
    
    // 更新缓存
    detectionCache.phone = cleanPhone;
    detectionCache.phoneTimestamp = now;
    reportedPhone = cleanPhone;
    
    console.log('[WEBHOOK] 检测到手机号:', cleanPhone);
    
    // 添加到批量队列
    addToBatchQueue(cleanPhone, null);
  }

  // 获取当前账号ID的函数（供后续使用）
  // 修复：优先使用 contextBridge 传递的 ID，解决 contextIsolation 导致的上下文隔离问题
  const getAccountId = () => {
    // 第一优先级：从 contextBridge 设置的 PRELOAD_ACCOUNT_ID 读取
    if (PRELOAD_ACCOUNT_ID && PRELOAD_ACCOUNT_ID !== 'undefined') {
      if (WA_ID !== PRELOAD_ACCOUNT_ID) {
        const oldId = WA_ID;
        WA_ID = PRELOAD_ACCOUNT_ID;
        console.log(`[GET_ID] 账号ID从 contextBridge 更新: ${oldId} → ${WA_ID}`);
      }
      return WA_ID;
    }
    
    // 第二优先级：从 window.WA_ACCOUNT_ID 读取（虽然隔离，但作为备用）
    const injectedId = window.WA_ACCOUNT_ID;
    if (injectedId && injectedId !== 'undefined') {
      if (WA_ID !== injectedId) {
        const oldId = WA_ID;
        WA_ID = injectedId;
        console.log(`[GET_ID] 账号ID从 window 更新: ${oldId} → ${WA_ID}`);
      }
      return WA_ID;
    }
    
    // 第三优先级：使用缓存的真实 WA_ID
    if (WA_ID && WA_ID !== 'undefined' && !WA_ID.startsWith('wa_unknown_')) {
      return WA_ID;
    }
    
    // 第四优先级：如果是临时 ID，最后尝试更新
    if (WA_ID && WA_ID.startsWith('wa_unknown_')) {
      console.warn(`[GET_ID] 当前使用临时ID: ${WA_ID}`);
      console.warn(`[GET_ID] PRELOAD_ACCOUNT_ID=${PRELOAD_ACCOUNT_ID}, window.WA_ACCOUNT_ID=${window.WA_ACCOUNT_ID}`);
      
      // 再次尝试从 contextBridge 或 window 获取
      const retryId = PRELOAD_ACCOUNT_ID || window.WA_ACCOUNT_ID;
      if (retryId && retryId !== 'undefined') {
        WA_ID = retryId;
        console.log(`[GET_ID] 成功从临时ID更新为真实ID: ${retryId}`);
        return WA_ID;
      }
      
      // 仍然是临时 ID，返回它
      return WA_ID;
    }
    
    // 最后手段：生成新的临时 ID
    if (!WA_ID || WA_ID === 'undefined') {
      const tempId = `wa_unknown_${Math.random().toString(36).slice(2,8)}`;
      console.error('[GET_ID] 无法获取账号ID，生成临时ID:', tempId);
      console.error('[GET_ID] PRELOAD_ACCOUNT_ID:', PRELOAD_ACCOUNT_ID);
      console.error('[GET_ID] window.WA_ACCOUNT_ID:', window.WA_ACCOUNT_ID);
      return tempId;
    }
    
    return WA_ID;
  };

  // 防止把自己刚刚发送的消息再上报为"收到的消息"
  let lastSentText = null;
  let lastProcessedText = null;
  
  // 自动检测并上报手机号码和头像
  let phoneDetectionTimer = null;
  let lastDetectedPhone = null;
  let lastDetectedAvatar = null;
  let phoneDetectSuccessCount = 0;  // 手机号检测成功次数
  let avatarDetectSuccessCount = 0; // 头像检测成功次数
  
  const PHONE_DETECT_CONFIG = {
    MAX_SUCCESS_COUNT: 1,  // 检测成功1次即可停止
    INITIAL_DELAYS: [300, 1500, 4000],  // 初始检测时机：0.3秒、1.5秒、4秒（优化速度）
    MAX_ATTEMPTS: 3  // 最多尝试3次
  };
  
  function detectAndReportPhoneNumber() {
    try {
      const currentAccountId = getAccountId();
      console.log(`[PRELOAD] 开始检测手机号，当前账号ID: ${currentAccountId}`);
      
      // DEBUG: 通过 IPC 发送日志到主进程
      try {
        ipcRenderer.send('debug-log', `[PHONE_DETECT] 开始检测，账号ID: ${currentAccountId}`);
      } catch (e) {}
      
      let phone = null;
      
      // 方法0: 优先从 localStorage 获取（最快速、最可靠）
      try {
        const waUser = localStorage.getItem('last-wid-md');
        console.log(`[PRELOAD] localStorage['last-wid-md']: ${waUser || '(null)'}`);
        try {
          ipcRenderer.send('debug-log', `[PHONE_DETECT] localStorage['last-wid-md']: ${waUser || '(null)'}`);
        } catch (e) {}
        
        if (waUser) {
          // 支持多种格式：
          // 1. "601172100343:11@c.us" (带引号和后缀)
          // 2. 601172100343@c.us (标准格式)
          // 3. 1234567890@c.us (纯数字)
          const match = waUser.match(/"?(\d{7,15})(?::\d+)?@/);
          if (match && match[1]) {
            phone = match[1];
            console.log(`[PRELOAD] 从 localStorage 检测到手机号: ${phone}`);
            try {
              ipcRenderer.send('debug-log', `[PHONE_DETECT] 方法0(localStorage)成功: ${phone}`);
            } catch (e) {}
          } else {
            console.log(`[PRELOAD] localStorage 有值但格式不匹配`);
            try {
              ipcRenderer.send('debug-log', `[PHONE_DETECT] localStorage 格式不匹配: ${waUser}`);
            } catch (e) {}
          }
        } else {
          console.log(`[PRELOAD] localStorage['last-wid-md'] 为空`);
        }
      } catch (e) {
        console.warn('[PRELOAD] localStorage 检测失败:', e);
        try {
          ipcRenderer.send('debug-log', `[PHONE_DETECT] localStorage 异常: ${e.message}`);
        } catch (err) {}
      }
      
      // 如果 localStorage 没有，再检查 window.Store
      if (!phone && !window.Store) {
        console.log('[PRELOAD] window.Store 未加载，已尝试 localStorage');
        try {
          ipcRenderer.send('debug-log', `[PHONE_DETECT] window.Store 未加载`);
        } catch (e) {}
      } else if (!phone && window.Store) {
        console.log('[PRELOAD] window.Store 已加载，尝试从 Store 获取');
        console.log('[PRELOAD] Store.Conn:', !!window.Store.Conn);
        console.log('[PRELOAD] Store.Me:', !!window.Store.Me);
        if (window.Store.Conn) {
          console.log('[PRELOAD] Store.Conn.wid:', window.Store.Conn.wid);
        }
        if (window.Store.Me) {
          console.log('[PRELOAD] Store.Me.wid:', window.Store.Me.wid);
        }
      }
      
      // 方法1A: 从 window.Store.Conn 获取
      try {
        if (window.Store && window.Store.Conn && window.Store.Conn.wid) {
          const wid = window.Store.Conn.wid;
          if (wid.user) {
            phone = wid.user;
            console.log(`[PRELOAD] 从 Store.Conn.wid.user 检测到手机号: ${phone}`);
            try {
              ipcRenderer.send('debug-log', `[PHONE_DETECT] 方法1A成功: ${phone}`);
            } catch (e) {}
          } else if (wid._serialized) {
            // 尝试从序列化字符串中提取
            const match = wid._serialized.match(/(\d{7,15})@/);
            if (match && match[1]) {
              phone = match[1];
              console.log(`[PRELOAD] 从 Store.Conn.wid._serialized 检测到手机号: ${phone}`);
              try {
                ipcRenderer.send('debug-log', `[PHONE_DETECT] 方法1A(serialized)成功: ${phone}`);
              } catch (e) {}
            }
          }
        }
      } catch (e) {
        console.warn('[PRELOAD] Store.Conn 检测失败:', e);
      }
      
      // 方法1B: 从 window.Store.Me 获取
      if (!phone) {
        try {
          if (window.Store && window.Store.Me && window.Store.Me.wid) {
            const wid = window.Store.Me.wid;
            if (wid.user) {
              phone = wid.user;
              console.log(`[PRELOAD] 从 Store.Me.wid.user 检测到手机号: ${phone}`);
              try {
                ipcRenderer.send('debug-log', `[PHONE_DETECT] 方法1B成功: ${phone}`);
              } catch (e) {}
            } else if (wid._serialized) {
              const match = wid._serialized.match(/(\d{7,15})@/);
              if (match && match[1]) {
                phone = match[1];
                console.log(`[PRELOAD] 从 Store.Me.wid._serialized 检测到手机号: ${phone}`);
                try {
                  ipcRenderer.send('debug-log', `[PHONE_DETECT] 方法1B(serialized)成功: ${phone}`);
                } catch (e) {}
              }
            }
          }
        } catch (e) {
          console.warn('[PRELOAD] Store.Me 检测失败:', e);
        }
      }
      
      // localStorage 已在方法0中检测，此处跳过
      
      // 方法2: 从页面 DOM 中查找
      if (!phone) {
        try {
          // 查找设置面板中的手机号
          const profileSelectors = [
            '[data-testid="chat-info-drawer"] span',
            '[data-testid="drawer-right"] span',
            'div[data-tab="1"] span',
            'header span[dir="auto"]'
          ];
          
          for (const selector of profileSelectors) {
            const elements = document.querySelectorAll(selector);
            for (const el of elements) {
              const text = el.textContent || '';
              const phoneMatch = text.match(/\+?(\d{10,15})/);
              if (phoneMatch) {
                phone = phoneMatch[1];
                break;
              }
            }
            if (phone) break;
          }
        } catch (e) {}
      }
      
      // 方法3: 从 window.__STORE__ 获取（如果可用）
      if (!phone) {
        try {
          if (window.Store && window.Store.Conn && window.Store.Conn.wid) {
            const wid = window.Store.Conn.wid;
            if (wid && wid.user) {
              phone = wid.user;
            }
          }
        } catch (e) {}
      }
      
      // 如果检测到新的手机号，上报给主进程
      if (phone && phone !== lastDetectedPhone) {
        lastDetectedPhone = phone;
        phoneDetectSuccessCount = 1;
        console.log(`[PRELOAD] 检测到手机号: ${phone}, 账号ID: ${currentAccountId}`);
        
        // 🔥 DEBUG: 发送到主进程
        try {
          ipcRenderer.send('debug-log', `[PHONE_DETECT] 检测成功: ${phone}, 账号ID: ${currentAccountId}`);
        } catch (e) {}
        
        ipcRenderer.send('webview-phone-detected', {
          accountId: currentAccountId,
          phone: phone
        });
        
        // 优化：首次成功即停止，无需重复检测
 console.log(`[PHONE_DETECT] 首次检测成功，立即停止`);
        return true;
      } else if (phone && phone === lastDetectedPhone) {
        phoneDetectSuccessCount++;
        console.log(`[PHONE_DETECT] 手机号稳定: ${phone} (第${phoneDetectSuccessCount}次确认)`);
        return true;
      } else if (!phone) {
        console.log(`[PRELOAD] 未检测到手机号`);
        
        // 🔥 DEBUG: 发送到主进程
        try {
          ipcRenderer.send('debug-log', `[PHONE_DETECT] 未检测到手机号，账号ID: ${currentAccountId}`);
        } catch (e) {}
        return false;
      }
      
    } catch (e) {
      console.warn('[PRELOAD] 手机号检测失败:', e);
    }
  }
  
  /**
   * 停止手机号和头像检测
   */
  function stopPhoneDetection() {
    if (phoneDetectionTimer) {
      clearInterval(phoneDetectionTimer);
      phoneDetectionTimer = null;
      console.log('[PHONE_DETECT] ⏹ 已停止定期检测');
    }
  }
  
  // 检测并上报账号头像
  function detectAndReportAvatar() {
    try {
console.log('[ AVATAR] 开始头像检测...');
      let avatarUrl = null;
      let detectionMethod = null;
      let hasDefaultAvatar = false;  // 标记是否是默认头像（无头像）
      
      // 方法1: 从头部导航栏获取头像（最常用且最可靠）
      try {
        // 优化：先检查是否有 default-user 元素（说明账号没有头像）
        const defaultUserElement = document.querySelector('header [data-testid="default-user"]');
        if (defaultUserElement) {
          hasDefaultAvatar = true;
          console.log('[ AVATAR] 检测到 default-user 元素，账号未上传头像');
          // 直接跳过后续检测
        } else {
          // 2025年最新选择器（按优先级排序）
          const headerSelectors = [
            // 最新版 WhatsApp (2025+) - 最可靠的选择器
            'header img[src^="https://pps.whatsapp.net"]',
            'header img[src^="blob:http"]',
            'header span[data-testid="default-user"] img',
            'header div[role="button"] img[src*="pps.whatsapp"]',
            // 备用选择器
            'header button[aria-label*="Profile"] img',
            'header [data-testid="menu"] img',
            'header div[role="button"] img',
            'header img[alt*="profile" i]',
            'header img[src*="https://web.whatsapp.com"]',
            // 通用头像选择器
            'header img:not([alt="search"]):not([alt="close"]):not([alt="back"])'
          ];
          
          // 优化：只输出一次尝试日志
          console.log(`[ AVATAR] 方法1: 检测头像 (${headerSelectors.length}个选择器)`);
          
          for (let i = 0; i < headerSelectors.length; i++) {
            const selector = headerSelectors[i];
            const img = document.querySelector(selector);
            
            if (img) {
              // 检测是否是默认头像（账号没有上传头像）
              if (img.src && (img.src.includes('default') || img.src.includes('data:image') || img.src.length < 20)) {
                hasDefaultAvatar = true;
                console.log(`[ AVATAR] 检测到默认头像，账号未上传头像`);
                break;
              }
              
              if (img.src && img.src.length > 20 && 
                  (img.src.includes('pps.whatsapp.net') || img.src.startsWith('blob:'))) {
                
                avatarUrl = img.src;
                detectionMethod = `方法1-Header[${i+1}]`;
                console.log(`[ AVATAR] 方法1成功! (选择器 ${i+1})`);
                break;
              }
            }
          }
        }
      } catch (e) {
        console.error('[ AVATAR] 方法1失败:', e);
      }
      
      // 方法2: 从侧边栏个人资料获取
      if (!avatarUrl) {
        try {
          const profileSelectors = [
            '[data-testid="drawer-right"] img[src*="https://pps.whatsapp.net"]',
            '[data-testid="drawer-right"] img[src*="blob:"]',
            'div[data-tab="1"] img[src*="https://pps.whatsapp.net"]',
            'div[data-tab="1"] img[src*="blob:"]',
            '[data-testid="chat-info-drawer"] img[src*="https://"]'
          ];
          
          for (const selector of profileSelectors) {
            const img = document.querySelector(selector);
            if (img && img.src && img.src.length > 20 && !img.src.includes('default')) {
              avatarUrl = img.src;
              console.log(`[PRELOAD] 方法2成功: 从侧边栏 (${selector}) 获取头像`);
              break;
            }
          }
        } catch (e) {
          console.warn('[PRELOAD] 方法2失败:', e);
        }
      }
      
      // 方法3: 从 WhatsApp 内部对象获取（最准确但需要等待加载）
      if (!avatarUrl) {
        try {
          // 尝试多个可能的 Store 路径
          if (window.Store) {
            // 方案A: Store.Conn.profilePicThumb
            if (window.Store.Conn && window.Store.Conn.profilePicThumb) {
              avatarUrl = window.Store.Conn.profilePicThumb;
              console.log('[PRELOAD] 方法3A成功: 从 Store.Conn.profilePicThumb 获取');
            }
            // 方案B: Store.Me (当前用户信息)
            else if (window.Store.Me && window.Store.Me.profilePicThumb) {
              avatarUrl = window.Store.Me.profilePicThumb;
              console.log('[PRELOAD] 方法3B成功: 从 Store.Me.profilePicThumb 获取');
            }
            // 方案C: Store.ProfilePic
            else if (window.Store.ProfilePic) {
              const myWid = window.Store.Me?.wid || window.Store.Conn?.wid;
              if (myWid) {
                // 尝试获取当前用户的头像
                const profilePic = window.Store.ProfilePic.get(myWid);
                if (profilePic && profilePic.img) {
                  avatarUrl = profilePic.img;
                  console.log('[PRELOAD] 方法3C成功: 从 Store.ProfilePic 获取');
                }
              }
            }
          }
        } catch (e) {
          console.warn('[PRELOAD] 方法3失败:', e);
        }
      }
      
      // 方法4: 扫描所有图片，找到最大尺寸的（很可能是个人头像）
      if (!avatarUrl) {
        try {
          const allImages = Array.from(document.querySelectorAll('header img, [data-testid="default-user"] img'));
          let largestImg = null;
          let maxSize = 0;
          
          for (const img of allImages) {
            const size = img.naturalWidth * img.naturalHeight;
            if (size > maxSize && img.src && img.src.length > 20 && !img.src.includes('default')) {
              maxSize = size;
              largestImg = img;
            }
          }
          
          if (largestImg) {
            avatarUrl = largestImg.src;
            console.log(`[PRELOAD] 方法4成功: 从最大图片获取 (${largestImg.naturalWidth}x${largestImg.naturalHeight})`);
          }
        } catch (e) {
          console.warn('[PRELOAD] 方法4失败:', e);
        }
      }
      
      // 优化：如果检测到默认头像（账号没有上传头像），立即停止检测
      if (hasDefaultAvatar && !avatarUrl) {
        console.log('[ AVATAR] 账号未上传头像，停止检测');
        
        // 缓存"无头像"状态，避免重复检测
        const now = Date.now();
        if (detectionCache.avatar !== 'NO_AVATAR' || 
            (now - detectionCache.avatarTimestamp) > detectionCache.CACHE_TTL) {
          detectionCache.avatar = 'NO_AVATAR';
          detectionCache.avatarTimestamp = now;
          lastDetectedAvatar = 'NO_AVATAR';
          avatarDetectSuccessCount = 1;
        }
        
        return 'no-avatar'; // 返回特殊值，表示"确认无头像"
      }
      
      // 缓存检查 + 批量队列：如果检测到新的头像
      if (avatarUrl && avatarUrl !== 'undefined' && avatarUrl.length > 20) {
        const now = Date.now();
        
        // 缓存检查：避免重复上报
        if (detectionCache.avatar === avatarUrl && 
            (now - detectionCache.avatarTimestamp) < detectionCache.CACHE_TTL) {
          console.log('[ AVATAR] 头像已缓存，跳过');
          return true;
        }
        
        // 更新缓存
        detectionCache.avatar = avatarUrl;
        detectionCache.avatarTimestamp = now;
        lastDetectedAvatar = avatarUrl;
        avatarDetectSuccessCount = 1;
        
        console.log(`[ AVATAR] 检测成功! ${detectionMethod}`);
        
        // 添加到批量队列
        addToBatchQueue(null, avatarUrl);
        
        return true;
      } else if (avatarUrl && avatarUrl === lastDetectedAvatar) {
        avatarDetectSuccessCount++;
        return true;
      } else if (!avatarUrl && !hasDefaultAvatar) {
        // 只有在既没有头像URL，也没有检测到默认头像时，才认为是"检测中"
        const allHeaderImages = document.querySelectorAll('header img');
        
        // 优化：如果 header 中没有图片元素，说明页面尚未加载完成或账号未上传头像
        if (allHeaderImages.length === 0) {
          console.log('[ AVATAR] header 中无图片元素，可能页面未加载完成或账号未上传头像');
          return false;
        } else {
          console.log(`[ AVATAR] 检测中... (header中有 ${allHeaderImages.length} 个图片元素)`);
          return false;
        }
      }
      
    } catch (e) {
console.error('[ AVATAR] 头像检测异常:', e);
      return false;
    }
    
    return false;
  }
  
  /**
   * 🆕 手动触发头像检测（供外部调用）
   */
  window.manualDetectAvatar = function() {
 console.log('\n[ AVATAR] 手动触发头像检测...');
    detectAndReportAvatar();
  };
  
  // 优化：智能IP检测（防抖、缓存、定时刷新）
  let lastDetectedIP = null;
  let lastDetectTime = 0;
  let ipDetectTimer = null;
  let isDetecting = false;
  let ipDetectSuccessCount = 0;  // 成功检测次数
  
  const IP_DETECT_CONFIG = {
    DEBOUNCE_TIME: 3000,           // 防抖时间：3秒
    CACHE_DURATION: 300000,        // 缓存时长：5分钟
    AUTO_REFRESH_INTERVAL: 600000, // 自动刷新：10分钟（仅首次成功后）
    MIN_INTERVAL: 2000,            // 最小间隔：2秒
    MAX_SUCCESS_COUNT: 2           // 最多成功检测次数（避免无限循环）
  };
  
  /**
   * 智能IP检测（带防抖和缓存）
   */
  function detectAndReportIPAddress() {
    try {
      const currentAccountId = getAccountId();
      const now = Date.now();
      
      // 检查是否正在检测（静默跳过，不输出日志）
      if (isDetecting) {
        return;
      }
      
      // 检查最小时间间隔（静默跳过，不输出日志）
      if (now - lastDetectTime < IP_DETECT_CONFIG.MIN_INTERVAL) {
        return;
      }
      
      // 防抖：清除之前的定时器
      if (ipDetectTimer) {
        clearTimeout(ipDetectTimer);
      }
      
      // 设置新的防抖定时器
      ipDetectTimer = setTimeout(async () => {
        try {
          isDetecting = true;
          lastDetectTime = now;
          
          console.log(`[IP_DETECT] 开始检测IP...`);
          
          // 调用主进程的 get-proxy-ip 接口
          const result = await ipcRenderer.invoke('get-proxy-ip', currentAccountId);
          
          // 优化：如果账号没有配置代理，停止检测，不设置自动刷新
          if (result.hasProxy === false) {
            console.log('[IP_DETECT] 账号未配置代理，停止检测');
            cancelAutoRefresh();
            return;
          }
          
          if (result.success && result.ip) {
            const ipAddress = result.ip;
            const ipLocation = result.location;
            
            // 只在IP变化时打印日志
            if (ipAddress !== lastDetectedIP) {
              lastDetectedIP = ipAddress;
              ipDetectSuccessCount = 1; // 重置成功计数
              console.log(`[IP_DETECT] IP: ${ipAddress}${ipLocation ? ' - ' + ipLocation.country : ''}`);
              
              // 首次成功后设置自动刷新定时器（10分钟）
              scheduleAutoRefresh();
            } else {
              ipDetectSuccessCount++;
              // 优化：静默处理，不输出日志
              
              // 达到最大成功次数后，停止自动刷新
              if (ipDetectSuccessCount >= IP_DETECT_CONFIG.MAX_SUCCESS_COUNT) {
                console.log(`[IP_DETECT] 已达最大检测次数(${IP_DETECT_CONFIG.MAX_SUCCESS_COUNT})，停止自动刷新`);
                cancelAutoRefresh();
              } else {
                // 继续设置下一次自动刷新
                scheduleAutoRefresh();
              }
            }
            
          } else {
            console.warn('[IP_DETECT] 失败:', result.error || result.message || '未知错误');
          }
          
        } catch (error) {
          console.error('[IP_DETECT] 异常:', error.message);
        } finally {
          isDetecting = false;
        }
      }, IP_DETECT_CONFIG.DEBOUNCE_TIME);
      
    } catch (e) {
      console.warn('[IP_DETECT] 失败:', e.message);
    }
  }
  
  /**
   * 安排自动刷新IP检测
   */
  let autoRefreshTimer = null;
  function scheduleAutoRefresh() {
    // 清除之前的定时器
    if (autoRefreshTimer) {
      clearTimeout(autoRefreshTimer);
    }
    
    // 检查是否已达到最大检测次数
    if (ipDetectSuccessCount >= IP_DETECT_CONFIG.MAX_SUCCESS_COUNT) {
      console.log(`[IP_DETECT] 已达最大检测次数，不再设置自动刷新`);
      return;
    }
    
    // 设置新的自动刷新定时器（仅在未达到上限时）
    autoRefreshTimer = setTimeout(() => {
      console.log('[IP_DETECT] 自动刷新...');
      lastDetectTime = 0; // 重置时间戳，允许立即检测
      detectAndReportIPAddress();
    }, IP_DETECT_CONFIG.AUTO_REFRESH_INTERVAL);
  }
  
  /**
   * 取消自动刷新IP检测
   */
  function cancelAutoRefresh() {
    if (autoRefreshTimer) {
      clearTimeout(autoRefreshTimer);
      autoRefreshTimer = null;
      console.log('[IP_DETECT] 已取消自动刷新定时器');
    }
  }
  
  // 优化：智能 Store 检测（减少等待时间，提前终止）
      function waitForStore(callback, maxAttempts = 20) {
        let attempts = 0;
        const checkInterval = setInterval(() => {
          attempts++;
          
          // 更详细的检测逻辑
          const hasStore = typeof window.Store !== 'undefined';
          const hasConn = hasStore && window.Store.Conn;
          const hasMe = hasStore && window.Store.Me;
          const hasAnyStore = hasConn || hasMe;
          
          // 智能检测：检查页面是否已加载完成
          const pageReady = document.readyState === 'complete';
          const hasWhatsAppUI = !!document.querySelector('#app');
          
          // 优化：只在关键节点输出日志（1, 5, 10, 15, 20）
          if (attempts === 1 || attempts === 5 || attempts === 10 || attempts === 15 || attempts >= maxAttempts) {
            console.log(`[PRELOAD] Store检测 (${attempts}/${maxAttempts}): Store=${hasStore}, Conn=${hasConn}, Me=${hasMe}, PageReady=${pageReady}`);
          }
          
          if (hasAnyStore) {
            console.log(`[PRELOAD] window.Store 已加载（${attempts}次）`);
            clearInterval(checkInterval);
            callback(true);
          } else if (attempts >= maxAttempts) {
            console.log(`[PRELOAD] Store 未加载（${maxAttempts}次后），使用备用方法`);
            clearInterval(checkInterval);
            callback(false);
          } else if (attempts >= 10 && pageReady && hasWhatsAppUI && !hasStore) {
            // 提前终止：页面已加载完成但 Store 仍未加载，说明可能被阻止或版本不兼容
            console.log(`[PRELOAD] 页面已加载但 Store 未出现，提前终止（${attempts}次）`);
            clearInterval(checkInterval);
            callback(false);
          }
        }, 1000);
      }
  
  // 定期检测手机号、头像和IP
  function startPhoneDetection() {
    if (phoneDetectionTimer) return;
    
    console.log('[PRELOAD] 启动手机号、头像和IP检测系统...');
    
    // 新方案：启动 Webhook 监听（主要方案）
    setupWhatsAppWebhook();
    
    // 改进：先等待 window.Store 加载，再开始检测
    console.log('[PRELOAD] 等待 WhatsApp Store 加载...');
    try {
      ipcRenderer.send('debug-log', `[STORE] 开始等待 window.Store 加载...`);
    } catch (e) {}
    
    waitForStore((storeLoaded) => {
      if (storeLoaded) {
        console.log('[PRELOAD] Store 加载完成，开始检测');
      } else {
        console.log('[PRELOAD] Store 加载超时，使用备用方法检测');
      }
      
      // ✅ 优化 2：分别追踪手机号和头像的检测状态，独立停止
      let attemptCount = 0;
      let phoneDetectionComplete = false;  // 手机号检测完成标志
      let avatarDetectionComplete = false;  // 头像检测完成标志
      const timeouts = [];  // 存储所有 timeout ID，以便在成功后取消
      
      PHONE_DETECT_CONFIG.INITIAL_DELAYS.forEach((delay, index) => {
        const timeoutId = setTimeout(() => {
          attemptCount++;
          console.log(`[PRELOAD] 第${attemptCount}次检测（${delay}ms后）...`);
          
          // ✅ 只检测未完成的项目
          let phoneSuccess = false;
          let avatarResult = false;
          
          if (!phoneDetectionComplete) {
            phoneSuccess = detectAndReportPhoneNumber();
            if (phoneSuccess) {
              phoneDetectionComplete = true;
              console.log(`[PRELOAD] ✓ 手机号检测成功，第${attemptCount}次尝试`);
            }
          } else {
            console.log(`[PRELOAD] ⏭ 跳过手机号检测（已完成）`);
          }
          
          if (!avatarDetectionComplete) {
            avatarResult = detectAndReportAvatar();
            // avatarResult 可能是：true（有头像）、'no-avatar'（确认无头像）、false（检测中）
            const avatarComplete = (avatarResult === true || avatarResult === 'no-avatar');
            if (avatarComplete) {
              avatarDetectionComplete = true;
              if (avatarResult === 'no-avatar') {
                console.log(`[PRELOAD] ✓ 头像检测完成（无头像），第${attemptCount}次尝试`);
              } else {
                console.log(`[PRELOAD] ✓ 头像检测成功，第${attemptCount}次尝试`);
              }
            }
          } else {
            console.log(`[PRELOAD] ⏭ 跳过头像检测（已完成）`);
          }
          
          // ✅ 如果两者都完成了，提前停止
          if (phoneDetectionComplete && avatarDetectionComplete) {
            console.log('[PRELOAD] 手机号和头像都已检测完成，停止后续检测');
            // 取消所有未执行的检测
            timeouts.forEach(id => clearTimeout(id));
            stopPhoneDetection();
          }
        }, delay);
        timeouts.push(timeoutId);
      });
      
      // 移除无限循环的 setInterval
      // 改为仅在前3次检测失败时才继续
      // phoneDetectionTimer 会在 stopPhoneDetection() 中清理
      
      console.log('[PRELOAD] 手机号和头像检测已启动（最多3次尝试）');
    });
    
    // IP检测独立启动（不依赖 Store）
    // 首次检测延迟5秒，避免与其他检测冲突
    setTimeout(() => {
      console.log('[PRELOAD] 首次IP检测...');
      detectAndReportIPAddress();
    }, 5000);
    
    // 移除定期检测：由自动刷新机制控制（10分钟一次）
    // setInterval 会导致不必要的频繁检测
    
    console.log('[PRELOAD] IP检测已启动（首次5秒后，之后每10分钟自动刷新）');
  }

  // 在页面环境挂载发送消息 API，供 WarmerManager 直接调用
  function attachWarmerApi() {
    if (window.WhatsAppWarmer && typeof window.WhatsAppWarmer.sendMessage === 'function') {
      return; // 已挂载
    }
    window.WhatsAppWarmer = {
      /**
       * 在当前聊天窗口发送消息
       * @param {string} text 要发送的文本
       * @param {boolean} enterOnFail 若找不到发送按钮，是否尝试回车
       * @returns {Promise<{success:boolean,error?:string}>}
       */
      async sendMessage(text, enterOnFail = true) {
        try {
          const input = document.querySelector('[contenteditable="true"]') || document.querySelector('#main [contenteditable="true"]');
          if (!input) {
            return { success: false, error: 'input_not_found' };
          }
          input.focus();

          // 在写入前清空输入框，避免重复粘贴导致内容拼接
          try {
            // 若页面已有写入锁，则放弃本次写入以避免冲突
            if (window.__warmerWritingLock) {
              return { success: false, error: 'writing_locked' };
            }
            // 标记正在写入，防止并发重复
            input.setAttribute('data-warmer-writing', '1');
            window.__warmerWritingLock = true;
            document.execCommand('selectAll', false, null);
            document.execCommand('delete', false, null);
          } catch (e) {
            try { input.textContent = ''; } catch (_) {}
          }

          // 使用 execCommand 更贴近用户输入，若失败则回退 textContent
          try {
            document.execCommand('insertText', false, text);
          } catch (e) {
            input.textContent = text;
            try { input.dispatchEvent(new InputEvent('input', { bubbles: true })); } catch (_) {}
          }

          // 清除写入标记
          try { input.removeAttribute('data-warmer-writing'); } catch (_) {}
          try { window.__warmerWritingLock = false; } catch (_) {}

          // 查找发送按钮（尽可能找到可点击的祖先元素）
          const findSendButton = () => {
            // 优先在 #main footer 内查找 send 图标（语言无关），再在整个文档内兜底
            const span = document.querySelector('#main footer span[data-icon="send"]') || document.querySelector('span[data-icon="send"]');
            // 多语言 aria-label 适配：英文/中文/马来语/印尼语（使用包含匹配以提升兼容性）
            const sendAriaLabels = ['Send', '发送', 'Hantar', 'Kirim'];
            let ariaBtn = null;
            for (const lbl of sendAriaLabels) {
              ariaBtn = document.querySelector(`#main footer button[aria-label*="${lbl}"]`) || document.querySelector(`button[aria-label*="${lbl}"]`);
              if (ariaBtn) break;
            }
            if (ariaBtn) return ariaBtn;
            if (span) return span.closest('button') || span.closest('div[role="button"]') || span;
            const candidates = Array.from(document.querySelectorAll('#main footer button, #main footer div[role="button"], button, div[role="button"]'));
            for (const c of candidates) {
              try { if (c.querySelector && c.querySelector('span[data-icon="send"]')) return c; } catch(e) {}
            }
            return null;
          };

          const sendEl = findSendButton();
          if (sendEl) {
            // 模拟真实点击序列（pointer + mouse）
            try {
              ['pointerdown','pointerup','mousedown','mouseup','click'].forEach(type => {
                sendEl.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, view: window, buttons: 1 }));
              });
            } catch (e) {
              try { sendEl.click(); } catch (_) {}
            }
          } else if (enterOnFail) {
            // 回车发送（keydown/keypress/keyup 全套）
            const evt = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true };
            try { input.dispatchEvent(new KeyboardEvent('keydown', evt)); } catch(e) {}
            try { input.dispatchEvent(new KeyboardEvent('keypress', evt)); } catch(e) {}
            try { input.dispatchEvent(new KeyboardEvent('keyup', evt)); } catch(e) {}
          } else {
            return { success: false, error: 'send_button_not_found' };
          }

          lastSentText = text;
          return { success: true };
        } catch (err) {
          return { success: false, error: err?.message || 'unknown_error' };
        }
      }
    };
    console.log('[PRELOAD] WhatsAppWarmer API 已挂载到页面环境');
  }

  ipcRenderer.on('wa-send-message', (event, { text }) => {
    console.log(`[PRELOAD] 收到发送消息指令: "${text}"`);
    const delay = 200 + Math.floor(Math.random() * 1300);
    console.log(`[PRELOAD] 将在 ${delay}ms 后发送消息`);
    setTimeout(async () => {
      try {
        const res = await (window.WhatsAppWarmer && window.WhatsAppWarmer.sendMessage ? window.WhatsAppWarmer.sendMessage(text) : Promise.resolve({ success: false, error: 'api_not_ready' }));
        if (!res.success) {
          console.log('[PRELOAD] 发送失败:', res.error);
        }
      } catch (e) {
        console.log('[PRELOAD] 发送异常:', e);
      }
    }, delay);
  });

  /**
   * ✅ 新增：检测消息是否发送成功
   * 通过查找消息气泡和双勾图标
   */
  async function checkMessageSent() {
    console.log('[PRELOAD] 检测消息发送状态...');
    
    try {
      // 等待消息出现在聊天中
      await new Promise(r => setTimeout(r, 1000));
      
      // 查找最后一条消息（自己发送的消息在右侧）
      const messageContainers = document.querySelectorAll('[data-id]');
      if (messageContainers.length === 0) {
        console.log('[PRELOAD] ❌ 未找到消息容器');
        return false;
      }
      
      // 获取最后一条消息
      const lastMessage = messageContainers[messageContainers.length - 1];
      
      // 检查是否有错误图标
      const errorIcon = lastMessage.querySelector('[data-icon="msg-dblcheck-ack"]') === null &&
                       lastMessage.querySelector('[data-icon="msg-check"]') === null &&
                       lastMessage.querySelector('[data-icon="msg-time"]') !== null;
      
      if (errorIcon) {
        console.log('[PRELOAD] ❌ 检测到发送失败（无勾图标）');
        return false;
      }
      
      // 检查是否有单勾或双勾（发送成功的标志）
      const singleCheck = lastMessage.querySelector('[data-icon="msg-check"]');
      const doubleCheck = lastMessage.querySelector('[data-icon="msg-dblcheck"]') ||
                         lastMessage.querySelector('[data-icon="msg-dblcheck-ack"]');
      
      if (singleCheck || doubleCheck) {
        console.log('[PRELOAD] ✅ 检测到发送成功（有勾图标）');
        return true;
      }
      
      // 如果没有明确的失败标志，假定成功
      console.log('[PRELOAD] ⚠️ 未检测到明确的成功/失败标志，假定成功');
      return true;
      
    } catch (error) {
      console.error('[PRELOAD] 检测消息状态时出错:', error);
      // 出错时假定成功，避免误判
      return true;
    }
  }

  /**
   * ✅ 新增：检测号码是否是 WhatsApp 号码
   */
  ipcRenderer.on('wa-check-number', async (event, data) => {
    const { phone, responseChannel } = data;
    console.log(`[PRELOAD] 🔍 检测号码是否是 WhatsApp: ${phone}`);
    
    try {
      // 🔥 新方法：通过搜索检测（不打开对话）
      console.log(`[PRELOAD] 🔍 步骤1：查找搜索框`);
      
      // 1. 查找搜索框
      const searchBox = document.querySelector('div[contenteditable="true"][data-tab="3"]') ||
                       document.querySelector('div[contenteditable="true"][role="textbox"]') ||
                       (() => {
                         const allEditable = document.querySelectorAll('[contenteditable="true"]');
                         for (const el of allEditable) {
                           const inFooter = el.closest('footer');
                           if (!inFooter) {  // 不在 footer 中的第一个就是搜索框
                             return el;
                           }
                         }
                         return allEditable[0];
                       })();
      
      if (!searchBox) {
        console.log(`[PRELOAD] ❌ 未找到搜索框`);
        ipcRenderer.send(responseChannel, {
          valid: false,
          reason: '未找到搜索框'
        });
        return;
      }
      
      console.log(`[PRELOAD] ✅ 找到搜索框，开始搜索号码`);
      
      // 2. 清空并输入号码
      searchBox.textContent = '';
      searchBox.innerHTML = '';
      searchBox.click();
      await new Promise(r => setTimeout(r, 300));
      
      searchBox.focus();
      await new Promise(r => setTimeout(r, 200));
      
      // 输入号码
      document.execCommand('selectAll', false, null);
      document.execCommand('delete', false, null);
      document.execCommand('insertText', false, phone);
      
      console.log(`[PRELOAD] ✅ 已输入号码: ${phone}，等待搜索结果...`);
      
      // 3. 等待搜索结果
      await new Promise(r => setTimeout(r, 2000));
      
      // 4. 检查是否有搜索结果
      const contactSelectors = [
        '[data-testid="cell-frame-container"]',
        'div[role="listitem"]',
        'div[role="row"]'
      ];
      
      let hasResult = false;
      for (const selector of contactSelectors) {
        const elements = document.querySelectorAll(selector);
        if (elements.length > 0) {
          console.log(`[PRELOAD] 🔍 选择器 ${selector} 找到 ${elements.length} 个结果`);
          
          // 检查结果中是否包含号码
          for (const el of elements) {
            const text = el.textContent || '';
            if (text.includes(phone) || text.replace(/\D/g, '').includes(phone.replace(/\D/g, ''))) {
              hasResult = true;
              console.log(`[PRELOAD] ✅ 找到匹配的联系人`);
              break;
            }
          }
        }
        if (hasResult) break;
      }
      
      // 5. 清空搜索框（不点击进入对话）
      searchBox.textContent = '';
      searchBox.innerHTML = '';
      searchBox.blur();
      
      console.log(`[PRELOAD] 🧹 已清空搜索框`);
      
      // 6. 返回检测结果
      if (hasResult) {
        console.log(`[PRELOAD] ✅ 检测结果：是 WhatsApp 号码`);
        ipcRenderer.send(responseChannel, {
          valid: true
        });
      } else {
        console.log(`[PRELOAD] ❌ 检测结果：不是 WhatsApp 号码（无搜索结果）`);
        ipcRenderer.send(responseChannel, {
          valid: false,
          reason: '未找到该联系人（不是 WhatsApp 号码）'
        });
      }
      
    } catch (error) {
      console.error(`[PRELOAD] 检测号码时出错:`, error);
      ipcRenderer.send(responseChannel, {
        valid: true  // 出错时假定有效，避免误判
      });
    }
  });

  ipcRenderer.on('wa-send-advanced', async (event, sendData) => {
    console.log(`[PRELOAD] 高级发送: ${sendData.type}`);
    const { responseChannel, phone } = sendData;
    
    try {
      // 等待 WhatsApp 界面加载完成
      await new Promise(r => setTimeout(r, 500));
      
      // 处理 Buttons 类型
      if (sendData.type === 'Buttons') {
        const debugMsg = `[PRELOAD] Buttons: ${sendData.buttons ? sendData.buttons.length : 0} items, hasMedia=${!!sendData.mediaUrl}`;
        console.log(debugMsg);
        
        // 通过 IPC 发送调试信息到主进程
        try {
          ipcRenderer.send('blaster-debug', { message: debugMsg });
        } catch (e) {}
        
        // 🔥 关键：Buttons 带图片需要先上传图片
        if (sendData.mediaUrl) {
          console.log('[PRELOAD-Buttons] 🖼️ 检测到图片，先上传图片...');
          
          // 1. 🔥 查找输入框旁边的 + 按钮（在 footer 中）
          let attachBtn = null;
          
          // 方法1：在 footer 中查找 + 图标
          const footer = document.querySelector('footer');
          if (footer) {
            attachBtn = footer.querySelector('[data-icon="plus"]') ||
                       footer.querySelector('span[data-icon="plus"]') ||
                       footer.querySelector('[data-testid="attach-menu-plus"]') ||
                       footer.querySelector('[data-icon="attach-menu-plus"]');
            
            if (attachBtn) {
              console.log('[PRELOAD-Buttons] ✅ 在 footer 中找到 + 按钮');
            }
          }
          
          // 方法2：通过 aria-label 查找
          if (!attachBtn) {
            const allButtons = document.querySelectorAll('button, [role="button"]');
            for (const btn of allButtons) {
              const ariaLabel = btn.getAttribute('aria-label') || '';
              const inFooter = btn.closest('footer');
              
              if (inFooter && (ariaLabel.includes('附加') || ariaLabel.toLowerCase().includes('attach'))) {
                attachBtn = btn;
                console.log('[PRELOAD-Buttons] ✅ 通过 aria-label 找到 + 按钮');
                break;
              }
            }
          }
          
          // 方法3：在 footer 中查找所有 span[data-icon]
          if (!attachBtn && footer) {
            const spans = footer.querySelectorAll('span[data-icon]');
            for (const span of spans) {
              const icon = span.getAttribute('data-icon');
              console.log('[PRELOAD-Buttons] 检查图标:', icon);
              if (icon && (icon.includes('plus') || icon.includes('attach'))) {
                attachBtn = span;
                console.log('[PRELOAD-Buttons] ✅ 找到图标:', icon);
                break;
              }
            }
          }
          
          if (!attachBtn) {
            console.log('[PRELOAD-Buttons] ❌ 未找到输入框旁边的 + 按钮');
            if (responseChannel) {
              ipcRenderer.send(responseChannel, {
                success: false,
                error: '未找到输入框旁边的 + 按钮'
              });
            }
            return;
          }
          
          console.log('[PRELOAD-Buttons] ✅ 找到 + 按钮，准备点击');
          const attachButton = attachBtn.closest('button') || attachBtn.closest('[role="button"]') || attachBtn.parentElement;
          attachButton.click();
          console.log('[PRELOAD-Buttons] 已点击 + 按钮');
          await new Promise(r => setTimeout(r, 2000));  // 等待菜单完全展开
          
          // 2. 🔥 点击"照片和视频"选项
          console.log('[PRELOAD-Buttons] 🔍 查找"照片和视频"选项...');
          
          // 方法1：通过 input[type="file"] 查找（通常有多个）
          const allFileInputs = document.querySelectorAll('input[type="file"]');
          console.log('[PRELOAD-Buttons] 找到', allFileInputs.length, '个文件上传控件');
          
          // 查找图片上传控件（accept 包含 image）
          let imageInput = null;
          for (const input of allFileInputs) {
            const accept = input.getAttribute('accept') || '';
            console.log('[PRELOAD-Buttons] 检查上传控件 accept:', accept);
            if (accept.includes('image')) {
              imageInput = input;
              console.log('[PRELOAD-Buttons] ✅ 找到图片上传控件');
              break;
            }
          }
          
          // 如果找不到，尝试点击"照片和视频"文字
          if (!imageInput) {
            console.log('[PRELOAD-Buttons] 尝试点击"照片和视频"选项...');
            
            const allSpans = document.querySelectorAll('span, div, li');
            for (const el of allSpans) {
              const text = el.textContent || '';
              if (text.includes('照片和视频') || 
                  text.includes('Photos') || 
                  text.toLowerCase().includes('photo') ||
                  text.toLowerCase().includes('image')) {
                console.log('[PRELOAD-Buttons] ✅ 找到"照片和视频"选项，点击...');
                el.click();
                await new Promise(r => setTimeout(r, 1000));
                
                // 重新查找上传控件
                imageInput = document.querySelector('input[type="file"][accept*="image"]') ||
                           document.querySelector('input[type="file"]');
                
                if (imageInput) {
                  console.log('[PRELOAD-Buttons] ✅ 点击后找到上传控件');
                  break;
                }
              }
            }
          }
          
          // 最后的降级方案：使用任何 file input
          if (!imageInput && allFileInputs.length > 0) {
            console.log('[PRELOAD-Buttons] ⚠️ 未找到图片专用控件，使用第一个 file input');
            imageInput = allFileInputs[0];
          }
          
          if (!imageInput) {
            console.log('[PRELOAD-Buttons] ❌ 未找到图片上传控件');
            if (responseChannel) {
              ipcRenderer.send(responseChannel, {
                success: false,
                error: '未找到图片上传控件'
              });
            }
            return;
          }
          
          console.log('[PRELOAD-Buttons] ✅ 准备上传图片');
          
          // 3. 下载并上传图片
          try {
            console.log('[PRELOAD-Buttons] 开始下载图片:', sendData.mediaUrl);
            const response = await fetch(sendData.mediaUrl);
            const blob = await response.blob();
            console.log('[PRELOAD-Buttons] 图片下载完成，大小:', blob.size);
            
            const fileName = sendData.mediaFileName || 'image.jpg';
            const file = new File([blob], fileName, { type: blob.type || 'image/jpeg' });
            
            const dataTransfer = new DataTransfer();
            dataTransfer.items.add(file);
            imageInput.files = dataTransfer.files;
            
            imageInput.dispatchEvent(new Event('change', { bubbles: true }));
            console.log('[PRELOAD-Buttons] ✅ 图片已添加到上传控件');
            
            // 等待图片上传完成
            await new Promise(r => setTimeout(r, 3000));
            
            // 4. 查找图片说明输入框（caption）
            const captionInput = document.querySelector('div[contenteditable="true"][data-tab="10"]') ||
                               document.querySelector('footer div[contenteditable="true"]') ||
                               (() => {
                                 const allEditable = document.querySelectorAll('div[contenteditable="true"]');
                                 for (const el of allEditable) {
                                   if (el.closest('footer') || el.closest('[role="dialog"]')) {
                                     return el;
                                   }
                                 }
                                 return null;
                               })();
            
            if (!captionInput) {
              console.log('[PRELOAD-Buttons] ⚠️ 未找到图片说明输入框，直接发送');
            } else {
              console.log('[PRELOAD-Buttons] ✅ 找到图片说明输入框');
              
              // 5. 构建文本内容（包括按钮链接）
              let fallbackText = '';
              if (sendData.text && sendData.text !== '(无)') {
                fallbackText = sendData.text;
              }
              
              if (sendData.buttonFooter) {
                if (fallbackText) fallbackText += '\n\n';
                fallbackText += sendData.buttonFooter;
              }
              
              if (sendData.buttons && sendData.buttons.length > 0) {
                if (fallbackText) fallbackText += '\n';
                sendData.buttons.forEach((btn, idx) => {
                  if (btn.url) {
                    fallbackText += `\n${btn.title || 'Link'}: ${btn.url}`;
                  } else if (btn.phoneNumber) {
                    fallbackText += `\n${btn.title || 'Call'}: ${btn.phoneNumber}`;
                  }
                });
              }
              
              if (fallbackText.trim()) {
                console.log('[PRELOAD-Buttons] 输入图片说明文字:', fallbackText.substring(0, 50) + '...');
                captionInput.click();
                await new Promise(r => setTimeout(r, 200));
                captionInput.focus();
                await new Promise(r => setTimeout(r, 100));
                
                captionInput.textContent = fallbackText;
                captionInput.dispatchEvent(new Event('input', { bubbles: true }));
                await new Promise(r => setTimeout(r, 500));
              }
            }
            
            // 6. 🔥 按两次 Enter 发送
            console.log('[PRELOAD-Buttons] 🔥 按两次 Enter 发送...');
            
            const targetInput = captionInput || document.activeElement;
            
            // 第一次 Enter
            const enterEvent1 = {
              key: 'Enter',
              code: 'Enter',
              keyCode: 13,
              which: 13,
              bubbles: true,
              cancelable: true,
              composed: true
            };
            
            targetInput.dispatchEvent(new KeyboardEvent('keydown', enterEvent1));
            await new Promise(r => setTimeout(r, 100));
            targetInput.dispatchEvent(new KeyboardEvent('keypress', enterEvent1));
            await new Promise(r => setTimeout(r, 100));
            targetInput.dispatchEvent(new KeyboardEvent('keyup', enterEvent1));
            
            console.log('[PRELOAD-Buttons] ✅ 第一次 Enter');
            await new Promise(r => setTimeout(r, 300));
            
            // 第二次 Enter
            const enterEvent2 = {
              key: 'Enter',
              code: 'Enter',
              keyCode: 13,
              which: 13,
              bubbles: true,
              cancelable: true,
              composed: true
            };
            
            targetInput.dispatchEvent(new KeyboardEvent('keydown', enterEvent2));
            await new Promise(r => setTimeout(r, 100));
            targetInput.dispatchEvent(new KeyboardEvent('keypress', enterEvent2));
            await new Promise(r => setTimeout(r, 100));
            targetInput.dispatchEvent(new KeyboardEvent('keyup', enterEvent2));
            
            console.log('[PRELOAD-Buttons] ✅ 第二次 Enter，消息已发送');
            
            await new Promise(r => setTimeout(r, 2000));
            
            if (responseChannel) {
              ipcRenderer.send(responseChannel, {
                success: true
              });
            }
            return;
            
          } catch (error) {
            console.error('[PRELOAD-Buttons] ❌ 图片上传失败:', error);
            if (responseChannel) {
              ipcRenderer.send(responseChannel, {
                success: false,
                error: '图片上传失败: ' + error.message
              });
            }
            return;
          }
        }
        
        // 🔥 无图片的 Buttons（纯文本+按钮）
        if (sendData.buttons && sendData.buttons.length > 0) {
          try {
            await new Promise(r => setTimeout(r, 2000));
            
            // 构建按钮文本
            let fallbackText = '';
            
            // 主文本
            if (sendData.text && sendData.text !== '(无)') {
              fallbackText = sendData.text;
            }
            
            // Footer
            if (sendData.buttonFooter) {
              // 🔧 修复：确保 buttonFooter 是字符串
              let buttonFooter = sendData.buttonFooter;
              if (typeof buttonFooter !== 'string') {
                console.warn(`[PRELOAD] ⚠️ buttonFooter 不是字符串:`, typeof buttonFooter);
                buttonFooter = String(buttonFooter);
              }
              if (fallbackText) fallbackText += '\n\n';
              fallbackText += buttonFooter;
            }
            
            // 添加按钮链接
            if (fallbackText) fallbackText += '\n';
            sendData.buttons.forEach((btn, idx) => {
              if (btn.url) {
                fallbackText += `\n${btn.title || 'Link'}: ${btn.url}`;
              } else if (btn.phoneNumber) {
                fallbackText += `\n${btn.title || 'Call'}: ${btn.phoneNumber}`;
              }
            });
            
            if (!fallbackText.trim()) {
              fallbackText = 'Message';
            }
            
            try {
              ipcRenderer.send('blaster-debug', { message: `文本内容: ${fallbackText.substring(0, 50)}...` });
            } catch (e) {}
            
            // 🔥 关键：先清空所有搜索框
            try {
              console.log('[PRELOAD-Buttons] 🧹 清空所有搜索框...');
              const searchBoxes = document.querySelectorAll('div[contenteditable="true"]');
              let cleanedCount = 0;
              
              for (const box of searchBoxes) {
                const dataTab = box.getAttribute('data-tab');
                const role = box.getAttribute('role');
                const inFooter = box.closest('footer');
                
                // 清空非 footer 中的输入框（搜索框）
                if (!inFooter && (dataTab === '3' || dataTab === '6' || role === 'textbox')) {
                  box.textContent = '';
                  box.innerHTML = '';
                  box.blur();
                  cleanedCount++;
                  console.log('[PRELOAD-Buttons] 🧹 清空搜索框:', { dataTab, role });
                }
              }
              
              console.log(`[PRELOAD-Buttons] 🧹 清空了 ${cleanedCount} 个搜索框`);
            } catch (e) {
              console.log('[PRELOAD-Buttons] ⚠️ 清空搜索框失败:', e.message);
            }
            
            await new Promise(r => setTimeout(r, 300));
            
            // 🔥 精确查找消息输入框（必须在 footer 中）
            const input = document.querySelector('footer div[contenteditable="true"]') ||  // 🔥 优先：footer 中的
                         document.querySelector('div[contenteditable="true"][data-tab="10"]') ||  // 消息框特征
                         (() => {
                           // 备用：遍历所有，严格检查在 footer 中
                           const allEditable = document.querySelectorAll('[contenteditable="true"]');
                           console.log(`[PRELOAD-Buttons] 🔍 找到 ${allEditable.length} 个可编辑元素`);
                           
                           for (const el of allEditable) {
                             const inFooter = el.closest('footer');
                             const dataTab = el.getAttribute('data-tab');
                             const role = el.getAttribute('role');
                             
                             console.log('[PRELOAD-Buttons] 检查元素:', { 
                               inFooter: !!inFooter, 
                               dataTab, 
                               role 
                             });
                             
                             // 🔥 严格条件：必须在 footer 中，且不是搜索框
                             if (inFooter && dataTab !== '3' && dataTab !== '6' && role !== 'textbox') {
                               console.log('[PRELOAD-Buttons] ✅ 找到消息框（在 footer 中）');
                               return el;
                             }
                           }
                           
                           console.log('[PRELOAD-Buttons] ❌ 未找到符合条件的消息框');
                           return null;
                         })();
            
            try {
              ipcRenderer.send('blaster-debug', { message: `输入框查找结果: ${input ? '找到（在footer中）' : '未找到'}` });
            } catch (e) {}
            
            if (!input) {
              console.error('[PRELOAD-Buttons] 输入框未找到');
              if (responseChannel) {
                ipcRenderer.send(responseChannel, {
                  success: false,
                  error: 'Input not found'
                });
              }
              return;
            }
            
            // 🔥 验证不是搜索框
            const inFooter = input.closest('footer');
            if (!inFooter) {
              console.error('[PRELOAD-Buttons] ❌ 错误：输入框不在 footer 中，可能是搜索框！');
              if (responseChannel) {
                ipcRenderer.send(responseChannel, {
                  success: false,
                  error: '输入框位置错误（不在footer中）'
                });
              }
              return;
            }
            
            console.log('[PRELOAD-Buttons] ✅ 验证通过：这是消息框（在footer中）');
            
            // 🔥 再次清空所有搜索框（防止竞态条件）
            try {
              const allBoxes = document.querySelectorAll('div[contenteditable="true"]');
              for (const box of allBoxes) {
                if (box !== input) {  // 不是消息输入框的都清空
                  try {
                    box.textContent = '';
                    box.innerHTML = '';
                    box.blur();
                  } catch(e) {}
                }
              }
            } catch(e) {}
            
            await new Promise(r => setTimeout(r, 200));
            
            // ✅ 点击并设置焦点到消息框
            input.click();
            await new Promise(r => setTimeout(r, 200));
            
            input.focus();
            await new Promise(r => setTimeout(r, 100));
            
            // 验证焦点
            if (document.activeElement !== input) {
              console.log('[PRELOAD-Buttons] ⚠️ 焦点不在消息框，重新设置');
              input.focus();
              input.click();
              await new Promise(r => setTimeout(r, 200));
            }
            
            // 🔥 关键：验证焦点确实在消息框
            const currentFocus = document.activeElement;
            if (currentFocus !== input) {
              console.log('[PRELOAD-Buttons] ❌ 致命错误：焦点不在消息框！');
              if (responseChannel) {
                ipcRenderer.send(responseChannel, {
                  success: false,
                  error: '无法将焦点设置到消息框'
                });
              }
              return;
            }
            
            console.log('[PRELOAD-Buttons] ✅ 焦点已确认在消息框，开始输入');
            
            // 清空消息框
            input.innerHTML = '';
            input.textContent = '';
            
            // 模拟焦点事件
            input.dispatchEvent(new Event('focus', { bubbles: true }));
            input.dispatchEvent(new Event('focusin', { bubbles: true }));
            
            await new Promise(r => setTimeout(r, 100));
            
            // ✅ 输入消息（优先使用 textContent）
            try {
              input.textContent = fallbackText;
              input.dispatchEvent(new Event('input', { bubbles: true }));
              input.dispatchEvent(new Event('change', { bubbles: true }));
              console.log('[PRELOAD-Buttons] ✅ 使用 textContent 输入成功');
            } catch (e) {
              // 降级方案：使用 execCommand
              try {
                document.execCommand('selectAll', false, null);
                document.execCommand('delete', false, null);
                document.execCommand('insertText', false, fallbackText);
                console.log('[PRELOAD-Buttons] ✅ 使用 execCommand 输入成功');
              } catch (e2) {
                console.log('[PRELOAD-Buttons] ❌ 输入失败:', e2.message);
              }
            }
            
            // ✅ 触发完整的输入事件链
            input.dispatchEvent(new InputEvent('input', { bubbles: true, data: fallbackText, inputType: 'insertText' }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            input.dispatchEvent(new InputEvent('textInput', { bubbles: true, data: fallbackText }));
            
            // ✅ 模拟键盘输入（激活发送按钮的关键）
            const keyEvents = ['keydown', 'keypress', 'keyup'];
            for (const eventType of keyEvents) {
              input.dispatchEvent(new KeyboardEvent(eventType, { 
                key: fallbackText.charAt(fallbackText.length - 1), 
                code: 'KeyA', 
                keyCode: 65,
                which: 65,
                bubbles: true,
                cancelable: true 
              }));
            }
            
            // ✅ 等待 WhatsApp 处理输入
            await new Promise(r => setTimeout(r, 800));
            
            // ✅ 方案1：尝试查找发送按钮
            const sendBtn = document.querySelector('[data-icon="send"]');
            try {
              ipcRenderer.send('blaster-debug', { message: `发送按钮查找结果: ${sendBtn ? '找到' : '未找到'}` });
            } catch (e) {}
            
            if (sendBtn) {
              // 找到发送按钮，点击发送
              const btn = sendBtn.closest('button') || sendBtn.parentElement;
              btn.click();
              console.log('[PRELOAD] ✅ 已点击发送按钮');
            } else {
              // ✅ 方案2：找不到发送按钮，使用 Enter 键发送
              console.log('[PRELOAD] ⚠️ 发送按钮未找到，尝试使用 Enter 键发送');
              
              // 确保输入框获得焦点
              input.focus();
              await new Promise(r => setTimeout(r, 100));
              
              // 模拟 Enter 键按下（完整的事件序列）
              const enterEvent = {
                key: 'Enter',
                code: 'Enter',
                keyCode: 13,
                which: 13,
                bubbles: true,
                cancelable: true,
                composed: true
              };
              
              input.dispatchEvent(new KeyboardEvent('keydown', enterEvent));
              await new Promise(r => setTimeout(r, 50));
              input.dispatchEvent(new KeyboardEvent('keypress', enterEvent));
              await new Promise(r => setTimeout(r, 50));
              input.dispatchEvent(new KeyboardEvent('keyup', enterEvent));
              
              try {
                ipcRenderer.send('blaster-debug', { message: '已触发 Enter 键发送' });
              } catch (e) {}
              
              console.log('[PRELOAD] ✅ 已触发 Enter 键发送');
            }
            
            await new Promise(r => setTimeout(r, 1500));
            const success = await checkMessageSent();
            
            if (responseChannel) {
              ipcRenderer.send(responseChannel, {
                success: success,
                error: success ? null : 'Failed to verify'
              });
            }
            return;
          } catch (error) {
            console.error('[PRELOAD] Buttons error:', error);
            if (responseChannel) {
              ipcRenderer.send(responseChannel, {
                success: false,
                error: error.message
              });
            }
            return;
          }
        } else {
          console.log('[PRELOAD] ⚠️ Buttons 数组为空，转换为 Text');
          sendData.type = 'Text';
          sendData.text = 'Hello';
        }
      }
      
      // 处理 List 类型（转换为文本）
      if (sendData.type === 'List') {
        console.log(`[PRELOAD] List 转换为文本`);
        
        let textContent = sendData.text || '';
        if (sendData.listTitle) {
          if (textContent) textContent += '\n\n';
          textContent += sendData.listTitle;
        }
        if (sendData.listItems && Array.isArray(sendData.listItems) && sendData.listItems.length > 0) {
          if (textContent) textContent += '\n';
          sendData.listItems.forEach((item, idx) => {
            textContent += `\n${idx + 1}. ${item.title || ''}`;
            if (item.description) textContent += ` - ${item.description}`;
          });
        }
        if (sendData.listFooter) {
          if (textContent) textContent += '\n\n';
          textContent += sendData.listFooter;
        }
        
        if (!textContent.trim()) {
          textContent = 'Hello';
        }
        
        sendData.text = textContent;
        sendData.type = 'Text';
      }
      
      // 处理纯文本消息
      if (sendData.type === 'Text') {
        console.log('[PRELOAD] 📝 准备发送文本消息');
        
        // 🔥 第一步：强制清空所有搜索框
        try {
          const searchBoxes = document.querySelectorAll('div[contenteditable="true"]');
          let cleanedCount = 0;
          
          for (const box of searchBoxes) {
            const dataTab = box.getAttribute('data-tab');
            const role = box.getAttribute('role');
            const inFooter = box.closest('footer');
            
            // 清空非 footer 中的输入框（搜索框）
            if (!inFooter && (dataTab === '3' || dataTab === '6' || role === 'textbox')) {
              box.textContent = '';
              box.innerHTML = '';
              box.blur();
              cleanedCount++;
              console.log('[PRELOAD] 🧹 清空搜索框:', { dataTab, role });
            }
          }
          
          console.log(`[PRELOAD] 🧹 清空了 ${cleanedCount} 个搜索框`);
        } catch (e) {
          console.log('[PRELOAD] ⚠️ 清空搜索框失败:', e.message);
        }
        
        await new Promise(r => setTimeout(r, 500));
        
        // 🔥 第二步：精确查找消息输入框（必须在 footer 中）
        const input = document.querySelector('footer div[contenteditable="true"]') ||  // 🔥 优先：footer 中的
                     document.querySelector('div[contenteditable="true"][data-tab="10"]') ||  // 消息框特征
                     (() => {
                       // 备用：遍历所有，严格检查在 footer 中
                       const allEditable = document.querySelectorAll('[contenteditable="true"]');
                       console.log(`[PRELOAD] 🔍 找到 ${allEditable.length} 个可编辑元素`);
                       
                       for (const el of allEditable) {
                         const inFooter = el.closest('footer');
                         const dataTab = el.getAttribute('data-tab');
                         const role = el.getAttribute('role');
                         
                         console.log('[PRELOAD] 检查元素:', { 
                           inFooter: !!inFooter, 
                           dataTab, 
                           role 
                         });
                         
                         // 🔥 严格条件：必须在 footer 中，且不是搜索框
                         if (inFooter && dataTab !== '3' && dataTab !== '6' && role !== 'textbox') {
                           console.log('[PRELOAD] ✅ 找到消息框（在 footer 中）');
                           return el;
                         }
                       }
                       
                       console.log('[PRELOAD] ❌ 未找到符合条件的消息框');
                       return null;
                     })();
        
        if (!input) {
          console.log('[PRELOAD] ❌ 消息输入框未找到');
          if (responseChannel) {
            ipcRenderer.send(responseChannel, {
              success: false,
              error: '未找到消息输入框'
            });
          }
          return;
        }
        
        console.log('[PRELOAD] ✅ 找到消息输入框:', {
          tagName: input.tagName,
          dataTab: input.getAttribute('data-tab'),
          inFooter: !!input.closest('footer')
        });
        
        // 🔥 第三步：验证不是搜索框
        const inFooter = input.closest('footer');
        const dataTab = input.getAttribute('data-tab');
        const role = input.getAttribute('role');
        
        if (!inFooter) {
          console.log('[PRELOAD] ❌ 错误：输入框不在 footer 中，可能是搜索框！');
          if (responseChannel) {
            ipcRenderer.send(responseChannel, {
              success: false,
              error: '输入框位置错误（不在footer中）'
            });
          }
          return;
        }
        
        if (dataTab === '3' || dataTab === '6' || role === 'textbox') {
          console.log('[PRELOAD] ❌ 错误：这是搜索框，不是消息框！');
          if (responseChannel) {
            ipcRenderer.send(responseChannel, {
              success: false,
              error: '错误识别为搜索框'
            });
          }
          return;
        }
        
        console.log('[PRELOAD] ✅ 验证通过：这是消息框（在footer中）');
        
        // 🔥 第四步：再次清空所有搜索框（防止竞态条件）
        try {
          console.log('[PRELOAD] 🧹 发送前最后一次清空搜索框...');
          const allBoxes = document.querySelectorAll('div[contenteditable="true"]');
          for (const box of allBoxes) {
            if (box !== input) {  // 不是消息输入框的都清空
              try {
                box.textContent = '';
                box.innerHTML = '';
                box.blur();  // 确保失焦
                console.log('[PRELOAD] 🧹 清空并失焦:', {
                  dataTab: box.getAttribute('data-tab'),
                  inFooter: !!box.closest('footer')
                });
              } catch(e) {}
            }
          }
        } catch(e) {
          console.log('[PRELOAD] ⚠️ 最后清空失败:', e.message);
        }
        
        await new Promise(r => setTimeout(r, 200));
        
        // 🔥 第五步：点击并设置焦点到消息框
        input.click();
        await new Promise(r => setTimeout(r, 200));
        
        input.focus();
        await new Promise(r => setTimeout(r, 100));
        
        // 最终验证焦点
        if (document.activeElement !== input) {
          console.log('[PRELOAD] ⚠️ 焦点不在消息框，重新设置');
          input.focus();
          input.click();
          await new Promise(r => setTimeout(r, 200));
        }
        
        // 🔥 关键：再次验证焦点确实在消息框
        const currentFocus = document.activeElement;
        if (currentFocus !== input) {
          console.log('[PRELOAD] ❌ 致命错误：焦点不在消息框！');
          console.log('[PRELOAD] 当前焦点:', {
            tagName: currentFocus?.tagName,
            dataTab: currentFocus?.getAttribute('data-tab'),
            inFooter: !!currentFocus?.closest('footer')
          });
          
          if (responseChannel) {
            ipcRenderer.send(responseChannel, {
              success: false,
              error: '无法将焦点设置到消息框'
            });
          }
          return;
        }
        
        console.log('[PRELOAD] ✅ 焦点已确认在消息框，开始输入');
        
        // 🔥 第六步：清空消息框
        try {
          input.textContent = '';
          input.innerHTML = '';
          input.innerText = '';
        } catch(e) {}
        
        // 🔥 第七步：输入消息（多种方法尝试）
        const messageText = sendData.text || '';
        let inputSuccess = false;
        
        // 方法1：直接设置 textContent（最可靠）
        try {
          input.textContent = messageText;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
          inputSuccess = true;
          console.log('[PRELOAD] ✅ 方法1成功：textContent');
        } catch(e) {
          console.log('[PRELOAD] ⚠️ 方法1失败，尝试方法2...');
        }
        
        // 方法2：使用 execCommand（备用）
        if (!inputSuccess) {
          try {
            document.execCommand('selectAll', false, null);
            document.execCommand('delete', false, null);
            document.execCommand('insertText', false, messageText);
            inputSuccess = true;
            console.log('[PRELOAD] ✅ 方法2成功：execCommand');
          } catch(e) {
            console.log('[PRELOAD] ❌ 方法2失败:', e.message);
          }
        }
        
        console.log('[PRELOAD] ✅ 消息已输入:', messageText.substring(0, 30) + '...');
        console.log('[PRELOAD] 📊 输入框内容:', input.textContent.substring(0, 30) + '...');
        
        await new Promise(r => setTimeout(r, 300));
        
        const sendBtn = document.querySelector('[data-icon="send"]');
        if (!sendBtn) {
          console.log('[PRELOAD] ❌ 发送按钮未找到');
          if (responseChannel) {
            ipcRenderer.send(responseChannel, {
              success: false,
              error: '未找到发送按钮'
            });
          }
          return;
        }
        
        const btn = sendBtn.closest('button') || sendBtn.parentElement;
        if (btn) {
          btn.click();
          console.log('[PRELOAD] ✅ 已点击发送按钮');
          
          // ✅ 等待消息发送并检测结果
          await new Promise(r => setTimeout(r, 1500));
          
          // 检测发送是否成功
          const sentSuccess = await checkMessageSent();
          
          if (responseChannel) {
            if (sentSuccess) {
              console.log('[PRELOAD] ✅ 消息发送成功');
              ipcRenderer.send(responseChannel, {
                success: true,
                messageType: sendData.type,
                phone: phone
              });
            } else {
              console.log('[PRELOAD] ❌ 消息发送失败');
              ipcRenderer.send(responseChannel, {
                success: false,
                error: '消息未能成功发送'
              });
            }
          }
        }
        return;
      }
      
      // 处理包含媒体的消息（包括 Sticker）
      if (sendData.type.includes('Media') || sendData.type === 'Image' || sendData.type === 'Video' || sendData.type === 'Document' || sendData.type === 'Sticker') {
        const isSticker = sendData.type === 'Sticker';
        console.log(`[PRELOAD] 开始发送${isSticker ? '贴纸' : '媒体'}消息...`);
        
        if (!sendData.mediaUrl) {
          console.log('[PRELOAD] ❌ 缺少媒体URL');
          return;
        }
        
        // 1. 查找附件按钮（多种选择器）
        console.log('[PRELOAD] 正在查找附件按钮...');
        
        const attachBtn = document.querySelector('[data-icon="plus"]') ||
                         document.querySelector('[data-icon="clip"]') || 
                         document.querySelector('[data-testid="clip"]') ||
                         document.querySelector('span[data-icon="attach-menu-plus"]') ||
                         document.querySelector('[aria-label*="Attach"]') ||
                         document.querySelector('[title*="Attach"]') ||
                         document.querySelector('[aria-label*="附加"]') ||
                         document.querySelector('[title*="附加"]') ||
                         // 尝试通过图标查找
                         (() => {
                           const spans = document.querySelectorAll('span[data-icon]');
                           for (const span of spans) {
                             const icon = span.getAttribute('data-icon');
                             if (icon && (icon.includes('plus') || icon.includes('attach') || icon.includes('clip'))) {
                               return span;
                             }
                           }
                           return null;
                         })();
        
        if (!attachBtn) {
          console.log('[PRELOAD] ❌ 未找到附件按钮');
          console.log('[PRELOAD] 🔍 尝试查找所有可能的按钮...');
          
          // 调试：列出所有可能的按钮
          const allButtons = document.querySelectorAll('button, [role="button"]');
          console.log(`[PRELOAD] 找到 ${allButtons.length} 个按钮`);
          
          // 尝试通过文本或aria-label查找
          let foundByText = null;
          for (const btn of allButtons) {
            const ariaLabel = btn.getAttribute('aria-label') || '';
            const title = btn.getAttribute('title') || '';
            if (ariaLabel.toLowerCase().includes('attach') || 
                title.toLowerCase().includes('attach') ||
                ariaLabel.includes('附加') || 
                title.includes('附加')) {
              foundByText = btn;
              console.log(`[PRELOAD] ✅ 通过 aria-label/title 找到附件按钮: ${ariaLabel || title}`);
              break;
            }
          }
          
          if (!foundByText) {
            console.log('[PRELOAD] ❌ 仍未找到附件按钮，降级发送纯文本');
            
            // 🔥 降级：仅发送文本（应用相同的防护机制）
            if (sendData.text || sendData.mediaCaption) {
              try {
                // 1. 清空所有搜索框
                const searchBoxes = document.querySelectorAll('div[contenteditable="true"]');
                for (const box of searchBoxes) {
                  const dataTab = box.getAttribute('data-tab');
                  const inFooter = box.closest('footer');
                  if (!inFooter && (dataTab === '3' || dataTab === '6')) {
                    box.textContent = '';
                    box.innerHTML = '';
                    box.blur();
                  }
                }
                
                // 2. 精确查找消息输入框（必须在 footer 中）
                const input = document.querySelector('footer div[contenteditable="true"]') ||
                             document.querySelector('div[contenteditable="true"][data-tab="10"]');
                
                if (input) {
                  const inFooter = input.closest('footer');
                  if (!inFooter) {
                    console.log('[PRELOAD-Media降级] ❌ 输入框不在 footer 中');
                    return;
                  }
                  
                  // 再次清空其他输入框
                  const allBoxes = document.querySelectorAll('div[contenteditable="true"]');
                  for (const box of allBoxes) {
                    if (box !== input) {
                      box.textContent = '';
                      box.blur();
                    }
                  }
                  
                  input.click();
                  await new Promise(r => setTimeout(r, 200));
                  input.focus();
                  await new Promise(r => setTimeout(r, 100));
                  
                  // 验证焦点
                  if (document.activeElement !== input) {
                    input.focus();
                    await new Promise(r => setTimeout(r, 200));
                  }
                  
                  // 输入文本（优先使用 textContent）
                  const textToSend = sendData.text || sendData.mediaCaption || '';
                  try {
                    input.textContent = textToSend;
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                  } catch (e) {
                    document.execCommand('selectAll', false, null);
                    document.execCommand('delete', false, null);
                    document.execCommand('insertText', false, textToSend);
                  }
                  
                  await new Promise(r => setTimeout(r, 300));
                  
                  const sendBtn = document.querySelector('[data-icon="send"]');
                  if (sendBtn) {
                    const btn = sendBtn.closest('button') || sendBtn.parentElement;
                    if (btn) {
                      btn.click();
                      console.log('[PRELOAD-Media降级] ✅ 已发送文本部分（媒体无法上传）');
                    }
                  }
                }
              } catch (e) {
                console.log('[PRELOAD-Media降级] ❌ 发送失败:', e.message);
              }
            }
            return;
          }
          
          // 使用找到的按钮
          foundByText.click();
          console.log('[PRELOAD] 已点击附件按钮');
          await new Promise(r => setTimeout(r, 1000));
        } else {
          console.log('[PRELOAD] ✅ 找到附件按钮');
          
          // 点击附件按钮
          const attachButton = attachBtn.closest('button') || attachBtn.closest('[role="button"]') || attachBtn.parentElement;
          if (attachButton) {
            attachButton.click();
            console.log('[PRELOAD] 已点击附件按钮');
            await new Promise(r => setTimeout(r, 1000));
          } else {
            console.log('[PRELOAD] ⚠️ 无法找到可点击的按钮元素');
            return;
          }
        }
        
        // 2. 查找文件输入框（可能有多个，取决于文件类型）
        const fileInput = document.querySelector('input[type="file"][accept*="image"]') ||
                         document.querySelector('input[type="file"][accept*="video"]') ||
                         document.querySelector('input[type="file"]');
        
        if (!fileInput) {
          console.log('[PRELOAD] ❌ 未找到文件输入框');
          return;
        }
        
        // 3. 将 base64 或 URL 转换为 File 对象
        try {
          let file;
          
          if (sendData.mediaUrl.startsWith('data:')) {
            // Base64 转 File
            const base64Data = sendData.mediaUrl.split(',')[1];
            const mimeType = sendData.mediaUrl.match(/data:([^;]+)/)[1];
            const byteCharacters = atob(base64Data);
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
              byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            const blob = new Blob([byteArray], { type: mimeType });
            const fileName = sendData.mediaFileName || `media.${mimeType.split('/')[1] || 'png'}`;
            file = new File([blob], fileName, { type: mimeType });
          } else {
            // URL 方式（需要 fetch）
            console.log('[PRELOAD] ⚠️ URL方式的媒体上传暂不支持，请使用base64');
            return;
          }
          
          // 4. 创建 DataTransfer 对象并设置文件
          const dataTransfer = new DataTransfer();
          dataTransfer.items.add(file);
          fileInput.files = dataTransfer.files;
          
          // 触发 change 事件
          const changeEvent = new Event('change', { bubbles: true });
          fileInput.dispatchEvent(changeEvent);
          
          console.log('[PRELOAD] ✅ 媒体文件已上传到WhatsApp');
          
          // 5. 等待媒体预览加载
          await new Promise(r => setTimeout(r, 1500));
          
          // 6. 如果有 caption，添加到输入框
          if (sendData.mediaCaption || sendData.text) {
            const captionInput = document.querySelector('div[contenteditable="true"][data-tab="10"]') ||
                                document.querySelector('div[contenteditable="true"]');
            
            if (captionInput) {
              captionInput.focus();
              document.execCommand('selectAll', false, null);
              document.execCommand('delete', false, null);
              document.execCommand('insertText', false, sendData.mediaCaption || sendData.text || '');
              console.log('[PRELOAD] ✅ Caption已添加');
              await new Promise(r => setTimeout(r, 300));
            }
          }
          
          // 7. 查找并点击发送按钮
          await new Promise(r => setTimeout(r, 500));
          
          console.log('[PRELOAD] 正在查找媒体发送按钮...');
          
          // 尝试多种选择器
          const mediaSendBtn = 
            document.querySelector('span[data-icon="send"]') ||
            document.querySelector('[data-testid="send"]') ||
            document.querySelector('[aria-label*="Send"]') ||
            document.querySelector('[aria-label*="发送"]') ||
            document.querySelector('[data-icon="send-light"]') ||
            document.querySelector('button[aria-label*="Send"]') ||
            document.querySelector('button[aria-label*="发送"]') ||
            // 在预览窗口中查找
            (() => {
              const allBtns = document.querySelectorAll('button, [role="button"]');
              for (const btn of allBtns) {
                const ariaLabel = btn.getAttribute('aria-label') || '';
                const dataIcon = btn.querySelector('[data-icon]')?.getAttribute('data-icon') || '';
                if (ariaLabel.toLowerCase().includes('send') || 
                    ariaLabel.includes('发送') ||
                    dataIcon === 'send' ||
                    dataIcon.includes('send')) {
                  console.log(`[PRELOAD] 找到候选发送按钮: aria-label="${ariaLabel}", data-icon="${dataIcon}"`);
                  return btn;
                }
              }
              return null;
            })();
          
          if (mediaSendBtn) {
            console.log('[PRELOAD] ✅ 找到发送按钮，准备点击');
            
            // 如果是 span，找父级 button
            const sendButton = mediaSendBtn.tagName === 'BUTTON' ? 
                              mediaSendBtn : 
                              (mediaSendBtn.closest('button') || mediaSendBtn.closest('[role="button"]'));
            
            if (sendButton) {
              sendButton.click();
              console.log('[PRELOAD] ✅ 媒体消息已发送');
              
              // ✅ 等待并检测发送结果
              await new Promise(r => setTimeout(r, 1500));
              const sentSuccess = await checkMessageSent();
              
              if (responseChannel) {
                if (sentSuccess) {
                  console.log('[PRELOAD] ✅ 媒体消息发送成功');
                  ipcRenderer.send(responseChannel, {
                    success: true,
                    messageType: sendData.type,
                    phone: phone
                  });
                } else {
                  console.log('[PRELOAD] ❌ 媒体消息发送失败');
                  ipcRenderer.send(responseChannel, {
                    success: false,
                    error: '媒体消息未能成功发送'
                  });
                }
              }
            } else {
              console.log('[PRELOAD] ⚠️ 找到了发送图标但无法定位按钮元素');
              if (responseChannel) {
                ipcRenderer.send(responseChannel, {
                  success: false,
                  error: '未找到发送按钮元素'
                });
              }
            }
          } else {
            console.log('[PRELOAD] ⚠️ 未找到发送按钮');
            
            // 调试：列出所有按钮
            const allButtons = document.querySelectorAll('button, [role="button"]');
            console.log(`[PRELOAD] 🔍 页面上共有 ${allButtons.length} 个按钮`);
            
            // 列出前10个按钮的信息
            for (let i = 0; i < Math.min(10, allButtons.length); i++) {
              const btn = allButtons[i];
              const ariaLabel = btn.getAttribute('aria-label') || '';
              const title = btn.getAttribute('title') || '';
              const dataIcon = btn.querySelector('[data-icon]')?.getAttribute('data-icon') || '';
              const text = btn.innerText?.substring(0, 20) || '';
              console.log(`[PRELOAD]   按钮 ${i+1}: aria="${ariaLabel}", title="${title}", icon="${dataIcon}", text="${text}"`);
            }
            
            if (responseChannel) {
              ipcRenderer.send(responseChannel, {
                success: false,
                error: '未找到媒体发送按钮'
              });
            }
          }
          
        } catch (err) {
          console.error('[PRELOAD] ❌ 媒体发送失败:', err);
          if (responseChannel) {
            ipcRenderer.send(responseChannel, {
              success: false,
              error: err.message || '媒体发送异常'
            });
          }
        }
        
        return;
      }
      
      // 其他类型暂时发送纯文本部分
      if (sendData.text) {
        const input = document.querySelector('[contenteditable="true"]');
        if (input) {
          input.focus();
          document.execCommand('selectAll', false, null);
          document.execCommand('delete', false, null);
          document.execCommand('insertText', false, sendData.text);
          
          await new Promise(r => setTimeout(r, 300));
          
          const sendBtn = document.querySelector('[data-icon="send"]');
          if (sendBtn) {
            const btn = sendBtn.closest('button') || sendBtn.parentElement;
            if (btn) btn.click();
            console.log(`[PRELOAD] ⚠️ ${sendData.type} 完整功能暂不支持，已发送文本部分`);
          }
        }
      }
      
    } catch (error) {
      console.error('[PRELOAD] 高级发送异常:', error);
    }
  });

  // 使用 MutationObserver 监控新收到的消息节点
  const observeIncoming = () => {
    // 尝试找到消息容器（WhatsApp 可能随时更改 DOM，必要时需要调整选择器）
    const chatContainer = document.querySelector('#main .copyable-area') || document.querySelector('div[role="region"]');
    if (!chatContainer) return;

    const walker = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          try {
            if (!(node instanceof HTMLElement)) continue;
            // 这儿判断"收到的消息"节点的 class，WhatsApp DOM 会变，需要在出问题时调整
            const incoming = node.querySelector && (node.querySelector('div.message-in') || node.classList.contains('message-in') && node);
            if (incoming) {
              const text = incoming.innerText?.trim();
              if (!text) continue;
              // 如果与上次处理相同或与上次我们发送的相同，则忽略，防止死循环/重复
              if (text === lastProcessedText) continue;
              if (text === lastSentText) {
                // 这条是我们刚发送的，忽略并清除标记
                lastSentText = null;
                continue;
              }
              lastProcessedText = text;
              // 上报给主进程
              const currentAccountId = getAccountId();
              console.log(`[PRELOAD] 检测到新消息，账号ID: ${currentAccountId}, 内容: ${text}`);
              ipcRenderer.send('wa-message-received', { from: currentAccountId, text });
            }
          } catch (e) {
            console.error('wa-preload observer error', e);
          }
        }
      }
    });

    walker.observe(chatContainer, { childList: true, subtree: true });
  };

  // 启动观察（如果页面尚未载入完整，延迟尝试）
  const tryStart = () => {
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      console.log(`[PRELOAD] 开始监听消息，账号ID: ${getAccountId()}`);
      attachWarmerApi();
      observeIncoming();
      startPhoneDetection();
    } else {
      window.addEventListener('DOMContentLoaded', () => {
        console.log(`[PRELOAD] DOM加载完成，开始监听消息，账号ID: ${getAccountId()}`);
        attachWarmerApi();
        observeIncoming();
        startPhoneDetection();
      });
    }
  };

  tryStart();
  
  // 监听主进程的停止检测请求（账号删除时）
  ipcRenderer.on('stop-all-detection', () => {
    console.log('[PRELOAD] 收到停止检测命令，清理所有定时器...');
    
    try {
      // 停止手机号和头像检测
      stopPhoneDetection();
      
      // 停止IP检测
      cancelAutoRefresh();
      
      // 清理所有定时器
      if (typeof ipDetectTimer !== 'undefined' && ipDetectTimer) {
        clearTimeout(ipDetectTimer);
        ipDetectTimer = null;
      }
      
      console.log('[PRELOAD] 所有检测已停止');
    } catch (error) {
      console.error('[PRELOAD] 停止检测时出错:', error);
    }
  });
  // ========== Send Message 功能：带号码验证的单条消息发送 ==========
  
  /**
   * 验证号码是否注册WhatsApp
   * 通过"新聊天"搜索功能验证
   */
  ipcRenderer.on('wa-verify-and-send', async (event, data) => {
    const { phoneNumber, sendData, responseChannel } = data;
    console.log(`[PRELOAD-SendMessage] 🚀 开始验证并发送到 ${phoneNumber}`);
    
    try {
      // ====== 第一步：打开新聊天界面 (Ctrl+Alt+N) ======
      console.log('[PRELOAD-SendMessage] 📱 打开新聊天界面...');
      
      // 方法1：尝试找到并点击"新聊天"按钮
      let newChatOpened = false;
      try {
        // 查找新聊天按钮（可能的选择器）
        const newChatBtn = document.querySelector('[data-icon="new-chat-outline"]') ||
                          document.querySelector('[title*="新聊天"]') ||
                          document.querySelector('[aria-label*="新聊天"]') ||
                          document.querySelector('[aria-label*="New chat"]');
        
        if (newChatBtn) {
          const btn = newChatBtn.closest('button') || newChatBtn.closest('[role="button"]') || newChatBtn.parentElement;
          if (btn) {
            btn.click();
            await new Promise(r => setTimeout(r, 800));
            newChatOpened = true;
            console.log('[PRELOAD-SendMessage] ✅ 通过按钮打开新聊天');
          }
        }
      } catch (e) {
        console.log('[PRELOAD-SendMessage] ⚠️ 按钮方式失败，尝试快捷键');
      }
      
      // 方法2：如果按钮失败，使用快捷键 Ctrl+Alt+N
      if (!newChatOpened) {
        console.log('[PRELOAD-SendMessage] ⌨️ 使用快捷键 Ctrl+Alt+N');
        
        const keyEvent = {
          ctrlKey: true,
          altKey: true,
          key: 'n',
          code: 'KeyN',
          keyCode: 78,
          which: 78,
          bubbles: true,
          cancelable: true
        };
        
        document.dispatchEvent(new KeyboardEvent('keydown', keyEvent));
        await new Promise(r => setTimeout(r, 100));
        document.dispatchEvent(new KeyboardEvent('keypress', keyEvent));
        await new Promise(r => setTimeout(r, 100));
        document.dispatchEvent(new KeyboardEvent('keyup', keyEvent));
        
        await new Promise(r => setTimeout(r, 1000));
        console.log('[PRELOAD-SendMessage] ✅ 快捷键已触发');
      }
      
      // ====== 第二步：在搜索框中输入号码 ======
      console.log(`[PRELOAD-SendMessage] 🔍 搜索号码: ${phoneNumber}`);
      
      // 查找搜索框（新聊天界面的搜索框）
      await new Promise(r => setTimeout(r, 300));  // 减少等待时间
      
      const searchBox = document.querySelector('div[contenteditable="true"][data-tab="3"]') ||
                       document.querySelector('div[contenteditable="true"][role="textbox"]') ||
                       (() => {
                         // 查找所有输入框，选择最上面且可见的
                         const allBoxes = document.querySelectorAll('div[contenteditable="true"]');
                         for (const box of allBoxes) {
                           const rect = box.getBoundingClientRect();
                           const inFooter = box.closest('footer');
                           // 不在footer中，且可见，且位置较上方
                           if (!inFooter && rect.width > 0 && rect.height > 0 && rect.top < 300) {
                             return box;
                           }
                         }
                         return null;
                       })();
      
      if (!searchBox) {
        console.log('[PRELOAD-SendMessage] ❌ 未找到搜索框');
        if (responseChannel) {
          ipcRenderer.send(responseChannel, {
            success: false,
            error: '未找到搜索框',
            phoneNumber,
            registered: false
          });
        }
        return;
      }
      
      console.log('[PRELOAD-SendMessage] ✅ 找到搜索框');
      
      // 清空并输入号码
      searchBox.focus();
      await new Promise(r => setTimeout(r, 200));
      
      searchBox.textContent = '';
      searchBox.innerHTML = '';
      await new Promise(r => setTimeout(r, 100));
      
      // 输入号码
      searchBox.textContent = phoneNumber;
      searchBox.dispatchEvent(new Event('input', { bubbles: true }));
      searchBox.dispatchEvent(new Event('change', { bubbles: true }));
      searchBox.dispatchEvent(new InputEvent('input', { bubbles: true, data: phoneNumber, inputType: 'insertText' }));
      
      console.log(`[PRELOAD-SendMessage] ✅ 已输入号码: ${phoneNumber}`);
      
      // ====== 等待搜索结果（主动检测，最多等待3秒） ======
      console.log('[PRELOAD-SendMessage] ⏳ 等待搜索结果...');
      
      let resultsLoaded = false;
      const maxWaitTime = 3000;  // 最多等待3秒
      const checkInterval = 200;  // 每200ms检查一次
      let elapsedTime = 0;
      
      while (elapsedTime < maxWaitTime && !resultsLoaded) {
        await new Promise(r => setTimeout(r, checkInterval));
        elapsedTime += checkInterval;
        
        // 检查是否有搜索结果出现
        const containers = document.querySelectorAll('[data-testid="cell-frame-container"]');
        if (containers.length > 0) {
          resultsLoaded = true;
          console.log(`[PRELOAD-SendMessage] ✅ 搜索结果已加载（等待 ${elapsedTime}ms）`);
          break;
        }
        
        // 检查是否显示"没有找到"
        const bodyText = document.body.innerText || '';
        if (bodyText.includes('没有找到') || bodyText.includes('No contacts found')) {
          resultsLoaded = true;
          console.log(`[PRELOAD-SendMessage] ✅ 检测到"没有找到"（等待 ${elapsedTime}ms）`);
          break;
        }
      }
      
      if (!resultsLoaded) {
        console.log(`[PRELOAD-SendMessage] ⚠️ 等待超时（${maxWaitTime}ms），继续处理`);
      }
      
      // ====== 第三步：检测搜索结果 ======
      console.log('[PRELOAD-SendMessage] 📊 检测搜索结果...');
      
      // 查找搜索结果容器
      const resultContainers = document.querySelectorAll('[data-testid="cell-frame-container"]') ||
                              document.querySelectorAll('[role="listitem"]');
      
      console.log(`[PRELOAD-SendMessage] 找到 ${resultContainers.length} 个结果项`);
      
      let contactFound = null;
      let isRegistered = false;
      
      // 检查每个结果
      for (const container of resultContainers) {
        // 检查是否有头像（说明是已注册的联系人）
        const hasAvatar = container.querySelector('img') ||
                         container.querySelector('[data-testid="default-user"]') ||
                         container.querySelector('[data-icon="default-user"]') ||
                         container.querySelector('span[role="img"]') ||
                         container.querySelector('svg');
        
        // 检查文本内容
        const text = container.innerText || '';
        const hasPhoneNumber = text.includes(phoneNumber);
        
        // 如果有头像，说明是已注册用户
        if (hasAvatar && hasPhoneNumber) {
          console.log('[PRELOAD-SendMessage] ✅ 找到已注册的联系人（有头像）');
          contactFound = container;
          isRegistered = true;
          break;
        }
        
        // 检查是否显示"没有找到"或类似文本
        if (text.includes('没有找到') || text.includes('No contacts found') || 
            text.includes('添加') || text.includes('Add contact')) {
          console.log('[PRELOAD-SendMessage] ❌ 号码未注册（显示"没有找到"）');
          isRegistered = false;
          break;
        }
      }
      
      // ====== 第四步：根据验证结果处理 ======
      if (!isRegistered || !contactFound) {
        console.log(`[PRELOAD-SendMessage] ❌ 号码 ${phoneNumber} 未注册WhatsApp`);
        
        // 关闭搜索（按 ESC）
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
        
        if (responseChannel) {
          ipcRenderer.send(responseChannel, {
            success: false,
            error: '号码未注册WhatsApp',
            phoneNumber,
            registered: false
          });
        }
        return;
      }
      
      // ====== 第五步：点击联系人，打开对话 ======
      console.log('[PRELOAD-SendMessage] ✅ 号码已注册，打开对话...');
      
      contactFound.click();
      
      // 等待对话打开（主动检测消息输入框出现）
      console.log('[PRELOAD-SendMessage] ⏳ 等待对话打开...');
      let chatOpened = false;
      const maxChatWait = 3000;
      let chatWaitTime = 0;
      
      while (chatWaitTime < maxChatWait && !chatOpened) {
        await new Promise(r => setTimeout(r, 200));
        chatWaitTime += 200;
        
        // 检查消息输入框是否出现
        const footerInput = document.querySelector('footer div[contenteditable="true"]');
        if (footerInput) {
          chatOpened = true;
          console.log(`[PRELOAD-SendMessage] ✅ 对话已打开（等待 ${chatWaitTime}ms）`);
          break;
        }
      }
      
      if (!chatOpened) {
        console.log(`[PRELOAD-SendMessage] ⚠️ 对话打开超时，继续尝试`);
        await new Promise(r => setTimeout(r, 500));  // 再等500ms
      }
      
      // ====== 第六步：清空搜索框 ======
      try {
        const allSearchBoxes = document.querySelectorAll('div[contenteditable="true"]');
        for (const box of allSearchBoxes) {
          const inFooter = box.closest('footer');
          if (!inFooter) {  // 清空所有非footer中的输入框（搜索框）
            box.textContent = '';
            box.innerHTML = '';
            box.blur();
          }
        }
        console.log('[PRELOAD-SendMessage] 🧹 已清空搜索框');
      } catch (e) {
        console.log('[PRELOAD-SendMessage] ⚠️ 清空搜索框失败（可忽略）');
      }
      
      await new Promise(r => setTimeout(r, 200));  // 减少等待时间
      
      // ====== 第七步：发送消息 ======
      console.log('[PRELOAD-SendMessage] 📤 准备发送消息...');
      
      // 🔥 直接发送，不使用临时通道
      if (!sendData.type || sendData.type === 'Text') {
        try {
          // 清空所有搜索框
          const searchBoxes = document.querySelectorAll('div[contenteditable="true"]');
          let cleanedCount = 0;
          
          for (const box of searchBoxes) {
            const dataTab = box.getAttribute('data-tab');
            const role = box.getAttribute('role');
            const inFooter = box.closest('footer');
            
            if (!inFooter && (dataTab === '3' || dataTab === '6' || role === 'textbox')) {
              box.textContent = '';
              box.innerHTML = '';
              box.blur();
              cleanedCount++;
            }
          }
          
          console.log(`[PRELOAD-SendMessage] 🧹 清空了 ${cleanedCount} 个搜索框`);
          
          await new Promise(r => setTimeout(r, 200));  // 减少等待时间
          
          // 精确查找消息输入框
          const input = document.querySelector('footer div[contenteditable="true"]') ||
                       document.querySelector('div[contenteditable="true"][data-tab="10"]') ||
                       (() => {
                         const allEditable = document.querySelectorAll('[contenteditable="true"]');
                         for (const el of allEditable) {
                           const inFooter = el.closest('footer');
                           const dataTab = el.getAttribute('data-tab');
                           const role = el.getAttribute('role');
                           
                           if (inFooter && dataTab !== '3' && dataTab !== '6' && role !== 'textbox') {
                             return el;
                           }
                         }
                         return null;
                       })();
          
          if (!input) {
            console.log('[PRELOAD-SendMessage] ❌ 未找到消息输入框');
            if (responseChannel) {
              ipcRenderer.send(responseChannel, {
                success: false,
                error: '未找到消息输入框',
                phoneNumber,
                registered: true,
                messageSent: false
              });
            }
            return;
          }
          
          // 验证不是搜索框
          const inFooter = input.closest('footer');
          if (!inFooter) {
            console.log('[PRELOAD-SendMessage] ❌ 输入框不在footer中');
            if (responseChannel) {
              ipcRenderer.send(responseChannel, {
                success: false,
                error: '输入框位置错误',
                phoneNumber,
                registered: true,
                messageSent: false
              });
            }
            return;
          }
          
          // 再次清空所有搜索框
          try {
            const allBoxes = document.querySelectorAll('div[contenteditable="true"]');
            for (const box of allBoxes) {
              if (box !== input) {
                try {
                  box.textContent = '';
                  box.innerHTML = '';
                  box.blur();
                } catch(e) {}
              }
            }
          } catch(e) {}
          
          await new Promise(r => setTimeout(r, 200));
          
          // 设置焦点
          input.click();
          await new Promise(r => setTimeout(r, 200));
          
          input.focus();
          await new Promise(r => setTimeout(r, 100));
          
          if (document.activeElement !== input) {
            input.focus();
            input.click();
            await new Promise(r => setTimeout(r, 200));
          }
          
          // 验证焦点
          const currentFocus = document.activeElement;
          if (currentFocus !== input) {
            console.log('[PRELOAD-SendMessage] ❌ 无法设置焦点到消息框');
            if (responseChannel) {
              ipcRenderer.send(responseChannel, {
                success: false,
                error: '无法将焦点设置到消息框',
                phoneNumber,
                registered: true,
                messageSent: false
              });
            }
            return;
          }
          
          // 清空并输入消息
          input.textContent = '';
          input.innerHTML = '';
          input.innerText = '';
          
          const messageText = sendData.text || '';
          console.log(`[PRELOAD-SendMessage] 📝 准备粘贴消息内容，长度: ${messageText.length}`);
          
          // 🔥 新方法：使用粘贴（Ctrl+V）
          try {
            // 1. 先将内容复制到剪贴板
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(messageText);
              console.log('[PRELOAD-SendMessage] ✅ 已复制到剪贴板');
            } else {
              // 兜底方案：使用 execCommand
              const tempTextarea = document.createElement('textarea');
              tempTextarea.value = messageText;
              tempTextarea.style.position = 'fixed';
              tempTextarea.style.opacity = '0';
              document.body.appendChild(tempTextarea);
              tempTextarea.select();
              document.execCommand('copy');
              document.body.removeChild(tempTextarea);
              console.log('[PRELOAD-SendMessage] ✅ 已复制到剪贴板（兜底方案）');
            }
            
            await new Promise(r => setTimeout(r, 300));
            
            // 2. 确保焦点在消息框
            input.click();
            input.focus();
            await new Promise(r => setTimeout(r, 200));
            
            // 3. 模拟 Ctrl+V 粘贴
            const pasteEvent = new ClipboardEvent('paste', {
              bubbles: true,
              cancelable: true,
              clipboardData: new DataTransfer()
            });
            
            // 为了兼容性，同时使用 execCommand
            document.execCommand('paste');
            
            console.log('[PRELOAD-SendMessage] ✅ 已粘贴消息内容');
            
            await new Promise(r => setTimeout(r, 500));
            
          } catch(e) {
            console.log('[PRELOAD-SendMessage] ⚠️ 粘贴失败，使用备用方法');
            // 备用方法：直接设置内容
            try {
              input.textContent = messageText;
              input.dispatchEvent(new Event('input', { bubbles: true }));
              console.log('[PRELOAD-SendMessage] ✅ 使用备用方法输入成功');
            } catch(e2) {
              document.execCommand('selectAll', false, null);
              document.execCommand('delete', false, null);
              document.execCommand('insertText', false, messageText);
              console.log('[PRELOAD-SendMessage] ✅ 使用 execCommand 输入成功');
            }
          }
          
          await new Promise(r => setTimeout(r, 500));
          
          // 🔥 新方法：按两次 Enter 发送
          console.log('[PRELOAD-SendMessage] 📤 按两次 Enter 发送...');
          
          // 第一次 Enter
          const enterEvent1 = {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true
          };
          
          input.dispatchEvent(new KeyboardEvent('keydown', enterEvent1));
          await new Promise(r => setTimeout(r, 100));
          input.dispatchEvent(new KeyboardEvent('keypress', enterEvent1));
          await new Promise(r => setTimeout(r, 100));
          input.dispatchEvent(new KeyboardEvent('keyup', enterEvent1));
          
          console.log('[PRELOAD-SendMessage] ✅ 第一次 Enter 完成');
          
          await new Promise(r => setTimeout(r, 300));
          
          // 第二次 Enter
          const enterEvent2 = {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true
          };
          
          input.dispatchEvent(new KeyboardEvent('keydown', enterEvent2));
          await new Promise(r => setTimeout(r, 100));
          input.dispatchEvent(new KeyboardEvent('keypress', enterEvent2));
          await new Promise(r => setTimeout(r, 100));
          input.dispatchEvent(new KeyboardEvent('keyup', enterEvent2));
          
          console.log('[PRELOAD-SendMessage] ✅ 第二次 Enter 完成');
          
          // 🔥 等待足够时间确保消息发送（主动检测，最多等待5秒）
          console.log('[PRELOAD-SendMessage] ⏳ 等待消息发送完成...');
            let messageSentDetected = false;
          const maxSendWait = 5000;  // 增加到5秒
            let sendWaitTime = 0;
            
            while (sendWaitTime < maxSendWait && !messageSentDetected) {
            await new Promise(r => setTimeout(r, 300));  // 每300ms检测一次
            sendWaitTime += 300;
              
              // 检查是否有发送成功的标志
              const sentSuccess = await checkMessageSent();
              if (sentSuccess) {
                messageSentDetected = true;
                console.log(`[PRELOAD-SendMessage] ✅ 检测到消息已发送（等待 ${sendWaitTime}ms）`);
                break;
              }
            }
          
          // 额外等待1秒确保完全发送
          if (!messageSentDetected) {
            console.log('[PRELOAD-SendMessage] ⏳ 额外等待1秒...');
            await new Promise(r => setTimeout(r, 1000));
          }
            
            // 最终检测
            const sentSuccess = await checkMessageSent();
            
            if (responseChannel) {
              if (sentSuccess) {
              console.log('[PRELOAD-SendMessage] ✅✅ 消息发送成功确认');
                ipcRenderer.send(responseChannel, {
                  success: true,
                  phoneNumber,
                  registered: true,
                  messageSent: true
                });
              } else {
                console.log('[PRELOAD-SendMessage] ❌ 消息发送失败');
                ipcRenderer.send(responseChannel, {
                  success: false,
                  error: '消息未能成功发送',
                  phoneNumber,
                  registered: true,
                  messageSent: false
                });
            }
          }
        } catch (error) {
          console.error('[PRELOAD-SendMessage] 发送异常:', error);
          if (responseChannel) {
            ipcRenderer.send(responseChannel, {
              success: false,
              error: error.message,
              phoneNumber,
              registered: true,
              messageSent: false
            });
          }
        }
      }
      
    } catch (error) {
      console.error('[PRELOAD-SendMessage] 验证并发送失败:', error);
      if (responseChannel) {
        ipcRenderer.send(responseChannel, {
          success: false,
          error: error.message,
          phoneNumber,
          registered: false,
          messageSent: false
        });
      }
    }
  });

})();


