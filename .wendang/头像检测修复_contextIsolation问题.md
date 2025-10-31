# WhatsApp 头像检测修复 - contextIsolation 上下文隔离问题

## 问题症状

用户添加两个 WhatsApp 账号并扫码登录成功后，账号列表中仍然显示默认的用户管理图标（`user-management.png`），而不是 WhatsApp 真实头像。

从终端日志可以看到头像检测成功，但使用了错误的账号 ID：

```
🖼️ [自动检测] 账号 wa_unknown_e18omr 的头像
🖼️ 头像URL前80字符: https://media-nrt1-1.cdn.whatsapp.net/...
⚠️ 未找到账号 wa_unknown_e18omr
```

**实际账号 ID**：`1761755368023` 和 `1761835030289`  
**检测使用的 ID**：`wa_unknown_e18omr`（临时生成的错误 ID）

## 根本原因

### 1. Electron contextIsolation 导致上下文隔离

在 `ChatArea.jsx` 中，WebView 配置了：

```javascript
webpreferences={`contextIsolation=true, nodeIntegration=false, devTools=true`}
```

这导致：
- **preload.js** 运行在**隔离上下文**（isolated context）
- **ChatArea.jsx** 的 `executeJavaScript` 注入到**主上下文**（main context）
- **两个上下文的 `window` 对象是完全分离的**

### 2. 账号 ID 注入失败

**流程**：
1. `ChatArea.jsx` 在 `dom-ready` 时执行：
   ```javascript
   await webview.executeJavaScript(`
     window.WA_ACCOUNT_ID = "${accountId}";
   `);
   ```
   这会将账号 ID 写入**主上下文**的 `window.WA_ACCOUNT_ID`

2. `preload.js` 尝试读取：
   ```javascript
   const injectedId = window.WA_ACCOUNT_ID;  // ❌ 读取的是隔离上下文的 window
   ```
   但由于 `contextIsolation=true`，`preload.js` 访问的是**隔离上下文**的 `window`，读取不到主上下文的值

3. `preload.js` 等待 10 秒超时后生成临时 ID：
   ```javascript
   WA_ID = `wa_unknown_${Math.random().toString(36).slice(2,8)}`;
   ```

4. 后续所有头像检测都使用这个临时 ID，导致主进程找不到对应的账号

### 3. 为什么 contextIsolation 存在？

Electron 官方**强烈推荐**启用 `contextIsolation`，这是一个安全特性：
- 防止 preload 脚本污染网页的全局环境
- 防止恶意网页访问 Node.js API
- 通过 `contextBridge` 显式暴露有限的 API

## 解决方案：使用 contextBridge

### 修改 1：在 preload.js 中通过 contextBridge 暴露账号 ID 接口

**文件**: `src/js/preload.js`

```javascript
// preload.js
const { contextBridge, ipcRenderer } = require('electron');

// 🔥 用于存储账号 ID 的变量（在 preload 上下文中）
let PRELOAD_ACCOUNT_ID = null;

contextBridge.exposeInMainWorld('waBridge', {
  sendToMain: (msg) => ipcRenderer.send('wa-message-received', msg),
  
  // 🔥 新增：允许主上下文设置账号 ID
  setAccountId: (accountId) => {
    console.log(`[PRELOAD] 🎯 通过 contextBridge 接收到账号ID: ${accountId}`);
    PRELOAD_ACCOUNT_ID = accountId;
    return true;
  },
  
  // 🔥 新增：允许主上下文获取账号 ID
  getAccountId: () => {
    return PRELOAD_ACCOUNT_ID;
  }
});
```

**原理**：
- `contextBridge.exposeInMainWorld` 将 `waBridge` 对象暴露到主上下文
- 主上下文可以调用 `window.waBridge.setAccountId()` 来设置账号 ID
- 这个值会存储在 preload 上下文的 `PRELOAD_ACCOUNT_ID` 变量中
- `preload.js` 内部的函数可以直接访问 `PRELOAD_ACCOUNT_ID`

### 修改 2：修改 getAccountId() 函数优先使用 PRELOAD_ACCOUNT_ID

**文件**: `src/js/preload.js`

```javascript
const getAccountId = () => {
  // 🔥 第一优先级：从 contextBridge 设置的 PRELOAD_ACCOUNT_ID 读取
  if (PRELOAD_ACCOUNT_ID && PRELOAD_ACCOUNT_ID !== 'undefined') {
    if (WA_ID !== PRELOAD_ACCOUNT_ID) {
      const oldId = WA_ID;
      WA_ID = PRELOAD_ACCOUNT_ID;
      console.log(`[GET_ID] ✅ 账号ID从 contextBridge 更新: ${oldId} → ${WA_ID}`);
    }
    return WA_ID;
  }
  
  // 🔥 第二优先级：从 window.WA_ACCOUNT_ID 读取（虽然隔离，但作为备用）
  const injectedId = window.WA_ACCOUNT_ID;
  if (injectedId && injectedId !== 'undefined') {
    if (WA_ID !== injectedId) {
      const oldId = WA_ID;
      WA_ID = injectedId;
      console.log(`[GET_ID] ✅ 账号ID从 window 更新: ${oldId} → ${WA_ID}`);
    }
    return WA_ID;
  }
  
  // ... 其他降级逻辑 ...
  
  return WA_ID;
};
```

### 修改 3：ChatArea.jsx 通过 waBridge.setAccountId 设置账号 ID

**文件**: `src/js/components/ChatArea.jsx`

```javascript
const injectAccountId = async () => {
  const webview = webviewRefs.current[accountId]?.current;
  if (!webview) return false;
  
  try {
    // 🔥 通过 contextBridge 设置账号 ID（解决 contextIsolation 隔离问题）
    await webview.executeJavaScript(`
      // 方法1: 通过 waBridge 设置（推荐）
      if (window.waBridge && typeof window.waBridge.setAccountId === 'function') {
        window.waBridge.setAccountId("${accountId}");
        console.log("[WEBVIEW] ✅ 通过 waBridge.setAccountId 设置账号ID: ${accountId}");
      } else {
        console.warn("[WEBVIEW] ⚠️ waBridge.setAccountId 不可用");
      }
      
      // 方法2: 设置到主上下文（备用，虽然隔离但也设置）
      window.WA_ACCOUNT_ID = "${accountId}";
      
      if (!window.__ACCOUNT_ID_INJECTED__) {
        console.log("[WEBVIEW] ✅ 账号ID注入完成: ${accountId}");
        window.__ACCOUNT_ID_INJECTED__ = true;
      }
    `);
    return true;
  } catch (e) {
    console.warn(`⚠️ [${accountName}] 账号ID注入失败:`, e);
    return false;
  }
};
```

## 数据流图

### 修复前（失败）

```
ChatArea.jsx (Renderer)
    ↓ executeJavaScript
主上下文 window.WA_ACCOUNT_ID = "1761755368023"
    ↓ (隔离，无法访问)
隔离上下文 preload.js
    ↓ window.WA_ACCOUNT_ID === undefined
    ↓ 等待超时
生成临时 ID: wa_unknown_xxx
    ↓
头像检测使用错误 ID
    ↓
主进程找不到账号 ❌
```

### 修复后（成功）

```
ChatArea.jsx (Renderer)
    ↓ executeJavaScript
主上下文 window.waBridge.setAccountId("1761755368023")
    ↓ contextBridge 传递
隔离上下文 preload.js
    ↓ PRELOAD_ACCOUNT_ID = "1761755368023"
    ↓
getAccountId() 返回真实 ID
    ↓
头像检测使用正确 ID
    ↓
主进程找到账号并更新头像 ✅
```

## 预期效果

修复后，应该看到以下日志：

### WebView 控制台（主上下文）

```
[WEBVIEW] ✅ 通过 waBridge.setAccountId 设置账号ID: 1761755368023
[WEBVIEW] ✅ 账号ID注入完成: 1761755368023
```

### Preload 控制台（隔离上下文）

```
[PRELOAD] 🎯 通过 contextBridge 接收到账号ID: 1761755368023
[GET_ID] ✅ 账号ID从 contextBridge 更新: wa_unknown_xxx → 1761755368023
[PRELOAD] ✅ 检测到头像URL: https://media-nrt1-1.cdn.whatsapp.net/...
[PRELOAD] ✅ 账号ID: 1761755368023
```

### 主进程终端

```
🖼️ [自动检测] 账号 1761755368023 的头像
🖼️ 头像URL前80字符: https://media-nrt1-1.cdn.whatsapp.net/...
✅ 已自动更新账号 test123 的头像
```

### 账号列表 UI

- 左侧账号列表显示 WhatsApp 真实圆形头像
- 默认的 `user-management.png` 图标被隐藏

## 测试方法

### 1. 打开主窗口开发者工具

- Windows/Linux: `Ctrl+Shift+I`
- macOS: `Cmd+Option+I`

### 2. 打开 WebView 开发者工具

- 选中一个账号
- 按 `F12`

### 3. 查看日志验证

在主窗口控制台查找：
- `[WEBVIEW] ✅ 通过 waBridge.setAccountId 设置账号ID`
- `[PRELOAD] 🎯 通过 contextBridge 接收到账号ID`
- `[GET_ID] ✅ 账号ID从 contextBridge 更新`

### 4. 手动测试 contextBridge

在 WebView 控制台执行：

```javascript
// 测试 waBridge 是否可用
console.log(window.waBridge);

// 手动设置账号 ID
window.waBridge.setAccountId("1761755368023");

// 读取账号 ID（如果暴露了 getAccountId）
console.log(window.waBridge.getAccountId());
```

## 技术背景：为什么需要 contextIsolation？

### Electron 安全性

| 设置 | 优点 | 缺点 |
|------|------|------|
| `contextIsolation=false` | preload 和网页共享 `window` 对象，方便通信 | **不安全**：恶意网页可以访问 Node.js API |
| `contextIsolation=true` | **安全**：preload 和网页隔离，恶意网页无法访问 Node.js | 需要通过 `contextBridge` 显式暴露 API |

### Electron 官方推荐

从 Electron 12 开始，`contextIsolation` 默认为 `true`。官方文档强烈建议保持启用，并使用 `contextBridge` 进行安全的上下文通信。

**参考**：[Electron Context Isolation](https://www.electronjs.org/docs/latest/tutorial/context-isolation)

## 相关概念

### contextBridge API

```javascript
// preload.js
const { contextBridge, ipcRenderer } = require('electron');

// 暴露 API 到主上下文
contextBridge.exposeInMainWorld('myAPI', {
  doSomething: (arg) => {
    // 这里的代码运行在隔离上下文（有 Node.js 权限）
    return ipcRenderer.invoke('do-something', arg);
  },
  
  getValue: () => {
    return somePreloadVariable;
  }
});
```

```javascript
// 网页（主上下文）
window.myAPI.doSomething('hello');
const value = window.myAPI.getValue();
```

### 上下文隔离示意图

```
┌─────────────────────────────────────────┐
│         Main Context (网页环境)          │
│  - 可以访问 DOM                          │
│  - 可以访问 window.waBridge（暴露的API） │
│  - 不能访问 require('electron')          │
│  - 不能访问 Node.js API                  │
└─────────────────────────────────────────┘
                    ↕
              contextBridge
                    ↕
┌─────────────────────────────────────────┐
│      Isolated Context (preload.js)       │
│  - 可以访问 require('electron')          │
│  - 可以访问 Node.js API                  │
│  - 可以访问隔离上下文的 window           │
│  - 不能直接访问主上下文的 window         │
└─────────────────────────────────────────┘
```

## 修改的文件

- ✅ `src/js/preload.js` - 通过 contextBridge 暴露 `setAccountId` 接口
- ✅ `src/js/components/ChatArea.jsx` - 使用 `waBridge.setAccountId` 设置账号 ID

## 进一步优化建议

1. **移除 window.WA_ACCOUNT_ID 的备用方案**
   - 既然使用了 contextBridge，可以完全移除直接设置 `window.WA_ACCOUNT_ID` 的代码
   - 保持代码的一致性和可维护性

2. **在 preload.js 启动时立即调用 waBridge.setAccountId**
   - 可以考虑在 preload.js 初始化时就尝试从某个地方获取账号 ID
   - 减少等待时间

3. **添加账号 ID 变更监听**
   - 如果账号 ID 可能动态变更，可以添加监听机制
   - 确保 preload.js 总是使用最新的账号 ID

---

**修复完成日期**: 2025-10-31  
**问题类型**: Electron contextIsolation 导致的上下文隔离问题  
**解决方案**: 使用 contextBridge 进行安全的跨上下文通信  
**状态**: ✅ 已修复，待用户验证




