/**
 * React 渲染入口
 * 功能：初始化 React 应用并挂载到 DOM
 */

const { useState, useEffect } = React;
const { createRoot } = ReactDOM;

// 导入主应用组件（通过 script 标签引入）
function Renderer() {
  // 使用全局暴露的 AppComponent，避免与 window.App 实用方法冲突
  const AppComponent = window.AppComponent || window.App;
  return <AppComponent />;
}

// 挂载应用
const root = createRoot(document.getElementById('root'));
root.render(<Renderer />);

// ======================== 以下为自动化辅助模块 ========================
// 提供：每账号队列/节流，openChat（通过 WebView 注入 DOM 脚本），以及模板粘贴适配
// 模块将暴露到 window.RendererAutomation 以便从控制台或其它模块调用

(() => {
  const { ipcRenderer } = (() => { try { return require('electron'); } catch(e) { return {}; } })();
  const accountStatus = new Map();
  // 内部状态：账号注册表与队列
  const accountRegistry = new Map(); // accountId -> { id, name, partition, webview, wrapper, isReady }
  const accountQueues = new Map(); // accountId -> { running: boolean, tasks: [], baseDelayMs: number, backoff: number, lastRunAt: number }
  let activeAccountId = null;

  function getAccountById(accountId) {
    return accountRegistry.get(accountId) || null;
  }

  function ensureQueue(accountId) {
    if (!accountQueues.has(accountId)) {
      accountQueues.set(accountId, {
        running: false,
        tasks: [],
        baseDelayMs: 1200,
        backoff: 1,
        lastRunAt: 0
      });
    }
    return accountQueues.get(accountId);
  }

  async function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  function randomJitter(min = 100, max = 400) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  // 队列处理：保证同账号一次只执行一个任务，任务间至少 baseDelayMs 间隔，并在失败时指数退避
  async function processQueue(accountId) {
    const q = ensureQueue(accountId);
    if (q.running) return;
    q.running = true;

    try {
      while (q.tasks.length > 0) {
        const now = Date.now();
        const sinceLast = now - (q.lastRunAt || 0);
        const minGap = q.baseDelayMs * q.backoff;
        if (sinceLast < minGap) {
          await sleep(minGap - sinceLast);
        }

        const task = q.tasks.shift();
        let ok = false;
        try {
          const res = await task.fn();
          ok = !(res && res.ok === false);
          task.resolve(res);
        } catch (err) {
          ok = false;
          task.reject(err);
        }

        q.lastRunAt = Date.now();
        // 成功则恢复 backoff，失败则指数退避（上限 8x）
        if (ok) {
          q.backoff = 1;
        } else {
          q.backoff = Math.min(q.backoff * 2, 8);
        }
      }
    } finally {
      q.running = false;
    }
  }

  // 公共 API：加入队列
  function enqueueAccountTask(accountId, taskFn, options = {}) {
    const q = ensureQueue(accountId);
    if (typeof options.baseDelayMs === 'number' && options.baseDelayMs > 0) {
      q.baseDelayMs = options.baseDelayMs;
    }
    return new Promise((resolve, reject) => {
      q.tasks.push({ fn: taskFn, resolve, reject });
      processQueue(accountId);
    });
  }

  // 注入脚本：openContactFlow —— 通过 DOM 操作打开聊天，具备容错、重试与退避
  function buildOpenContactFlowScript(target, opts = {}) {
    const options = Object.assign({ timeoutMs: 20000, maxRetries: 5 }, opts);
    const payload = {
      target,
      options,
      ts: Date.now(),
      // 用于注入：选择器候选与日志
      selectors: {
        chatListContainers: [
          '#pane-side', // WhatsApp 左侧聊天列表常见容器
          'div._ak73',  // 可能的列表 wrapper（类名随版本变化）
          'div[role="grid"]'
        ],
        chatItems: [
          'div[aria-label][role="gridcell"]',
          'div[role="row"]',
          'div._ak72',
          'div._ak74'
        ],
        searchInputs: [
          'div[role="textbox"]',
          'div[contenteditable="true"]',
          'header [contenteditable="true"]',
          '._ak1k[contenteditable="true"]',
          '._ak1q[contenteditable="true"]'
        ],
        mainArea: [
          '#main',
          'div[role="main"]'
        ],
        chatHeader: [
          '#main header',
          'div[role="main"] header'
        ]
      }
    };

    // 被注入到 WebView 的脚本（字符串），必须返回 JSON
    return `(async () => {
      const logs = [];
      const result = { ok: false, method: null, error: null, logs };
      const target = ${JSON.stringify(payload.target)};
      const options = ${JSON.stringify(payload.options)};
      const selectors = ${JSON.stringify(payload.selectors)};
      const deadline = Date.now() + (options.timeoutMs || 20000);

      function log(msg) { logs.push(msg); try { console.log('[openContactFlow]', msg); } catch(e){} }
      function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
      function jitter(min=100,max=400){ return Math.floor(Math.random()*(max-min+1))+min; }

      function normalizePhone(s){
        if (!s) return '';
        return String(s).replace(/\D+/g,'');
      }
      function normalizeText(s){
        if (!s) return '';
        return String(s).toLowerCase().trim();
      }
      const targetPhone = normalizePhone(target);
      const targetName = normalizeText(target);

      async function waitForMainArea() {
        const check = () => {
          for (const sel of selectors.mainArea) {
            const el = document.querySelector(sel);
            if (el && el.offsetParent !== null) return true;
          }
          return false;
        };
        const end = Date.now() + 5000;
        while (Date.now() < end) {
          if (check()) return true;
          await sleep(200);
        }
        return check();
      }

      async function clickFirstMatchingChatItem() {
        for (const listSel of selectors.chatListContainers) {
          const container = document.querySelector(listSel);
          if (!container) { log('no chatlist container: '+listSel); continue; }
          // 尝试在容器内查找条目
          let items = [];
          for (const itemSel of selectors.chatItems) {
            const found = Array.from(container.querySelectorAll(itemSel));
            if (found.length) { items = found; break; }
          }
          log('chat items found: '+items.length);
          for (const item of items) {
            const label = normalizeText(item.innerText || item.textContent || '');
            const digits = normalizePhone(label);
            if ((targetName && label.includes(targetName)) || (targetPhone && digits.endsWith(targetPhone))) {
              item.scrollIntoView({behavior:'smooth',block:'center'});
              await sleep(150 + jitter());
              item.click();
              log('clicked chat item');
              await sleep(400 + jitter());
              const ok = await waitForMainArea();
              if (ok) { return { ok:true, method:'list-click' }; }
              log('main not ready after click');
            }
          }
        }
        return { ok:false, error:'chat-list-not-found-or-no-match' };
      }

      async function trySearchAndClick() {
        // 寻找搜索框
        let input = null;
        for (const sel of selectors.searchInputs) {
          const candidate = document.querySelector(sel);
          if (candidate) { input = candidate; break; }
        }
        if (!input) { log('search input not found'); return { ok:false, error:'search-input-not-found' }; }
        input.focus();
        await sleep(120 + jitter());
        // 清空再输入
        try {
          const range = document.createRange();
          range.selectNodeContents(input);
          const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
          document.execCommand('delete');
        } catch(e) { log('clear search failed: '+(e&&e.message)); }
        await sleep(80 + jitter());
        input.textContent = target;
        input.dispatchEvent(new InputEvent('input', { bubbles: true }));
        log('typed into search');
        await sleep(600 + jitter(200,600));

        // 在整个面板中查找列表条目并点击
        for (const listSel of selectors.chatListContainers) {
          const container = document.querySelector(listSel);
          if (!container) continue;
          let items = [];
          for (const itemSel of selectors.chatItems) {
            const found = Array.from(container.querySelectorAll(itemSel));
            if (found.length) { items = found; break; }
          }
          for (const item of items) {
            const label = normalizeText(item.innerText || item.textContent || '');
            const digits = normalizePhone(label);
            if ((targetName && label.includes(targetName)) || (targetPhone && digits.endsWith(targetPhone))) {
              item.scrollIntoView({behavior:'smooth',block:'center'});
              await sleep(100 + jitter());
              item.click();
              log('clicked search result');
              await sleep(400 + jitter());
              const ok = await waitForMainArea();
              if (ok) { return { ok:true, method:'search-click' }; }
              log('main not ready after search click');
            }
          }
        }
        return { ok:false, error:'search-no-match' };
      }

      async function lastResortWindowStore() {
        // 仅作为最后回退，且严格 feature-detect + try/catch
        try {
          const Store = window.Store;
          if (!Store) { return { ok:false, error:'store-not-found' }; }
          // 可能存在 Store.Chat.find / Store.Contact.get / Store.openChat 等，具体受版本影响
          let chat = null;
          if (Store.Chat && typeof Store.Chat.find === 'function') {
            try {
              chat = await Store.Chat.find(target);
            } catch(e) { log('Store.Chat.find error: '+(e&&e.message)); }
          }
          if (!chat && Store.Contact && typeof Store.Contact.get === 'function') {
            try {
              const contact = await Store.Contact.get(target);
              if (contact && Store.Chat && typeof Store.Chat.find === 'function') {
                chat = await Store.Chat.find(contact.id._serialized || contact.id || target);
              }
            } catch(e) { log('Store.Contact.get error: '+(e&&e.message)); }
          }
          if (chat && typeof chat.open === 'function') {
            try { await chat.open(); } catch(e) { log('chat.open error: '+(e&&e.message)); }
            const ok = await waitForMainArea();
            if (ok) return { ok:true, method:'store-open' };
          }
          return { ok:false, error:'store-open-failed' };
        } catch(err) {
          log('window.Store fallback error: '+(err&&err.message));
          return { ok:false, error:'store-exception' };
        }
      }

      async function flow() {
        let attempt = 0;
        let lastError = null;
        while (Date.now() < deadline && attempt < (options.maxRetries||5)) {
          attempt++;
          const delay = Math.min(500 * Math.pow(2, attempt - 1), 4000) + jitter(50,250);
          log('attempt '+attempt+' with delay '+delay+'ms');

          // 1) 聊天列表查找
          const r1 = await clickFirstMatchingChatItem();
          if (r1 && r1.ok) { result.ok = true; result.method = r1.method; return result; }
          lastError = r1 && r1.error;
          await sleep(delay);

          // 2) 搜索框输入并点击
          const r2 = await trySearchAndClick();
          if (r2 && r2.ok) { result.ok = true; result.method = r2.method; return result; }
          lastError = r2 && r2.error;
          await sleep(delay);

          // 3) window.Store 回退（只读 + open）
          const r3 = await lastResortWindowStore();
          if (r3 && r3.ok) { result.ok = true; result.method = r3.method; return result; }
          lastError = r3 && r3.error;
          await sleep(delay);
        }
        result.error = lastError || 'timeout';
        return result;
      }

      // 在控制台可能出现 invalid wid 等报错，这里不抛出，按 warning 记录
      try {
        const out = await flow();
        if (!out.ok) { log('openContactFlow failed: '+out.error); }
        else { log('openContactFlow success via '+out.method); }
        return out;
      } catch(e) {
        log('openContactFlow exception: '+(e&&e.message));
        return { ok:false, error: e&&e.message || 'exception', logs };
      }
    })();`;
  }

  // 模板粘贴适配：不自动发送，仅填充输入框并触发 input 事件
  async function pasteToWhatsAppInput(webview, text) {
    const script = `(() => {
      try {
        const logs = [];
        function log(s){ logs.push(s); try{console.log('[paste]',s);}catch(e){} }
        const input = document.querySelector('[contenteditable="true"]');
        if (!input) return { ok:false, error:'input-not-found', logs };
        input.focus();
        // 先清空，防止粘贴重复或拼接
        try {
          document.execCommand('selectAll', false, null);
          document.execCommand('delete', false, null);
        } catch (_) {
          try { input.textContent = ''; } catch(e) {}
        }
        input.textContent = ${JSON.stringify(String(text || ''))};
        input.dispatchEvent(new InputEvent('input', { bubbles: true }));
        log('pasted into input');
        return { ok:true, logs };
      } catch(e) {
        return { ok:false, error: e && e.message || 'exception', logs: ['exception'] };
      }
    })();`;
    return webview.executeJavaScript(script);
  }

  // 高层 API：打开聊天
  async function openChat(phoneOrName, options = {}) {
    const accId = options.accountId || activeAccountId;
    if (!accId) {
      return { ok:false, error:'no-active-account' };
    }
    const account = getAccountById(accId);
    if (!account) return { ok:false, error:'account-not-found' };
    if (!account.isReady) return { ok:false, error:'account-not-ready' };
    if (!account.webview) return { ok:false, error:'webview-not-found' };

    const timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : 20000;
    const maxRetries = typeof options.maxRetries === 'number' ? options.maxRetries : 5;

    return enqueueAccountTask(accId, async () => {
      const logs = [];
      const script = buildOpenContactFlowScript(phoneOrName, { timeoutMs, maxRetries });
      try {
        const res = await account.webview.executeJavaScript(script);
        // 兼容注入脚本的返回结构
        if (res && res.ok) {
          // 自动粘贴（保留不自动发送）
          if (options.text) {
            await sleep(200 + randomJitter());
            // 避免与预加载层/注入层并发写入：使用 page 级写入锁
            await account.webview.executeJavaScript(`(function(){ window.__warmerWritingLock = true; setTimeout(()=>{ try{ window.__warmerWritingLock = false; }catch(e){} }, 3000); })()`);
            await pasteToWhatsAppInput(account.webview, options.text);
          }
        }
        return res;
      } catch (err) {
        logs.push('executeJavaScript exception: '+(err && err.message));
        return { ok:false, error: err && err.message || 'execute-error', logs };
      }
    }, { baseDelayMs: options.baseDelayMs || 1200 });
  }

  // 暴露公共 API
  window.RendererAutomation = {
    // 注册/更新账号对象：{ id, name, partition, webview, wrapper, isReady }
    registerAccount: (account) => {
      if (!account || !account.id) return false;
      accountRegistry.set(account.id, account);
      return true;
    },
    setAccountRegistry: (accounts) => {
      if (Array.isArray(accounts)) {
        accounts.forEach(acc => { if (acc && acc.id) accountRegistry.set(acc.id, acc); });
      }
    },
    setActiveAccountId: (id) => { activeAccountId = id; },
    getActiveAccountId: () => activeAccountId,
    enqueueAccountTask,
    openChat,
    pasteToWhatsAppInput,
    // 调试用途：查看队列/注册表
    _debug: {
      accountRegistry,
      accountQueues
    },
    setAccountStatus: (id, status) => {
      try {
        accountStatus.set(String(id), status);
        if (ipcRenderer && typeof ipcRenderer.invoke === 'function') {
          ipcRenderer.invoke('update-account-status', id, status);
        }
      } catch (_) {}
    },
    getAccountStatus: (id) => accountStatus.get(String(id)),
    getOnlineAccountIds: () => {
      const ids = [];
      for (const [id, status] of accountStatus.entries()) {
        if (status === 'online') ids.push(String(id));
      }
      return ids;
    },
    // 调试用途：查看队列/注册表
    _debug: {
      accountRegistry,
      accountQueues
    }
  };
})();

