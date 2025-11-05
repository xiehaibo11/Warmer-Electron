// BlasterManager: 轮询分配联系人并按间隔顺序发送（优化版）
(function(){
  const ipc = (() => { try { return window.require('electron').ipcRenderer; } catch(e) { return null; } })();

  class BlasterManager {
    constructor(){
      this.isRunning = false;
      this.intervalMs = 3000;
      this.accounts = [];
      this.allowedAccountIds = null;
      this.contacts = [];
      this.contactsMeta = { sheetName: '', columnIndex: 0, count: 0 };
      this.templateLines = [];
      this.assignments = [];
      this._idx = 0;
      this._timer = null;
      this.nextActionAt = 0;
      
      // 发送结果统计
      this.results = [];  // { contact, accountId, accountName, status: 'sent'|'failed', reason: '', timestamp: number }
      
      // 性能优化：账号失败次数跟踪
      this.accountFailures = new Map(); // accountId -> failureCount
      this.maxFailuresBeforeSkip = 3; // 连续失败 3 次后暂时跳过该账号

      // 接收联系人数据（Excel 选择后从主进程推送）
      if (ipc) {
        ipc.on('blaster-contact-data', (event, payload) => {
          const list = Array.isArray(payload && payload.contacts) ? payload.contacts : [];
          this.contacts = list.map(v => String(v)).filter(Boolean);
          this.contactsMeta = {
            sheetName: payload.sheetName || '',
            columnIndex: Number(payload.columnIndex) || 0,
            count: Number(payload.count) || list.length
          };
          try { localStorage.setItem('blaster_contacts', JSON.stringify(this.contacts)); } catch(_){}
          
          console.log(`📇 接收到联系人数据: ${this.contacts.length} 条`);
          this._notifyUI({ type: 'contacts-loaded', count: this.contacts.length });
        });
      } else {
        // 无 IPC 时尝试从本地存储恢复
        try {
          const raw = localStorage.getItem('blaster_contacts');
          if (raw) {
            this.contacts = JSON.parse(raw);
            console.log(`📇 从缓存恢复联系人: ${this.contacts.length} 条`);
          }
        } catch(_){}
      }
    }

    setAllowedAccountIds(ids){
      if (!ids || !ids.length) { this.allowedAccountIds = null; return; }
      this.allowedAccountIds = Array.from(new Set(ids.map(String)));
    }

    async loadSelectedAccounts(){
      if (!ipc) {
        console.warn('⚠️ IPC 不可用，无法加载账号');
        return;
      }
      
      const accounts = await ipc.invoke('get-accounts');
      const settings = await ipc.invoke('get-settings');
      const chosenIds = new Set(
        (settings?.lastSelectedAccountIds && Array.isArray(settings.lastSelectedAccountIds))
          ? settings.lastSelectedAccountIds.map(String)
          : (accounts || []).map(acc => String(acc.id))
      );
      
      let onlineIds = [];
      try {
        if (window.RendererAutomation && typeof window.RendererAutomation.getOnlineAccountIds === 'function') {
          onlineIds = window.RendererAutomation.getOnlineAccountIds();
        }
      } catch (_) {}
      
      const onlineSet = onlineIds && onlineIds.length ? new Set(onlineIds.map(String)) : null;
      
      this.accounts = (accounts || []).filter(acc => {
        const idStr = String(acc.id);
        const chosen = chosenIds.has(idStr);
        const isOnline = onlineSet ? onlineSet.has(idStr) : (String(acc.status) === 'online');
        return chosen && isOnline;
      });
      
      console.log(`👥 加载账号: ${this.accounts.length} 个在线账号`);
    }

    buildAssignments(){
      const accs = this.accounts || [];
      const contacts = this.contacts || [];
      const n = accs.length;
      this.assignments = [];
      
      if (n === 0 || contacts.length === 0) {
        console.warn('⚠️ 无法构建分配：账号或联系人为空');
        return;
      }
      
      // Round-robin 轮询分配
      for (let i = 0; i < contacts.length; i++) {
        const account = accs[i % n];
        this.assignments.push({ 
          accountId: account.id, 
          accountName: account.name, 
          contact: contacts[i] 
        });
      }
      
      this._idx = 0;
      console.log(`📊 构建分配: ${this.assignments.length} 条任务，${accs.length} 个账号`);
    }

    async start(payload){
      if (this.isRunning) {
        console.warn('⚠️ 群发已在运行中');
        return;
      }
      
      this.isRunning = true;
      const intervalSeconds = Number((payload && payload.intervalEnabled) ? payload.intervalSeconds : 3) || 3;
      this.intervalMs = Math.max(500, intervalSeconds * 1000);
      this.templateLines = Array.isArray(payload && payload.templateLines) ? payload.templateLines.filter(Boolean) : [];
      this.results = [];  // 重置结果统计
      this.accountFailures.clear(); // 重置失败计数

      await this.loadSelectedAccounts();
      this.buildAssignments();
      
      if (!this.assignments.length) {
        console.warn('⚠️ 无可用分配（账号或联系人为空）');
        this.isRunning = false;
        this._notifyUI({ type: 'error', message: '无可用账号或联系人' });
        return;
      }
      
      console.log(`🚀 开始群发: ${this.assignments.length} 条任务`);
      this._notifyUI({ type: 'started', total: this.assignments.length });
      this._runNext();
    }

    async _runNext(){
      if (!this.isRunning) return;
      
      if (this._idx >= this.assignments.length) { 
        this.stop(); 
        this.printReport();  // 打印报告
        this._notifyUI({ type: 'completed', report: this.getReport() });
        return; 
      }
      
      const pair = this.assignments[this._idx];
      const templateData = this._pickTemplate(this._idx);
      
      // 更新 UI 进度
      const progress = Math.floor((this._idx / this.assignments.length) * 100);
      this._notifyUI({ 
        type: 'progress', 
        current: this._idx + 1, 
        total: this.assignments.length, 
        progress,
        currentAccount: pair.accountName,
        currentContact: pair.contact
      });
      
      // 🔥 检查账号状态（封禁检测 + 失败次数检测）
      const account = this.accounts.find(a => a.id === pair.accountId);
      if (!account) {
        console.warn(`⚠️ 账号不存在 -> [${pair.accountId}]`);
        this._recordFailure(pair, 'account_not_found');
        this._scheduleNext();
        return;
      }
      
      // 检查账号封禁状态
      if (account.status === 'banned') {
        console.warn(`🚫 账号已封禁，跳过发送 -> [${pair.accountName || pair.accountId}] -> ${pair.contact}`);
        this._recordFailure(pair, 'account_banned');
        this._scheduleNext();
        return;
      }
      
      // 检查账号连续失败次数
      const failures = this.accountFailures.get(pair.accountId) || 0;
      if (failures >= this.maxFailuresBeforeSkip) {
        console.warn(`⚠️ 账号连续失败 ${failures} 次，暂时跳过 -> [${pair.accountName || pair.accountId}]`);
        this._recordFailure(pair, 'account_multiple_failures');
        this._scheduleNext();
        return;
      }
      
      // 执行发送
      try {
        const res = await this.sendToContact(pair.accountId, pair.contact, templateData);
        
        if (res && res.ok) {
          console.log(`✅ 发送成功 -> [${pair.accountName || pair.accountId}] -> ${pair.contact}`);
          this._recordSuccess(pair);
          
          // 重置该账号的失败计数
          this.accountFailures.set(pair.accountId, 0);
        } else {
          console.warn(`❌ 发送失败 -> [${pair.accountName || pair.accountId}] -> ${pair.contact}`, res);
          this._recordFailure(pair, (res && res.error) || 'unknown');
          
          // 增加失败计数
          this.accountFailures.set(pair.accountId, failures + 1);
        }
      } catch (e) {
        console.error(`💥 发送异常 -> [${pair.accountName || pair.accountId}] -> ${pair.contact}`, e);
        this._recordFailure(pair, (e && e.message) || 'exception');
        
        // 增加失败计数
        this.accountFailures.set(pair.accountId, failures + 1);
      }
      
      this._scheduleNext();
    }

    _scheduleNext(){
      this._idx++;
      this.nextActionAt = Date.now() + this.intervalMs;
      this._timer = setTimeout(() => this._runNext(), this.intervalMs);
    }

    _recordSuccess(pair){
      this.results.push({
        contact: pair.contact,
        accountId: pair.accountId,
        accountName: pair.accountName,
        status: 'sent',
        reason: '',
        timestamp: Date.now()
      });
    }

    _recordFailure(pair, reason){
      this.results.push({
        contact: pair.contact,
        accountId: pair.accountId,
        accountName: pair.accountName,
        status: 'failed',
        reason: reason || 'unknown',
        timestamp: Date.now()
      });
    }

    _pickTemplate(i){
      const lines = this.templateLines || [];
      if (!lines.length) return { type: 'text', text: '', image: null };
      
      // 如果有选中的模板，从 BlasterState 获取完整模板数据
      if (window.BlasterState) {
        const selectedTemplate = window.BlasterState.getSelectedTemplate();
        if (selectedTemplate) {
          const textLine = selectedTemplate.lines && selectedTemplate.lines[i % selectedTemplate.lines.length];
          return {
            type: selectedTemplate.type || 'text',
            text: textLine || '',
            image: selectedTemplate.image || null
          };
        }
      }
      
      // 兜底：返回纯文本
      return {
        type: 'text',
        text: String(lines[i % lines.length]),
        image: null
      };
    }

    async sendToContact(accountId, contact, templateData){
      const auto = window.RendererAutomation;
      if (!auto) {
        console.error('❌ RendererAutomation 不可用');
        return { ok: false, error: 'renderer-automation-missing' };
      }
      
      // 解析模板数据
      const msgType = (templateData && templateData.type) || 'text';
      const text = (templateData && templateData.text) || '';
      const imageBase64 = (templateData && templateData.image) || null;
      
      // 验证数据
      if (msgType === 'image' && !imageBase64) {
        return { ok: false, error: 'image-data-missing' };
      }
      
      // 先打开聊天（使用 RendererAutomation 的 API）
      try {
        const open = await auto.openChat(String(contact), { accountId, text: '' });
        if (!open || !open.ok) {
          console.warn('⚠️ 打开聊天失败:', open);
          return open || { ok: false, error: 'open-failed' };
        }
      } catch (e) {
        console.error('💥 打开聊天异常:', e);
        return { ok: false, error: 'open-exception' };
      }
      
      // 获取 webview
      const acc = auto._debug && auto._debug.accountRegistry && auto._debug.accountRegistry.get(accountId);
      if (!acc || !acc.webview) {
        console.error('❌ Webview 不存在:', accountId);
        return { ok: false, error: 'webview-not-found' };
      }
      
      // 等待页面就绪
      await this._delay(800);
      
      // 根据消息类型发送
      try {
        if (msgType === 'text') {
          return await this._sendTextMessage(acc.webview, text);
        } else if (msgType === 'image' || msgType === 'text-image') {
          return await this._sendImageMessage(acc.webview, imageBase64, msgType === 'text-image' ? text : null);
        } else {
          return { ok: false, error: 'unsupported-message-type' };
        }
      } catch (e) {
        console.error('💥 发送消息异常:', e);
        return { ok: false, error: e.message || 'send-exception' };
      }
    }

    async _sendTextMessage(webview, text){
      const script = `(() => {
        try {
          const input = document.querySelector('[contenteditable="true"]');
          if (!input) return { ok:false, error:'input-not-found' };
          
          // 清空输入框
          input.focus();
          try { 
            document.execCommand('selectAll'); 
            document.execCommand('delete'); 
          } catch(_) { 
            try { input.textContent = ''; } catch(e){} 
          }
          
          // 设置文本内容
          input.textContent = ${JSON.stringify(String(text || ''))};
          input.dispatchEvent(new InputEvent('input', { bubbles: true }));
          
          // 查找发送按钮
          const sendIcon = document.querySelector('span[data-icon="send"]');
          const btn = sendIcon && sendIcon.closest('button');
          
          if (btn) { 
            btn.click(); 
          } else {
            // 回退：使用回车键
            const ev = new KeyboardEvent('keydown', { key:'Enter', code:'Enter', bubbles:true });
            input.dispatchEvent(ev);
          }
          
          return { ok:true };
        } catch(e) { 
          return { ok:false, error: e && e.message || 'exception' }; 
        }
      })();`;
      
      return webview.executeJavaScript(script);
    }

    async _sendImageMessage(webview, imageBase64, caption){
      const script = `(async () => {
        try {
          // 1. 将 base64 转换为 Blob
          const base64Data = ${JSON.stringify(imageBase64)};
          const response = await fetch(base64Data);
          const blob = await response.blob();
          
          // 2. 创建 File 对象
          const file = new File([blob], 'image.png', { type: blob.type });
          
          // 3. 创建 DataTransfer 并触发粘贴事件
          const dataTransfer = new DataTransfer();
          dataTransfer.items.add(file);
          
          // 4. 找到输入框
          const input = document.querySelector('[contenteditable="true"]');
          if (!input) return { ok:false, error:'input-not-found' };
          input.focus();
          
          // 5. 触发粘贴事件
          const pasteEvent = new ClipboardEvent('paste', {
            bubbles: true,
            cancelable: true,
            clipboardData: dataTransfer
          });
          input.dispatchEvent(pasteEvent);
          
          // 6. 等待图片加载
          await new Promise(r => setTimeout(r, 1200));
          
          // 7. 如果是图文消息，添加文字
          ${caption ? `
          const caption = ${JSON.stringify(String(caption))};
          if (caption) {
            input.textContent = caption;
            input.dispatchEvent(new InputEvent('input', { bubbles: true }));
            await new Promise(r => setTimeout(r, 300));
          }
          ` : ''}
          
          // 8. 点击发送按钮
          const sendIcon = document.querySelector('span[data-icon="send"]');
          const btn = sendIcon && sendIcon.closest('button');
          
          if (btn) { 
            btn.click(); 
            return { ok:true };
          } else {
            return { ok:false, error:'send-button-not-found' };
          }
        } catch(e) { 
          return { ok:false, error: e && e.message || 'exception' }; 
        }
      })();`;
      
      return webview.executeJavaScript(script);
    }

    _delay(ms){
      return new Promise(resolve => setTimeout(resolve, ms));
    }

    _notifyUI(data){
      // 发送到 UI（如果有状态面板的话）
      window.dispatchEvent(new CustomEvent('blaster-update', { detail: data }));
    }

    stop(){
      if (this._timer) { 
        try { clearTimeout(this._timer); } catch(_){} 
        this._timer = null; 
      }
      this.isRunning = false;
      this.nextActionAt = 0;
      console.log('⏹️ 群发已停止');
      this._notifyUI({ type: 'stopped' });
    }

    // 打印发送报告
    printReport() {
      const total = this.results.length;
      const sent = this.results.filter(r => r.status === 'sent').length;
      const failed = this.results.filter(r => r.status === 'failed').length;
      const banned = this.results.filter(r => r.reason === 'account_banned').length;
      
      console.log('\n========== 📊 群发报告 ==========');
      console.log(`总计: ${total} 条`);
      console.log(`✅ 成功: ${sent} 条 (${Math.round(sent/total*100)}%)`);
      console.log(`❌ 失败: ${failed} 条 (${Math.round(failed/total*100)}%)`);
      if (banned > 0) {
        console.log(`🚫 账号封禁: ${banned} 条`);
      }
      console.log('==================================\n');
      
      // 显示失败详情
      if (failed > 0) {
        console.log('失败详情:');
        this.results.filter(r => r.status === 'failed').forEach((r, i) => {
          const reasonMap = {
            'account_banned': '🚫 账号封禁',
            'account_not_found': '❓ 账号不存在',
            'account_multiple_failures': '⚠️ 账号多次失败',
            'webview-not-found': '🔍 Webview 未找到',
            'renderer-automation-missing': '🔧 自动化模块缺失',
            'open-failed': '📂 打开聊天失败',
            'input-not-found': '⌨️ 输入框未找到',
            'send-button-not-found': '🔘 发送按钮未找到',
            'image-data-missing': '🖼️ 图片数据缺失',
            'unknown': '❓ 未知错误'
          };
          const reason = reasonMap[r.reason] || r.reason;
          console.log(`  ${i + 1}. [${r.accountName}] → ${r.contact} | ${reason}`);
        });
        console.log('');
      }
      
      // 账号失败统计
      if (this.accountFailures.size > 0) {
        console.log('账号失败统计:');
        for (const [accountId, count] of this.accountFailures.entries()) {
          if (count > 0) {
            const account = this.accounts.find(a => a.id === accountId);
            console.log(`  [${account?.name || accountId}]: ${count} 次失败`);
          }
        }
        console.log('');
      }
    }

    // 获取报告数据（供 UI 使用）
    getReport() {
      const total = this.results.length;
      const sent = this.results.filter(r => r.status === 'sent').length;
      const failed = this.results.filter(r => r.status === 'failed').length;
      const banned = this.results.filter(r => r.reason === 'account_banned').length;
      
      return {
        total,
        sent,
        failed,
        banned,
        successRate: total > 0 ? Math.round(sent / total * 100) : 0,
        results: this.results,
        accountFailures: Array.from(this.accountFailures.entries()).map(([id, count]) => {
          const account = this.accounts.find(a => a.id === id);
          return { accountId: id, accountName: account?.name || id, failureCount: count };
        })
      };
    }
  }

  const manager = new BlasterManager();

  // 监听子页面触发的开始/停止
  window.addEventListener('message', (e) => {
    const data = e && e.data;
    if (!data || !data.type) return;
    if (data.type === 'BLASTER_START') {
      try { manager.start(data.payload || {}); } catch (err) { console.error('Blaster start error:', err && err.message); }
    } else if (data.type === 'BLASTER_STOP') {
      try { manager.stop(); } catch (_) {}
    }
  });

  // 暴露到全局（可选：允许外部设置参与账号）
  window.BlasterManager = manager;
})();
