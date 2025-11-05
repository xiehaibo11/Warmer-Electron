/**
 * 对话系统（养号对话自动回复）
 */

const { ipcMain, webContents } = require('electron');
const { loadSettings } = require('./settings');

// WebView 映射表
const webviews = {};
// 账号配对映射
const accountPairs = new Map();
// 对话状态
let conversationStarted = false;
let expectedWebviewCount = 0;

/**
 * 初始化账号配对关系
 */
function initializeAccountPairs() {
  const accountIds = Object.keys(webviews);
  console.log(`\n========== 初始化账号配对 ==========`);
  console.log(`可用账号: [${accountIds.join(', ')}]`);
  
  accountPairs.clear();
  
  for (let i = 0; i < accountIds.length; i += 2) {
    if (i + 1 < accountIds.length) {
      const account1 = accountIds[i];
      const account2 = accountIds[i + 1];
      
      accountPairs.set(account1, account2);
      accountPairs.set(account2, account1);
      
      console.log(` 配对成功: ${account1} ↔ ${account2}`);
    } else {
      console.log(` 账号 ${accountIds[i]} 没有配对对象（奇数个账号）`);
    }
  }
  
  console.log(`配对完成，共 ${accountPairs.size / 2} 对账号`);
  console.log(`=====================================\n`);
}

/**
 * 主动发起对话
 */
function startConversation(fromAccountId, toAccountId, message) {
  console.log(`\n ========== 发起对话 ==========`);
  console.log(`发送方: ${fromAccountId}`);
  console.log(`接收方: ${toAccountId}`);
  console.log(`消息内容: "${message}"`);
  
  const fromWebview = webviews[fromAccountId];
  
  if (!fromWebview || fromWebview.isDestroyed()) {
    console.error(` 发送方 WebView ${fromAccountId} 不可用或已销毁`);
    return false;
  }
  
  if (!webviews[toAccountId]) {
    console.error(` 接收方账号 ${toAccountId} 不存在`);
    return false;
  }
  
  fromWebview.send('wa-send-message', { text: message });
  console.log(` 消息已发送: ${fromAccountId} -> ${toAccountId}`);
  console.log(`=====================================\n`);
  
  return true;
}

/**
 * 自动启动第一轮对话
 */
function autoStartConversations() {
  if (conversationStarted) {
    console.log(` 对话已经启动过了，跳过`);
    return;
  }
  
 console.log(`\n ========== 自动启动对话 ==========`); 
  
  const accountIds = Object.keys(webviews);
  if (accountIds.length < 2) {
    console.log(` 账号数量不足（${accountIds.length}），需要至少2个账号才能启动对话`);
    return;
  }
  
  initializeAccountPairs();
  
  const processedPairs = new Set();
  
  for (const [account1, account2] of accountPairs.entries()) {
    const pairKey = [account1, account2].sort().join('-');
    if (processedPairs.has(pairKey)) {
      continue;
    }
    processedPairs.add(pairKey);
    
    const isAccount1First = Math.random() > 0.5;
    const fromAccount = isAccount1First ? account1 : account2;
    const toAccount = isAccount1First ? account2 : account1;
    
    const firstMessages = [
      "你好！今天天气不错呢 😊",
      "嗨，最近怎么样？",
      "早上好！有什么新鲜事吗？",
      "你好，想聊聊天吗？",
      "Hi，今天过得怎么样？",
      "你好！刚刚想到你了 😄"
    ];
    
    const randomMessage = firstMessages[Math.floor(Math.random() * firstMessages.length)];
    const delay = Math.floor(Math.random() * 3000) + 1000;
    
    setTimeout(() => {
      startConversation(fromAccount, toAccount, randomMessage);
    }, delay);
  }
  
  conversationStarted = true;
  console.log(` 所有对话已安排启动`);
  console.log(`=====================================\n`);
}

/**
 * 检查并启动对话
 */
function checkAndStartConversations() {
  const currentCount = Object.keys(webviews).length;
  
  if (expectedWebviewCount === 0) {
    setTimeout(() => {
      const settings = loadSettings();
      expectedWebviewCount = settings.accounts.length;
      console.log(`[MAIN] 设置期望 WebView 数量: ${expectedWebviewCount}`);
      checkAndStartConversations();
    }, 1000);
    return;
  }
  
  console.log(`[MAIN] WebView 注册进度: ${currentCount}/${expectedWebviewCount}`);
  
  if (currentCount >= expectedWebviewCount && currentCount >= 2) {
    console.log(`[MAIN] 所有 WebView 已注册完成，等待用户点击 START 按钮...`);
  }
}

/**
 * 清理已销毁的 WebView 引用
 */
function cleanupWebviews() {
  Object.keys(webviews).forEach(accountId => {
    const wc = webviews[accountId];
    if (!wc || wc.isDestroyed()) {
      console.log(`[MAIN] 清理已销毁的 WebView: ${accountId}`);
      delete webviews[accountId];
    }
  });
}

/**
 * 注册对话相关的 IPC 处理器
 */
function registerConversationHandlers() {
  // 注册 WebView
  ipcMain.on('register-webview', (event, { accountId, wcId }) => {
    let webviewContents = null;
    
    if (wcId) {
      webviewContents = webContents.fromId(wcId);
      console.log(`[MAIN] 通过 wcId ${wcId} 获取 WebView webContents`);
    } else {
      webviewContents = event.sender;
      console.log(`[MAIN] 使用 event.sender 作为 WebView webContents`);
    }
    
    if (webviewContents && !webviewContents.isDestroyed()) {
      webviews[accountId] = webviewContents;
      console.log(`[MAIN] 注册 WebView: ${accountId}`);
      console.log(`[MAIN] 当前已注册的 WebView 数量: ${Object.keys(webviews).length}`);
      checkAndStartConversations();
    } else {
      console.error(`[MAIN] 无法获取有效的 WebView webContents for ${accountId}`);
    }
  });

  // 手动启动对话
  ipcMain.handle('start-conversations', async () => {
    try {
      console.log(`\n ========== 手动启动对话 ==========`);
      
      const accountIds = Object.keys(webviews);
      if (accountIds.length < 2) {
        const message = `账号数量不足（${accountIds.length}），需要至少2个账号才能启动对话`;
        console.log(` ${message}`);
        return { success: false, message };
      }
      
      conversationStarted = false;
      autoStartConversations();
      
      console.log(` 对话启动请求已处理`);
      console.log(`=====================================\n`);
      
      return { success: true, message: `已为 ${accountIds.length} 个账号启动对话` };
    } catch (error) {
      console.error('启动对话失败:', error);
      return { success: false, message: error.message };
    }
  });

  // 获取对话状态
  ipcMain.handle('get-conversation-status', async () => {
    const accountIds = Object.keys(webviews);
    const pairCount = accountPairs.size / 2;
    
    return {
      conversationStarted,
      webviewCount: accountIds.length,
      expectedWebviewCount,
      pairCount,
      accountIds
    };
  });

  // 启动自动对话
  ipcMain.handle('start-auto-conversations', async () => {
    const currentCount = Object.keys(webviews).length;
    
    if (currentCount < 2) {
      console.log(`[MAIN] WebView 数量不足，当前: ${currentCount}，需要至少 2 个`);
      return { success: false, message: 'WebView 数量不足，需要至少 2 个账号' };
    }
    
    console.log(`[MAIN] 用户点击 START，开始启动养号对话...`);
    
    try {
      autoStartConversations();
      return { success: true, message: '养号对话已启动' };
    } catch (error) {
      console.error(`[MAIN] 启动养号对话失败:`, error);
      return { success: false, message: '启动养号对话失败: ' + error.message };
    }
  });

  // 接收消息并自动回复
  ipcMain.on('wa-message-received', (event, { from, text }) => {
    console.log(`\n ========== 收到消息 ==========`);
    console.log(`发送方: ${from}`);
    console.log(`消息内容: "${text}"`);
    
    const targetId = accountPairs.get(from);
    
    if (!targetId) {
      console.log(` 账号 ${from} 没有配对的目标账号`);
      console.log(`=====================================\n`);
      return;
    }
    
    console.log(` 配对目标: ${targetId}`);
    
    const targetWc = webviews[targetId];
    if (!targetWc || targetWc.isDestroyed()) {
      console.log(` 目标 WebView ${targetId} 不可用或已销毁`);
      delete webviews[targetId];
      console.log(`=====================================\n`);
      return;
    }
    
    const replyTemplates = [
      `收到了！"${text}" 👍`,
      `好的，明白了：${text}`,
      `哈哈，你说的"${text}"很有意思`,
      `嗯嗯，关于"${text}"我也有同感`,
      `谢谢分享："${text}" 😊`,
      `有道理！"${text}"说得对`
    ];
    
    const reply = replyTemplates[Math.floor(Math.random() * replyTemplates.length)];
    const delay = 1000 + Math.floor(Math.random() * 3000);
    console.log(` 将在 ${delay}ms 后回复: "${reply}"`);
    
    setTimeout(() => {
      targetWc.send('wa-send-message', { text: reply });
      console.log(` 回复已发送: ${from} -> ${targetId}`);
      console.log(` 回复内容: "${reply}"`);
      console.log(`=====================================\n`);
    }, delay);
  });

  // 定期清理
  setInterval(cleanupWebviews, 30000);

  console.log(' 对话系统IPC处理器已注册');
}

/**
 * 获取 webviews（供其他模块使用）
 */
function getWebviews() {
  return webviews;
}

module.exports = {
  registerConversationHandlers,
  getWebviews
};

