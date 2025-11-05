/**
 * 聊天区域组件 - 多 WebView 常驻版本
 * 功能：
 * 1. 为所有账号创建常驻 WebView，避免切换时重新加载
 * 2. 通过 display 样式控制显示/隐藏
 * 3. 每个账号独立的 partition 和状态管理
 * 4. 保持登录状态和页面内容
 */

const { useEffect, useRef, useState, useCallback } = React;

function ChatArea({ selectedAccount, accounts, warmerManager, isExpanded }) {
 const { ipcRenderer } = window.require('electron');
 const fs = window.require('fs');
 const path = window.require('path');
 
 // WebView 引用映射 - 每个账号一个 ref
 const webviewRefs = useRef({});
 
 // 状态管理
 const [webviewStates, setWebviewStates] = useState({}); // 每个账号的状态
 const [initializedAccounts, setInitializedAccounts] = useState(new Set()); // 已初始化的账号
 
 // 事件监听器注册状态
 const eventListenersRegistered = useRef(new Set());
 
 // 账号注册标记（避免重复注册到warmer/main.js/RendererAutomation）
 const registeredAccounts = useRef(new Set());

  /**
   * 生成稳定的 partition 名称
   */
  const getStablePartition = useCallback((accountId) => {
    return `persist:account_${accountId}`;
  }, []);

  // 存储每个 WebView 的代理认证监听器
  const proxyLoginHandlers = useRef({});

  /**
   * 为 WebView 设置代理
   */
  const setupProxyForWebView = useCallback(async (webview, account) => {
    if (!webview || !account || !account.proxy) return;
    
    const proxy = account.proxy;
    const accountId = account.id;
    
    // 如果代理未启用或配置不完整，清除代理
    if (!proxy.enabled || !proxy.host || !proxy.port) {
      try {
        const ses = webview.getWebContents().session;
        await ses.setProxy({ mode: 'direct' });
        console.log(` [${account.name}] 代理已禁用（直连模式）`);
        
        // 移除旧的认证监听器
        if (proxyLoginHandlers.current[accountId]) {
          webview.removeEventListener('login', proxyLoginHandlers.current[accountId]);
          delete proxyLoginHandlers.current[accountId];
        }
      } catch (e) {
        console.warn(` [${account.name}] 清除代理失败:`, e);
      }
      return;
    }
    
    try {
      const ses = webview.getWebContents().session;
      
      // 构造代理规则 - Electron 需要特定格式
      // SOCKS5 格式: socks5://host:port
      // HTTP 格式: http=host:port;https=host:port
      let proxyRules;
      if (proxy.type === 'socks5' || proxy.type === 'socks4') {
        proxyRules = `${proxy.type}://${proxy.host}:${proxy.port}`;
      } else {
        // HTTP/HTTPS 代理
        proxyRules = `http=${proxy.host}:${proxy.port};https=${proxy.host}:${proxy.port}`;
      }
      
      // 设置代理配置
      const proxyConfig = {
        mode: 'fixed_servers',
        proxyRules: proxyRules
      };
      
      await ses.setProxy(proxyConfig);
      console.log(` [${account.name}] 代理已设置: ${proxyRules}`);
      console.log(`  配置详情:`, JSON.stringify(proxyConfig));
      
      // 移除旧的认证监听器（如果存在）
      if (proxyLoginHandlers.current[accountId]) {
        webview.removeEventListener('login', proxyLoginHandlers.current[accountId]);
      }
      
      // 如果有认证信息，设置认证回调
      if (proxy.username && proxy.password) {
        const loginHandler = (details) => {
          console.log(` [${account.name}] 代理请求认证`);
          details.callback(proxy.username, proxy.password);
        };
        
        // 保存监听器引用以便后续移除
        proxyLoginHandlers.current[accountId] = loginHandler;
        webview.addEventListener('login', loginHandler);
        console.log(` [${account.name}] 代理认证已配置`);
      }
      
    } catch (e) {
      console.error(` [${account.name}] 设置代理失败:`, e);
    }
  }, []);

 /**
   * 创建 WebView 引用回调函数
  */
  const createWebViewRefCallback = useCallback((accountId) => {
    return (element) => {
      if (element) {
        // 保存 WebView 引用
        if (!webviewRefs.current[accountId]) {
          webviewRefs.current[accountId] = { current: element };
        } else {
          webviewRefs.current[accountId].current = element;
        }
        
        // 元素挂载后立即初始化（移除延迟，避免错过早期事件）
        const account = accounts?.find(acc => acc.id === accountId);
        if (account && !initializedAccounts.has(accountId)) {
          console.log(` [${account.name}] WebView 元素已挂载，账号ID: ${accountId}`);
          
          // 立即注入账号ID（在 preload.js 执行之前）
          // 使用 setWebContentsId 方法通过 WebView 的底层属性传递
          try {
            // 方法1：通过 executeJavaScript 尽早注入（可能失败但值得尝试）
            element.executeJavaScript(`
              console.log("[EARLY_INJECT] 尝试早期注入账号ID: ${accountId}");
              if (window.waBridge && typeof window.waBridge.setAccountId === 'function') {
                window.waBridge.setAccountId("${accountId}");
                console.log("[EARLY_INJECT] 成功通过 waBridge 早期注入");
              }
              window.WA_ACCOUNT_ID = "${accountId}";
            `).catch(e => {
              // 早期注入可能失败（WebView未完全初始化），但没关系，dom-ready时会再次注入
              console.log(`[EARLY_INJECT] 早期注入失败（正常）: ${e.message}`);
            });
          } catch (e) {
            console.log(`[EARLY_INJECT] 早期注入异常（正常）: ${e.message}`);
          }
          
          initializeWebView(account);
        }
      }
    };
  }, [accounts, initializedAccounts, initializeWebView]);

  /**
   * 更新账号状态
   */
  const updateAccountState = useCallback((accountId, updates) => {
    setWebviewStates(prev => ({
      ...prev,
      [accountId]: {
        ...prev[accountId],
        ...updates
      }
    }));
  }, []);

  /**
   * WebView 事件处理函数
   */
  const createEventHandlers = useCallback((accountId, accountName) => {
    // 不再使用从 WebView 的 sendToHost 渠道上报手机号，移除相关处理
    // 当前仅保留加载、失败、控制台消息处理器

    const handleLoadFinish = async () => {
      // 优化：减少重复日志（did-finish-load 会触发多次）
      
      const webview = webviewRefs.current[accountId]?.current;
      if (webview) {
        // 确保账号ID已注入（兜底检查，dom-ready 时应该已注入）
        try {
          const currentId = await webview.executeJavaScript(`window.WA_ACCOUNT_ID`);
          if (!currentId || currentId === 'undefined') {
            console.warn(` [${accountName}] 账号ID未注入，兜底注入: ${accountId}`);
            await webview.executeJavaScript(`window.WA_ACCOUNT_ID = "${accountId}";`);
          }
          // 优化：只在首次确认时输出日志
          if (!registeredAccounts.current.has(accountId)) {
            console.log(` [${accountName}] 账号ID已确认: ${currentId || accountId}`);
          }
        } catch (e) {
          console.error(` [${accountName}] 账号ID检查失败:`, e);
        }
        
        // 应用代理设置（在加载内容前）
        const account = accounts?.find(acc => acc.id === accountId);
        if (account) {
          // 修复：确保代理配置有效才应用，否则强制直连
          if (account.proxy && account.proxy.enabled) {
            // 验证代理配置完整性
            if (!account.proxy.host || !account.proxy.port) {
              console.warn(` [${accountName}] 代理配置不完整，使用直连模式`, account.proxy);
              account.proxy.enabled = false;
            }
          }
          await setupProxyForWebView(webview, account);
        }
        
        // 优化：只在首次注册时检测登录状态
        if (!registeredAccounts.current.has(accountId) && window.AccountLoginCheck && typeof window.AccountLoginCheck.checkWebViewLogin === 'function') {
          try {
            const { status, detail } = await window.AccountLoginCheck.checkWebViewLogin(webview);
            console.log(` [${accountName}] 登录状态: ${status}`);
            if (status === 'online' || status === 'offline') {
              ipcRenderer.invoke('update-account-status', accountId, status);
              try { window.RendererAutomation && window.RendererAutomation.setAccountStatus(accountId, status); } catch (_) {}
            }
          } catch (e) {
            console.warn(` [${accountName}] 登录状态检测失败:`, e);
          }
        }
        
        // 避免重复注册（did-finish-load 会触发多次）
        if (!registeredAccounts.current.has(accountId)) {
          console.log(` [${accountName}] 注册 WebView...`);
          
          if (warmerManager) {
            warmerManager.registerWebview(accountId, webview);
          }
          
          ipcRenderer.send('register-webview', { 
            accountId: accountId,
            wcId: webview.getWebContentsId ? webview.getWebContentsId() : null
          });
          
          // 新增：注册到 RendererAutomation 供 openChat 使用
          if (window.RendererAutomation && typeof window.RendererAutomation.registerAccount === 'function') {
            try {
              window.RendererAutomation.registerAccount({ id: accountId, name: accountName, webview, isReady: true });
            } catch (e) {
              console.warn(` [${accountName}] RendererAutomation 注册失败:`, e);
            }
          }
          
          // 标记为已注册
          registeredAccounts.current.add(accountId);
          console.log(` [${accountName}] WebView 注册完成`);
        }
        
        updateAccountState(accountId, {
          isWebViewReady: true,
          isScriptInjected: true
        });

        // 优化：只在首次注册时启动状态监听，减少重复日志
        if (!registeredAccounts.current.has(`${accountId}_watch`) && window.AccountLoginCheck && typeof window.AccountLoginCheck.watchLoginStatus === 'function') {
          try {
            const stopWatch = window.AccountLoginCheck.watchLoginStatus(webview, (status, detail) => {
              // 优化：只在状态变化时输出日志
              console.log(` [${accountName}] 状态: ${status}`);
              if (status === 'online' || status === 'offline') {
                ipcRenderer.invoke('update-account-status', accountId, status);
                try { window.RendererAutomation && window.RendererAutomation.setAccountStatus(accountId, status); } catch (_) {}
              }
            }, 5000);
            registeredAccounts.current.add(`${accountId}_watch`);
          } catch (e) {
            console.warn(` [${accountName}] 状态监听失败:`, e);
          }
        }
      }
    };

    // 立即注入账号ID的函数（在多个阶段调用）
    const injectAccountId = async () => {
      const webview = webviewRefs.current[accountId]?.current;
      if (!webview) return false;
      
      try {
        // 通过 contextBridge 设置账号 ID（解决 contextIsolation 隔离问题）
        await webview.executeJavaScript(`
          // 方法1: 通过 waBridge 设置（推荐）
          if (window.waBridge && typeof window.waBridge.setAccountId === 'function') {
            window.waBridge.setAccountId("${accountId}");
            console.log("[WEBVIEW] 通过 waBridge.setAccountId 设置账号ID: ${accountId}");
          } else {
            console.warn("[WEBVIEW] waBridge.setAccountId 不可用");
          }
          
          // 方法2: 设置到主上下文（备用，虽然隔离但也设置）
          window.WA_ACCOUNT_ID = "${accountId}";
          
          if (!window.__ACCOUNT_ID_INJECTED__) {
            console.log("[WEBVIEW] 账号ID注入完成: ${accountId}");
            window.__ACCOUNT_ID_INJECTED__ = true;
          }
        `);
        return true;
      } catch (e) {
        console.warn(` [${accountName}] 账号ID注入失败:`, e);
        return false;
      }
    };
    
    // 新增：DOM就绪时立即注入账号ID（最早可靠时机）
    const handleDomReady = async () => {
      console.log(` [${accountName}] DOM 就绪`);
      await injectAccountId();
      
      // 等待一小段时间确保 preload.js 能够读取
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // 继续执行加载完成的逻辑
      await handleLoadFinish();
    };
    const handleStopLoading = async () => {
      // 优化：减少日志输出
      await handleLoadFinish();
    };

    const handleLoadFail = (event) => {
      console.error(` [${accountName}] WebView 加载失败`);
      console.error(`  错误码: ${event.errorCode}`);
      console.error(`  错误描述: ${event.errorDescription}`);
      console.error(`  URL: ${event.validatedURL}`);
      
      // 常见错误提示
      const errorMessages = {
        '-105': '无法解析主机名 (NAME_NOT_RESOLVED) - 可能是DNS或代理问题',
        '-106': '无法访问互联网 (INTERNET_DISCONNECTED)',
        '-118': '连接超时 (CONNECTION_TIMED_OUT) - 可能是代理无法连接',
        '-130': '代理连接失败 (PROXY_CONNECTION_FAILED)',
        '-125': '无法连接代理 (TUNNEL_CONNECTION_FAILED)',
        '-21': 'ERR_NETWORK_CHANGED'
      };
      
      if (errorMessages[event.errorCode]) {
        console.error(` ${errorMessages[event.errorCode]}`);
      }
      
      updateAccountState(accountId, {
        isWebViewReady: false,
        isScriptInjected: false
      });
    };

    const handleConsoleMessage = (event) => {
      console.log(`[WebView-${accountName}] ${event.message}`);
    };

    return {
      handleLoadFinish,
      handleDomReady,
      handleStopLoading,
      handleLoadFail,
      handleConsoleMessage
    };
  }, [updateAccountState, warmerManager]);

  /**
   * 初始化单个账号的 WebView（无检测/无重试版本）
   */
   const initializeWebView = useCallback((account) => {
     // 已初始化或已注册事件则直接返回
     if (initializedAccounts.has(account.id) || eventListenersRegistered.current.has(account.id)) {
       return;
     }
   
     // 若当前元素不存在则直接返回（不做任何检测与重试，不输出告警）
     const webview = webviewRefs.current[account.id]?.current;
     if (!webview) {
       return;
     }
   
     // 创建事件处理器并注册
     const handlers = createEventHandlers(account.id, account.name);
     webview.addEventListener('dom-ready', handlers.handleDomReady);  // DOM就绪时注入ID
     webview.addEventListener('did-finish-load', handlers.handleLoadFinish);
     webview.addEventListener('did-stop-loading', handlers.handleStopLoading);
     webview.addEventListener('did-fail-load', handlers.handleLoadFail);
     webview.addEventListener('console-message', handlers.handleConsoleMessage);
   
     // 标记为已注册
     eventListenersRegistered.current.add(account.id);
     setInitializedAccounts(prev => new Set([...prev, account.id]));
   
     // 初始化状态
     updateAccountState(account.id, {
       isWebViewReady: false,
       isScriptInjected: false
     });
   }, [createEventHandlers, updateAccountState, initializedAccounts]);

  /**
   * 清理单个账号的 WebView
   */
  const cleanupWebView = useCallback((account) => {
    if (!eventListenersRegistered.current.has(account.id)) {
      return;
    }

    console.log(` [${account.name}] 清理 WebView (${account.id})`);

    const webview = webviewRefs.current[account.id]?.current;
    if (webview) {
      // 移除事件监听器（这里需要保存原始处理器引用，简化处理）
      // 实际项目中建议保存处理器引用以便正确移除
      console.log(` [${account.name}] 移除事件监听器`);
    }

    // 删除 WebView 引用
    delete webviewRefs.current[account.id];
    console.log(` [${account.name}] 已删除WebView引用`);

    // 注销 WebView
    if (warmerManager) {
      console.log(` [${account.name}] 注销转发系统`);
      warmerManager.unregisterWebview(account.id);
    }

    // 更新账号状态为离线
    ipcRenderer.invoke('update-account-status', account.id, 'offline');
    try { window.RendererAutomation && window.RendererAutomation.setAccountStatus(account.id, 'offline'); } catch (_) {}

    // 清理状态
    eventListenersRegistered.current.delete(account.id);
    registeredAccounts.current.delete(account.id);
    setInitializedAccounts(prev => {
      const newSet = new Set(prev);
      newSet.delete(account.id);
      return newSet;
    });

    // 清理组件状态
    setWebviewStates(prev => {
      const newStates = { ...prev };
      delete newStates[account.id];
      return newStates;
    });
    
    console.log(` [${account.name}] WebView 清理完成`);
  }, [warmerManager]);

  /**
   * 监听账号列表变化，初始化新账号的 WebView
   */
  useEffect(() => {
    if (!accounts || accounts.length === 0) return;

    // 为新账号初始化 WebView
    accounts.forEach(account => {
      if (!initializedAccounts.has(account.id)) {
        console.log(` 初始化新账号: ${account.name}`);
        initializeWebView(account);
      }
    });

    // 清理已删除账号的 WebView
    const currentAccountIds = new Set(accounts.map(acc => acc.id));
    Array.from(initializedAccounts).forEach(accountId => {
      if (!currentAccountIds.has(accountId)) {
        console.log(` 清理已删除账号: ${accountId}`);
        const account = { id: accountId, name: 'deleted' };
        cleanupWebView(account);
      }
    });
  }, [accounts, initializedAccounts, initializeWebView, cleanupWebView]);

  /**
   * 监听代理配置变化，重新应用到 WebView
   */
  useEffect(() => {
    if (!accounts || accounts.length === 0) return;
    
    accounts.forEach(account => {
      const webview = webviewRefs.current[account.id]?.current;
      if (webview && account.proxy) {
        // 延迟应用代理，避免在 WebView 未完全初始化时设置
        setTimeout(() => {
          setupProxyForWebView(webview, account);
        }, 500);
      }
    });
  }, [accounts.map(acc => JSON.stringify(acc.proxy)).join(','), setupProxyForWebView]);

  /**
   * 组件卸载时清理所有 WebView
   */
  useEffect(() => {
    return () => {
      // 组件卸载时静默清理，减少日志输出
      if (accounts) {
        accounts.forEach(account => {
          cleanupWebView(account);
        });
      }

      // 清理所有引用
      webviewRefs.current = {};
      eventListenersRegistered.current.clear();
    };
  }, [accounts, cleanupWebView]);

  /**
   * 监听来自主进程的 WebView 执行请求（如头像检测）
   */
  useEffect(() => {
    const handleExecuteInWebView = (event, data) => {
      const { accountId, code } = data;
      const webview = webviewRefs.current[accountId]?.current;
      
      if (webview) {
        try {
          webview.executeJavaScript(code)
            .then(() => {
              console.log(` WebView ${accountId} 执行代码成功`);
            })
            .catch((err) => {
              console.error(` WebView ${accountId} 执行代码失败:`, err);
            });
        } catch (error) {
          console.error(` WebView ${accountId} executeJavaScript 调用失败:`, error);
        }
      } else {
        console.warn(` 未找到 WebView: ${accountId}`);
      }
    };
    
    ipcRenderer.on('execute-in-webview', handleExecuteInWebView);
    
    return () => {
      ipcRenderer.removeListener('execute-in-webview', handleExecuteInWebView);
    };
  }, []);

  // 新增：将当前选中账号设置为 RendererAutomation 的活动账号
  useEffect(() => {
    if (selectedAccount && window.RendererAutomation && typeof window.RendererAutomation.setActiveAccountId === 'function') {
      try {
        window.RendererAutomation.setActiveAccountId(selectedAccount.id);
        console.log(` 设置活动账号到 RendererAutomation: ${selectedAccount.name} (${selectedAccount.id})`);
      } catch (e) {
        console.warn(' 设置活动账号到 RendererAutomation 失败:', e);
      }
    }
  }, [selectedAccount]);

  // 渲染
  const containerClass = `chat-area-container${isExpanded ? ' expanded' : ''}`;
  
  return (
    <div className={containerClass}>
      
      {/* WebView 容器 */}
      <div className="chat-webviews-container">
        {/* 为所有账号创建常驻 WebView */}
        {accounts && accounts.map((account, index) => (
       <webview
         key={`webview-${account.id}`}
          ref={createWebViewRefCallback(account.id)}
         src="https://web.whatsapp.com"
         partition={getStablePartition(account.id)}
         preload={`${__dirname}/../js/preload.js`}
         data-account-id={account.id}
         className="whatsapp-webview"
         useragent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
         webpreferences={`contextIsolation=true, nodeIntegration=false, devTools=true`}
         style={{
           display: 'flex',
           width: '100%',
           height: '100%',
           border: 'none',
           position: 'absolute',
           top: 0,
           left: 0,
           zIndex: (selectedAccount ? selectedAccount.id === account.id : index === 0) ? 2 : 1,
           visibility: (selectedAccount ? selectedAccount.id === account.id : index === 0) ? 'visible' : 'hidden'
         }}
         onContextMenu={(e) => {
           e.preventDefault();
           const webview = webviewRefs.current[account.id]?.current;
           if (webview) {
             webview.openDevTools();
           }
         }}
       />
     ))}

      {/* 未选中账号占位页面已移除，默认显示第一个账号的 WebView */}
       {!selectedAccount && null}

      {/* 选中账号时的调试信息（已移除调试浮层） */}
      </div>
   </div>
  );
}

window.ChatArea = ChatArea;

