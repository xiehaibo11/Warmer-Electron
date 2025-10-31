// preload.js
const { contextBridge, ipcRenderer } = require('electron');

// 🔥 用于存储账号 ID 的变量（在 preload 上下文中）
let PRELOAD_ACCOUNT_ID = null;

contextBridge.exposeInMainWorld('waBridge', {
  sendToMain: (msg) => ipcRenderer.send('wa-message-received', msg),
  
  // 🔥 新增：允许主上下文设置账号 ID
  setAccountId: (accountId) => {
    console.log(`[PRELOAD] 🎯 通过 contextBridge 接收到账号ID: ${accountId}`);
    PRELOAD_ACCOUNT_ID = accountId;
    return true;
  },
  
  // 🔥 新增：允许主上下文获取账号 ID
  getAccountId: () => {
    return PRELOAD_ACCOUNT_ID;
  }
});

(() => {
  console.log('[PRELOAD] ==================== PRELOAD 开始执行 ====================');
  
  // 🔥 方法1：从命令行参数获取（最可靠）
  let WA_ID = null;
  try {
    const args = process.argv || [];
    console.log('[PRELOAD] 🔍 所有命令行参数:', args);
    
    const accountArg = args.find(arg => arg && (arg.startsWith('--account-id=') || arg.includes('account-id')));
    console.log('[PRELOAD] 🔍 找到的账号参数:', accountArg);
    
    if (accountArg) {
      if (accountArg.startsWith('--account-id=')) {
        WA_ID = accountArg.replace('--account-id=', '');
      } else {
        // 尝试其他格式
        const match = accountArg.match(/account-id[=:](\S+)/);
        if (match) WA_ID = match[1];
      }
      console.log('[PRELOAD] ✅ 从命令行参数解析账号ID:', WA_ID);
    } else {
      console.warn('[PRELOAD] ⚠️ 未在命令行参数中找到 --account-id');
    }
  } catch (e) {
    console.error('[PRELOAD] ❌ 从命令行参数获取失败:', e);
  }
  
  // 方法2：从 window 对象获取（兜底）
  if (!WA_ID || WA_ID === 'undefined') {
    console.log('[PRELOAD] 🔍 尝试从 window 对象获取...');
    WA_ID = window.WA_ACCOUNT_ID;
    if (WA_ID && WA_ID !== 'undefined') {
      console.log('[PRELOAD] ✅ 从 window.WA_ACCOUNT_ID 获取账号ID:', WA_ID);
    } else {
      console.warn('[PRELOAD] ⚠️ window.WA_ACCOUNT_ID 也未获取到');
    }
  }
  
  console.log('[PRELOAD] 📋 最终账号ID:', WA_ID, '类型:', typeof WA_ID);
  
  // 如果没有立即获取到，等待注入
  if (!WA_ID || WA_ID === 'undefined') {
    console.warn('[PRELOAD] ⚠️ 账号ID未立即获取到，开始轮询等待...');
    console.warn('[PRELOAD] ⚠️ 这可能是因为 window.WA_ACCOUNT_ID 尚未注入');
    let attempts = 0;
    const maxAttempts = 100; // 最多等待10秒（更长的等待时间）
    
    const waitForId = () => {
      // 每次都重新检查 window.WA_ACCOUNT_ID
      const currentId = window.WA_ACCOUNT_ID;
      attempts++;
      
      if (attempts % 10 === 0) {
        // 每10次（1秒）输出一次日志，避免日志过多
        console.log(`[PRELOAD] 轮询中... 尝试 ${attempts}/${maxAttempts}，当前 window.WA_ACCOUNT_ID: ${currentId}`);
      }
      
      if (currentId && currentId !== 'undefined') {
        WA_ID = currentId;
        console.log(`[PRELOAD] ✅ 已获取账号ID: ${WA_ID} (尝试 ${attempts} 次，耗时 ${attempts * 100}ms)`);
        registerWebView();
      } else if (attempts < maxAttempts) {
        setTimeout(waitForId, 100);
      } else {
        // 超时使用临时ID
        WA_ID = `wa_unknown_${Math.random().toString(36).slice(2,8)}`;
        console.error(`[PRELOAD] ❌ 等待账号ID超时（${maxAttempts * 100}ms），使用临时ID: ${WA_ID}`);
        console.error(`[PRELOAD] ❌ 这将导致手机号检测失败！`);
        console.error(`[PRELOAD] ❌ 可能原因：`);
        console.error(`[PRELOAD]    1. ChatArea.jsx 的 executeJavaScript 注入失败`);
        console.error(`[PRELOAD]    2. preload.js 执行时机早于注入`);
        console.error(`[PRELOAD]    3. contextIsolation 导致 window 对象隔离`);
        registerWebView();
      }
    };
    
    // 立即开始第一次检查
    waitForId();
  } else {
    // 立即可用
    console.log(`[PRELOAD] ✅ 账号ID立即可用: ${WA_ID}`);
    registerWebView();
  }
  
  // ⚠️ 注意：不要在 preload.js 中注册 WebView！
  // 原因：preload.js 运行在隔离上下文中，ipcRenderer.send 的 event.sender 
  // 会指向错误的 webContents，导致主进程无法正确获取 WebView
  // 
  // 正确的注册由 ChatArea.jsx 在 renderer 进程中完成，它可以传递正确的 wcId
  function registerWebView() {
    try {
      const finalAccountId = getAccountId();
      console.log(`[PRELOAD] 📋 当前账号ID: ${finalAccountId}`);
      console.log(`[PRELOAD] ℹ️ WebView 注册由 ChatArea.jsx 负责，preload.js 不再重复注册`);
      
      // ❌ 已禁用：会导致使用错误的 event.sender
      // ipcRenderer.send('register-webview', { accountId: finalAccountId });
    } catch (e) {
      console.error('[PRELOAD] ❌ 获取账号ID失败:', e);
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
          console.log('[WEBHOOK] ✅ WhatsApp Store 已加载');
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
      console.warn('[WEBHOOK] ⚠️ WhatsApp Store 加载超时，尝试备用方案');
    }, 30000);
  }
  
  function hookWhatsAppStore() {
    try {
      console.log('[WEBHOOK] 🔗 开始 hook WhatsApp Store...');
      
      // 方案1：监听 Conn（连接信息）的变化
      if (window.Store && window.Store.Conn) {
        const originalConn = window.Store.Conn;
        
        // 立即尝试获取当前连接信息（手机号 + 头像）
        setTimeout(() => {
          try {
            const connInfo = window.Store.Conn;
            if (connInfo && connInfo.wid) {
              const phoneNumber = connInfo.wid.user || connInfo.wid._serialized;
              console.log('[WEBHOOK] 📱 从 Store.Conn 获取到手机号:', phoneNumber);
              reportPhoneNumber(phoneNumber);
              
              // 同时尝试获取头像
              if (connInfo.profilePicThumb) {
                console.log('[WEBHOOK] 🖼️ 从 Store.Conn 获取到头像');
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
              console.log('[WEBHOOK] 🎯 捕获到 Stream 事件:', event);
              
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
            console.log('[WEBHOOK] 📱 从 Store.Me 获取到手机号:', phoneNumber);
            reportPhoneNumber(phoneNumber);
            phoneReported = true;
          }
          
          // 检测头像
          if (!avatarReported && me.profilePicThumb) {
            console.log('[WEBHOOK] 🖼️ 从 Store.Me 获取到头像');
            const currentAccountId = getAccountId();
            ipcRenderer.send('webview-avatar-detected', {
              accountId: currentAccountId,
              avatarUrl: me.profilePicThumb
            });
            avatarReported = true;
          }
          
          // 两者都检测到后停止轮询
          if (phoneReported && avatarReported) {
            console.log('[WEBHOOK] ✅ 手机号和头像都已检测完成，停止轮询');
            clearInterval(pollInterval);
            return;
          }
        }
      } catch (e) {
        // 继续轮询
      }
      
      if (pollCount >= maxPolls) {
        console.warn('[WEBHOOK] ⚠️ Store.Me 轮询超时');
        clearInterval(pollInterval);
      }
    }, 500);
  }
  
  function setupLocalStorageMonitor() {
    console.log('[WEBHOOK] 开始监听 localStorage 变化...');
    
    // 监听 storage 事件
    window.addEventListener('storage', (e) => {
      if (e.key === 'last-wid-md' || e.key === 'WASecretBundle') {
        console.log('[WEBHOOK] 🔔 localStorage 变化:', e.key, e.newValue);
        
        if (e.newValue) {
          try {
            // 🌍 支持全球手机号格式（7-15位数字）
            const match = e.newValue.match(/(\d{7,15})@/);
            if (match && match[1]) {
              console.log('[WEBHOOK] 📱 从 localStorage 事件获取到手机号:', match[1], `(${match[1].length}位)`);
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
            console.log('[WEBHOOK] 📱 从 localStorage 直接读取到手机号:', match[1], `(${match[1].length}位)`);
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
        console.log('[WEBHOOK] 📱 从事件数据提取到手机号:', phoneMatch[1], `(${phoneMatch[1].length}位)`);
        reportPhoneNumber(phoneMatch[1]);
      }
    } catch (e) {
      console.warn('[WEBHOOK] 提取事件数据失败:', e);
    }
  }
  
  let reportedPhone = null;
  function reportPhoneNumber(phone) {
    // 🔥 强化清理：移除所有非数字字符（包括普通空格、不间断空格、零宽空格等）
    // 先转字符串，再去除前后空格，最后只保留数字
    let cleanPhone = String(phone || '')
      .trim()                           // 去除前后空格
      .replace(/[\s\u00A0\u200B-\u200D\uFEFF]/g, '')  // 移除各种空格字符
      .replace(/[^\d]/g, '');           // 只保留数字
    
    console.log('[WEBHOOK] 🔍 处理手机号:', { 
      原始: phone, 
      清理后: cleanPhone, 
      长度: cleanPhone.length,
      字节数: new Blob([cleanPhone]).size
    });
    
    // 🌍 全球手机号验证规则
    // 最短：7位（某些国家的短号）
    // 最长：15位（国际标准E.164）
    // 常见：10-13位
    if (cleanPhone.length < 7 || cleanPhone.length > 15) {
      console.warn('[WEBHOOK] ⚠️ 手机号长度无效:', {
        号码: cleanPhone,
        长度: cleanPhone.length,
        要求: '7-15位'
      });
      return;
    }
    
    // 验证：不能全是相同数字（如：00000000）
    if (/^(\d)\1+$/.test(cleanPhone)) {
      console.warn('[WEBHOOK] ⚠️ 手机号格式异常（全相同数字）:', cleanPhone);
      return;
    }
    
    // 避免重复上报
    if (reportedPhone === cleanPhone) {
      console.log('[WEBHOOK] ℹ️ 手机号已上报，跳过:', cleanPhone);
      return;
    }
    
    reportedPhone = cleanPhone;
    const currentAccountId = getAccountId();
    
    console.log('[WEBHOOK] ✅ 上报手机号:', {
      手机号: cleanPhone,
      账号ID: currentAccountId,
      长度: cleanPhone.length,
      国家代码推测: cleanPhone.substring(0, 3)
    });
    
    ipcRenderer.send('webview-phone-detected', {
      accountId: currentAccountId,
      phone: cleanPhone
    });
  }

  // 获取当前账号ID的函数（供后续使用）
  // 🔥 修复：优先使用 contextBridge 传递的 ID，解决 contextIsolation 导致的上下文隔离问题
  const getAccountId = () => {
    // 🔥 第一优先级：从 contextBridge 设置的 PRELOAD_ACCOUNT_ID 读取
    if (PRELOAD_ACCOUNT_ID && PRELOAD_ACCOUNT_ID !== 'undefined') {
      if (WA_ID !== PRELOAD_ACCOUNT_ID) {
        const oldId = WA_ID;
        WA_ID = PRELOAD_ACCOUNT_ID;
        console.log(`[GET_ID] ✅ 账号ID从 contextBridge 更新: ${oldId} → ${WA_ID}`);
      }
      return WA_ID;
    }
    
    // 🔥 第二优先级：从 window.WA_ACCOUNT_ID 读取（虽然隔离，但作为备用）
    const injectedId = window.WA_ACCOUNT_ID;
    if (injectedId && injectedId !== 'undefined') {
      if (WA_ID !== injectedId) {
        const oldId = WA_ID;
        WA_ID = injectedId;
        console.log(`[GET_ID] ✅ 账号ID从 window 更新: ${oldId} → ${WA_ID}`);
      }
      return WA_ID;
    }
    
    // 🔥 第三优先级：使用缓存的真实 WA_ID
    if (WA_ID && WA_ID !== 'undefined' && !WA_ID.startsWith('wa_unknown_')) {
      return WA_ID;
    }
    
    // 🔥 第四优先级：如果是临时 ID，最后尝试更新
    if (WA_ID && WA_ID.startsWith('wa_unknown_')) {
      console.warn(`[GET_ID] ⚠️ 当前使用临时ID: ${WA_ID}`);
      console.warn(`[GET_ID] ⚠️ PRELOAD_ACCOUNT_ID=${PRELOAD_ACCOUNT_ID}, window.WA_ACCOUNT_ID=${window.WA_ACCOUNT_ID}`);
      
      // 再次尝试从 contextBridge 或 window 获取
      const retryId = PRELOAD_ACCOUNT_ID || window.WA_ACCOUNT_ID;
      if (retryId && retryId !== 'undefined') {
        WA_ID = retryId;
        console.log(`[GET_ID] ✅ 成功从临时ID更新为真实ID: ${retryId}`);
        return WA_ID;
      }
      
      // 仍然是临时 ID，返回它
      return WA_ID;
    }
    
    // 🔥 最后手段：生成新的临时 ID
    if (!WA_ID || WA_ID === 'undefined') {
      const tempId = `wa_unknown_${Math.random().toString(36).slice(2,8)}`;
      console.error('[GET_ID] ❌ 无法获取账号ID，生成临时ID:', tempId);
      console.error('[GET_ID] ❌ PRELOAD_ACCOUNT_ID:', PRELOAD_ACCOUNT_ID);
      console.error('[GET_ID] ❌ window.WA_ACCOUNT_ID:', window.WA_ACCOUNT_ID);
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
    MAX_SUCCESS_COUNT: 2,  // 最多成功检测2次后停止
    INITIAL_DELAYS: [500, 3000, 8000],  // 初始检测时机：0.5秒、3秒、8秒
    MAX_ATTEMPTS: 3  // 最多尝试3次
  };
  
  function detectAndReportPhoneNumber() {
    try {
      const currentAccountId = getAccountId();
      console.log(`[PRELOAD] 开始检测手机号，当前账号ID: ${currentAccountId}`);
      
      // 🔥 DEBUG: 通过 IPC 发送日志到主进程
      try {
        ipcRenderer.send('debug-log', `[PHONE_DETECT] 开始检测，账号ID: ${currentAccountId}`);
      } catch (e) {}
      
      let phone = null;
      
      // 🔥 方法0: 优先从 localStorage 获取（最快速、最可靠）
      try {
        const waUser = localStorage.getItem('last-wid-md');
        console.log(`[PRELOAD] 🔍 localStorage['last-wid-md']: ${waUser || '(null)'}`);
        try {
          ipcRenderer.send('debug-log', `[PHONE_DETECT] localStorage['last-wid-md']: ${waUser || '(null)'}`);
        } catch (e) {}
        
        if (waUser) {
          // 🔥 支持多种格式：
          // 1. "601172100343:11@c.us" (带引号和后缀)
          // 2. 601172100343@c.us (标准格式)
          // 3. 1234567890@c.us (纯数字)
          const match = waUser.match(/"?(\d{7,15})(?::\d+)?@/);
          if (match && match[1]) {
            phone = match[1];
            console.log(`[PRELOAD] ✓ 从 localStorage 检测到手机号: ${phone}`);
            try {
              ipcRenderer.send('debug-log', `[PHONE_DETECT] 方法0(localStorage)成功: ${phone}`);
            } catch (e) {}
          } else {
            console.log(`[PRELOAD] ⚠️ localStorage 有值但格式不匹配`);
            try {
              ipcRenderer.send('debug-log', `[PHONE_DETECT] localStorage 格式不匹配: ${waUser}`);
            } catch (e) {}
          }
        } else {
          console.log(`[PRELOAD] ⚠️ localStorage['last-wid-md'] 为空`);
        }
      } catch (e) {
        console.warn('[PRELOAD] localStorage 检测失败:', e);
        try {
          ipcRenderer.send('debug-log', `[PHONE_DETECT] localStorage 异常: ${e.message}`);
        } catch (err) {}
      }
      
      // 如果 localStorage 没有，再检查 window.Store
      if (!phone && !window.Store) {
        console.log('[PRELOAD] ⚠️ window.Store 未加载，已尝试 localStorage');
        try {
          ipcRenderer.send('debug-log', `[PHONE_DETECT] window.Store 未加载`);
        } catch (e) {}
      } else if (!phone && window.Store) {
        console.log('[PRELOAD] ✓ window.Store 已加载，尝试从 Store 获取');
        console.log('[PRELOAD] Store.Conn:', !!window.Store.Conn);
        console.log('[PRELOAD] Store.Me:', !!window.Store.Me);
        if (window.Store.Conn) {
          console.log('[PRELOAD] Store.Conn.wid:', window.Store.Conn.wid);
        }
        if (window.Store.Me) {
          console.log('[PRELOAD] Store.Me.wid:', window.Store.Me.wid);
        }
      }
      
      // 🔥 方法1A: 从 window.Store.Conn 获取
      try {
        if (window.Store && window.Store.Conn && window.Store.Conn.wid) {
          const wid = window.Store.Conn.wid;
          if (wid.user) {
            phone = wid.user;
            console.log(`[PRELOAD] ✓ 从 Store.Conn.wid.user 检测到手机号: ${phone}`);
            try {
              ipcRenderer.send('debug-log', `[PHONE_DETECT] 方法1A成功: ${phone}`);
            } catch (e) {}
          } else if (wid._serialized) {
            // 尝试从序列化字符串中提取
            const match = wid._serialized.match(/(\d{7,15})@/);
            if (match && match[1]) {
              phone = match[1];
              console.log(`[PRELOAD] ✓ 从 Store.Conn.wid._serialized 检测到手机号: ${phone}`);
              try {
                ipcRenderer.send('debug-log', `[PHONE_DETECT] 方法1A(serialized)成功: ${phone}`);
              } catch (e) {}
            }
          }
        }
      } catch (e) {
        console.warn('[PRELOAD] Store.Conn 检测失败:', e);
      }
      
      // 🔥 方法1B: 从 window.Store.Me 获取
      if (!phone) {
        try {
          if (window.Store && window.Store.Me && window.Store.Me.wid) {
            const wid = window.Store.Me.wid;
            if (wid.user) {
              phone = wid.user;
              console.log(`[PRELOAD] ✓ 从 Store.Me.wid.user 检测到手机号: ${phone}`);
              try {
                ipcRenderer.send('debug-log', `[PHONE_DETECT] 方法1B成功: ${phone}`);
              } catch (e) {}
            } else if (wid._serialized) {
              const match = wid._serialized.match(/(\d{7,15})@/);
              if (match && match[1]) {
                phone = match[1];
                console.log(`[PRELOAD] ✓ 从 Store.Me.wid._serialized 检测到手机号: ${phone}`);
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
        phoneDetectSuccessCount = 1; // 重置成功计数
        console.log(`[PRELOAD] ✅ 检测到手机号: ${phone}, 账号ID: ${currentAccountId}`);
        
        // 🔥 DEBUG: 发送到主进程
        try {
          ipcRenderer.send('debug-log', `[PHONE_DETECT] 检测成功: ${phone}, 账号ID: ${currentAccountId}`);
        } catch (e) {}
        
        ipcRenderer.send('webview-phone-detected', {
          accountId: currentAccountId,
          phone: phone
        });
        
        // ✅ 首次成功，允许1次确认检测
        return true;
      } else if (phone && phone === lastDetectedPhone) {
        phoneDetectSuccessCount++;
        console.log(`[PHONE_DETECT] 📱 手机号未变化: ${phone} (第${phoneDetectSuccessCount}次)`);
        
        // 🚫 达到最大成功次数后，停止检测
        if (phoneDetectSuccessCount >= PHONE_DETECT_CONFIG.MAX_SUCCESS_COUNT) {
          console.log(`[PHONE_DETECT] ✋ 已达到最大检测次数(${PHONE_DETECT_CONFIG.MAX_SUCCESS_COUNT})，停止检测`);
          stopPhoneDetection();
          return false;
        }
        return true;
      } else if (!phone) {
        console.log(`[PRELOAD] ⚠️ 未检测到手机号`);
        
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
   * 🚫 停止手机号和头像检测
   */
  function stopPhoneDetection() {
    if (phoneDetectionTimer) {
      clearInterval(phoneDetectionTimer);
      phoneDetectionTimer = null;
      console.log('[PHONE_DETECT] ⏹️ 已停止定期检测');
    }
  }
  
  // 检测并上报账号头像
  function detectAndReportAvatar() {
    try {
      let avatarUrl = null;
      
      // 方法1: 从头部导航栏获取头像（最常用且最可靠）
      try {
        // 🔥 更新：WhatsApp Web 新版选择器（2024）
        const headerSelectors = [
          // 新版 WhatsApp (2024+)
          'header img[src*="https://pps.whatsapp.net"]',
          'header img[src*="blob:"]',
          'header button[aria-label*="Profile"] img',
          'header [data-testid="menu"] img',
          'header div[role="button"] img',
          // 旧版选择器
          'header img[alt*="profile" i]',
          'header [data-testid="default-user"] img',
          'header img[src*="https://web.whatsapp.com"]'
        ];
        
        for (const selector of headerSelectors) {
          const img = document.querySelector(selector);
          if (img && img.src && img.src.length > 20 && !img.src.includes('default')) {
            avatarUrl = img.src;
            console.log(`[PRELOAD] 方法1成功: 从 header (${selector}) 获取头像`);
            break;
          }
        }
      } catch (e) {
        console.warn('[PRELOAD] 方法1失败:', e);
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
      
      // 如果检测到新的头像，上报给主进程
      if (avatarUrl && avatarUrl !== lastDetectedAvatar && avatarUrl !== 'undefined' && avatarUrl.length > 20) {
        lastDetectedAvatar = avatarUrl;
        avatarDetectSuccessCount = 1; // 重置成功计数
        const currentAccountId = getAccountId();
        console.log(`[PRELOAD] ✅ 检测到头像URL: ${avatarUrl.substring(0, 80)}...`);
        console.log(`[PRELOAD] ✅ 账号ID: ${currentAccountId}`);
        ipcRenderer.send('webview-avatar-detected', {
          accountId: currentAccountId,
          avatarUrl: avatarUrl
        });
        return true;
      } else if (avatarUrl && avatarUrl === lastDetectedAvatar) {
        avatarDetectSuccessCount++;
        console.log(`[AVATAR_DETECT] 🖼️ 头像未变化 (第${avatarDetectSuccessCount}次)`);
        
        // 🚫 达到最大成功次数后，停止检测
        if (avatarDetectSuccessCount >= PHONE_DETECT_CONFIG.MAX_SUCCESS_COUNT) {
          console.log(`[AVATAR_DETECT] ✋ 已达到最大检测次数，停止检测`);
          return false;
        }
        return true;
      } else if (!avatarUrl) {
        console.log('[PRELOAD] ⚠️ 未检测到头像URL');
        return false;
      }
      
    } catch (e) {
      console.warn('[PRELOAD] 头像检测失败:', e);
    }
  }
  
  // 🔥 优化：智能IP检测（防抖、缓存、定时刷新）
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
   * 🎯 智能IP检测（带防抖和缓存）
   */
  function detectAndReportIPAddress() {
    try {
      const currentAccountId = getAccountId();
      const now = Date.now();
      
      // 🚫 检查是否正在检测
      if (isDetecting) {
        console.log(`[IP_DETECT] 跳过：正在检测中...`);
        return;
      }
      
      // 🚫 检查最小时间间隔
      if (now - lastDetectTime < IP_DETECT_CONFIG.MIN_INTERVAL) {
        console.log(`[IP_DETECT] 跳过：距离上次检测不足 ${IP_DETECT_CONFIG.MIN_INTERVAL}ms`);
        return;
      }
      
      // 🕐 防抖：清除之前的定时器
      if (ipDetectTimer) {
        clearTimeout(ipDetectTimer);
      }
      
      // 🕐 设置新的防抖定时器
      ipDetectTimer = setTimeout(async () => {
        try {
          isDetecting = true;
          lastDetectTime = now;
          
          console.log(`[IP_DETECT] 🌐 开始检测IP（通过主进程）...`);
          
          try {
            ipcRenderer.send('debug-log', `[IP_DETECT] 开始检测，账号ID: ${currentAccountId}`);
          } catch (e) {}
          
          // 调用主进程的 get-proxy-ip 接口
          const result = await ipcRenderer.invoke('get-proxy-ip', currentAccountId);
          
          if (result.success && result.ip) {
            const ipAddress = result.ip;
            const ipLocation = result.location;
            
            // 只在IP变化时打印日志
            if (ipAddress !== lastDetectedIP) {
              lastDetectedIP = ipAddress;
              ipDetectSuccessCount = 1; // 重置成功计数
              console.log(`[PRELOAD] ✅ 检测到IP地址: ${ipAddress}`);
              
              if (ipLocation) {
                console.log(`[PRELOAD] 📍 位置: ${ipLocation.country} - ${ipLocation.city} (${ipLocation.isp})`);
              }
              
              try {
                ipcRenderer.send('debug-log', `[IP_DETECT] 成功: ${ipAddress} (${ipLocation ? ipLocation.country : 'N/A'}), 账号ID: ${currentAccountId}`);
              } catch (e) {}
              
              // 📅 首次成功后设置自动刷新定时器（10分钟）
              scheduleAutoRefresh();
            } else {
              ipDetectSuccessCount++;
              console.log(`[IP_DETECT] IP未变化: ${ipAddress} (第${ipDetectSuccessCount}次)`);
              
              // 🚫 达到最大成功次数后，停止自动刷新
              if (ipDetectSuccessCount >= IP_DETECT_CONFIG.MAX_SUCCESS_COUNT) {
                console.log(`[IP_DETECT] ✋ 已达到最大检测次数(${IP_DETECT_CONFIG.MAX_SUCCESS_COUNT})，停止自动刷新`);
                cancelAutoRefresh();
              } else {
                // 继续设置下一次自动刷新
                scheduleAutoRefresh();
              }
            }
            
          } else {
            console.warn('[PRELOAD] IP检测失败:', result.error || '未知错误');
            try {
              ipcRenderer.send('debug-log', `[IP_DETECT] 失败: ${result.error || '未知错误'}, 账号ID: ${currentAccountId}`);
            } catch (e) {}
          }
          
        } catch (error) {
          console.error('[PRELOAD] IP检测异常:', error);
          try {
            ipcRenderer.send('debug-log', `[IP_DETECT] 异常: ${error.message}, 账号ID: ${currentAccountId}`);
          } catch (e) {}
        } finally {
          isDetecting = false;
        }
      }, IP_DETECT_CONFIG.DEBOUNCE_TIME);
      
    } catch (e) {
      console.warn('[PRELOAD] IP检测失败:', e);
      try {
        ipcRenderer.send('debug-log', `[IP_DETECT] 外层异常: ${e.message}`);
      } catch (err) {}
    }
  }
  
  /**
   * 📅 安排自动刷新IP检测
   */
  let autoRefreshTimer = null;
  function scheduleAutoRefresh() {
    // 清除之前的定时器
    if (autoRefreshTimer) {
      clearTimeout(autoRefreshTimer);
    }
    
    // 🚫 检查是否已达到最大检测次数
    if (ipDetectSuccessCount >= IP_DETECT_CONFIG.MAX_SUCCESS_COUNT) {
      console.log(`[IP_DETECT] ⏸️ 已达最大检测次数，不再设置自动刷新`);
      return;
    }
    
    // 设置新的自动刷新定时器（仅在未达到上限时）
    autoRefreshTimer = setTimeout(() => {
      console.log('[IP_DETECT] 🔄 自动刷新IP检测...');
      lastDetectTime = 0; // 重置时间戳，允许立即检测
      detectAndReportIPAddress();
    }, IP_DETECT_CONFIG.AUTO_REFRESH_INTERVAL);
    
    console.log(`[IP_DETECT] ⏰ 已设置自动刷新（${IP_DETECT_CONFIG.AUTO_REFRESH_INTERVAL / 1000}秒后）`);
  }
  
  /**
   * 🚫 取消自动刷新IP检测
   */
  function cancelAutoRefresh() {
    if (autoRefreshTimer) {
      clearTimeout(autoRefreshTimer);
      autoRefreshTimer = null;
      console.log('[IP_DETECT] ⏹️ 已取消自动刷新定时器');
    }
  }
  
  // 🔥 新增：等待 window.Store 加载的辅助函数
      function waitForStore(callback, maxAttempts = 60) {
        let attempts = 0;
        const checkInterval = setInterval(() => {
          attempts++;
          
          // 🔥 更详细的检测逻辑
          const hasStore = typeof window.Store !== 'undefined';
          const hasConn = hasStore && window.Store.Conn;
          const hasMe = hasStore && window.Store.Me;
          const hasAnyStore = hasConn || hasMe;
          
          if (attempts === 1 || attempts % 10 === 0) {
            console.log(`[PRELOAD] 🔍 Store检测状态 (${attempts}/${maxAttempts}):`, {
              hasStore,
              hasConn,
              hasMe,
              storeKeys: hasStore ? Object.keys(window.Store).slice(0, 10) : []
            });
            try {
              ipcRenderer.send('debug-log', `[STORE] 检测 ${attempts}/${maxAttempts}: Store=${hasStore}, Conn=${hasConn}, Me=${hasMe}`);
            } catch (e) {}
          }
          
          if (hasAnyStore) {
            console.log(`[PRELOAD] ✓ window.Store 已加载（尝试 ${attempts} 次）`);
            try {
              ipcRenderer.send('debug-log', `[STORE] window.Store 已加载（尝试 ${attempts} 次）`);
            } catch (e) {}
            clearInterval(checkInterval);
            callback(true);
          } else if (attempts >= maxAttempts) {
            console.warn(`[PRELOAD] ⚠️ window.Store 加载超时（尝试 ${maxAttempts} 次）`);
            try {
              ipcRenderer.send('debug-log', `[STORE] 加载超时，将使用备用方法`);
            } catch (e) {}
            clearInterval(checkInterval);
            callback(false); // 传递失败状态
          }
        }, 1000); // 每秒检查一次
      }
  
  // 定期检测手机号、头像和IP
  function startPhoneDetection() {
    if (phoneDetectionTimer) return;
    
    console.log('[PRELOAD] 🚀 启动手机号、头像和IP检测系统...');
    
    // 🔥 新方案：启动 Webhook 监听（主要方案）
    setupWhatsAppWebhook();
    
    // 🔥 改进：先等待 window.Store 加载，再开始检测
    console.log('[PRELOAD] 🔄 等待 WhatsApp Store 加载...');
    try {
      ipcRenderer.send('debug-log', `[STORE] 开始等待 window.Store 加载...`);
    } catch (e) {}
    
    waitForStore((storeLoaded) => {
      if (storeLoaded) {
        console.log('[PRELOAD] ✅ Store 加载完成，开始检测');
      } else {
        console.log('[PRELOAD] ⚠️ Store 加载超时，使用备用方法检测');
      }
      
      // 🎯 使用配置的检测时机（最多3次）
      let attemptCount = 0;
      PHONE_DETECT_CONFIG.INITIAL_DELAYS.forEach((delay, index) => {
        setTimeout(() => {
          attemptCount++;
          console.log(`[PRELOAD] 🔍 第${attemptCount}次检测（${delay}ms后）...`);
          const phoneSuccess = detectAndReportPhoneNumber();
          const avatarSuccess = detectAndReportAvatar();
          
          // 如果两个都成功了，不需要继续定时检测
          if (phoneSuccess && avatarSuccess && attemptCount >= 2) {
            console.log('[PHONE_DETECT] ✅ 手机号和头像都已检测成功，停止后续检测');
            stopPhoneDetection();
          }
        }, delay);
      });
      
      // ⚠️ 移除无限循环的 setInterval
      // 改为仅在前3次检测失败时才继续
      // phoneDetectionTimer 会在 stopPhoneDetection() 中清理
      
      console.log('[PRELOAD] ✅ 手机号和头像检测已启动（最多3次尝试）');
    });
    
    // IP检测独立启动（不依赖 Store）
    // 首次检测延迟5秒，避免与其他检测冲突
    setTimeout(() => {
      console.log('[PRELOAD] 🚀 首次IP检测...');
      detectAndReportIPAddress();
    }, 5000);
    
    // ⚠️ 移除定期检测：由自动刷新机制控制（10分钟一次）
    // setInterval 会导致不必要的频繁检测
    
    console.log('[PRELOAD] ✅ IP检测已启动（首次5秒后，之后每10分钟自动刷新）');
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

  // 监听被指示发送消息（主进程转发过来的）
  ipcRenderer.on('wa-send-message', (event, { text }) => {
    console.log(`[PRELOAD] 收到发送消息指令: "${text}"`);
    // 统一使用 WhatsAppWarmer API 的逻辑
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
})();

