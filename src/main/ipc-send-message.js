/**
 * Send Message IPC处理器
 * 实现单条消息发送，带WhatsApp号码验证
 */

const { ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { getWebviews } = require('./conversations');

// 发送记录存储
const sendResults = [];
const MAX_RESULTS = 1000; // 最多保存1000条记录

/**
 * 注册 Send Message IPC 处理器
 */
function registerSendMessageHandlers(mainWindow) {
  console.log('[IPC-SendMessage] 注册 Send Message 处理器...');
  
  /**
   * 发送单条消息（带号码验证）
   * 
   * @param {Object} data
   * @param {string} data.phoneNumber - 电话号码
   * @param {string} data.message - 消息内容
   * @param {string} data.messageType - 消息类型（默认: Text）
   * @param {string} data.accountId - 使用的账号ID
   */
  ipcMain.handle('send-message-with-validation', async (event, data) => {
    const { phoneNumber, message, messageType = 'Text', accountId } = data;
    
    console.log(`\n========== Send Message ==========`);
    console.log(`号码: ${phoneNumber}`);
    console.log(`账号: ${accountId}`);
    console.log(`消息类型: ${messageType}`);
    console.log(`消息内容: ${message?.substring(0, 50)}...`);
    
    try {
      // 验证参数
      if (!phoneNumber) {
        throw new Error('缺少电话号码');
      }
      
      if (!message) {
        throw new Error('缺少消息内容');
      }
      
      if (!accountId) {
        throw new Error('缺少账号ID');
      }
      
      // 获取对应账号的 webview
      const webview = getWebviewByAccountId(mainWindow, accountId);
      
      if (!webview) {
        throw new Error(`未找到账号 ${accountId} 的 webview`);
      }
      
      // 创建响应通道
      const responseChannel = `send-message-response-${Date.now()}-${Math.random()}`;
      
      // 构建发送数据
      const sendData = {
        type: messageType,
        text: message
      };
      
      // 发送验证和发送请求到 preload
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          ipcMain.removeListener(responseChannel, handler);
          console.log(`[Send Message] ⏱️ 超时: ${phoneNumber}`);
          
          const result = {
            success: false,
            error: '操作超时',
            phoneNumber,
            registered: false,
            messageSent: false,
            timestamp: new Date().toISOString()
          };
          
          // 保存失败记录
          saveResult(result);
          
          reject(new Error('操作超时'));
        }, 60000); // 60秒超时
        
        const handler = (event, result) => {
          clearTimeout(timeout);
          ipcMain.removeListener(responseChannel, handler);
          
          console.log(`[Send Message] 结果:`, result);
          
          // 增强结果数据
          const fullResult = {
            ...result,
            phoneNumber,
            accountId,
            messageType,
            timestamp: new Date().toISOString()
          };
          
          // 保存结果
          saveResult(fullResult);
          
          if (result.success) {
            console.log(`✅ 消息发送成功: ${phoneNumber}`);
            resolve(fullResult);
          } else {
            console.log(`❌ 发送失败: ${phoneNumber} - ${result.error}`);
            resolve(fullResult); // 仍然 resolve，但 success=false
          }
        };
        
        ipcMain.once(responseChannel, handler);
        
        // 发送到 webview
        try {
          webview.send('wa-verify-and-send', {
            phoneNumber,
            sendData,
            responseChannel
          });
          
          console.log(`[Send Message] ✅ 已发送验证请求到 webview`);
        } catch (error) {
          clearTimeout(timeout);
          ipcMain.removeListener(responseChannel, handler);
          console.error(`[Send Message] ❌ 发送到 webview 失败:`, error);
          
          const result = {
            success: false,
            error: error.message,
            phoneNumber,
            registered: false,
            messageSent: false,
            timestamp: new Date().toISOString()
          };
          
          saveResult(result);
          
          reject(error);
        }
      });
      
    } catch (error) {
      console.error(`[Send Message] ❌ 错误:`, error);
      
      const result = {
        success: false,
        error: error.message,
        phoneNumber,
        accountId,
        messageType,
        registered: false,
        messageSent: false,
        timestamp: new Date().toISOString()
      };
      
      saveResult(result);
      
      return result;
    } finally {
      console.log(`==================================\n`);
    }
  });
  
  /**
   * 批量发送消息（带验证）
   */
  ipcMain.handle('send-messages-batch', async (event, data) => {
    const { phoneNumbers, message, messageType = 'Text', accountId, delay = 5000 } = data;
    
    console.log(`\n========== Batch Send Messages ==========`);
    console.log(`号码数量: ${phoneNumbers?.length || 0}`);
    console.log(`账号: ${accountId}`);
    console.log(`消息类型: ${messageType}`);
    console.log(`延迟: ${delay}ms`);
    
    if (!phoneNumbers || phoneNumbers.length === 0) {
      return {
        success: false,
        error: '没有电话号码'
      };
    }
    
    const results = [];
    
    for (let i = 0; i < phoneNumbers.length; i++) {
      const phoneNumber = phoneNumbers[i];
      
      console.log(`\n[${i+1}/${phoneNumbers.length}] 处理号码: ${phoneNumber}`);
      
      try {
        const result = await ipcMain.invokeHandler('send-message-with-validation', {
          phoneNumber,
          message,
          messageType,
          accountId
        });
        
        results.push(result);
        
        // 延迟（除了最后一条）
        if (i < phoneNumbers.length - 1) {
          console.log(`⏳ 等待 ${delay}ms...`);
          await new Promise(r => setTimeout(r, delay));
        }
        
      } catch (error) {
        console.error(`❌ 处理号码 ${phoneNumber} 失败:`, error);
        results.push({
          success: false,
          error: error.message,
          phoneNumber,
          registered: false,
          messageSent: false
        });
      }
    }
    
    // 统计
    const successful = results.filter(r => r.success && r.messageSent).length;
    const unregistered = results.filter(r => !r.registered).length;
    const failed = results.filter(r => !r.success || !r.messageSent).length;
    
    console.log(`\n========== Batch Send 完成 ==========`);
    console.log(`✅ 成功发送: ${successful}`);
    console.log(`❌ 未注册: ${unregistered}`);
    console.log(`⚠️ 失败: ${failed}`);
    console.log(`======================================\n`);
    
    return {
      success: true,
      results,
      summary: {
        total: phoneNumbers.length,
        successful,
        unregistered,
        failed
      }
    };
  });
  
  /**
   * 获取发送结果历史
   */
  ipcMain.handle('get-send-results', async (event, options = {}) => {
    const { limit = 100, offset = 0, filter } = options;
    
    let filtered = [...sendResults];
    
    // 过滤
    if (filter) {
      if (filter.success !== undefined) {
        filtered = filtered.filter(r => r.success === filter.success);
      }
      if (filter.registered !== undefined) {
        filtered = filtered.filter(r => r.registered === filter.registered);
      }
      if (filter.phoneNumber) {
        filtered = filtered.filter(r => r.phoneNumber?.includes(filter.phoneNumber));
      }
    }
    
    // 分页
    const total = filtered.length;
    const results = filtered.slice(offset, offset + limit);
    
    return {
      success: true,
      results,
      total,
      offset,
      limit
    };
  });
  
  /**
   * 清空发送结果历史
   */
  ipcMain.handle('clear-send-results', async () => {
    sendResults.length = 0;
    console.log('[Send Message] 已清空发送结果历史');
    return { success: true };
  });
  
  /**
   * 导出发送结果为 CSV
   */
  ipcMain.handle('export-send-results-csv', async (event, filePath) => {
    try {
      if (!filePath) {
        // 默认路径
        const { app } = require('electron');
        const defaultPath = path.join(app.getPath('desktop'), `send-results-${Date.now()}.csv`);
        filePath = defaultPath;
      }
      
      // 构建 CSV 内容
      const headers = ['时间', '号码', '是否注册', '是否发送', '结果', '错误信息'];
      const rows = sendResults.map(r => [
        r.timestamp || '',
        r.phoneNumber || '',
        r.registered ? '是' : '否',
        r.messageSent ? '是' : '否',
        r.success ? '成功' : '失败',
        r.error || ''
      ]);
      
      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
      ].join('\n');
      
      // 写入文件
      fs.writeFileSync(filePath, '\uFEFF' + csvContent, 'utf-8'); // 添加 BOM 以支持 Excel
      
      console.log(`[Send Message] ✅ 导出结果到: ${filePath}`);
      
      return {
        success: true,
        filePath,
        count: sendResults.length
      };
      
    } catch (error) {
      console.error('[Send Message] ❌ 导出失败:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });
  
  console.log('[IPC-SendMessage] ✅ Send Message 处理器已注册');
}

/**
 * 保存发送结果
 */
function saveResult(result) {
  sendResults.unshift(result); // 添加到开头
  
  // 限制数量
  if (sendResults.length > MAX_RESULTS) {
    sendResults.pop();
  }
}

/**
 * 根据账号ID获取对应的 webview
 */
function getWebviewByAccountId(mainWindow, accountId) {
  try {
    const webviews = getWebviews();
    
    // 直接从 webviews 对象中获取
    const webview = webviews[accountId];
    
    if (webview) {
      console.log(`[Send Message] ✅ 找到账号 ${accountId} 的 webview`);
      return webview;
    } else {
      console.log(`[Send Message] ❌ 未找到账号 ${accountId} 的 webview`);
      console.log(`[Send Message] 可用的 webview ID: ${Object.keys(webviews).join(', ')}`);
      return null;
    }
  } catch (error) {
    console.error('[Send Message] 获取 webview 失败:', error);
    return null;
  }
}

module.exports = {
  registerSendMessageHandlers
};

