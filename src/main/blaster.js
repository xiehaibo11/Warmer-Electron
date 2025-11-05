/**
 * Blaster 群发系统
 */

const { ipcMain, BrowserWindow } = require('electron');
const path = require('path');
const ExcelJS = require('exceljs');
const { getMainWindow } = require('./window');
const { getWebviews } = require('./conversations');

let blasterState = {
  isRunning: false,
  stopRequested: false,
  accounts: [],
  contacts: [],
  messagesSentPerAccount: {},
  totalMessagesSent: 0,
  startTime: null,
  currentAccountIndex: 0,
  currentContactIndex: 0
};

let excelViewerWindow = null;
let lastExcelData = null;

/**
 * ✅ 新增：延迟函数
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * ✅ 简单清理号码格式
 * 功能：移除所有非数字字符（空格、连字符、括号等）
 */
function cleanPhoneNumber(phone) {
  if (!phone) return '';
  
  // 移除所有非数字字符（保留数字）
  const cleaned = phone.toString().replace(/\D/g, '');
  
  console.log(`[号码清理] "${phone}" → "${cleaned}"`);
  
  return cleaned;
}

/**
 * ✅ 新增：发送消息并等待实际发送结果
 * 不再是假定发送成功，而是等待 preload 返回真实结果
 */
async function sendMessageAndWaitResult(webview, sendData, messageType, phone) {
  console.log(`[发送消息] 准备发送消息到 ${phone}...`);
  console.log(`[发送消息] WebView状态: destroyed=${webview.isDestroyed()}, id=${webview.id}`);
  console.log(`[发送消息] 消息类型: ${messageType}, sendData.type: ${sendData.type}`);
  
  return new Promise((resolve) => {
    // 创建唯一的响应通道
    const resultChannel = `wa-send-result-${Date.now()}`;
    
    // ✅ 根据消息类型设置不同的超时时间
    const isMediaMessage = messageType.includes('Media') || 
                          messageType.includes('Image') || 
                          messageType.includes('Video') || 
                          messageType.includes('Document') ||
                          messageType.includes('Sticker') ||  // 🎨 Sticker 也是媒体类型
                          (messageType.includes('Button') && sendData.mediaUrl);  // 🔥 Buttons 带图片也是媒体消息
    const timeoutDuration = isMediaMessage ? 30000 : 15000;  // 媒体消息 30 秒，文本 15 秒
    
    console.log(`[发送消息] 超时设置: ${timeoutDuration/1000}秒 (${isMediaMessage ? '媒体消息' : '文本消息'})`);
    
    // 设置超时
    const timeout = setTimeout(() => {
      console.log(`[发送消息] ⚠️ 发送超时，假定失败`);
      ipcMain.removeListener(resultChannel, handler);
      resolve({
        success: false,
        error: `发送超时（${timeoutDuration/1000}秒无响应）`
      });
    }, timeoutDuration);
    
    // 监听发送结果
    const handler = (event, result) => {
      clearTimeout(timeout);
      ipcMain.removeListener(resultChannel, handler);
      
      console.log(`[发送消息] 收到发送结果:`, result);
      resolve(result);
    };
    
    ipcMain.on(resultChannel, handler);
    
    // 发送消息，附带响应通道
    const sendDataWithCallback = {
      ...sendData,
      responseChannel: resultChannel,
      phone: phone
    };
    
    console.log(`[发送消息] 发送到 webview.send('wa-send-advanced', ...)`);
    console.log(`[发送消息] SendData:`, JSON.stringify({
      type: sendDataWithCallback.type,
      text: sendDataWithCallback.text ? sendDataWithCallback.text.substring(0, 50) + '...' : '(无)',
      buttons: sendDataWithCallback.buttons || [],
      buttonFooter: sendDataWithCallback.buttonFooter || '',
      responseChannel: sendDataWithCallback.responseChannel
    }));
    
    try {
      webview.send('wa-send-advanced', sendDataWithCallback);
      console.log(`[发送消息] ✅ webview.send 调用成功`);
    } catch (error) {
      console.error(`[发送消息] ❌ webview.send 调用失败:`, error);
      clearTimeout(timeout);
      ipcMain.removeListener(resultChannel, handler);
      resolve({
        success: false,
        error: `webview.send 失败: ${error.message}`
      });
    }
  });
}

/**
 * 群发核心逻辑
 */
async function runBlaster(config) {
  console.log('\n ========== 群发任务启动 ==========');
  console.log(' 收到配置:', JSON.stringify({
    accountId: config.accountId,
    messageType: config.messageType,
    messageContent: config.messageContent ? config.messageContent.substring(0, 50) + '...' : '(空)',
    contactsCount: config.contacts ? config.contacts.length : 0,
    intervalEnabled: config.intervalEnabled,
    intervalSeconds: config.intervalSeconds,
    hasMedia: !!config.mediaUrl,
    hasButtons: !!(config.buttonItems && config.buttonItems.length > 0),
    hasList: !!(config.listMenuItems && config.listMenuItems.length > 0)
  }, null, 2));
  
  const webviews = getWebviews();
  console.log(` 当前所有 WebView ID: ${Object.keys(webviews).join(', ')}`);
  
  // ✅ 解析账号ID（支持多账号逗号分隔，如 "m5,m6"）
  let selectedAccountIds = [];
  if (config.accountId) {
    if (typeof config.accountId === 'string') {
      selectedAccountIds = config.accountId.split(',').map(id => id.trim()).filter(id => id);
    } else if (Array.isArray(config.accountId)) {
      selectedAccountIds = config.accountId;
    } else {
      selectedAccountIds = [config.accountId];
    }
  }
  
  console.log(` 解析后的账号 ID: ${selectedAccountIds.join(', ')}`);
  
  // ✅ 过滤出在线且可用的账号
  const availableAccounts = selectedAccountIds.filter(id => {
    const wv = webviews[id];
    const isAvailable = wv && !wv.isDestroyed();
    console.log(` - ${id}: ${isAvailable ? ' 可用' : ' 不可用'}`);
    return isAvailable;
  });
  
  // 生成 Campaign ID
  const campaignId = `campaign_${Date.now()}`;
  
  blasterState = {
    isRunning: true,
    stopRequested: false,
    campaignId: campaignId,
    campaignName: config.campaignName || `Campaign ${new Date().toLocaleString()}`,
    accounts: availableAccounts,  // ✅ 使用用户选择的账号
    contacts: config.contacts || [],
    messagesSentPerAccount: {},
    totalMessagesSent: 0,
    totalFailed: 0,
    startTime: new Date(),
    currentAccountIndex: 0,
    currentContactIndex: 0,
    config: config,
    results: []  // 存储发送结果
  };
  
  blasterState.accounts.forEach(accountId => {
    blasterState.messagesSentPerAccount[accountId] = 0;
  });
  
  console.log(`\n 群发统计:`);
  console.log(` 选中账号: ${selectedAccountIds.join(', ')}`);
  console.log(` 可用账号: ${blasterState.accounts.length} 个`);
  console.log(` 联系人: ${blasterState.contacts.length} 个`);
  console.log(`⏱ 间隔设置: ${config.intervalEnabled ? config.intervalSeconds + '秒' : '禁用'}`);
  
  if (blasterState.accounts.length === 0) {
    console.error(' 错误: 没有可用的账号');
    sendBlasterStatus('error', '没有可用的账号（请确保账号在线）');
    blasterState.isRunning = false;
    return;
  }
  
  if (blasterState.contacts.length === 0) {
    console.error(' 错误: 没有联系人');
    sendBlasterStatus('error', '没有联系人');
    blasterState.isRunning = false;
    return;
  }
  
  console.log('\n▶ 开始发送循环...\n');
  sendBlasterStatus('running', '开始发送...', {
    totalSent: 0,
    progress: 0
  });
  
  try {
  await blasterSendLoop();
  } catch (error) {
    console.error(' 发送循环异常:', error);
  }
  
  console.log(' 群发任务完成');
  console.log(` 总计发送: ${blasterState.totalMessagesSent} 条消息`);
  console.log(` 总计失败: ${blasterState.totalFailed} 条消息`);
  console.log('=====================================\n');
  
  // 保存 Campaign 报告
  try {
  await saveCampaignReport();
  } catch (error) {
    console.error(' 保存报告异常:', error);
  }
  
  // 🔥 确保一定会发送完成状态
  blasterState.isRunning = false;
  
  const finalStatus = {
    campaignId: blasterState.campaignId,
    totalSent: blasterState.totalMessagesSent,
    totalFailed: blasterState.totalFailed,
    progress: 100,  // 确保进度显示 100%
    accountStats: blasterState.messagesSentPerAccount
  };
  
  sendBlasterStatus('completed', '群发任务完成', finalStatus);
  
  console.log(' ✅ 已发送完成状态到前端:', finalStatus);
}

/**
 * 群发发送循环
 */
async function blasterSendLoop() {
  const webviews = getWebviews();
  
  while (!blasterState.stopRequested && blasterState.currentContactIndex < blasterState.contacts.length) {
    const contact = blasterState.contacts[blasterState.currentContactIndex];
    
    // 检查工作时间段
    if (blasterState.config.workingHoursEnabled) {
      const now = new Date();
      const currentHour = now.getHours();
      const startHour = blasterState.config.workingHoursStart || 9;
      const endHour = blasterState.config.workingHoursEnd || 18;
      
      if (currentHour < startHour || currentHour >= endHour) {
        console.log(` 当前时间 ${currentHour}:00 不在工作时间段内`);
        sendBlasterStatus('waiting', `等待工作时间段 (${startHour}:00-${endHour}:00)`);
        await sleep(60000);
        continue;
      }
    }
    
    // ✅ 添加：查找可用账号（防止无限循环）
    let accountAttempts = 0;
    let accountId = null;
    let webview = null;
    
    // 尝试找到一个可用的账号
    while (accountAttempts < blasterState.accounts.length) {
      accountId = blasterState.accounts[blasterState.currentAccountIndex];
      webview = webviews[accountId];
      
      // 检查账号是否可用
      if (!webview || webview.isDestroyed()) {
        console.log(` 账号 ${accountId} 不可用，尝试下一个账号 (尝试 ${accountAttempts + 1}/${blasterState.accounts.length})`);
        blasterState.currentAccountIndex = (blasterState.currentAccountIndex + 1) % blasterState.accounts.length;
        accountAttempts++;
        continue;
      }
      
      // 检查每账号平均发送限制
      if (blasterState.config.avgEnabled) {
        const avgLimit = blasterState.config.avgPerAccount || 0;
        if (avgLimit > 0 && blasterState.messagesSentPerAccount[accountId] >= avgLimit) {
          console.log(` 账号 ${accountId} 已达到发送限制 (${avgLimit})，尝试下一个账号 (尝试 ${accountAttempts + 1}/${blasterState.accounts.length})`);
          blasterState.currentAccountIndex = (blasterState.currentAccountIndex + 1) % blasterState.accounts.length;
          accountAttempts++;
          continue;
        }
      }
      
      // 找到可用账号，跳出循环
      break;
    }
    
    // ✅ 添加：检查是否所有账号都不可用或达到限制
    if (accountAttempts >= blasterState.accounts.length) {
      console.error(` 错误：没有可用的账号来发送给 ${contact.name} (${contact.phone})`);
      
      // 检查原因
      const allDestroyed = blasterState.accounts.every(id => {
        const wv = webviews[id];
        return !wv || wv.isDestroyed();
      });
      
      const allReachedLimit = blasterState.config.avgEnabled 
        ? blasterState.accounts.every(id => {
            const avgLimit = blasterState.config.avgPerAccount || 0;
            return avgLimit > 0 && blasterState.messagesSentPerAccount[id] >= avgLimit;
          })
        : false;
      
      if (allDestroyed) {
        console.error(' 致命错误：所有账号都已断开连接，终止任务');
        sendBlasterStatus('error', '所有账号都已断开连接');
        blasterState.isRunning = false;
        return;
      }
      
      if (allReachedLimit) {
        console.log(' 所有账号都已达到发送限制，结束任务');
        sendBlasterStatus('completed', '所有账号都已达到发送限制', {
          campaignId: blasterState.campaignId,
          totalSent: blasterState.totalMessagesSent,
          totalFailed: blasterState.totalFailed,
          progress: 100,  // 🔥 设置进度为 100%
          accountStats: blasterState.messagesSentPerAccount
        });
        blasterState.isRunning = false;
        return;
      }
      
      // 记录失败并跳过此联系人
      blasterState.totalFailed++;
      blasterState.results.push({
        contact: contact,
        accountId: 'none',
        status: 'failed',
        error: '没有可用的账号',
        timestamp: new Date().toISOString()
      });
      
      blasterState.currentContactIndex++;
      continue;
    }
    
    console.log(`\n 发送消息:`);
    console.log(`  账号: ${accountId}`);
    console.log(`  联系人: ${contact.name} (${contact.phone})`);
    console.log(`  消息类型: ${blasterState.config.messageType}`);
    
    try {
      // ✅ 清理号码格式（移除空格、连字符等）
      const cleanPhone = cleanPhoneNumber(contact.phone);
      
      // 基本检查：确保有号码
      if (!cleanPhone || cleanPhone.length < 8) {
        console.log(`  ❌ 号码太短或为空: ${contact.phone}`);
        
        // 记录无效号码
        blasterState.totalFailed++;
        blasterState.results.push({
          contact: contact,
          accountId: accountId,
          status: 'invalid_number',
          error: '号码太短或为空',
          timestamp: new Date().toISOString()
        });
        
        console.log(` 跳过无效号码 (失败计数: ${blasterState.totalFailed})`);
        
        // 继续下一个联系人
        blasterState.currentContactIndex++;
        blasterState.currentAccountIndex = (blasterState.currentAccountIndex + 1) % blasterState.accounts.length;
        continue;
      }
      
            console.log(`  📞 准备发送到: ${cleanPhone}`);
      
      // 🔥 步骤1：先确保在 WhatsApp 主页
      try {
        const currentUrl = await webview.executeJavaScript(`window.location.href`);
        if (!currentUrl.includes('web.whatsapp.com')) {
          console.log(`  📱 不在 WhatsApp 页面，先导航到主页`);
          await webview.executeJavaScript(`window.location.href = 'https://web.whatsapp.com';`);
          await sleep(3000);  // 等待主页加载
        }
      } catch (e) {
        console.log(`  ⚠️ 导航到主页失败:`, e.message);
      }
      
            // 🔥 步骤2：按 Ctrl+Alt+N 或点击 + 按钮打开"新建聊天"
            console.log(`  🔥 步骤2：打开"新建聊天"界面...`);
            try {
              const openNewChatResult = await webview.executeJavaScript(`
                (async function() {
                  console.log('[打开新建聊天] 🚀 开始...');
                  
                  // 方法1：尝试按 Ctrl+Alt+N
                  console.log('[打开新建聊天] ⌨️ 尝试按 Ctrl+Alt+N...');
                  document.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'n',
                    code: 'KeyN',
                    keyCode: 78,
                    which: 78,
                    ctrlKey: true,
                    altKey: true,
                    bubbles: true,
                    cancelable: true
                  }));
                  
                  await new Promise(r => setTimeout(r, 1000));
                  
                  // 检查是否出现"新建聊天"搜索框
                  let newChatSearch = document.querySelector('div[contenteditable="true"][data-tab="3"]');
                  if (newChatSearch && newChatSearch.getAttribute('data-lexical-editor') === 'true') {
                    console.log('[打开新建聊天] ✅ Ctrl+Alt+N 成功，找到新建聊天搜索框');
                    return { success: true, method: 'keyboard' };
                  }
                  
                  // 方法2：查找并点击 + 按钮
                  console.log('[打开新建聊天] 🔍 查找 + 按钮...');
                  const plusButtons = [
                    document.querySelector('[data-icon="new-chat-outline"]'),
                    document.querySelector('[aria-label*="新建聊天"]'),
                    document.querySelector('[title*="新建聊天"]'),
                    ...Array.from(document.querySelectorAll('span[data-icon]')).filter(el => {
                      const icon = el.getAttribute('data-icon');
                      return icon && (icon.includes('new') || icon.includes('chat') || icon.includes('plus'));
                    })
                  ];
                  
                  for (const btn of plusButtons) {
                    if (btn) {
                      console.log('[打开新建聊天] ✅ 找到 + 按钮，点击...');
                      const clickBtn = btn.closest('button') || btn.closest('[role="button"]') || btn.parentElement;
                      if (clickBtn) {
                        clickBtn.click();
                        await new Promise(r => setTimeout(r, 1500));
                        
                        // 再次检查搜索框
                        newChatSearch = document.querySelector('div[contenteditable="true"][data-tab="3"]');
                        if (newChatSearch) {
                          console.log('[打开新建聊天] ✅ 点击成功，找到新建聊天搜索框');
                          return { success: true, method: 'click' };
                        }
                      }
                    }
                  }
                  
                  console.log('[打开新建聊天] ❌ 未能打开新建聊天界面');
                  return { success: false, error: '未找到新建聊天入口' };
                })();
              `);
              
              console.log(`  📊 打开新建聊天结果:`, openNewChatResult);
              
              if (!openNewChatResult.success) {
                console.log(`  ❌ 无法打开新建聊天界面`);
                throw new Error('无法打开新建聊天界面');
              }
              
              console.log(`  ✅ 新建聊天界面已打开（方法: ${openNewChatResult.method}）`);
              await sleep(1000);  // 等待界面稳定
              
            } catch (e) {
              console.log(`  ❌ 打开新建聊天失败:`, e.message);
              throw new Error('无法打开新建聊天: ' + e.message);
            }
            
            // 🔥 步骤3：在"新建聊天"搜索框输入号码
            console.log(`  🔍 步骤3：在新建聊天搜索框输入号码`);
      console.log(`  📞 搜索号码: ${cleanPhone}`);
      console.log(`  📝 联系人信息: ${contact.name || '(无名称)'}`);
      
      try {
        // ✅ 关键修复：先确保清空所有搜索框和输入框，避免干扰
        await webview.executeJavaScript(`
          (async function() {
            console.log('[准备搜索] 清理所有输入框...');
            
            // 清空所有可编辑框（使用强力清空方法）
            const allEditables = document.querySelectorAll('div[contenteditable="true"]');
            
            for (const box of allEditables) {
              try {
                // 1. 聚焦
                box.focus();
                box.click();
                await new Promise(r => setTimeout(r, 50));
                
                // 2. 使用 execCommand 全选并删除（最可靠）
                document.execCommand('selectAll', false, null);
                document.execCommand('delete', false, null);
                await new Promise(r => setTimeout(r, 50));
                
                // 3. 强制清空（备用）
                box.textContent = '';
                box.innerHTML = '';
                box.value = '';
                
                // 4. 失焦
                box.blur();
                
                console.log('[准备搜索] ✅ 已清理: ' + (box.getAttribute('data-tab') || box.getAttribute('role') || 'unknown'));
              } catch(e) {
                console.log('[准备搜索] ⚠️ 清理失败:', e.message);
              }
            }
            
            console.log(\`[准备搜索] 已清理 \${allEditables.length} 个输入框\`);
          })();
        `);
        
        await sleep(500);  // 增加等待时间确保清空完成
        
        // 🎨 使用搜索框搜索手机号码并打开对话
        const searchResult = await webview.executeJavaScript(`
          (async function() {
            const phoneNumber = '${cleanPhone}';  // ✅ 使用清理后的手机号码
            console.log('[搜索联系人] 🚀 开始搜索号码: ' + phoneNumber);
            
            // 1. 🔥 查找"新建聊天"界面的搜索框（优先级排序）
            let searchBox = null;
            
            // 方法1：查找"新建聊天"界面的搜索框（data-lexical-editor="true"）
            const allEditables = document.querySelectorAll('div[contenteditable="true"][data-tab="3"]');
            for (const el of allEditables) {
              // 检查是否是"新建聊天"的搜索框（通常有 data-lexical-editor 属性）
              if (el.getAttribute('data-lexical-editor') === 'true' || el.closest('[data-testid="chat-list-search"]')) {
                searchBox = el;
                console.log('[搜索联系人] ✅ 找到新建聊天搜索框 (data-lexical-editor=true)');
                break;
              }
            }
            
            // 方法2：如果没找到，查找任何 data-tab="3" 的搜索框
            if (!searchBox) {
            searchBox = document.querySelector('div[contenteditable="true"][data-tab="3"]');
            if (searchBox) {
              console.log('[搜索联系人] ✅ 找到搜索框 (data-tab=3)');
              }
            }
            
            // 方法3：通过父容器查找（新建聊天界面通常在特定容器中）
            if (!searchBox) {
              const searchContainer = document.querySelector('[data-testid="chat-list-search"]') ||
                                     document.querySelector('[role="application"]') ||
                                     document.querySelector('#app');
              
              if (searchContainer) {
                const editables = searchContainer.querySelectorAll('div[contenteditable="true"]');
                for (const el of editables) {
                  // 跳过 footer 和 main 区域（消息输入框）
                  if (el.closest('footer') || el.closest('#main')) continue;
                  searchBox = el;
                  console.log('[搜索联系人] ✅ 找到搜索框 (通过容器)');
                  break;
                }
              }
            }
            
            if (!searchBox) {
              console.log('[搜索联系人] ❌ 未找到搜索框');
              return { success: false, error: '未找到搜索框' };
            }
            
            // 2. 清空搜索框（彻底清空，多次尝试）
            console.log('[搜索联系人] 🧹 清空搜索框...');
            try {
              searchBox.textContent = '';
              searchBox.innerHTML = '';
              searchBox.innerText = '';
              searchBox.value = '';
            } catch(e) {
              console.log('[搜索联系人] ⚠️ 清空失败:', e.message);
            }
            
            await new Promise(r => setTimeout(r, 100));
            
            // 3. 点击并聚焦搜索框
            searchBox.click();
            await new Promise(r => setTimeout(r, 200));
            searchBox.focus();
            await new Promise(r => setTimeout(r, 200));
            
            // 验证焦点
            if (document.activeElement !== searchBox) {
              console.log('[搜索联系人] ⚠️ 焦点不在搜索框，重新设置');
              searchBox.focus();
              searchBox.click();
              await new Promise(r => setTimeout(r, 200));
            }
            
            // 4. 🔥 强力清空（多次尝试，确保彻底清空）
            let clearAttempts = 0;
            const maxClearAttempts = 3;
            let isCleared = false;
            
            while (clearAttempts < maxClearAttempts && !isCleared) {
              clearAttempts++;
              console.log(\`[搜索联系人] 🧹 第 \${clearAttempts} 次尝试清空...\`);
              
              try {
                // 聚焦
                searchBox.focus();
                searchBox.click();
                await new Promise(r => setTimeout(r, 100));
                
                // 方法1: execCommand 全选删除
                document.execCommand('selectAll', false, null);
                await new Promise(r => setTimeout(r, 50));
                document.execCommand('delete', false, null);
                await new Promise(r => setTimeout(r, 50));
                
                // 方法2: 强制清空
              searchBox.textContent = '';
              searchBox.innerHTML = '';
                searchBox.innerText = '';
              searchBox.value = '';
            await new Promise(r => setTimeout(r, 100));
            
                // 方法3: 逐字符删除（激进方法，带保护）
                let deleteAttempts = 0;
                const maxDeleteAttempts = 100;  // 🔥 最多删除 100 次
                while (searchBox.textContent.length > 0 && deleteAttempts < maxDeleteAttempts) {
                  searchBox.textContent = searchBox.textContent.slice(0, -1);
                  await new Promise(r => setTimeout(r, 10));
                  deleteAttempts++;
                }
                
                // 🔥 如果还有内容，强制清空
                if (searchBox.textContent.length > 0) {
                  console.log(\`[搜索联系人] ⚠️ 逐字符删除未完成（剩余 \${searchBox.textContent.length} 字符），强制清空\`);
                  searchBox.textContent = '';
                  searchBox.innerHTML = '';
                  searchBox.innerText = '';
                }
                
                // 最终验证
                const content = searchBox.textContent.trim();
                if (content.length === 0) {
                  isCleared = true;
                  console.log(\`[搜索联系人] ✅ 第 \${clearAttempts} 次清空成功\`);
                } else {
                  console.log(\`[搜索联系人] ⚠️ 第 \${clearAttempts} 次清空后仍有内容: "\${content}"\`);
                  await new Promise(r => setTimeout(r, 200));
                }
              } catch(e) {
                console.log(\`[搜索联系人] ❌ 第 \${clearAttempts} 次清空异常:\`, e.message);
              }
            }
            
            if (!isCleared) {
              console.log('[搜索联系人] ❌ 清空失败，无法继续');
              return { success: false, error: '无法清空搜索框' };
            }
            
            await new Promise(r => setTimeout(r, 300));
            
            // 5. 🔥 关键：使用 execCommand 输入（最可靠）
            let inputSuccess = false;
            
            // 方法1：使用 execCommand（优先，最可靠）
            try {
              searchBox.focus();
              await new Promise(r => setTimeout(r, 100));
              
              // 确保焦点在搜索框
              if (document.activeElement !== searchBox) {
                searchBox.click();
                searchBox.focus();
                await new Promise(r => setTimeout(r, 200));
              }
              
              // 使用 execCommand 插入文本
              document.execCommand('insertText', false, phoneNumber);
              inputSuccess = true;
              console.log('[搜索联系人] ✅ 方法1成功：execCommand');
              
              await new Promise(r => setTimeout(r, 200));
              
              // 验证输入是否成功
              const actualContent = searchBox.textContent.trim();
              if (actualContent !== phoneNumber) {
                console.log('[搜索联系人] ⚠️ 内容不匹配！期望: "' + phoneNumber + '", 实际: "' + actualContent + '"');
                inputSuccess = false;
              } else {
                console.log('[搜索联系人] ✅ 内容验证通过');
              }
              
            } catch(e) {
              console.log('[搜索联系人] ⚠️ 方法1失败，尝试方法2');
              inputSuccess = false;
            }
            
            // 方法2：直接设置 textContent + 触发事件（备用）
            if (!inputSuccess) {
              try {
                searchBox.textContent = '';
                await new Promise(r => setTimeout(r, 100));
                
                searchBox.textContent = phoneNumber;
                searchBox.dispatchEvent(new Event('input', { bubbles: true }));
            searchBox.dispatchEvent(new Event('change', { bubbles: true }));
                searchBox.dispatchEvent(new InputEvent('input', { 
                bubbles: true,
                  data: phoneNumber, 
                  inputType: 'insertText' 
                }));
                
                await new Promise(r => setTimeout(r, 200));
                
                // 验证
                const actualContent = searchBox.textContent.trim();
                if (actualContent === phoneNumber) {
                  inputSuccess = true;
                  console.log('[搜索联系人] ✅ 方法2成功：textContent');
                } else {
                  console.log('[搜索联系人] ❌ 方法2失败：期望 "' + phoneNumber + '", 实际 "' + actualContent + '"');
                }
              } catch(e) {
                console.log('[搜索联系人] ❌ 方法2异常:', e.message);
              }
            }
            
            // 方法3：模拟键盘输入（最后的备用方案）
            if (!inputSuccess) {
              try {
                console.log('[搜索联系人] 尝试方法3：模拟键盘输入');
                searchBox.textContent = '';
                searchBox.focus();
                await new Promise(r => setTimeout(r, 100));
                
                // 逐个字符输入
                for (const char of phoneNumber) {
                  const keyEvent = new KeyboardEvent('keydown', {
                    key: char,
                    code: 'Digit' + char,
                    keyCode: char.charCodeAt(0),
                    which: char.charCodeAt(0),
                    bubbles: true
                  });
                  searchBox.dispatchEvent(keyEvent);
                  
                  document.execCommand('insertText', false, char);
                  
                  searchBox.dispatchEvent(new KeyboardEvent('keyup', {
                    key: char,
                    bubbles: true
                  }));
                  
                  await new Promise(r => setTimeout(r, 50));
                }
                
                await new Promise(r => setTimeout(r, 200));
                
                const actualContent = searchBox.textContent.trim();
                if (actualContent === phoneNumber) {
                  inputSuccess = true;
                  console.log('[搜索联系人] ✅ 方法3成功：键盘输入');
                }
              } catch(e) {
                console.log('[搜索联系人] ❌ 方法3失败');
              }
            }
            
            console.log('[搜索联系人] 📝 输入内容: ' + phoneNumber);
            console.log('[搜索联系人] 📊 搜索框内容: "' + searchBox.textContent.trim() + '"');
            console.log('[搜索联系人] 📏 搜索框长度: ' + searchBox.textContent.trim().length);
            console.log('[搜索联系人] 🎯 输入成功: ' + inputSuccess);
            
            // 如果所有输入方法都失败，返回错误
            if (!inputSuccess) {
              console.log('[搜索联系人] ❌ 所有输入方法都失败，无法输入号码');
              return { 
                success: false, 
                error: '无法在搜索框中输入号码',
                details: {
                  expected: phoneNumber,
                  actual: searchBox.textContent.trim()
                }
              };
            }
            
            // 6. 🔥 触发输入事件并按 Enter 进入对话
            console.log('[搜索联系人] 🔥 触发输入事件...');
            
            // 触发输入事件
            searchBox.dispatchEvent(new InputEvent('input', { bubbles: true, data: phoneNumber, inputType: 'insertText' }));
            searchBox.dispatchEvent(new Event('change', { bubbles: true }));
            
            await new Promise(r => setTimeout(r, 500));
            
            // 🔥 关键：按 Enter 键直接进入对话（根据用户说明）
            console.log('[搜索联系人] ⌨️ 按 Enter 键进入对话...');
            
            const enterEvent = {
              key: 'Enter',
              code: 'Enter',
              keyCode: 13,
              which: 13,
              bubbles: true,
              cancelable: true,
              composed: true
            };
            
            // 触发 Enter 键事件
            searchBox.dispatchEvent(new KeyboardEvent('keydown', enterEvent));
            await new Promise(r => setTimeout(r, 100));
            searchBox.dispatchEvent(new KeyboardEvent('keypress', enterEvent));
            await new Promise(r => setTimeout(r, 100));
            searchBox.dispatchEvent(new KeyboardEvent('keyup', enterEvent));
            
            console.log('[搜索联系人] ✅ Enter 已按下，等待对话加载...');
            
            // 7. 🔥 直接等待对话页面加载（检测消息输入框）
            console.log('[搜索联系人] ⏳ 等待对话加载...');
            let chatOpened = false;
            const maxChatWait = 5000;
            let chatWaitTime = 0;
            
            while (chatWaitTime < maxChatWait && !chatOpened) {
              await new Promise(r => setTimeout(r, 200));
              chatWaitTime += 200;
              
              // 检查消息输入框是否出现（说明对话已打开）
              const footerInput = document.querySelector('footer div[contenteditable="true"]') ||
                                 document.querySelector('div[contenteditable="true"][data-tab="10"]');
              
              if (footerInput) {
                chatOpened = true;
                console.log(\`[搜索联系人] ✅ 对话已打开（等待 \${chatWaitTime}ms）\`);
                break;
              }
              
              // 检查是否显示"没有找到"
              const bodyText = document.body.innerText || '';
              if (bodyText.includes('没有找到') || 
                  bodyText.includes('没有收到') ||
                  bodyText.includes('No contacts found') ||
                  bodyText.includes('未找到联系人')) {
                console.log('[搜索联系人] ❌ 号码未注册（显示"没有找到"）');
                return { success: false, error: '号码未注册WhatsApp', notRegistered: true };
              }
            }
            
            // 8. 验证是否成功打开对话
            const messageInput = document.querySelector('footer div[contenteditable="true"]') ||
                                document.querySelector('div[contenteditable="true"][data-tab="10"]');
            
            if (messageInput) {
              // 🔥 关键：清理搜索框，确保消息不会进入搜索框
              const searchBoxes = document.querySelectorAll('div[contenteditable="true"]');
              for (const box of searchBoxes) {
                const inFooter = box.closest('footer');
                const dataTab = box.getAttribute('data-tab');
                
                // 清空非对话框的输入框
                if (!inFooter && (dataTab === '3' || dataTab === '6' || box !== messageInput)) {
                  try {
                    box.textContent = '';
                    box.innerHTML = '';
                    box.blur();
                  } catch(e) {}
                }
              }
              
              console.log('[搜索联系人] ✅ 成功进入对话，消息输入框已就绪');
              return { success: true };
            } else {
              console.log('[搜索联系人] ❌ 对话未加载，未找到消息输入框');
              return { success: false, error: '对话未加载' };
            }
          })();
        `);
        
        if (!searchResult.success) {
          console.log(`  ❌ 搜索打开对话失败: ${searchResult.error}`);
          
          // ⚡ 区分"号码未注册"和其他错误
          const status = searchResult.notRegistered ? 'non_whatsapp_number' : 'failed';
          const errorMsg = searchResult.notRegistered ? 
            `号码未注册WhatsApp: ${searchResult.error}` : 
            `搜索失败: ${searchResult.error}`;
          
          // 记录失败
          blasterState.totalFailed++;
          blasterState.results.push({
            contact: contact,
            accountId: accountId,
            status: status,
            error: errorMsg,
            timestamp: new Date().toISOString()
          });
          
          console.log(`  ⏭️ ${searchResult.notRegistered ? '跳过未注册号码' : '跳过失败联系人'} (失败计数: ${blasterState.totalFailed})`);
          
          // 🔥 实时更新前端状态
          const totalContacts = blasterState.contacts.length;
          const totalProcessed = blasterState.totalMessagesSent + blasterState.totalFailed;
          const progress = Math.round((totalProcessed / totalContacts) * 100);
          
          sendBlasterStatus('running', `正在发送... (${totalProcessed}/${totalContacts})`, {
            totalSent: blasterState.totalMessagesSent,
            totalFailed: blasterState.totalFailed,
            progress: progress,
            currentAccount: accountId,
            currentContact: cleanPhone,
            accountStats: {...blasterState.messagesSentPerAccount}
          });
          
          // 继续下一个联系人
          blasterState.currentContactIndex++;
          blasterState.currentAccountIndex = (blasterState.currentAccountIndex + 1) % blasterState.accounts.length;
          continue;
        }
        
        console.log(`  ✅ 成功通过搜索打开对话`);
        
      } catch (searchError) {
        console.log(`  ❌ 搜索过程出错:`, searchError.message);
        
        // 记录失败
        blasterState.totalFailed++;
        blasterState.results.push({
          contact: contact,
          accountId: accountId,
          status: 'failed',
          error: `搜索出错: ${searchError.message}`,
          timestamp: new Date().toISOString()
        });
        
        // 🔥 实时更新前端状态
        const totalContacts = blasterState.contacts.length;
        const totalProcessed = blasterState.totalMessagesSent + blasterState.totalFailed;
        const progress = Math.round((totalProcessed / totalContacts) * 100);
        
        sendBlasterStatus('running', `正在发送... (${totalProcessed}/${totalContacts})`, {
          totalSent: blasterState.totalMessagesSent,
          totalFailed: blasterState.totalFailed,
          progress: progress,
          currentAccount: accountId,
          currentContact: cleanPhone,
          accountStats: {...blasterState.messagesSentPerAccount}
        });
        
        // 继续下一个联系人
        blasterState.currentContactIndex++;
        blasterState.currentAccountIndex = (blasterState.currentAccountIndex + 1) % blasterState.accounts.length;
        continue;
      }
      
      // 🎨 搜索成功，对话已打开
      console.log(`  ✅ 对话已通过搜索打开`);
      
      // 🔥 关键：二次清理，确保搜索框完全清空，消息输入框已就绪
      try {
        await webview.executeJavaScript(`
          (function() {
            console.log('[二次清理] 最后检查所有输入框...');
            
            // 查找并清空所有搜索框
            const searchBoxes = document.querySelectorAll('div[contenteditable="true"]');
            let footerInput = null;
            let searchBoxCount = 0;
            
            for (const box of searchBoxes) {
              const dataTab = box.getAttribute('data-tab');
              const role = box.getAttribute('role');
              const inFooter = box.closest('footer');
              
              if (inFooter || dataTab === '10') {
                // 这是消息输入框，保存引用
                footerInput = box;
                console.log('[二次清理] 找到消息输入框 (data-tab=' + dataTab + ')');
              } else {
                // 这是搜索框或其他输入框，清空
                try {
                  box.textContent = '';
                  box.innerHTML = '';
                  box.innerText = '';
                  box.blur();
                  searchBoxCount++;
                  console.log('[二次清理] 清空输入框: data-tab=' + dataTab + ', role=' + role);
                } catch(e) {}
              }
            }
            
            console.log(\`[二次清理] 已清空 \${searchBoxCount} 个输入框\`);
            
            // 确保焦点不在搜索框
            const activeEl = document.activeElement;
            if (activeEl && activeEl.getAttribute('contenteditable') === 'true') {
              const inFooter = activeEl.closest('footer');
              if (!inFooter) {
                console.log('[二次清理] 移除搜索框焦点');
                activeEl.blur();
              }
            }
            
            // 检查消息输入框是否就绪
            if (footerInput) {
              console.log('[二次清理] ✅ 消息输入框已就绪');
              return { success: true, ready: true };
            } else {
              console.log('[二次清理] ⚠️ 未找到消息输入框');
              return { success: true, ready: false };
            }
          })();
        `);
        console.log(`  🧹 已完成二次清理`);
      } catch (e) {
        console.log(`  ⚠️ 二次清理失败（可忽略）: ${e.message}`);
      }
      
      // 等待界面稳定（延长等待时间，确保清理完成）
      await sleep(800);
      
      // ✅ 号码已在前面检测通过，直接发送消息
      console.log(`  ✅ 对话已就绪，开始构建并发送消息...`);
      
      const messageType = blasterState.config.messageType || 'Text';
      const sendData = await buildSendMessage(contact, messageType);
      
      console.log(`  📤 发送类型: ${messageType}`);
      console.log(`  📤 消息内容: ${sendData.text ? sendData.text.substring(0, 50) + '...' : '(媒体消息)'}`);
      
      // ✅ 发送消息并等待结果
      const sendResult = await sendMessageAndWaitResult(webview, sendData, messageType, cleanPhone);
      
      if (sendResult.success) {
        console.log(`  ✅ 消息发送成功！`);
        
        blasterState.messagesSentPerAccount[accountId]++;
        blasterState.totalMessagesSent++;
        
        // 记录成功结果
        blasterState.results.push({
          contact: contact,
          accountId: accountId,
          status: 'success',
          messageType: messageType,
          timestamp: new Date().toISOString()
        });
        
        console.log(` 📊 总计发送: ${blasterState.totalMessagesSent} 成功`);
        
        // 🔥 最终清理：彻底清空搜索框（确保下次搜索不受干扰）
        try {
          await webview.executeJavaScript(`
            (async function() {
              console.log('[最终清理] 🧹 清空所有搜索框...');
              const allEditables = document.querySelectorAll('div[contenteditable="true"]');
              for (const box of allEditables) {
                // 跳过消息输入框
                if (box.closest('footer') || box.getAttribute('data-tab') === '10') continue;
                
                try {
                  box.focus();
                  document.execCommand('selectAll', false, null);
                  document.execCommand('delete', false, null);
                  box.textContent = '';
                  box.innerHTML = '';
                  box.blur();
                } catch(e) {}
              }
              console.log('[最终清理] ✅ 搜索框已清空');
            })();
          `);
        } catch(e) {
          console.log(`  ⚠️ 最终清理失败（可忽略）: ${e.message}`);
        }
        
        // 🔥 实时更新前端状态
        const totalContacts = blasterState.contacts.length;
        const totalProcessed = blasterState.totalMessagesSent + blasterState.totalFailed;
        const progress = Math.round((totalProcessed / totalContacts) * 100);
        
        sendBlasterStatus('running', `正在发送... (${totalProcessed}/${totalContacts})`, {
          totalSent: blasterState.totalMessagesSent,
          totalFailed: blasterState.totalFailed,
          progress: progress,
          currentAccount: accountId,
          currentContact: cleanPhone,
          accountStats: {...blasterState.messagesSentPerAccount}
        });
        
      } else {
        console.log(`  ❌ 消息发送失败: ${sendResult.error}`);
        
        blasterState.totalFailed++;
        
        // 记录失败结果
        blasterState.results.push({
          contact: contact,
          accountId: accountId,
          status: 'failed',
          error: sendResult.error,
          timestamp: new Date().toISOString()
        });
        
        console.log(` 📊 总计失败: ${blasterState.totalFailed}`);
        
        // 🔥 实时更新前端状态（失败也要更新）
        const totalContacts = blasterState.contacts.length;
        const totalProcessed = blasterState.totalMessagesSent + blasterState.totalFailed;
        const progress = Math.round((totalProcessed / totalContacts) * 100);
        
        sendBlasterStatus('running', `正在发送... (${totalProcessed}/${totalContacts})`, {
        totalSent: blasterState.totalMessagesSent,
        totalFailed: blasterState.totalFailed,
          progress: progress,
          currentAccount: accountId,
          currentContact: cleanPhone,
          accountStats: {...blasterState.messagesSentPerAccount}
        });
      }
      
      blasterState.currentContactIndex++;
      blasterState.currentAccountIndex = (blasterState.currentAccountIndex + 1) % blasterState.accounts.length;
      
      // 检查休息策略
      if (blasterState.config.restEnabled) {
        const threshold = blasterState.config.restThreshold || 0;
        const restMinutes = blasterState.config.restMinutes || 5;
        
        if (threshold > 0 && blasterState.totalMessagesSent % threshold === 0) {
          console.log(`\n⏸ 达到休息阈值 (${threshold})，休息 ${restMinutes} 分钟...`);
          sendBlasterStatus('resting', `休息中... (${restMinutes} 分钟)`, {
            totalSent: blasterState.totalMessagesSent
          });
          await sleep(restMinutes * 60 * 1000);
          console.log(' 休息完成，继续发送\n');
        }
      }
      
      // 发送间隔
      if (blasterState.config.intervalEnabled) {
        const intervalSeconds = blasterState.config.intervalSeconds || 3;
        await sleep(intervalSeconds * 1000);
      }
      
    } catch (error) {
      console.error(` 发送失败:`, error);
      
      // 记录失败结果
      blasterState.totalFailed++;
      blasterState.results.push({
        contact: contact,
        accountId: accountId,
        status: 'failed',
        error: error.message || '发送失败',
        timestamp: new Date().toISOString()
      });
      
      blasterState.currentContactIndex++;
      blasterState.currentAccountIndex = (blasterState.currentAccountIndex + 1) % blasterState.accounts.length;
    }
  }
  
  // 🔥 循环结束：立即发送完成状态（避免前端卡在"发送中"）
  console.log(' ✅ 发送循环正常结束');
  const totalProcessed = blasterState.currentContactIndex;
  const totalContacts = blasterState.contacts.length;
  
  sendBlasterStatus('completed', '群发任务完成', {
    campaignId: blasterState.campaignId,
    totalSent: blasterState.totalMessagesSent,
    totalFailed: blasterState.totalFailed,
    progress: 100,
    accountStats: {...blasterState.messagesSentPerAccount}
  });
}

/**
 * 获取群发消息内容 - 支持变量替换和 Spintax
 */
function getBlasterMessage(contact) {
  const config = blasterState.config;
  let message = config.messageContent || `你好 ${contact.name || contact.phone}，这是一条测试消息。`;
  
  // 替换基本联系人变量
  message = message.replace(/{name}/gi, contact.name || '');
  message = message.replace(/{phone}/gi, contact.phone || '');
  
  // 替换自定义变量 {1} 到 {10}
  for (let i = 1; i <= 10; i++) {
    const varKey = `variable${i}`;
    const varValue = contact[varKey] || contact[`var${i}`] || '';
    message = message.replace(new RegExp(`\\{${i}\\}`, 'g'), varValue);
  }
  
  // 处理 Spintax {option1|option2|option3}
  message = processSpintax(message);
  
  return message;
}

/**
 * 构建发送消息数据
 */
async function buildSendMessage(contact, messageType) {
  const config = blasterState.config;
  
  const processText = (text) => {
    // 🔧 修复：确保输入是字符串类型
    if (!text) return '';
    if (typeof text !== 'string') {
      console.warn(`[buildSendMessage] ⚠️ processText 收到非字符串输入:`, typeof text, text);
      text = String(text); // 强制转换为字符串
    }
    
    let processed = text.replace(/{name}/gi, contact.name || '');
    processed = processed.replace(/{phone}/gi, contact.phone || '');
    for (let i = 1; i <= 10; i++) {
      const varValue = contact[`variable${i}`] || contact[`var${i}`] || '';
      processed = processed.replace(new RegExp(`\\{${i}\\}`, 'g'), varValue);
    }
    return processSpintax(processed);
  };
  
  const sendData = {
    type: messageType,
    text: processText(config.messageContent || '')
  };
  
  if (messageType.includes('Media') || messageType === 'Image' || messageType === 'Video') {
    sendData.mediaUrl = config.mediaUrl || '';
    sendData.mediaFileName = config.mediaFileName || 'media.png';
    sendData.mediaCaption = processText(config.mediaCaption || '');
    sendData.mediaType = config.mediaType || 'image';
  }
  
  // ✅ Document 类型支持
  if (messageType === 'Document') {
    sendData.documentUrl = config.mediaUrl || config.documentUrl || '';
    sendData.documentName = config.mediaFileName || config.documentName || 'document.pdf';
    sendData.documentCaption = processText(config.mediaCaption || config.documentCaption || '');
  }
  
  // ✅ Audio 类型支持
  if (messageType === 'Audio') {
    sendData.audioUrl = config.mediaUrl || config.audioUrl || '';
    sendData.audioCaption = processText(config.mediaCaption || config.audioCaption || '');
  }
  
  // ✅ Image 和 Video 类型支持
  if (messageType === 'Image' || messageType === 'Video') {
    sendData.mediaUrl = config.mediaUrl || '';
    sendData.mediaFileName = config.mediaFileName || (messageType === 'Image' ? 'image.jpg' : 'video.mp4');
    sendData.mediaCaption = processText(config.mediaCaption || '');
  }
  
  // 🎨 Sticker 类型支持
  if (messageType === 'Sticker') {
    sendData.mediaUrl = config.mediaUrl || '';
    sendData.mediaFileName = config.mediaFileName || 'sticker.webp';
    sendData.asSticker = true; // 标记为贴纸
    
    console.log(`[buildSendMessage] 🎨 Sticker 数据:`, {
      hasMedia: !!sendData.mediaUrl,
      fileName: sendData.mediaFileName
    });
  }
  
  if (messageType.includes('Button')) {
    // 🔧 修复：确保 buttonItems 是数组
    const buttonItems = Array.isArray(config.buttonItems) ? config.buttonItems : [];
    sendData.buttons = buttonItems.map(btn => ({
      type: btn.type,
      title: processText(btn.title || ''),
      phoneNumber: btn.type === 'Call Button' ? processText(btn.phoneNumber || '') : undefined,
      url: btn.type === 'URL Button' ? processText(btn.url || '') : undefined
    }));
    
    // 🔧 修复：确保 buttonFooter 是字符串
    let buttonFooter = config.buttonFooter || '';
    if (typeof buttonFooter !== 'string') {
      console.warn(`[buildSendMessage] ⚠️ buttonFooter 不是字符串:`, typeof buttonFooter, buttonFooter);
      buttonFooter = ''; // 重置为空字符串
    }
    sendData.buttonFooter = processText(buttonFooter);
    
    // 🔥 新增：Buttons 类型也支持图片（Media with Buttons）
    if (config.mediaUrl) {
      sendData.mediaUrl = config.mediaUrl;
      sendData.mediaFileName = config.mediaFileName || 'image.jpg';
      sendData.mediaCaption = processText(config.mediaCaption || '');
      sendData.mediaType = config.mediaType || 'image';
      console.log(`[buildSendMessage] 🖼️ Buttons 带图片:`, {
        hasMedia: !!sendData.mediaUrl,
        fileName: sendData.mediaFileName
      });
    }
    
    console.log(`[buildSendMessage] ✅ Buttons 数据:`, {
      buttonCount: sendData.buttons.length,
      buttonFooter: sendData.buttonFooter.substring(0, 50),
      hasMedia: !!sendData.mediaUrl
    });
  }
  
  if (messageType.includes('List')) {
    sendData.listTitle = processText(config.listMenuTitle || '');
    sendData.listFooter = processText(config.listFooter || '');
    sendData.listButton = processText(config.listButtonText || '');
    sendData.listItems = (config.listMenuItems || []).map(item => ({
      title: processText(item.title || ''),
      description: processText(item.description || '')
    }));
  }
  
  if (messageType === 'Poll') {
    sendData.pollQuestion = processText(config.pollQuestion || '');
    sendData.pollOptions = (config.pollOptions || []).map(opt => processText(opt));
  }
  
  // ✅ Contact 类型支持（完善版）
  if (messageType === 'Contact') {
    sendData.contacts = config.contacts || [{
      name: processText(config.contactName || contact.name || ''),
      phone: processText(config.contactPhone || contact.phone || ''),
      email: processText(config.contactEmail || ''),
      organization: processText(config.contactOrganization || '')
    }];
  }
  
  // ✅ Location 类型支持
  if (messageType === 'Location') {
    sendData.latitude = config.latitude || 0;
    sendData.longitude = config.longitude || 0;
    sendData.locationName = processText(config.locationName || '');
    sendData.locationAddress = processText(config.locationAddress || '');
  }
  
  // ✅ Quick Reply 支持（作为 Buttons 的一种变体）
  if (config.quickReplyItems && config.quickReplyItems.length > 0) {
    sendData.quickReplyButtons = config.quickReplyItems.map(item => ({
      title: processText(item.title || '')
    }));
  }
  
  return sendData;
}

/**
 * 构建纯文本消息（支持变量替换和 Spintax）
 */
function buildMessageText(contact) {
  const config = blasterState.config;
  
  // 处理文本内容（替换变量和 Spintax）
  const processText = (text) => {
    if (!text) return '';
    
    // 替换联系人变量
    let processed = text.replace(/{name}/gi, contact.name || '');
    processed = processed.replace(/{phone}/gi, contact.phone || '');
    
    // 替换自定义变量 {1} 到 {10}
    for (let i = 1; i <= 10; i++) {
      const varKey = `variable${i}`;
      const varValue = contact[varKey] || contact[`var${i}`] || '';
      processed = processed.replace(new RegExp(`\\{${i}\\}`, 'g'), varValue);
    }
    
    // 处理 Spintax
    processed = processSpintax(processed);
    
    return processed;
  };
  
  // 获取消息内容
  let messageText = processText(config.messageContent || '');
  
  // 如果使用 useColumn，从对应的列读取
  if (config.useColumn && contact[config.useColumn]) {
    messageText = processText(contact[config.useColumn]);
  }
  
  // 如果消息为空，使用默认文本
  if (!messageText.trim()) {
    messageText = `Hi ${contact.name || 'there'}!`;
  }
  
  return messageText;
}

/**
 * 构建 WhatsApp 消息对象（支持不同类型）
 * 注意：目前 WhatsApp Web 自动化只支持纯文本消息
 * 复杂消息类型（Buttons, Media, List）需要手动在 WhatsApp 中操作
 */
function buildWhatsAppMessage(contact) {
  const config = blasterState.config;
  const messageType = config.messageType || 'Text';
  
  // 基础消息对象
  const messageData = {
    to: { 
      phone: contact.phone, 
      name: contact.name 
    },
    type: messageType
  };
  
  // 处理消息内容（替换变量和 Spintax）
  const processText = (text) => {
    if (!text) return '';
    
    // 替换联系人变量
    let processed = text.replace(/{name}/gi, contact.name || '');
    processed = processed.replace(/{phone}/gi, contact.phone || '');
    
    // 替换自定义变量 {1} 到 {10}
    for (let i = 1; i <= 10; i++) {
      const varKey = `variable${i}`;
      const varValue = contact[varKey] || contact[`var${i}`] || '';
      processed = processed.replace(new RegExp(`\\{${i}\\}`, 'g'), varValue);
    }
    
    // 处理 Spintax
    processed = processSpintax(processed);
    
    return processed;
  };
  
  // 根据消息类型构建不同的数据结构
  switch (messageType) {
    case 'Text':
      // 纯文本消息
      messageData.text = processText(config.messageContent || '');
      break;
      
    case 'Text With Media':
      // 文本 + 媒体消息
      messageData.text = processText(config.messageContent || '');
      messageData.media = {
        url: config.mediaUrl || '',
        caption: processText(config.mediaCaption || '')
      };
      break;
      
    case 'Buttons':
      // 按钮消息
      messageData.text = processText(config.messageContent || config.buttonFooter || '');
      messageData.buttons = {
        footer: processText(config.buttonFooter || ''),
        items: (config.buttonItems || []).map(btn => ({
          type: btn.type,
          title: processText(btn.title || ''),
          phoneNumber: btn.type === 'Call Button' ? processText(btn.phoneNumber || '') : undefined,
          url: btn.type === 'URL Button' ? processText(btn.url || '') : undefined
        }))
      };
      break;
      
    case 'Button With Media':
      // 媒体 + 按钮消息
      messageData.text = processText(config.messageContent || '');
      messageData.media = {
        url: config.mediaUrl || '',
        caption: processText(config.mediaCaption || ''),
        withButton: config.captionWithButton || false,
        buttonFooter: processText(config.captionButtonFooter || ''),
        buttonItems: (config.captionButtonItems || []).map(btn => ({
          type: btn.type,
          title: processText(btn.title || ''),
          phoneNumber: btn.type === 'Call Button' ? processText(btn.phoneNumber || '') : undefined,
          url: btn.type === 'URL Button' ? processText(btn.url || '') : undefined
        }))
      };
      messageData.buttons = {
        footer: processText(config.buttonFooter || ''),
        items: (config.buttonItems || []).map(btn => ({
          type: btn.type,
          title: processText(btn.title || ''),
          phoneNumber: btn.type === 'Call Button' ? processText(btn.phoneNumber || '') : undefined,
          url: btn.type === 'URL Button' ? processText(btn.url || '') : undefined
        }))
      };
      break;
      
    case 'List':
    case 'List With Media':
      // 列表消息
      messageData.text = processText(config.messageContent || '');
      messageData.list = {
        menuTitle: processText(config.listMenuTitle || ''),
        footer: processText(config.listFooter || ''),
        buttonText: processText(config.listButtonText || ''),
        sectionTitle: processText(config.listSectionTitle || ''),
        items: (config.listMenuItems || []).map(item => ({
          title: processText(item.title || ''),
          description: processText(item.description || '')
        }))
      };
      
      if (messageType === 'List With Media' && config.mediaUrl) {
        messageData.media = {
          url: config.mediaUrl,
          caption: processText(config.mediaCaption || '')
        };
      }
      break;
      
    default:
      // 默认纯文本
      messageData.text = processText(config.messageContent || '你好');
  }
  
  console.log('  构建的消息数据:', JSON.stringify({
    type: messageData.type,
    hasText: !!messageData.text,
    hasMedia: !!messageData.media,
    hasButtons: !!messageData.buttons,
    hasList: !!messageData.list
  }, null, 2));
  
  return messageData;
}

/**
 * 处理 Spintax 语法
 */
function processSpintax(text) {
  const spintaxRegex = /\{([^{}|]+(?:\|[^{}|]+)+)\}/g;
  
  return text.replace(spintaxRegex, (match, group) => {
    const options = group.split('|').map(s => s.trim()).filter(s => s);
    if (options.length === 0) return match;
    
    const randomIndex = Math.floor(Math.random() * options.length);
    return options[randomIndex];
  });
}

/**
 * 保存 Campaign 报告
 */
async function saveCampaignReport() {
  try {
    const fs = require('fs');
    const path = require('path');
    const { app } = require('electron');
    
    const reportsDir = path.join(app.getPath('userData'), 'reports');
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true });
    }
    
    // ✅ 统计各种状态的数量
    const statusCounts = {
      success: 0,
      failed: 0,
      invalid_number: 0,
      non_whatsapp_number: 0,
      pending: 0,
      cancelled: 0
    };
    
    blasterState.results.forEach(result => {
      const status = result.status || 'unknown';
      if (statusCounts.hasOwnProperty(status)) {
        statusCounts[status]++;
      } else {
        console.warn(`未知状态: ${status}`);
      }
    });
    
    console.log(`\n 📊 发送统计:`);
    console.log(`  ✅ 成功: ${statusCounts.success}`);
    console.log(`  ❌ 失败: ${statusCounts.failed}`);
    console.log(`  📵 无效号码: ${statusCounts.invalid_number}`);
    console.log(`  📱 非WhatsApp号码: ${statusCounts.non_whatsapp_number}`);
    console.log(`  ⏳ 待发送: ${statusCounts.pending}`);
    console.log(`  🚫 已取消: ${statusCounts.cancelled}\n`);
    
    const reportData = {
      id: blasterState.campaignId,
      name: blasterState.campaignName,
      messageType: blasterState.config.messageType,
      instance: blasterState.accounts.length,
      numbers: blasterState.contacts.length,
      totalSent: blasterState.totalMessagesSent,
      totalFailed: blasterState.totalFailed,
      // ✅ 添加详细的状态统计
      statusCounts: statusCounts,
      status: 'Completed',
      schedule: blasterState.config.scheduleEnabled ? 'Yes' : 'No',
      scheduleDateTime: blasterState.config.scheduleDateTime || '',
      startTime: blasterState.startTime.toISOString(),
      endTime: new Date().toISOString(),
      duration: Math.round((new Date() - blasterState.startTime) / 1000), // 秒
      accountStats: blasterState.messagesSentPerAccount,
      results: blasterState.results,
      config: {
        messageContent: blasterState.config.messageContent,
        mediaUrl: blasterState.config.mediaUrl ? 'Yes' : 'No',
        buttonItems: blasterState.config.buttonItems?.length || 0,
        listMenuItems: blasterState.config.listMenuItems?.length || 0
      },
      createdAt: new Date().toISOString()
    };
    
    // 保存到文件
    const reportFile = path.join(reportsDir, `${blasterState.campaignId}.json`);
    fs.writeFileSync(reportFile, JSON.stringify(reportData, null, 2), 'utf-8');
    
    console.log(` Campaign 报告已保存: ${reportFile}`);
    
    // 同时保存到总索引
    const indexFile = path.join(reportsDir, 'index.json');
    let reports = [];
    if (fs.existsSync(indexFile)) {
      reports = JSON.parse(fs.readFileSync(indexFile, 'utf-8'));
    }
    
    // 添加到列表（最新的在前）
    reports.unshift({
      id: reportData.id,
      name: reportData.name,
      messageType: reportData.messageType,
      instance: reportData.instance,
      numbers: reportData.numbers,
      totalSent: reportData.totalSent,
      totalFailed: reportData.totalFailed,
      status: reportData.status,
      schedule: reportData.schedule,
      createdAt: reportData.createdAt
    });
    
    // 限制最多保存1000条索引
    if (reports.length > 1000) {
      reports = reports.slice(0, 1000);
    }
    
    fs.writeFileSync(indexFile, JSON.stringify(reports, null, 2), 'utf-8');
    
    console.log(` 报告索引已更新，当前共 ${reports.length} 条报告`);
  } catch (error) {
    console.error(' 保存 Campaign 报告失败:', error);
  }
}

/**
 * 发送群发状态到前端
 */
function sendBlasterStatus(status, message, data = {}) {
  const mainWindow = getMainWindow();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('blaster-status', {
      status,
      message,
      ...data,
      timestamp: new Date().toISOString()
    });
  }
}

/**
 * 停止群发
 */
function stopBlaster() {
  console.log('\n⏹ 停止群发任务...');
  blasterState.stopRequested = true;
  blasterState.isRunning = false;
  
  const totalContacts = blasterState.contacts.length;
  const totalProcessed = blasterState.totalMessagesSent + blasterState.totalFailed;
  const progress = totalContacts > 0 ? Math.round((totalProcessed / totalContacts) * 100) : 100;
  
  sendBlasterStatus('stopped', '任务已停止', {
    totalSent: blasterState.totalMessagesSent,
    totalFailed: blasterState.totalFailed,
    progress: progress,  // 🔥 显示当前进度
    accountStats: blasterState.messagesSentPerAccount
  });
  
  console.log(' ✅ 已发送停止状态到前端');
}

/**
 * 睡眠函数
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * 打开Excel预览窗口
 */
function openExcelPreview(fileBuffer) {
  if (!fileBuffer) throw new Error('文件内容为空');
  const workbook = new ExcelJS.Workbook();
  return workbook.xlsx.load(fileBuffer).then(() => {
    const sheets = [];
    workbook.eachSheet((worksheet, sheetId) => {
      const rows = [];
      worksheet.eachRow((row) => {
        const arr = [];
        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          let v = cell && cell.value;
          if (v && typeof v === 'object') {
            if (v.text) v = v.text;
            else if (v.richText) v = v.richText.map(rt => rt.text).join('');
            else if (v.result) v = v.result;
          }
          if (v == null) v = '';
          arr[colNumber - 1] = String(v);
        });
        rows.push(arr);
      });
      const colCount = rows.reduce((max, r) => Math.max(max, r.length), 0);
      sheets.push({ name: worksheet.name || `Sheet${sheetId}`, rows, colCount });
    });

    lastExcelData = { sheets };

    excelViewerWindow = new BrowserWindow({
      width: 900,
      height: 640,
      minWidth: 700,
      minHeight: 500,
      title: 'Excel 预览',
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    excelViewerWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': ["default-src 'self' 'unsafe-inline' 'unsafe-eval' https: data: blob:"]
        }
      });
    });

    excelViewerWindow.on('closed', () => {
      excelViewerWindow = null;
    });

    excelViewerWindow.loadFile(path.join(__dirname, '..', '..', 'src', 'html', 'excel-preview.html'));

    excelViewerWindow.webContents.on('did-finish-load', () => {
      const previewSheets = (lastExcelData.sheets || []).map(s => ({
        name: s.name,
        colCount: s.colCount,
        rows: s.rows
      }));
      excelViewerWindow.webContents.send('excel-data', { sheets: previewSheets });
    });
  });
}

/**
 * 注册 Blaster 相关的 IPC 处理器
 */
function registerBlasterHandlers() {
  // ❌ 已移除：阿里云 API 相关处理器（备份在 备份文件/阿里云API/ 目录）
  /*
  ipcMain.handle('aliyun-api-update-config', async (event, config) => { ... });
  ipcMain.handle('aliyun-api-test-connection', async () => { ... });
  ipcMain.handle('aliyun-api-verify-single', async (event, phoneNumber) => { ... });
  ipcMain.handle('aliyun-api-verify-batch', async (event, phoneNumbers) => { ... });
  */
  
  // 调试信息监听
  ipcMain.on('blaster-debug', (event, data) => {
    console.log(' [PRELOAD调试]', data.message);
  });
  
  // 启动群发
  ipcMain.handle('blaster-start', async (event, config) => {
    console.log('\n 收到 blaster-start 请求');
    
    if (blasterState.isRunning) {
      console.log(' 群发任务已在运行中');
      return { success: false, message: '群发任务已在运行中' };
    }
    
    try {
      // ✅ 使用 await 等待异步执行，但不阻塞返回
      runBlaster(config).catch(error => {
        console.error(' 群发任务执行错误:', error);
        sendBlasterStatus('error', '发送失败: ' + error.message);
        blasterState.isRunning = false;
      });
      
      console.log(' 群发任务已启动（异步执行中）');
      return { success: true, message: '群发任务已启动' };
    } catch (error) {
      console.error(' 启动群发任务失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 停止群发
  ipcMain.handle('blaster-stop', async () => {
    stopBlaster();
    return { success: true, message: '群发任务已停止' };
  });

  // 获取群发状态
  ipcMain.handle('blaster-get-status', async () => {
    return {
      success: true,
      isRunning: blasterState.isRunning,
      totalSent: blasterState.totalMessagesSent,
      accountStats: blasterState.messagesSentPerAccount,
      progress: blasterState.contacts.length > 0 
        ? Math.round(blasterState.currentContactIndex / blasterState.contacts.length * 100)
        : 0
    };
  });

  // 打开Excel预览
  ipcMain.handle('blaster-contact-open-excel', async (event, fileBuffer) => {
    try {
      await openExcelPreview(fileBuffer);
      return { success: true };
    } catch (error) {
      console.error('打开 Excel 预览失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 兼容使用 send 的情况
  ipcMain.on('blaster-contact-open-excel', async (event, fileBuffer) => {
    try {
      await openExcelPreview(fileBuffer);
      event.reply('blaster-contact-open-excel-result', { success: true });
    } catch (error) {
      console.error('打开 Excel 预览失败:', error);
      event.reply('blaster-contact-open-excel-result', { success: false, message: error.message });
    }
  });

  // 接收选择并转发联系人
  ipcMain.on('blaster-contact-selection', (event, { sheetIndex, columnIndex }) => {
    try {
      if (!lastExcelData || !Array.isArray(lastExcelData.sheets)) return;
      const sheet = lastExcelData.sheets[Number(sheetIndex) || 0];
      if (!sheet) return;

      const contacts = (sheet.rows || [])
        .map(row => {
          const v = row && row[Number(columnIndex) || 0];
          return v == null ? '' : String(v);
        })
        .map(s => s.trim())
        .filter(Boolean);

      const mainWindow = getMainWindow();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('blaster-contact-data', {
          sheetName: sheet.name,
          columnIndex: Number(columnIndex) || 0,
          count: contacts.length,
          contacts
        });
      }
    } catch (error) {
      console.error('处理联系人选择失败:', error);
    }
  });

  // 加载 Campaign 报告列表
  ipcMain.handle('load-campaign-reports', async () => {
    try {
      const fs = require('fs');
      const path = require('path');
      const { app } = require('electron');
      
      const reportsDir = path.join(app.getPath('userData'), 'reports');
      const indexFile = path.join(reportsDir, 'index.json');
      
      if (!fs.existsSync(indexFile)) {
        return { success: true, reports: [] };
      }
      
      const reports = JSON.parse(fs.readFileSync(indexFile, 'utf-8'));
      return { success: true, reports: reports };
    } catch (error) {
      console.error('加载 Campaign 报告失败:', error);
      return { success: false, message: error.message, reports: [] };
    }
  });

  // 加载单个 Campaign 报告详情
  ipcMain.handle('load-campaign-report-detail', async (event, campaignId) => {
    try {
      const fs = require('fs');
      const path = require('path');
      const { app } = require('electron');
      
      const reportsDir = path.join(app.getPath('userData'), 'reports');
      const reportFile = path.join(reportsDir, `${campaignId}.json`);
      
      if (!fs.existsSync(reportFile)) {
        return { success: false, message: '报告不存在' };
      }
      
      const reportData = JSON.parse(fs.readFileSync(reportFile, 'utf-8'));
      return { success: true, report: reportData };
    } catch (error) {
      console.error('加载 Campaign 报告详情失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 删除 Campaign 报告
  ipcMain.handle('delete-campaign-report', async (event, campaignId) => {
    try {
      const fs = require('fs');
      const path = require('path');
      const { app } = require('electron');
      
      const reportsDir = path.join(app.getPath('userData'), 'reports');
      const reportFile = path.join(reportsDir, `${campaignId}.json`);
      const indexFile = path.join(reportsDir, 'index.json');
      
      // 删除报告文件
      if (fs.existsSync(reportFile)) {
        fs.unlinkSync(reportFile);
      }
      
      // 从索引中删除
      if (fs.existsSync(indexFile)) {
        let reports = JSON.parse(fs.readFileSync(indexFile, 'utf-8'));
        reports = reports.filter(r => r.id !== campaignId);
        fs.writeFileSync(indexFile, JSON.stringify(reports, null, 2), 'utf-8');
      }
      
      return { success: true, message: '报告已删除' };
    } catch (error) {
      console.error('删除 Campaign 报告失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 清空所有 Campaign 报告
  ipcMain.handle('clear-all-campaign-reports', async () => {
    try {
      const fs = require('fs');
      const path = require('path');
      const { app } = require('electron');
      
      const reportsDir = path.join(app.getPath('userData'), 'reports');
      
      if (fs.existsSync(reportsDir)) {
        // 读取所有.json文件并删除
        const files = fs.readdirSync(reportsDir);
        files.forEach(file => {
          if (file.endsWith('.json')) {
            fs.unlinkSync(path.join(reportsDir, file));
          }
        });
      }
      
      return { success: true, message: '所有报告已清空' };
    } catch (error) {
      console.error('清空 Campaign 报告失败:', error);
      return { success: false, message: error.message };
    }
  });

  console.log(' Blaster群发系统IPC处理器已注册');
}

// ❌ 已移除：阿里云 API 初始化函数（备份在 备份文件/阿里云API/ 目录）
/*
function initializeAliyunApi(settings) {
  if (settings && settings.settings && settings.settings.aliyunApi) {
    aliyunApi.updateConfig(settings.settings.aliyunApi);
    console.log('[Blaster] 阿里云 API 配置已加载');
  }
}
*/

module.exports = {
  registerBlasterHandlers
  // initializeAliyunApi - 已移除
};

