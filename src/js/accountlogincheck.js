/**
 * accountlogincheck.js
 * 账号登录验证功能（WhatsApp Web）
 *
 * 用法：
 * - 在 renderer 中引入本文件后，可通过 window.AccountLoginCheck 使用：
 *   1) await AccountLoginCheck.checkWebViewLogin(webviewEl)
 *   2) const stop = AccountLoginCheck.watchLoginStatus(webviewEl, (status, detail) => { ... })
 *
 * 检测策略（尽量鲁棒，组合多选择器）：
 * - 判定“已登录”：存在聊天列表/侧边栏元素（#pane-side / data-testid="chat-list" 等），且没有二维码登录提示区。
 * - 判定“未登录”：存在二维码或明显的登录提示文案（如“扫描二维码”“Use WhatsApp on your computer”等）。
 * - 判定“加载中”：document.readyState !== 'complete' 或关键节点未渲染。
 */
(function(){
  const isWebView = (el) => el && typeof el.executeJavaScript === 'function';

  /**
   * 在 WebView 内执行脚本，返回登录相关标记
   * @param {HTMLElement} webview
   * @returns {Promise<{isReady:boolean,isLoggedIn:boolean,isLoginPrompt:boolean,markers:Object}>}
   */
  async function probeLoginMarkers(webview) {
    if (!isWebView(webview)) {
      throw new Error('必须传入 WebView 元素');
    }

    const script = `(() => {
      const markers = {};
      const q = (sel) => document.querySelector(sel);

      // 典型聊天列表/侧栏
      const chatList = q('#pane-side')
        || q('[data-testid="chat-list"]')
        || q('[data-testid="chatlist-panel"]')
        || q('[aria-label="Chat list"]')
        || q('[aria-label="聊天列表"]');

      // 典型二维码区域/登录提示
      const qr = q('[data-testid="qrcode"]')
        || q('canvas[aria-label]')
        || q('[data-testid*="login"]')
        || q('[role="button"][data-testid*="link-device"]');

      const bodyText = (document.body && document.body.innerText) || '';
      const textHints = /扫描二维码|Scan.*QR|Use WhatsApp on your computer|链接设备|Link a device/i.test(bodyText);

      const isReady = document.readyState === 'complete';
      const isLoginPrompt = !!qr || textHints;
      const isLoggedIn = !!chatList && !isLoginPrompt;

      markers.chatList = !!chatList;
      markers.qr = !!qr;
      markers.textHints = textHints;

      return { isReady, isLoggedIn, isLoginPrompt, markers };
    })();`;

    try {
      const res = await webview.executeJavaScript(script, false);
      return res || { isReady: false, isLoggedIn: false, isLoginPrompt: false, markers: {} };
    } catch (e) {
      return { isReady: false, isLoggedIn: false, isLoginPrompt: false, markers: { error: e.message } };
    }
  }

  /**
   * 计算最终状态
   * @param {{isReady:boolean,isLoggedIn:boolean,isLoginPrompt:boolean,markers:Object}} r
   * @returns {{status:'online'|'offline'|'loading'|'unknown', detail:Object}}
   */
  function deriveStatus(r){
    if (!r) return { status: 'unknown', detail: {} };
    if (!r.isReady) return { status: 'loading', detail: r.markers };
    if (r.isLoggedIn) return { status: 'online', detail: r.markers };
    if (r.isLoginPrompt) return { status: 'offline', detail: r.markers };
    return { status: 'unknown', detail: r.markers };
  }

  /**
   * 对单个 WebView 进行登录检测
   * @param {HTMLElement} webview
   * @returns {Promise<{status:string, detail:Object}>}
   */
  async function checkWebViewLogin(webview){
    const res = await probeLoginMarkers(webview);
    return deriveStatus(res);
  }

  /**
   * 轮询监测登录状态变化
   * @param {HTMLElement} webview
   * @param {(status:string, detail:Object)=>void} onChange 状态变更回调
   * @param {number} intervalMs 轮询间隔，默认 3000ms
   * @returns {()=>void} stop 停止函数
   */
  function watchLoginStatus(webview, onChange, intervalMs = 3000){
    let lastStatus = 'unknown';
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      const { status, detail } = await checkWebViewLogin(webview);
      if (status !== lastStatus) {
        lastStatus = status;
        try {
          onChange && onChange(status, detail);
        } catch (e) {
          console.error('[AccountLoginCheck] onChange 回调错误:', e);
        }
      }
      setTimeout(tick, intervalMs);
    };
    tick();
    return () => { stopped = true; };
  }

  // 暴露到全局供 renderer 使用
  window.AccountLoginCheck = {
    checkWebViewLogin,
    watchLoginStatus
  };
})();