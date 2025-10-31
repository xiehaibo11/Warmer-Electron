# 账号ID映射问题修复

## 问题描述

手机号自动检测功能无法正常工作，终端显示：
```
[PRELOAD] 检测到手机号: 601xxxxxxxx
[Main] 收到手机号检测: wa_unknown_ib2awk => 601xxxxxxxx
[Main] ⚠️ 未找到账号: wa_unknown_ib2awk
```

## 根本原因

**时序问题**：preload.js 在页面加载早期执行，而真实账号ID的注入发生在 `did-finish-load` 事件中，导致：

1. **preload.js 第10行**：立即生成临时ID `wa_unknown_${random}`
2. **preload.js 第14行**：使用临时ID注册到主进程
3. **preload.js 第86-89行**：使用临时ID上报手机号
4. **ChatArea.jsx 第176行**（原）：稍后才注入真实 `accountId`

**结果**：主进程收到的 `accountId` 是临时ID，在 `settings.json` 中找不到对应账号。

## 修复方案

### 1. preload.js 延迟注册机制

修改注册逻辑，等待真实账号ID注入后再注册：

```javascript
// 等待真实账号ID注入（由 ChatArea.jsx 在 did-finish-load 时设置）
let WA_ID = null;
let registrationAttempts = 0;
const MAX_REGISTRATION_ATTEMPTS = 50; // 最多等待5秒（50 x 100ms）

const attemptRegistration = () => {
  WA_ID = window.WA_ACCOUNT_ID;
  
  if (WA_ID && WA_ID !== 'undefined') {
    // 成功获取到真实账号ID，立即注册
    ipcRenderer.send('register-webview', { accountId: WA_ID });
    console.log(`[PRELOAD] 已向主进程注册 WebView，账号ID: ${WA_ID}`);
  } else {
    // 还没有注入，继续等待
    registrationAttempts++;
    if (registrationAttempts < MAX_REGISTRATION_ATTEMPTS) {
      setTimeout(attemptRegistration, 100);
    } else {
      // 超时后使用临时ID（兜底方案）
      WA_ID = `wa_unknown_${Math.random().toString(36).slice(2,8)}`;
      console.warn(`[PRELOAD] 等待真实账号ID超时，使用临时ID: ${WA_ID}`);
      ipcRenderer.send('register-webview', { accountId: WA_ID });
    }
  }
};

attemptRegistration();
```

### 2. preload.js 动态获取账号ID

添加 `getAccountId()` 函数，确保所有功能使用最新的账号ID：

```javascript
const getAccountId = () => {
  return WA_ID || window.WA_ACCOUNT_ID || `wa_unknown_${Math.random().toString(36).slice(2,8)}`;
};
```

更新所有使用 `WA_ID` 的地方：
- 手机号检测上报
- 消息接收上报
- 日志输出

### 3. ChatArea.jsx 提前注入账号ID

在 `did-start-loading` 事件（最早时机）注入账号ID：

```javascript
const handleLoadStart = async () => {
  console.log(`✓ [${accountName}] WebView 开始加载，立即注入账号ID`);
  const webview = webviewRefs.current[accountId]?.current;
  if (webview) {
    try {
      await webview.executeJavaScript(`window.WA_ACCOUNT_ID = "${accountId}";`);
      console.log(`✓ [${accountName}] 账号ID已在加载开始时注入: ${accountId}`);
    } catch (e) {
      console.warn(`⚠️ [${accountName}] 加载开始时注入失败（正常，页面可能未就绪）`);
    }
  }
};
```

### 4. ChatArea.jsx 兜底检查

在 `did-finish-load` 中添加检查，确保账号ID已注入：

```javascript
const handleLoadFinish = async () => {
  const webview = webviewRefs.current[accountId]?.current;
  if (webview) {
    // 确保账号ID已注入（兜底检查）
    try {
      const currentId = await webview.executeJavaScript(`window.WA_ACCOUNT_ID`);
      if (!currentId || currentId === 'undefined') {
        console.log(`⚠️ [${accountName}] 账号ID未注入，立即注入: ${accountId}`);
        await webview.executeJavaScript(`window.WA_ACCOUNT_ID = "${accountId}";`);
        console.log(`✓ [${accountName}] 账号ID兜底注入成功`);
      } else {
        console.log(`✓ [${accountName}] 账号ID已存在: ${currentId}`);
      }
    } catch (e) {
      console.error(`✗ [${accountName}] 账号ID检查/注入失败:`, e);
    }
    // ... 其他初始化逻辑
  }
};
```

## 修复后的时序

```
1. ChatArea.jsx: did-start-loading 触发
   └─> 立即注入 window.WA_ACCOUNT_ID = "真实ID"

2. preload.js: 开始轮询检查
   └─> 100ms 后检测到 window.WA_ACCOUNT_ID
   └─> 使用真实ID注册到主进程

3. ChatArea.jsx: did-finish-load 触发
   └─> 检查 window.WA_ACCOUNT_ID 是否存在
   └─> 如不存在则兜底注入

4. preload.js: 手机号检测
   └─> 使用 getAccountId() 获取真实ID
   └─> 上报给主进程

5. main.js: 收到手机号
   └─> 使用真实ID查找账号
   └─> 成功找到并更新 settings.json
```

## 预期输出

修复后，终端应显示：
```
✓ [账号1] WebView 开始加载，立即注入账号ID
✓ [账号1] 账号ID已在加载开始时注入: account_1234567890
[PRELOAD] 已向主进程注册 WebView，账号ID: account_1234567890
✓ [账号1] WebView 加载完成
✓ [账号1] 账号ID已存在: account_1234567890
[PRELOAD] 检测到手机号: 601xxxxxxxx, 账号ID: account_1234567890
[Main] 收到手机号检测: account_1234567890 => 601xxxxxxxx
[Main] ✓ 已更新账号手机号: 账号1 (account_1234567890) => 601xxxxxxxx
```

## 测试步骤

1. 清除旧数据（可选）
2. 启动应用：`npm start`
3. 添加新账号
4. 扫码登录
5. 观察终端输出，确认：
   - 使用真实账号ID（如 `account_xxx`）而非临时ID（`wa_unknown_xxx`）
   - 成功检测并保存手机号
   - 没有"未找到账号"错误

## 修改文件

- `src/js/preload.js` - 延迟注册 + 动态获取账号ID
- `src/js/components/ChatArea.jsx` - 提前注入 + 兜底检查

## 修复日期

2025-10-29


