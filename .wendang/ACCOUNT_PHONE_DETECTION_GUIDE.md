# 📱 账号手机号检测诊断指南

## 🎯 问题描述

当您添加账号并扫码登录后，系统应该自动检测并显示账号的真实手机号。但有时会出现以下问题：

- ❌ 手机号显示为"未检测"或空白
- ❌ 账号ID显示为临时ID（如 `wa_unknown_xxx`）
- ❌ 手机号无法关联到正确的账号

## 🔍 问题原因

### 1. 临时账号ID问题

**现象：**
```
[PRELOAD] ❌ 等待账号ID超时（10000ms），使用临时ID: wa_unknown_abc123
❌ [手机号检测] 检测到临时账号ID: wa_unknown_abc123
```

**原因：**
- WebView 的 preload.js 在启动时无法获取到正确的账号ID
- ChatArea.jsx 的账号ID注入失败或太慢
- 网络慢导致 WhatsApp Web 加载时间过长（超过10秒）

### 2. 手机号检测失败

**现象：**
```
[PRELOAD] ⚠️ 未检测到手机号
```

**原因：**
- WhatsApp Web 尚未完全登录
- localStorage 中没有存储手机号信息
- 页面 DOM 结构变化导致选择器失效

---

## 🛠️ 诊断步骤

### 步骤 1：检查账号ID注入

1. **打开开发者工具**
   - 按 `F12` 或 `Ctrl+Shift+I`
   - 切换到 "Console" 标签

2. **查找账号ID注入日志**

   **成功的日志：**
   ```
   🔥 [账号名称] WebView DOM 就绪，立即注入账号ID: 1234567890
   [WEBVIEW] ✅ 账号ID首次注入成功: 1234567890
   [PRELOAD] ✅ 已获取账号ID: 1234567890 (尝试 3 次，耗时 300ms)
   ```

   **失败的日志：**
   ```
   [PRELOAD] ⏳ 等待账号ID注入... (1000ms / 10000ms)
   [PRELOAD] ⏳ 等待账号ID注入... (2000ms / 10000ms)
   ...
   [PRELOAD] ❌ 等待账号ID超时（10000ms），使用临时ID: wa_unknown_xxx
   ```

3. **如果看到失败日志**
   - 说明账号ID注入失败或太慢
   - 继续查看步骤 2

### 步骤 2：检查 WhatsApp Web 加载状态

1. **查看 WebView 加载日志**

   **正常加载：**
   ```
   🎯 [账号名称] WebView 元素已挂载，账号ID: 1234567890
   ✓ [账号名称] WebView 加载完成
   ✓ [账号名称] 账号ID已确认: 1234567890
   ```

   **加载缓慢：**
   ```
   🎯 [账号名称] WebView 元素已挂载，账号ID: 1234567890
   (长时间没有后续日志)
   ```

2. **检查网络连接**
   - 确保能访问 https://web.whatsapp.com
   - 检查代理设置是否正确
   - 尝试禁用代理后重试

### 步骤 3：检查手机号检测

1. **查找手机号检测日志**

   **成功的日志：**
   ```
   [PRELOAD] 开始检测手机号，当前账号ID: 1234567890
   [PRELOAD] localStorage['last-wid-md']: 8613800138000@c.us
   [PRELOAD] ✓ 从 localStorage 检测到手机号: 8613800138000 (13位)
   📱 [自动检测] 账号 1234567890 的手机号: 8613800138000
   ✓ 已自动更新账号 账号名称 的手机号: 8613800138000
   ```

   **失败的日志：**
   ```
   [PRELOAD] 开始检测手机号，当前账号ID: wa_unknown_xxx
   [PRELOAD] ⚠️ 未检测到手机号
   ❌ [手机号检测] 检测到临时账号ID: wa_unknown_xxx
   ```

2. **如果手机号检测失败**
   - 确保已完成扫码登录
   - 等待 WhatsApp Web 完全加载（看到聊天列表）
   - 检查账号ID是否正确（不是 `wa_unknown_xxx`）

### 步骤 4：手动验证

1. **在 Console 中执行以下命令**

   ```javascript
   // 检查账号ID
   window.WA_ACCOUNT_ID
   
   // 检查手机号
   localStorage.getItem('last-wid-md')
   
   // 检查 WhatsApp Store
   window.Store?.Conn?.wid?.user
   ```

2. **预期结果**
   ```javascript
   // 账号ID应该是数字字符串
   "1234567890"
   
   // 手机号应该包含在 localStorage 中
   "8613800138000@c.us"
   
   // Store 中也应该有手机号
   "8613800138000"
   ```

---

## ✅ 解决方案

### 方案 1：等待更长时间

**适用场景：** 网络慢或 WhatsApp Web 加载慢

**步骤：**
1. 添加账号后，**不要立即操作**
2. 等待 10-15 秒，让 WhatsApp Web 完全加载
3. 扫码登录后，再等待 5-10 秒
4. 检查手机号是否自动显示

### 方案 2：重启应用

**适用场景：** 账号ID注入失败

**步骤：**
1. 完全关闭应用（不是最小化）
2. 重新启动应用
3. 等待所有账号的 WebView 加载完成
4. 检查日志，确认账号ID注入成功

### 方案 3：清除缓存

**适用场景：** 手机号检测失败

**步骤：**
1. 删除账号
2. 清除应用缓存（删除 `userData` 目录下的 `Partitions` 文件夹）
3. 重新添加账号
4. 扫码登录

### 方案 4：手动设置手机号

**适用场景：** 自动检测始终失败

**步骤：**
1. 在账号列表中，右键点击账号的"手机号"列
2. 在弹出的对话框中手动输入手机号
3. 点击"保存"

---

## 🔧 高级诊断

### 检查 preload.js 执行时机

1. **查看完整的 preload.js 日志**

   ```
   [PRELOAD] ==================== PRELOAD 开始执行 ====================
   [PRELOAD] 🔍 所有命令行参数: [...]
   [PRELOAD] ⚠️ 未在命令行参数中找到 --account-id
   [PRELOAD] 📋 最终账号ID: undefined 类型: undefined
   [PRELOAD] ⚠️ 账号ID未立即获取到，开始轮询等待...
   [PRELOAD] 轮询中... 尝试 10/100，当前 window.WA_ACCOUNT_ID: undefined
   [PRELOAD] 轮询中... 尝试 20/100，当前 window.WA_ACCOUNT_ID: undefined
   [PRELOAD] 轮询中... 尝试 30/100，当前 window.WA_ACCOUNT_ID: 1234567890
   [PRELOAD] ✅ 已获取账号ID: 1234567890 (尝试 30 次，耗时 3000ms)
   ```

2. **分析轮询次数**
   - 如果在 10 次内获取到：正常（1秒内）
   - 如果在 10-50 次内获取到：稍慢（1-5秒）
   - 如果在 50-100 次内获取到：很慢（5-10秒）
   - 如果超过 100 次：失败（超过10秒）

### 检查 ChatArea.jsx 注入逻辑

1. **查找注入日志**

   ```
   🔥 [账号名称] WebView DOM 就绪，立即注入账号ID: 1234567890
   [WEBVIEW] ✅ 账号ID首次注入成功: 1234567890
   ```

2. **如果没有看到这些日志**
   - 说明 `dom-ready` 事件没有触发
   - 或者 `executeJavaScript` 调用失败
   - 检查 ChatArea.jsx 的事件监听器是否正确绑定

### 检查 contextIsolation 设置

1. **查看 WebView 的 webpreferences**

   在 ChatArea.jsx 中：
   ```jsx
   webpreferences={`contextIsolation=true, nodeIntegration=false, devTools=true`}
   ```

2. **contextIsolation 的影响**
   - `contextIsolation=true`：preload.js 和页面脚本运行在不同的上下文
   - `executeJavaScript` 在主世界（main world）中执行，可以访问 `window.WA_ACCOUNT_ID`
   - preload.js 也可以访问主世界的 `window` 对象

---

## 📊 常见日志模式

### ✅ 成功模式

```
[PRELOAD] ==================== PRELOAD 开始执行 ====================
[PRELOAD] 📋 最终账号ID: undefined 类型: undefined
[PRELOAD] ⚠️ 账号ID未立即获取到，开始轮询等待...
🔥 [账号A] WebView DOM 就绪，立即注入账号ID: 1234567890
[WEBVIEW] ✅ 账号ID首次注入成功: 1234567890
[PRELOAD] ✅ 已获取账号ID: 1234567890 (尝试 5 次，耗时 500ms)
[PRELOAD] 开始检测手机号，当前账号ID: 1234567890
[PRELOAD] ✓ 从 localStorage 检测到手机号: 8613800138000 (13位)
📱 [自动检测] 账号 1234567890 的手机号: 8613800138000
✓ 已自动更新账号 账号A 的手机号: 8613800138000
```

### ❌ 失败模式 1：账号ID超时

```
[PRELOAD] ==================== PRELOAD 开始执行 ====================
[PRELOAD] 📋 最终账号ID: undefined 类型: undefined
[PRELOAD] ⚠️ 账号ID未立即获取到，开始轮询等待...
[PRELOAD] 轮询中... 尝试 10/100，当前 window.WA_ACCOUNT_ID: undefined
[PRELOAD] 轮询中... 尝试 20/100，当前 window.WA_ACCOUNT_ID: undefined
...
[PRELOAD] 轮询中... 尝试 100/100，当前 window.WA_ACCOUNT_ID: undefined
[PRELOAD] ❌ 等待账号ID超时（10000ms），使用临时ID: wa_unknown_abc123
```

**原因：** ChatArea.jsx 的注入失败或太慢

### ❌ 失败模式 2：手机号检测失败

```
[PRELOAD] ✅ 已获取账号ID: 1234567890 (尝试 5 次，耗时 500ms)
[PRELOAD] 开始检测手机号，当前账号ID: 1234567890
[PRELOAD] localStorage['last-wid-md']: null
[PRELOAD] ⚠️ 未检测到手机号
```

**原因：** WhatsApp Web 尚未登录或 localStorage 未存储手机号

### ❌ 失败模式 3：临时ID导致关联失败

```
[PRELOAD] ✅ 已获取账号ID: wa_unknown_abc123 (尝试 100 次，耗时 10000ms)
[PRELOAD] 开始检测手机号，当前账号ID: wa_unknown_abc123
[PRELOAD] ✓ 从 localStorage 检测到手机号: 8613800138000 (13位)
❌ [手机号检测] 检测到临时账号ID: wa_unknown_abc123
❌ 这意味着账号ID注入失败，手机号无法关联到正确的账号！
```

**原因：** 账号ID是临时ID，主进程拒绝处理

---

## 💡 预防措施

### 1. 确保网络稳定

- 使用稳定的网络连接
- 如果使用代理，确保代理可用且速度快
- 避免在网络不稳定时添加账号

### 2. 等待加载完成

- 添加账号后，等待 10-15 秒
- 扫码登录后，等待 5-10 秒
- 不要在加载过程中频繁切换账号

### 3. 定期检查日志

- 定期按 F12 查看控制台日志
- 查找错误和警告信息
- 及时发现和解决问题

### 4. 保持应用更新

- 使用最新版本的应用
- 关注更新日志中的修复信息

---

## 📞 获取帮助

如果以上方法都无法解决问题，请：

1. **收集日志信息**
   - 按 F12 打开开发者工具
   - 复制所有包含 `[PRELOAD]`、`[WEBVIEW]`、`[手机号检测]` 的日志
   - 截图账号列表界面

2. **提供详细信息**
   - 操作系统版本
   - 应用版本
   - 网络环境（是否使用代理）
   - 问题复现步骤

3. **联系技术支持**
   - 提供收集的日志和信息
   - 描述问题现象和已尝试的解决方法

---

**文档版本**: 1.0  
**最后更新**: 2025年10月30日  
**适用版本**: WhatsApp Warmer v1.0+

