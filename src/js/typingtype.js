"use strict";

// typingtype.js
// 在 WebView 页面中以“仿真人输入”的方式逐字输入文本，并可选择在完成后发送（按回车或点击发送按钮）
// 设计为挂载到 window.TypingType 以减少模块依赖，在 renderer 环境中通过 webview.executeJavaScript 注入到页面执行

(function attachTypingType(){
  if (typeof window === 'undefined') return;
  if (window.TypingType && typeof window.TypingType.typeAndSendInWebview === 'function') return;

  /**
   * 对传入文本做安全转义，使用 JSON.stringify 保证内容在注入脚本中可用
   */
  function toJsonLiteral(value) {
    try { return JSON.stringify(value); } catch { return '""'; }
  }

  /**
   * 生成在页面中执行的打字脚本（逐字输入，随机延迟）
   * @param {string} text 输入的文本
   * @param {object} opts 选项
   * @returns {string} 可在 webview.executeJavaScript 执行的脚本文本
   */
  function buildTypingScript(text, opts) {
    const textJson = toJsonLiteral(text);
    const optsJson = toJsonLiteral({
      minDelayMs: typeof opts?.minDelayMs === 'number' ? opts.minDelayMs : 40,
      maxDelayMs: typeof opts?.maxDelayMs === 'number' ? opts.maxDelayMs : 150,
      clearFirst: !!opts?.clearFirst,
      sendOnComplete: !!opts?.sendOnComplete,
      newlineAtEnd: !!opts?.newlineAtEnd,
    });

    return `
      (async function(){
        try {
          const opts = ${optsJson};
          const sleep = (ms) => new Promise(r => setTimeout(r, ms));
          const randBetween = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
          const findComposerInput = () => {
            const scope = document.querySelector('#main');
            const list = [];
            if (scope) {
              list.push(...scope.querySelectorAll('footer div[contenteditable="true"]'));
              list.push(...scope.querySelectorAll('div[role="textbox"][contenteditable="true"]'));
              list.push(...scope.querySelectorAll('div[contenteditable="true"][data-tab]'));
            }
            list.push(...document.querySelectorAll('div[contenteditable="true"][data-tab]'));
            list.push(...document.querySelectorAll('div[role="textbox"][contenteditable="true"]'));
            list.push(...document.querySelectorAll('div[contenteditable="true"]'));
            for (const el of list) {
              try {
                const aria = (el.getAttribute('aria-label') || '').toLowerCase();
                if (aria.includes('type a message') || aria.includes('message') || aria.includes('输入消息')) return el;
                if (el.closest && el.closest('#main')) return el; // 优先使用主聊天区域的输入框
              } catch (_) {}
            }
            return list[0] || null;
          };
          const input = findComposerInput();
          if (!input) {
            // 更健壮的输入框查找：优先在 #main 区域内
            let input = document.querySelector('#main [contenteditable="true"]') || document.querySelector('[contenteditable="true"]');
            
            // 多语言 aria-label 适配（WhatsApp Web 输入框常带 aria-label）。支持英文/中文/马来语/印尼语
            if (!input) {
              const labels = ['Type a message', '输入消息', 'Taip mesej', 'Ketik pesan'];
              for (const lbl of labels) {
                input = document.querySelector('#main [contenteditable="true"][aria-label="' + lbl + '"]') || document.querySelector('[contenteditable="true"][aria-label="' + lbl + '"]');
                if (input) break;
              }
            }
            if (!input) return { success: false, error: 'input_not_found' };
          }

          // 尝试模拟用户点击输入框容器以获取焦点
          try {
            const container = input.closest('footer') || input.parentElement || input;
            container.scrollIntoView({ block: 'center' });
            ['pointerdown','pointerup'].forEach(type => {
              container.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'mouse', isPrimary: true, buttons: 1 }));
            });
            ['mousedown','mouseup','click'].forEach(type => {
              container.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, buttons: 1 }));
            });
          } catch (_) {}

          input.focus();
          
          // 可选：清空输入框
          if (opts.clearFirst) {
            input.textContent = '';
            try { input.dispatchEvent(new InputEvent('input', { bubbles: true })); } catch (e) {}
          }
          
          // 将文本拆分为字符数组（含 emoji / 多字节）
          const chars = Array.from(${textJson});
          for (let i = 0; i < chars.length; i++) {
            const ch = chars[i];
            // 使用 execCommand 插入字符（WhatsApp Web 对 contenteditable 更兼容）
            try {
              document.execCommand('insertText', false, ch);
            } catch (e) {
              // 兜底：直接追加到 textContent
              input.textContent += ch;
              try { input.dispatchEvent(new InputEvent('input', { bubbles: true })); } catch (e2) {}
            }
            // 随机延迟（仿真人输入）
            const delay = randBetween(Math.max(1, opts.minDelayMs || 30), Math.max(opts.maxDelayMs || 120, opts.minDelayMs || 30));
            await sleep(delay);
          }
          
          // 可选：在末尾添加换行
          if (opts.newlineAtEnd) {
            try {
              document.execCommand('insertText', false, '\n');
            } catch (e) {
              input.textContent += '\n';
              try { input.dispatchEvent(new InputEvent('input', { bubbles: true })); } catch (e2) {}
            }
          }
          
          // 可选：自动发送
          if (opts.sendOnComplete) {
            const findSendButton = () => {
              const span = document.querySelector('#main footer span[data-icon="send"]') || document.querySelector('span[data-icon="send"]');
              if (span) return span.closest('button') || span.closest('div[role="button"]') || span;
              // 多语言 aria-label 包含匹配，优先 #main footer（修复模板字符串为字符串拼接）
              const labels = ['Send', '发送', 'Hantar', 'Kirim', 'ส่ง', 'Gửi'];
              for (const lbl of labels) {
                const btn = document.querySelector('#main footer button[aria-label*="' + lbl + '"]') || document.querySelector('button[aria-label*="' + lbl + '"]');
                if (btn) return btn;
              }
              const candidates = Array.from(document.querySelectorAll('#main footer button, #main footer div[role="button"], button, div[role="button"]'));
              for (const c of candidates) {
                try { if (c.querySelector && c.querySelector('span[data-icon="send"]')) return c; } catch(e) {}
              }
              return null;
            };
            const sendEl = findSendButton();
            if (sendEl) {
              // 模拟真实点击序列（pointerdown/up + mousedown/up + click）
              try {
                ['pointerdown','pointerup'].forEach(type => {
                  sendEl.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'mouse', isPrimary: true, buttons: 1 }));
                });
                ['mousedown','mouseup','click'].forEach(type => {
                  sendEl.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, buttons: 1 }));
                });
              } catch(e) {
                try { sendEl.click(); } catch(e2) {}
              }
            } else {
              // 发送按钮不可用时尝试回车发送（keydown/keypress/keyup 全套）
              const evt = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true };
              try { input.dispatchEvent(new KeyboardEvent('keydown', evt)); } catch(e) {}
              try { input.dispatchEvent(new KeyboardEvent('keypress', evt)); } catch(e) {}
              try { input.dispatchEvent(new KeyboardEvent('keyup', evt)); } catch(e) {}
            }
          }
          
          return { success: true };
        } catch (err) {
          return { success: false, error: (err && err.message) || 'unknown_error' };
        }
      })();
    `;
  }

  /**
   * 在指定 webview 中执行仿真人输入（不发送）
   * @param {Electron.WebviewTag} webview
   * @param {string} text
   * @param {{minDelayMs?:number,maxDelayMs?:number,clearFirst?:boolean}} options
   */
  async function typeInWebview(webview, text, options = {}) {
    if (!webview || typeof webview.executeJavaScript !== 'function') {
      return { success: false, error: 'webview_invalid' };
    }
    // 聚焦 WebView 以提升事件接受度
    try { if (typeof webview.focus === 'function') webview.focus(); } catch (_) {}
    const script = buildTypingScript(text, { ...options, sendOnComplete: false });
    try {
      const result = await webview.executeJavaScript(script, true);
      return result;
    } catch (e) {
      return { success: false, error: (e && e.message) || 'exec_failed' };
    }
  }

  /**
   * 在指定 webview 中执行仿真人输入并发送（完成后按回车或点击发送）
   * @param {Electron.WebviewTag} webview
   * @param {string} text
   * @param {{minDelayMs?:number,maxDelayMs?:number,clearFirst?:boolean, newlineAtEnd?:boolean}} options
   */
  async function typeAndSendInWebview(webview, text, options = {}) {
    if (!webview || typeof webview.executeJavaScript !== 'function') {
      return { success: false, error: 'webview_invalid' };
    }
    // 聚焦 WebView 以提升事件接受度
    try { if (typeof webview.focus === 'function') webview.focus(); } catch (_) {}
    const script = buildTypingScript(text, { ...options, sendOnComplete: true });
    try {
      const result = await webview.executeJavaScript(script, true);
      return result;
    } catch (e) {
      return { success: false, error: (e && e.message) || 'exec_failed' };
    }
  }

  window.TypingType = {
    typeInWebview,
    typeAndSendInWebview,
  };

  console.log('[TypingType] 仿真人输入模块已挂载');
})();