# 账号ID注入问题调试指南

## 问题现象
扫码登录后，终端显示 `未找到账号 wa_unknown_xxx`，说明使用的是临时ID而非真实账号ID。

## 注入流程（最新版本）

### 阶段1：WebView 创建时（最早）
```javascript
// ChatArea.jsx - createWebViewRefCallback
element.executeJavaScript(`window.WA_ACCOUNT_ID = "${accountId}";`)
```
**时机**：WebView 元素刚被创建并挂载到 DOM  
**优先级**：🔥 最高（在任何页面加载之前）

### 阶段2：preload.js 执行
```javascript
// preload.js - 立即执行
let WA_ID = window.WA_ACCOUNT_ID;

if (!WA_ID) {
  // 等待最多3秒
  waitForId();
} else {
  // 立即注册
  registerWebView();
}
```
**时机**：preload 脚本加载时  
**结果**：应该能立即获取到 WA_ACCOUNT_ID

### 阶段3：DOM就绪时（兜底）
```javascript
// ChatArea.jsx - handleDomReady
await webview.executeJavaScript(`window.WA_ACCOUNT_ID = "${accountId}";`);
```
**时机**：WebView DOM 就绪  
**作用**：确保注入成功

### 阶段4：加载完成时（最终确认）
```javascript
// ChatArea.jsx - handleLoadFinish
const currentId = await webview.executeJavaScript(`window.WA_ACCOUNT_ID`);
if (!currentId) {
  // 兜底注入
}
```

## 预期终端输出

### 成功场景
```
🔥 [WebView] 账号ID已提前注入到 WebView: account_1234567890
🎯 [账号1] WebView 元素已挂载，立即初始化
[PRELOAD] ✓ 账号ID立即可用: account_1234567890
[PRELOAD] 已向主进程注册 WebView，账号ID: account_1234567890
✓ [账号1] WebView DOM 就绪，立即注入账号ID
✓ [账号1] 账号ID已在DOM就绪时注入: account_1234567890
✓ [账号1] WebView 加载完成
✓ [账号1] 账号ID已确认: account_1234567890
[PRELOAD] 开始检测手机号，当前账号ID: account_1234567890
[PRELOAD] ✓ 从 localStorage 检测到手机号: 601234567890
📱 [自动检测] 账号 account_1234567890 的手机号: 601234567890
✓ 已自动更新账号 账号1 的手机号: 601234567890
```

### 失败场景（问题）
```
🎯 [账号1] WebView 元素已挂载，立即初始化
[PRELOAD] 账号ID未立即获取到，等待注入...
[PRELOAD] ✗ 等待账号ID超时，使用临时ID: wa_unknown_xxx
[PRELOAD] 已向主进程注册 WebView，账号ID: wa_unknown_xxx
⚠️ 未找到账号 wa_unknown_xxx
```

## 调试步骤

### 1. 检查 WebView 引用创建
打开开发者工具控制台，应该看到：
```
🔥 [WebView] 账号ID已提前注入到 WebView: account_xxx
```

**如果没有**：
- 检查 `createWebViewRefCallback` 是否正常执行
- 检查 `element.executeJavaScript` 是否报错

### 2. 检查 preload.js 初始化
应该看到：
```
[PRELOAD] ✓ 账号ID立即可用: account_xxx
```

**如果看到"等待注入"**：
- 说明 WebView 创建时注入失败
- 检查 WebView 创建顺序和时机

### 3. 手动测试注入
在 WebView 的开发者工具中执行：
```javascript
console.log(window.WA_ACCOUNT_ID);
```

**应该输出**：`account_1234567890`  
**如果是 undefined**：说明所有注入都失败了

### 4. 检查事件触发顺序
正常顺序应该是：
1. WebView 元素创建 → 提前注入
2. preload.js 执行 → 获取ID
3. dom-ready → 确认注入
4. did-finish-load → 最终确认

## 常见问题

### Q1: 为什么使用临时ID？
**A**: `window.WA_ACCOUNT_ID` 在 preload.js 执行时未定义，可能原因：
- WebView 创建时的 `executeJavaScript` 调用失败
- 执行时机不对（页面还未准备好）
- WebView 的上下文隔离问题

### Q2: 如何确保注入成功？
**A**: 采用多层注入策略：
1. ✅ WebView 创建时立即注入
2. ✅ DOM 就绪时再次注入
3. ✅ 加载完成时确认注入
4. ✅ preload.js 中轮询等待

### Q3: contextIsolation 影响吗？
**A**: 是的，但我们在 webpreferences 中设置了 `contextIsolation=true`，这是正确的。
`executeJavaScript` 可以在主世界中执行，不受影响。

### Q4: 能否通过其他方式传递ID？
**A**: 可以考虑：
- ✅ 当前方案：executeJavaScript 注入
- ❌ URL 参数：会改变 WhatsApp Web 的 URL
- ❌ localStorage：preload 可能无权访问
- ❌ postMessage：时机难以控制

## 最新修复

### 修改1：WebView 创建时立即注入
```javascript
// src/js/components/ChatArea.jsx - createWebViewRefCallback
element.executeJavaScript(`window.WA_ACCOUNT_ID = "${accountId}";`)
  .then(() => console.log(`🔥 [WebView] 账号ID已提前注入: ${accountId}`))
```

### 修改2：简化 preload.js 逻辑
```javascript
// src/js/preload.js
let WA_ID = window.WA_ACCOUNT_ID;  // 立即尝试获取

if (!WA_ID) {
  // 等待最多3秒
  waitForId();
} else {
  // 立即注册
  registerWebView();
}
```

### 修改3：保留多重兜底
- DOM 就绪时注入
- 加载完成时确认
- getAccountId() 动态获取

## 测试验证

1. 删除旧的 settings.json
2. 重启应用
3. 添加新账号
4. 扫码登录
5. 观察终端输出
6. 检查 Accounts 面板的 Phone 列

**预期结果**：
- ✅ 显示真实账号ID（account_xxx）
- ✅ 自动检测到手机号
- ✅ Phone 列显示号码（绿色✓）
- ❌ 不出现 wa_unknown_xxx


