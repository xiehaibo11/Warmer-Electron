# WhatsApp 手机号 Webhook 检测方案

## 问题背景

之前的手机号检测方案存在问题：
- ❌ 扫码登录后返回的是用户ID（如 `wa_unknown_8quywx`），而不是手机号
- ❌ 无法将用户ID映射到具体的手机号码
- ❌ 导致账号数据无法正确关联

## 解决方案：Webhook 事件监听

### 核心思路

不再依赖定期轮询 DOM 或 localStorage，而是**主动监听 WhatsApp Web 内部的事件系统**，在手机号信息可用时立即捕获。

### 实现的4个监听方案

#### 方案1：监听 `Store.Conn`（连接信息）
```javascript
if (window.Store && window.Store.Conn) {
  const connInfo = window.Store.Conn;
  if (connInfo && connInfo.wid) {
    const phoneNumber = connInfo.wid.user || connInfo.wid._serialized;
    reportPhoneNumber(phoneNumber);
  }
}
```
- **优点**：最直接，连接建立后即可获取
- **触发时机**：WhatsApp Web 连接建立后

#### 方案2：Hook `Store.Stream` 事件
```javascript
const originalOn = window.Store.Stream.on;
window.Store.Stream.on = function(event, callback) {
  if (event === 'change:info' || event === 'change:stream') {
    // 捕获事件数据，提取手机号
    const wrappedCallback = function(...args) {
      extractPhoneFromEvent(args);
      return callback.apply(this, args);
    };
    return originalOn.call(this, event, wrappedCallback);
  }
  return originalOn.apply(this, arguments);
};
```
- **优点**：监听底层事件流，更可靠
- **触发时机**：连接状态变化时

#### 方案3：轮询 `Store.Me`（当前用户）
```javascript
setInterval(() => {
  if (window.Store && window.Store.Me && window.Store.Me.wid) {
    const phoneNumber = window.Store.Me.wid.user;
    reportPhoneNumber(phoneNumber);
    clearInterval(pollInterval);
  }
}, 500);
```
- **优点**：兜底方案，确保最终能获取
- **触发时机**：用户信息加载完成后（最多30秒）

#### 方案4：监听 `localStorage` 变化
```javascript
window.addEventListener('storage', (e) => {
  if (e.key === 'last-wid-md' || e.key === 'WASecretBundle') {
    const match = e.newValue.match(/(\d+)@/);
    if (match && match[1]) {
      reportPhoneNumber(match[1]);
    }
  }
});
```
- **优点**：监听持久化数据变化
- **触发时机**：登录状态持久化时

### 工作流程

```
1. WebView 加载 WhatsApp Web
   ↓
2. preload.js 注入并执行
   ↓
3. 启动 setupWhatsAppWebhook()
   ↓
4. 等待 WhatsApp Store 加载 (0.5秒轮询)
   ↓
5. Store 加载完成后，同时启动4个监听方案
   ↓
6. 任一方案检测到手机号 → 立即上报
   ↓
7. reportPhoneNumber() 验证并上报给主进程
   ↓
8. 主进程保存到 settings.json
   ↓
9. UI 实时更新显示
```

### 关键代码

#### 1. Webhook 启动入口
```javascript
function setupWhatsAppWebhook() {
  // 等待 WhatsApp Store 加载
  const checkInterval = setInterval(() => {
    if (window.Store && window.Store.Conn) {
      clearInterval(checkInterval);
      hookWhatsAppStore();
    }
  }, 500);
  
  setTimeout(() => clearInterval(checkInterval), 30000); // 30秒超时
}
```

#### 2. 手机号上报函数
```javascript
function reportPhoneNumber(phone) {
  const cleanPhone = String(phone).replace(/[^\d]/g, '');
  
  // 验证格式（至少10位）
  if (cleanPhone.length < 10) return;
  
  // 避免重复上报
  if (reportedPhone === cleanPhone) return;
  reportedPhone = cleanPhone;
  
  // 上报给主进程
  ipcRenderer.send('webview-phone-detected', {
    accountId: getAccountId(),
    phone: cleanPhone
  });
}
```

#### 3. 集成到启动流程
```javascript
function startPhoneDetection() {
  // 🔥 主要方案：Webhook 监听
  setupWhatsAppWebhook();
  
  // 🔥 备用方案：定期轮询（降低频率）
  setTimeout(() => {
    detectAndReportPhoneNumber();
    detectAndReportAvatar();
  }, 3000);
  
  setInterval(() => {
    detectAndReportPhoneNumber();
    detectAndReportAvatar();
  }, 10000); // 从5秒改为10秒
}
```

## 优势

### 相比旧方案
| 特性 | 旧方案（轮询） | 新方案（Webhook） |
|------|--------------|-----------------|
| **响应速度** | 5-10秒延迟 | 即时（< 1秒） |
| **资源消耗** | 高（频繁轮询） | 低（事件驱动） |
| **准确性** | 依赖 DOM 结构 | 直接读取内部数据 |
| **可靠性** | DOM 变化易失效 | 基于内部 API，更稳定 |
| **覆盖场景** | 仅已登录状态 | 登录过程全覆盖 |

### 技术优势
1. ✅ **事件驱动**：不依赖轮询，WhatsApp 内部状态变化时自动触发
2. ✅ **多重保障**：4个方案并行，任一成功即可
3. ✅ **数据验证**：自动验证手机号格式，过滤无效数据
4. ✅ **防重复上报**：缓存已上报的手机号
5. ✅ **降级兼容**：保留旧方案作为兜底

## 测试验证

### 预期日志输出

#### 成功场景
```
[WEBHOOK] 开始设置 WhatsApp Web 事件监听...
[WEBHOOK] ✅ WhatsApp Store 已加载
[WEBHOOK] 🔗 开始 hook WhatsApp Store...
[WEBHOOK] 监听 Store.Stream 事件...
[WEBHOOK] 开始轮询 Store.Me...
[WEBHOOK] 开始监听 localStorage 变化...
[WEBHOOK] 📱 从 Store.Conn 获取到手机号: 8615012345678
[WEBHOOK] ✅ 上报手机号: 8615012345678 账号ID: wa_account_1
✓ 已自动更新账号 Account 1 的手机号: 8615012345678
```

#### 超时场景（兜底）
```
[WEBHOOK] 开始设置 WhatsApp Web 事件监听...
[WEBHOOK] ⚠️ WhatsApp Store 加载超时，尝试备用方案
[PRELOAD] 开始检测手机号，当前账号ID: wa_account_1
[PRELOAD] localStorage['last-wid-md']: 8615012345678@c.us
[PRELOAD] ✓ 从 localStorage 检测到手机号: 8615012345678
✓ 已自动更新账号 Account 1 的手机号: 8615012345678
```

### 测试步骤

1. **清空已有账号数据**
2. **启动应用**
3. **打开开发者工具**（右键 WebView → 审查元素）
4. **扫码登录 WhatsApp**
5. **观察控制台输出**
   - 应该看到 `[WEBHOOK]` 相关日志
   - 应该在1秒内检测到手机号
   - 主进程应该输出 "✓ 已自动更新账号 xxx 的手机号"
6. **检查 UI**
   - 账号面板应该显示正确的手机号
   - 手机号列显示绿色 ✓

## 故障排查

### 问题1：仍然显示 `wa_unknown_xxx`
**可能原因**：
- WhatsApp Store 未加载
- 所有4个方案都失败了

**解决方案**：
1. 查看控制台日志，确认哪个方案失败
2. 检查 WhatsApp Web 版本是否更新（API 可能变化）
3. 手动刷新 WebView

### 问题2：检测到错误的手机号
**可能原因**：
- 正则表达式匹配错误
- 数据格式变化

**解决方案**：
1. 查看控制台中 `reportPhoneNumber()` 的输入值
2. 调整手机号验证逻辑（`cleanPhone.length < 10`）
3. 更新正则表达式

### 问题3：重复上报
**可能原因**：
- `reportedPhone` 缓存未生效

**解决方案**：
- 检查 `reportedPhone` 变量作用域
- 确认 `===` 比较逻辑

## 未来优化

1. **动态 API 适配**：监听 WhatsApp Web 更新，自动调整 API 调用
2. **性能优化**：在检测到手机号后停止部分监听
3. **错误上报**：将失败信息上报到日志系统
4. **手机号验证增强**：支持国际号码格式验证

## 更新日志

### v2.0.0 - 2025-10-29
- ✅ 实现 Webhook 事件监听方案
- ✅ 支持4种并行检测方式
- ✅ 降低轮询频率，减少资源消耗
- ✅ 添加手机号格式验证
- ✅ 实现防重复上报机制

---

**相关文件**：
- `src/js/preload.js` - Webhook 实现
- `main.js` - 手机号保存逻辑
- `src/js/components/AccountsPanel.jsx` - UI 显示


