# WhatsApp 头像检测修复 - 账号 ID 不匹配问题

## 问题描述

用户添加了两个 WhatsApp 账号并扫码登录，但账号列表中仍然显示默认的用户图标，而不是 WhatsApp 真实头像。

## 错误日志

从终端日志中可以看到：

```
🖼️ [自动检测] 账号 wa_unknown_nengal 的头像
🖼️ 头像URL前80字符: https://media-nrt1-1.cdn.whatsapp.net/v/t61.24694-24/516738179_2145434695945106_...
⚠️ 未找到账号 wa_unknown_nengal
```

## 根本原因分析

### 1. 账号 ID 不匹配

**实际保存的账号 ID**（来自 `settings.json`）：
- 账号1: `1761755368023`
- 账号2: `1761835030289`

**检测到的账号 ID**（来自 `preload.js`）：
- `wa_unknown_nengal`（临时 ID）

### 2. 时序问题

**执行顺序**：
1. `preload.js` 在 WebView 创建时立即执行（在任何 DOM 内容之前）
2. `preload.js` 尝试获取 `window.WA_ACCOUNT_ID`，但此时还未注入
3. `preload.js` 等待 10 秒超时后生成临时 ID：`wa_unknown_${随机字符串}`
4. `ChatArea.jsx` 在 `dom-ready` 事件时注入真实账号 ID 到 `window.WA_ACCOUNT_ID`
5. 但 `preload.js` 中的 `getAccountId()` 函数已经缓存了临时 ID，不再更新

### 3. 缓存问题

**修复前的 `getAccountId()` 逻辑**：
```javascript
const getAccountId = () => {
  // 只在 WA_ID 未设置时才从 window 获取
  if (!WA_ID || WA_ID === 'undefined') {
    const injectedId = window.WA_ACCOUNT_ID;
    if (injectedId && injectedId !== 'undefined') {
      WA_ID = injectedId;  // 更新缓存
    }
  }
  
  // 如果没有有效 ID，生成临时 ID
  if (!WA_ID || WA_ID === 'undefined') {
    return `wa_unknown_${Math.random().toString(36).slice(2,8)}`;
  }
  
  return WA_ID;  // 返回缓存的 ID（可能是临时 ID）
};
```

**问题**：
- 一旦 `WA_ID` 被设置为临时 ID（如 `wa_unknown_xxx`），就不会再从 `window.WA_ACCOUNT_ID` 读取更新
- 即使 `ChatArea.jsx` 后续注入了真实 ID，`getAccountId()` 仍然返回临时 ID
- 导致头像检测虽然获取到了 URL，但使用错误的账号 ID 上报，主进程找不到对应账号

## 解决方案

### 修改 `getAccountId()` 函数（`src/js/preload.js`）

**修复后的逻辑**：
```javascript
const getAccountId = () => {
  // 🔥 第一优先级：从 window.WA_ACCOUNT_ID 读取（ChatArea.jsx 在 dom-ready 时注入）
  const injectedId = window.WA_ACCOUNT_ID;
  if (injectedId && injectedId !== 'undefined') {
    // 如果从 window 获取到有效 ID，更新缓存并返回
    if (WA_ID !== injectedId) {
      const oldId = WA_ID;
      WA_ID = injectedId;
      console.log(`[GET_ID] ✅ 账号ID已更新: ${oldId} → ${WA_ID}`);
    }
    return WA_ID;
  }
  
  // 🔥 第二优先级：使用缓存的 WA_ID（初始化时获取的）
  if (WA_ID && WA_ID !== 'undefined' && !WA_ID.startsWith('wa_unknown_')) {
    return WA_ID;
  }
  
  // 🔥 第三优先级：如果是临时 ID，再次尝试从 window 获取
  if (WA_ID && WA_ID.startsWith('wa_unknown_')) {
    console.warn('[GET_ID] ⚠️ 当前使用临时ID，再次尝试从 window 获取...');
    const retryId = window.WA_ACCOUNT_ID;
    if (retryId && retryId !== 'undefined') {
      WA_ID = retryId;
      console.log(`[GET_ID] ✅ 成功从临时ID更新为真实ID: ${retryId}`);
      return WA_ID;
    }
  }
  
  // 🔥 最后手段：生成新的临时 ID
  if (!WA_ID || WA_ID === 'undefined') {
    const tempId = `wa_unknown_${Math.random().toString(36).slice(2,8)}`;
    console.error('[GET_ID] ❌ 无法获取账号ID，生成临时ID:', tempId);
    console.error('[GET_ID] ❌ 这会导致头像/手机号检测失败！');
    return tempId;
  }
  
  return WA_ID;
};
```

### 修复要点

1. **每次调用都优先从 `window.WA_ACCOUNT_ID` 读取最新值**
   - 不再依赖缓存的 `WA_ID`
   - 确保能够获取到 `ChatArea.jsx` 注入的真实 ID

2. **检测临时 ID 并主动更新**
   - 如果当前使用的是临时 ID（`wa_unknown_xxx`），会再次尝试从 `window` 获取
   - 一旦获取到真实 ID，立即更新缓存

3. **多级降级策略**
   - 优先级1：`window.WA_ACCOUNT_ID`（最新）
   - 优先级2：缓存的真实 `WA_ID`
   - 优先级3：重试从 `window` 获取（如果当前是临时 ID）
   - 优先级4：生成新的临时 ID（不应该走到这里）

4. **详细日志输出**
   - 显示 ID 更新过程：`oldId → newId`
   - 便于调试和确认修复效果

## 预期效果

修复后，应该看到以下日志：

```
[GET_ID] ⚠️ 当前使用临时ID，再次尝试从 window 获取...
[GET_ID] ✅ 账号ID已更新: wa_unknown_nengal → 1761755368023
[PRELOAD] ✅ 检测到头像URL: https://media-nrt1-1.cdn.whatsapp.net/...
[PRELOAD] ✅ 账号ID: 1761755368023
```

```
🖼️ [自动检测] 账号 1761755368023 的头像
🖼️ 头像URL前80字符: https://media-nrt1-1.cdn.whatsapp.net/...
✅ 已自动更新账号 test123 的头像
```

## 测试验证

### 方法1：查看控制台日志

打开主窗口的开发者工具（`Ctrl+Shift+I`），在 Console 中查找：
- `[GET_ID]` 相关日志，确认 ID 是否正确更新
- `🖼️ [自动检测]` 日志，确认使用的是真实账号 ID（数字），而不是 `wa_unknown_xxx`

### 方法2：查看账号列表

观察账号列表中的头像是否从默认图标变为真实头像。

### 方法3：查看 settings.json

```powershell
Get-Content "C:\Users\Administrator\AppData\Roaming\whatsapp-warmer\settings.json" | ConvertFrom-Json | Select-Object -ExpandProperty accounts | Format-Table id, name, avatarUrl
```

确认 `avatarUrl` 字段是否已填充。

## 修改的文件

- ✅ `src/js/preload.js` - 修复 `getAccountId()` 函数

## 相关问题

如果修复后仍然没有显示头像，可能的原因：

1. **网络问题**：头像 URL 无法访问（检查代理配置）
2. **WhatsApp 未设置头像**：用户账号本身没有设置头像
3. **CORS 问题**：WhatsApp 头像服务器的跨域限制（Electron 通常不受影响）
4. **图片格式问题**：头像 URL 返回的不是图片数据

可以通过以下方式排查：

```javascript
// 在控制台中测试头像 URL
const avatarUrl = "https://media-nrt1-1.cdn.whatsapp.net/...";
const img = new Image();
img.onload = () => console.log("✅ 头像加载成功");
img.onerror = () => console.error("❌ 头像加载失败");
img.src = avatarUrl;
```

---

**修复完成日期**: 2025-10-31  
**问题类型**: 账号 ID 不匹配导致头像更新失败  
**状态**: ✅ 已修复，待用户验证




