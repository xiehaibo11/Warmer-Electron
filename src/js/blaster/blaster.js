// BlasterManager: 轮询分配联系人并按间隔顺序发送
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
      this.results = [];  // { contact, accountId, accountName, status: 'sent'|'failed', reason: '' }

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
        });
      } else {
        // 无 IPC 时尝试从本地存储恢复
        try {
          const raw = localStorage.getItem('blaster_contacts');
          if (raw) this.contacts = JSON.parse(raw);
        } catch(_){}
      }
    }

    setAllowedAccountIds(ids){
      if (!ids || !ids.length) { this.allowedAccountIds = null; return; }
      this.allowedAccountIds = Array.from(new Set(ids.map(String)));
    }

    async loadSelectedAccounts(){
      const ipc = window.require('electron').ipcRenderer;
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
    }

    buildAssignments(){
      const accs = this.accounts || [];
      const contacts = this.contacts || [];
      const n = accs.length;
      this.assignments = [];
      if (n === 0 || contacts.length === 0) return;
      for (let i = 0; i < contacts.length; i++) {
        const account = accs[i % n];
        this.assignments.push({ accountId: account.id, accountName: account.name, contact: contacts[i] });
      }
      this._idx = 0;
    }

    async start(payload){
      if (this.isRunning) return;
      this.isRunning = true;
      const intervalSeconds = Number((payload && payload.intervalEnabled) ? payload.intervalSeconds : 3) || 3;
      this.intervalMs = Math.max(500, intervalSeconds * 1000);
      this.templateLines = Array.isArray(payload && payload.templateLines) ? payload.templateLines.filter(Boolean) : [];
      this.results = [];  // 重置结果统计

      await this.loadSelectedAccounts();
      this.buildAssignments();
      if (!this.assignments.length) {
        console.warn('Blaster: 无可用分配（账号或联系人为空）');
        this.isRunning = false;
        return;
      }
      this._runNext();
    }

    async _runNext(){
      if (!this.isRunning) return;
      if (this._idx >= this.assignments.length) { 
        this.stop(); 
        this.printReport();  // 打印报告
        return; 
      }
      const pair = this.assignments[this._idx];
      const templateData = this._pickTemplate(this._idx);
      
      // 🔥 检查账号状态（封禁检测）
      const account = this.accounts.find(a => a.id === pair.accountId);
      if (!account) {
        console.warn(`Blaster: 账号不存在 -> [${pair.accountId}]`);
        this.results.push({
          contact: pair.contact,
          accountId: pair.accountId,
          accountName: pair.accountName,
          status: 'failed',
          reason: 'account_not_found'
        });
        this._idx++;
        this.nextActionAt = Date.now() + this.intervalMs;
        this._timer = setTimeout(() => this._runNext(), this.intervalMs);
        return;
      }
      
      if (account.status === 'banned') {
        console.warn(`Blaster: ⚠️ 账号已封禁，跳过发送 -> [${pair.accountName || pair.accountId}] -> ${pair.contact}`);
        this.results.push({
          contact: pair.contact,
          accountId: pair.accountId,
          accountName: pair.accountName,
          status: 'failed',
          reason: 'account_banned'
        });
        this._idx++;
        this.nextActionAt = Date.now() + this.intervalMs;
        this._timer = setTimeout(() => this._runNext(), this.intervalMs);
        return;
      }
      
      // 执行发送
      try {
        const res = await this.sendToContact(pair.accountId, pair.contact, templateData);
        if (res && res.ok) {
          console.log(`Blaster: ✓ 已发送 -> [${pair.accountName || pair.accountId}] -> ${pair.contact}`);
          this.results.push({
            contact: pair.contact,
            accountId: pair.accountId,
            accountName: pair.accountName,
            status: 'sent',
            reason: ''
          });
        } else {
          console.warn(`Blaster: ✗ 发送失败 -> [${pair.accountName || pair.accountId}] -> ${pair.contact}`, res);
          this.results.push({
            contact: pair.contact,
            accountId: pair.accountId,
            accountName: pair.accountName,
            status: 'failed',
            reason: (res && res.error) || 'unknown'
          });
        }
      } catch (e) {
        console.warn(`Blaster: ✗ 发送异常 -> [${pair.accountName || pair.accountId}] -> ${pair.contact} :: ${e && e.message}`);
        this.results.push({
          contact: pair.contact,
          accountId: pair.accountId,
          accountName: pair.accountName,
          status: 'failed',
          reason: (e && e.message) || 'exception'
        });
      }
      
      this._idx++;
      this.nextActionAt = Date.now() + this.intervalMs;
      this._timer = setTimeout(() => this._runNext(), this.intervalMs);
    }

    _pickTemplateText(i){
      const lines = this.templateLines || [];
      if (!lines.length) return '';
      return String(lines[i % lines.length]);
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
      if (!auto) return { ok:false, error:'renderer-automation-missing' };
      
      // 解析模板数据
      const msgType = (templateData && templateData.type) || 'text';
      const text = (templateData && templateData.text) || '';
      const imageBase64 = (templateData && templateData.image) || null;
      
      // 先打开聊天
      const open = await auto.openChat(String(contact), { accountId, text: '' });
      if (!open || !open.ok) return open || { ok:false, error:'open-failed' };
      
      // 获取 webview
      const acc = auto._debug && auto._debug.accountRegistry && auto._debug.accountRegistry.get(accountId);
      if (!acc || !acc.webview) return { ok:false, error:'webview-not-found' };
      
      // 根据消息类型发送
      if (msgType === 'text') {
        // 纯文字
        const script = `(() => {
          try {
            const input = document.querySelector('[contenteditable="true"]');
            if (!input) return { ok:false, error:'input-not-found' };
            input.focus();
            try { document.execCommand('selectAll'); document.execCommand('delete'); } catch(_) { try { input.textContent = ''; } catch(e){} }
            input.textContent = ${JSON.stringify(String(text || ''))};
            input.dispatchEvent(new InputEvent('input', { bubbles: true }));
            const sendIcon = document.querySelector('span[data-icon="send"]');
            const btn = sendIcon && sendIcon.closest('button');
            if (btn) { btn.click(); } else {
              const ev = new KeyboardEvent('keydown', { key:'Enter', code:'Enter', bubbles:true });
              input.dispatchEvent(ev);
            }
            return { ok:true };
          } catch(e) { return { ok:false, error: e && e.message || 'exception' }; }
        })();`;
        return acc.webview.executeJavaScript(script);
        
      } else if (msgType === 'image' || msgType === 'text-image') {
        // 纯图片或图文
        if (!imageBase64) return { ok:false, error:'image-data-missing' };
        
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
            await new Promise(r => setTimeout(r, 1000));
            
            // 7. 如果是图文消息，添加文字
            ${msgType === 'text-image' ? `
            const textToAdd = ${JSON.stringify(String(text || ''))};
            if (textToAdd) {
              input.textContent = textToAdd;
              input.dispatchEvent(new InputEvent('input', { bubbles: true }));
            }
            ` : ''}
            
            // 8. 等待一下再发送
            await new Promise(r => setTimeout(r, 500));
            
            // 9. 点击发送按钮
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
        return acc.webview.executeJavaScript(script);
        
      } else {
        return { ok:false, error:'unsupported-message-type' };
      }
    }

    stop(){
      if (this._timer) { try { clearTimeout(this._timer); } catch(_){} this._timer = null; }
      this.isRunning = false;
      this.nextActionAt = 0;
      console.log('Blaster: 已停止');
    }

    // 打印发送报告
    printReport() {
      const total = this.results.length;
      const sent = this.results.filter(r => r.status === 'sent').length;
      const failed = this.results.filter(r => r.status === 'failed').length;
      const banned = this.results.filter(r => r.reason === 'account_banned').length;
      
      console.log('\n========== 📊 群发报告 ==========');
      console.log(`总计: ${total} 条`);
      console.log(`✓ 成功: ${sent} 条`);
      console.log(`✗ 失败: ${failed} 条`);
      if (banned > 0) {
        console.log(`⚠️ 账号封禁: ${banned} 条`);
      }
      console.log('================================\n');
      
      // 显示失败详情
      if (failed > 0) {
        console.log('失败详情:');
        this.results.filter(r => r.status === 'failed').forEach((r, i) => {
          const reason = r.reason === 'account_banned' ? '账号封禁' : r.reason;
          console.log(`  ${i + 1}. [${r.accountName}] -> ${r.contact} | 原因: ${reason}`);
        });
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
        results: this.results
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