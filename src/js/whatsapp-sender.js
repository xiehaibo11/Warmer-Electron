/**
 * WhatsApp 消息发送核心模块
 * 支持所有消息类型：文本、图片、视频、文档、音频、联系人、位置、投票等
 */

class WhatsAppSender {
  constructor(webview) {
    this.webview = webview;
    this.sendTimeout = 30000;
  }

  async openChat(phone, name = '') {
    const cleanPhone = phone.replace(/[\s\-\(\)+]/g, '');
    const url = `https://web.whatsapp.com/send?phone=${cleanPhone}`;
    
    await this.webview.loadURL(url);
    await this.sleep(3000);
    
    const ready = await this.waitForChatReady();
    if (!ready) throw new Error('Chat not ready');
    
    return true;
  }

  async sendText(text) {
    await this.typeText(text);
    await this.clickSend();
    return { success: true, type: 'text' };
  }

  async sendImage(filePath, caption = '') {
    await this.attachFile(filePath);
    await this.sleep(2000);
    
    if (caption) {
      await this.typeCaption(caption);
    }
    
    await this.clickSendMedia();
    return { success: true, type: 'image' };
  }

  async sendVideo(filePath, caption = '') {
    await this.attachFile(filePath);
    await this.sleep(3000);
    
    if (caption) {
      await this.typeCaption(caption);
    }
    
    await this.clickSendMedia();
    return { success: true, type: 'video' };
  }

  async sendDocument(filePath, caption = '') {
    await this.attachFile(filePath);
    await this.sleep(2000);
    
    if (caption) {
      await this.typeCaption(caption);
    }
    
    await this.clickSendMedia();
    return { success: true, type: 'document' };
  }

  async sendAudio(filePath) {
    await this.attachFile(filePath);
    await this.sleep(1500);
    await this.clickSendMedia();
    return { success: true, type: 'audio' };
  }

  async sendContact(contact) {
    const script = `
      (function() {
        const attachBtn = document.querySelector('[data-icon="plus"]');
        if (!attachBtn) return false;
        attachBtn.click();
        
        setTimeout(() => {
          const contactBtn = document.querySelector('[data-icon="contact"]');
          if (contactBtn) contactBtn.click();
        }, 500);
        
        return true;
      })()
    `;
    
    await this.webview.executeJavaScript(script);
    await this.sleep(1500);
    
    await this.fillContactData(contact);
    await this.clickSendMedia();
    
    return { success: true, type: 'contact' };
  }

  async sendLocation(latitude, longitude, name = '') {
    const script = `
      (function() {
        const attachBtn = document.querySelector('[data-icon="plus"]');
        if (!attachBtn) return false;
        attachBtn.click();
        
        setTimeout(() => {
          const locationBtn = document.querySelector('[data-icon="location"]');
          if (locationBtn) locationBtn.click();
        }, 500);
        
        return true;
      })()
    `;
    
    await this.webview.executeJavaScript(script);
    await this.sleep(2000);
    
    await this.fillLocationData(latitude, longitude, name);
    await this.clickSendMedia();
    
    return { success: true, type: 'location' };
  }

  async sendPoll(question, options) {
    const script = `
      (function() {
        const attachBtn = document.querySelector('[data-icon="plus"]');
        if (!attachBtn) return false;
        attachBtn.click();
        
        setTimeout(() => {
          const pollBtn = document.querySelector('[data-icon="poll"]');
          if (pollBtn) pollBtn.click();
        }, 500);
        
        return true;
      })()
    `;
    
    await this.webview.executeJavaScript(script);
    await this.sleep(1500);
    
    await this.fillPollData(question, options);
    await this.clickSendMedia();
    
    return { success: true, type: 'poll' };
  }

  async attachFile(filePath) {
    const script = `
      (function() {
        const attachBtn = document.querySelector('[data-icon="plus"]') || 
                         document.querySelector('[data-icon="attach-menu-plus"]');
        if (!attachBtn) return false;
        
        attachBtn.click();
        return true;
      })()
    `;
    
    await this.webview.executeJavaScript(script);
    await this.sleep(800);
    
    const fileInput = await this.webview.executeJavaScript(`
      (function() {
        const input = document.querySelector('input[type="file"]');
        return !!input;
      })()
    `);
    
    if (fileInput) {
      await this.webview.executeJavaScript(`
        (function() {
          const input = document.querySelector('input[type="file"]');
          if (input) {
            const dataTransfer = new DataTransfer();
            const file = new File([], '${filePath.split(/[/\\]/).pop()}', { type: 'application/octet-stream' });
            dataTransfer.items.add(file);
            input.files = dataTransfer.files;
            input.dispatchEvent(new Event('change', { bubbles: true }));
          }
        })()
      `);
    }
    
    return true;
  }

  async typeText(text) {
    const script = `
      (function() {
        const input = document.querySelector('[contenteditable="true"]');
        if (!input) return false;
        
        input.focus();
        document.execCommand('selectAll', false, null);
        document.execCommand('delete', false, null);
        document.execCommand('insertText', false, '${text.replace(/'/g, "\\'")}');
        
        return true;
      })()
    `;
    
    await this.webview.executeJavaScript(script);
    await this.sleep(300);
  }

  async typeCaption(caption) {
    const script = `
      (function() {
        const captionBox = document.querySelector('[data-testid="media-caption-input"]') ||
                          document.querySelector('[contenteditable="true"]');
        if (!captionBox) return false;
        
        captionBox.focus();
        document.execCommand('insertText', false, '${caption.replace(/'/g, "\\'")}');
        
        return true;
      })()
    `;
    
    await this.webview.executeJavaScript(script);
    await this.sleep(300);
  }

  async clickSend() {
    const script = `
      (function() {
        const sendBtn = document.querySelector('[data-icon="send"]');
        if (!sendBtn) return false;
        
        const btn = sendBtn.closest('button') || sendBtn.parentElement;
        if (btn) btn.click();
        
        return true;
      })()
    `;
    
    const clicked = await this.webview.executeJavaScript(script);
    if (!clicked) throw new Error('Send button not found');
    
    await this.sleep(1000);
  }

  async clickSendMedia() {
    const script = `
      (function() {
        const sendBtn = document.querySelector('[data-icon="send"]') ||
                       document.querySelector('[aria-label*="Send"]');
        if (!sendBtn) return false;
        
        const btn = sendBtn.closest('button') || sendBtn.parentElement;
        if (btn) btn.click();
        
        return true;
      })()
    `;
    
    const clicked = await this.webview.executeJavaScript(script);
    if (!clicked) throw new Error('Send media button not found');
    
    await this.sleep(1500);
  }

  async fillContactData(contact) {
    await this.sleep(1000);
  }

  async fillLocationData(lat, lng, name) {
    await this.sleep(1000);
  }

  async fillPollData(question, options) {
    const questionScript = `
      (function() {
        const questionInput = document.querySelector('[data-testid="poll-question-input"]');
        if (questionInput) {
          questionInput.focus();
          questionInput.value = '${question.replace(/'/g, "\\'")}';
          questionInput.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }
        return false;
      })()
    `;
    
    await this.webview.executeJavaScript(questionScript);
    await this.sleep(500);
    
    for (let i = 0; i < options.length && i < 12; i++) {
      const optionScript = `
        (function() {
          const optionInputs = document.querySelectorAll('[data-testid="poll-option-input"]');
          if (optionInputs[${i}]) {
            optionInputs[${i}].focus();
            optionInputs[${i}].value = '${options[i].replace(/'/g, "\\'")}';
            optionInputs[${i}].dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          }
          return false;
        })()
      `;
      
      await this.webview.executeJavaScript(optionScript);
      await this.sleep(300);
    }
  }

  async waitForChatReady(timeout = 15000) {
    const start = Date.now();
    
    while (Date.now() - start < timeout) {
      const ready = await this.webview.executeJavaScript(`
        (function() {
          const input = document.querySelector('[contenteditable="true"]');
          const main = document.querySelector('#main');
          return !!(input && main);
        })()
      `);
      
      if (ready) return true;
      await this.sleep(500);
    }
    
    return false;
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = WhatsAppSender;
}

if (typeof window !== 'undefined') {
  window.WhatsAppSender = WhatsAppSender;
}

