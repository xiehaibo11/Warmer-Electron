// Start/Stop button logic and payload compose
(function(){
  function composePayload(){
    const st = window.BlasterState.get();
    const lines = (window.BlasterTemplates && window.BlasterTemplates.getSelectedLines && window.BlasterTemplates.getSelectedLines()) || null;
    
    // 获取工作时间段设置
    const timeWindowEnabled = document.getElementById('time-window-enabled');
    const timeWindowStart = document.getElementById('time-window-start');
    const timeWindowEnd = document.getElementById('time-window-end');
    
    // 解析时间（HH:MM 格式转为小时数）
    const parseTime = (timeStr) => {
      if (!timeStr) return 0;
      const [hours, minutes] = timeStr.split(':').map(Number);
      return hours + minutes / 60;
    };
    
    // 获取休息策略设置（支持随机范围）
    const restMinMin = document.getElementById('rest-minutes-min');
    const restMinMax = document.getElementById('rest-minutes-max');
    
    const restMinutes = restMinMin && restMinMax 
      ? Math.floor(Math.random() * (Number(restMinMax.value || 10) - Number(restMinMin.value || 5) + 1)) + Number(restMinMin.value || 5)
      : Number(st.restMinutes || 5);
    
    return {
      // 基础配置
      intervalEnabled: !!st.intervalEnabled,
      intervalSeconds: Number(st.intervalSeconds || 3),
      avgEnabled: !!st.avgEnabled,
      avgPerAccount: Number(st.avgPerAccount || 0),
      restEnabled: !!st.restEnabled,
      restThreshold: Number(st.restThreshold || 0),
      restMinutes: restMinutes,
      templateName: (window.BlasterState.getSelectedTemplate() || {}).name || '',
      templateLines: lines,
      
      // 工作时间段配置
      workingHoursEnabled: timeWindowEnabled ? timeWindowEnabled.checked : false,
      workingHoursStart: timeWindowStart ? Math.floor(parseTime(timeWindowStart.value)) : 9,
      workingHoursEnd: timeWindowEnd ? Math.floor(parseTime(timeWindowEnd.value)) : 18,
      
      // 联系人列表（需要从其他地方获取）
      contacts: window.BlasterContacts || []
    };
  }

  async function startBlaster() {
    const startBtn = document.getElementById('blaster-start-btn');
    const stopBtn = document.getElementById('blaster-stop-btn');
    
    if (!startBtn || !stopBtn) return;
    
    const payload = composePayload();
    
    // 验证配置
    if (!payload.contacts || payload.contacts.length === 0) {
      alert('请先上传联系人列表！\n\n请到 Contact 标签页上传 Excel 文件并选择包含联系人的列。');
      return;
    }
    
    startBtn.disabled = true;
    stopBtn.disabled = false;
    startBtn.textContent = '⏳ 运行中…';
    
    console.log('🚀 发送群发配置到主进程:', payload);
    
    try {
      // 使用 IPC 发送到主进程
      if (window.require) {
        const { ipcRenderer } = window.require('electron');
        const result = await ipcRenderer.invoke('blaster-start', payload);
        
        if (result.success) {
          console.log('✅ 群发任务启动成功');
          // 显示状态监控
          showBlasterStatus();
        } else {
          alert('启动失败: ' + result.message);
          startBtn.disabled = false;
          stopBtn.disabled = true;
          startBtn.textContent = '▶️ 开始';
        }
      } else {
        // 回退到 postMessage（用于测试）
        try { 
          window.parent && window.parent.postMessage({ type: 'BLASTER_START', payload }, '*'); 
        } catch(e) {
          console.error('postMessage 失败:', e);
        }
      }
    } catch (error) {
      console.error('启动群发失败:', error);
      alert('启动失败: ' + error.message);
      startBtn.disabled = false;
      stopBtn.disabled = true;
      startBtn.textContent = '▶️ 开始';
    }
  }

  async function stopBlaster() {
    const startBtn = document.getElementById('blaster-start-btn');
    const stopBtn = document.getElementById('blaster-stop-btn');
    
    if (!startBtn || !stopBtn) return;
    
    console.log('⏹️ 停止群发任务');
    
    try {
      if (window.require) {
        const { ipcRenderer } = window.require('electron');
        await ipcRenderer.invoke('blaster-stop');
      } else {
        try { 
          window.parent && window.parent.postMessage({ type: 'BLASTER_STOP' }, '*'); 
        } catch(e) {}
      }
      
      startBtn.disabled = false;
      stopBtn.disabled = true;
      startBtn.textContent = '▶️ 开始';
      hideBlasterStatus();
    } catch (error) {
      console.error('停止群发失败:', error);
    }
  }

  function showBlasterStatus() {
    // 创建或显示状态面板
    let statusPanel = document.getElementById('blaster-status-panel');
    if (!statusPanel) {
      statusPanel = document.createElement('div');
      statusPanel.id = 'blaster-status-panel';
      statusPanel.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        width: 320px;
        padding: 20px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.3);
        z-index: 9999;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      `;
      statusPanel.innerHTML = `
        <div style="font-size: 18px; font-weight: bold; margin-bottom: 15px;">📊 群发状态</div>
        <div id="blaster-status-content" style="font-size: 14px; line-height: 1.8;">
          <div>状态: <span id="status-text">初始化中...</span></div>
          <div>进度: <span id="status-progress">0%</span></div>
          <div>已发送: <span id="status-sent">0</span> 条</div>
          <div>当前账号: <span id="status-account">-</span></div>
          <div>当前联系人: <span id="status-contact">-</span></div>
        </div>
      `;
      document.body.appendChild(statusPanel);
    } else {
      statusPanel.style.display = 'block';
    }
    
    // 开始监听状态更新
    startStatusMonitoring();
  }

  function hideBlasterStatus() {
    const statusPanel = document.getElementById('blaster-status-panel');
    if (statusPanel) {
      statusPanel.style.display = 'none';
    }
    stopStatusMonitoring();
  }

  let statusMonitorInterval = null;

  function startStatusMonitoring() {
    if (statusMonitorInterval) clearInterval(statusMonitorInterval);
    
    if (window.require) {
      const { ipcRenderer } = window.require('electron');
      
      // 监听状态更新
      ipcRenderer.on('blaster-status', (event, data) => {
        updateStatusDisplay(data);
      });
      
      // 定期轮询状态
      statusMonitorInterval = setInterval(async () => {
        try {
          const result = await ipcRenderer.invoke('blaster-get-status');
          if (result.success) {
            updateStatusDisplay({
              status: result.isRunning ? 'running' : 'stopped',
              totalSent: result.totalSent,
              progress: result.progress
            });
          }
        } catch (error) {
          console.error('获取状态失败:', error);
        }
      }, 2000);
    }
  }

  function stopStatusMonitoring() {
    if (statusMonitorInterval) {
      clearInterval(statusMonitorInterval);
      statusMonitorInterval = null;
    }
  }

  function updateStatusDisplay(data) {
    const statusText = document.getElementById('status-text');
    const statusProgress = document.getElementById('status-progress');
    const statusSent = document.getElementById('status-sent');
    const statusAccount = document.getElementById('status-account');
    const statusContact = document.getElementById('status-contact');
    
    if (statusText) {
      const statusMap = {
        'running': '🟢 运行中',
        'resting': '⏸️ 休息中',
        'waiting': '⏰ 等待时间窗口',
        'completed': '✅ 已完成',
        'stopped': '⏹️ 已停止',
        'error': '❌ 错误'
      };
      statusText.textContent = statusMap[data.status] || data.message || '未知';
    }
    
    if (statusProgress && data.progress !== undefined) {
      statusProgress.textContent = data.progress + '%';
    }
    
    if (statusSent && data.totalSent !== undefined) {
      statusSent.textContent = data.totalSent;
    }
    
    if (statusAccount && data.currentAccount) {
      statusAccount.textContent = data.currentAccount;
    }
    
    if (statusContact && data.currentContact) {
      statusContact.textContent = data.currentContact;
    }
    
    // 如果任务完成或停止，更新按钮状态
    if (data.status === 'completed' || data.status === 'stopped' || data.status === 'error') {
      const startBtn = document.getElementById('blaster-start-btn');
      const stopBtn = document.getElementById('blaster-stop-btn');
      if (startBtn && stopBtn) {
        startBtn.disabled = false;
        stopBtn.disabled = true;
        startBtn.textContent = '▶️ 开始';
      }
    }
  }

  function init(){
    const startBtn = document.getElementById('blaster-start-btn');
    const stopBtn = document.getElementById('blaster-stop-btn');
    if (!startBtn || !stopBtn) return;

    startBtn.addEventListener('click', startBlaster);
    stopBtn.addEventListener('click', stopBlaster);
  }

  document.addEventListener('DOMContentLoaded', init);
})();