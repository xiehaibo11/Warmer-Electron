# 账号ID注入测试指南

## 🔧 已实施的修复

### 1. 移除不可靠的 additionalArguments
- ❌ 旧方案：`additionalArguments=['--account-id=${account.id}']`
- ✅ 新方案：通过 `executeJavaScript` 注入 `window.WA_ACCOUNT_ID`

### 2. 增强注入逻辑
```javascript
// ChatArea.jsx
const injectAccountId = async () => {
  await webview.executeJavaScript(`
    window.WA_ACCOUNT_ID = "${accountId}";
    console.log("[WEBVIEW] ✅ 账号ID首次注入成功: " + window.WA_ACCOUNT_ID);
  `);
};
```

### 3. 延长轮询等待时间
- 旧：5秒（50次 × 100ms）
- 新：10秒（100次 × 100ms）

### 4. 增强调试日志
- 每1秒输出一次轮询状态
- 超时时详细说明可能原因

## 📋 测试步骤

### 步骤1：重启应用
```bash
# Ctrl+C 停止当前进程
npm start
```

### 步骤2：添加新账号
1. 点击"添加账号"按钮
2. 输入任意名称（如：`test123`）
3. 点击"确定"

### 步骤3：打开 WebView 控制台
1. 右键点击 WhatsApp 页面（扫码区域）
2. 选择"审查元素"
3. 切换到"Console"标签

### 步骤4：扫码登录
- 用手机扫描二维码

### 步骤5：观察日志

## 🔍 预期日志输出

### ✅ 成功场景

**WebView 控制台**：
```
[PRELOAD] ==================== PRELOAD 开始执行 ====================
[PRELOAD] 🔍 所有命令行参数: [...]
[PRELOAD] ⚠️ 未在命令行参数中找到 --account-id
[PRELOAD] 🔍 尝试从 window 对象获取...
[PRELOAD] ⚠️ window.WA_ACCOUNT_ID 也未获取到
[PRELOAD] 📋 最终账号ID: undefined 类型: undefined
[PRELOAD] ⚠️ 账号ID未立即获取到，开始轮询等待...
[PRELOAD] ⚠️ 这可能是因为 window.WA_ACCOUNT_ID 尚未注入
[WEBVIEW] ✅ 账号ID首次注入成功: 1761754881735
[PRELOAD] ✅ 已获取账号ID: 1761754881735 (尝试 3 次，耗时 300ms)
[PRELOAD] 📤 准备向主进程注册 WebView...
[PRELOAD] 📋 使用的账号ID: 1761754881735 (类型: string)
[PRELOAD] ✅ 已向主进程注册 WebView，账号ID: 1761754881735
[PRELOAD] 🚀 启动手机号检测系统...
[WEBHOOK] 开始设置 WhatsApp Web 事件监听...
```

**主进程终端**：
```
🔥 [100000] WebView DOM 就绪，立即注入账号ID: 1761754881735
[MAIN] 注册 WebView: 1761754881735
[MAIN] 当前已注册的 WebView 数量: 1
```

### ❌ 失败场景（不应该出现）

**WebView 控制台**：
```
[PRELOAD] 轮询中... 尝试 10/100，当前 window.WA_ACCOUNT_ID: undefined
[PRELOAD] 轮询中... 尝试 20/100，当前 window.WA_ACCOUNT_ID: undefined
...
[PRELOAD] 轮询中... 尝试 100/100，当前 window.WA_ACCOUNT_ID: undefined
[PRELOAD] ❌ 等待账号ID超时（10000ms），使用临时ID: wa_unknown_xxx
[PRELOAD] ❌ 可能原因：
[PRELOAD]    1. ChatArea.jsx 的 executeJavaScript 注入失败
[PRELOAD]    2. preload.js 执行时机早于注入
[PRELOAD]    3. contextIsolation 导致 window 对象隔离
```

## 🐛 如果仍然失败

### 检查点1：确认注入日志
在**主进程终端**查找：
```
🔥 [账号名] WebView DOM 就绪，立即注入账号ID: [ID]
```

- ✅ 如果有：说明 ChatArea.jsx 正在尝试注入
- ❌ 如果没有：说明 `handleDomReady` 未触发

### 检查点2：确认 WebView 日志
在**WebView 控制台**查找：
```
[WEBVIEW] ✅ 账号ID首次注入成功: [ID]
```

- ✅ 如果有：说明注入成功，检查 preload.js 是否读取
- ❌ 如果没有：说明 `executeJavaScript` 失败

### 检查点3：确认轮询日志
在**WebView 控制台**查找：
```
[PRELOAD] 轮询中... 尝试 X/100，当前 window.WA_ACCOUNT_ID: [值]
```

- 如果值从 `undefined` 变为 ID：说明注入成功但有延迟
- 如果值一直是 `undefined`：说明注入完全失败

## 🔧 备用方案：使用 partition 作为ID

如果以上方案都失败，可以尝试：

```javascript
// ChatArea.jsx
partition={`persist:wa-${account.id}`}

// preload.js
const partition = window.location.href.match(/partition=persist:wa-(\d+)/);
if (partition) {
  WA_ID = partition[1];
}
```

## 📊 关键时间点

| 事件 | 触发时机 | 注入状态 |
|------|---------|---------|
| `did-start-loading` | 页面开始加载 | ❌ 太早，DOM未准备 |
| `dom-ready` | DOM加载完成 | ✅ **最佳时机** |
| `did-finish-load` | 页面完全加载 | ✅ 可用但较晚 |
| preload.js 执行 | 页面初始化 | ⏰ 可能早于注入 |

## 📝 调试命令

### 手动测试注入
在 WebView 控制台执行：
```javascript
// 检查当前值
window.WA_ACCOUNT_ID

// 手动设置
window.WA_ACCOUNT_ID = "1761754881735"

// 检查 preload.js 是否能读取
console.log("当前账号ID:", window.WA_ACCOUNT_ID)
```

---

**现在请重启应用并按照步骤测试，将完整的 WebView 控制台日志复制给我！**


