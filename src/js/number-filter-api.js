/**
 * Number Filter API
 * 用于主窗口的号码过滤API
 * 由于主窗口使用 nodeIntegration: true，可以直接使用 ipcRenderer
 */

const { ipcRenderer } = require('electron');

window.electronAPI = {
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
};

console.log('[Number Filter API] API initialized and available at window.electronAPI');

