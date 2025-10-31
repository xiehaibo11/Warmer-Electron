# 账号ID调试指南

## 问题现象

```
[MAIN] 注册 WebView: wa_unknown_2yfywx
⚠️ 未找到账号 wa_unknown_2yfywx
```

## 调试日志

重启应用后，您应该看到以下详细日志：

### 1. Preload.js 启动日志
```
[PRELOAD] ==================== PRELOAD 开始执行 ====================
[PRELOAD] 🔍 所有命令行参数: [...]
[PRELOAD] 🔍 找到的账号参数: --account-id=1761723544757
[PRELOAD] ✅ 从命令行参数解析账号ID: 1761723544757
[PRELOAD] 📋 最终账号ID: 1761723544757 类型: string
[PRELOAD] ✅ 账号ID立即可用: 1761723544757
```

### 2. WebView 注册日志
```
[PRELOAD] 📤 准备向主进程注册 WebView...
[PRELOAD] 📋 使用的账号ID: 1761723544757 (类型: string)
[PRELOAD] ✅ 已向主进程注册 WebView，账号ID: 1761723544757
```

### 3. Webhook 启动日志
```
[PRELOAD] 🚀 启动手机号检测系统...
[WEBHOOK] 开始设置 WhatsApp Web 事件监听...
[WEBHOOK] ✅ WhatsApp Store 已加载
[WEBHOOK] 🔗 开始 hook WhatsApp Store...
```

### 4. 手机号检测日志
```
[WEBHOOK] 📱 从 Store.Conn 获取到手机号: 8613800138000
[WEBHOOK] 🔍 处理手机号: { 
  原始: '8613800138000', 
  清理后: '8613800138000', 
  长度: 13 
}
[WEBHOOK] ✅ 上报手机号: {
  手机号: '8613800138000',
  账号ID: '1761723544757',
  长度: 13,
  国家代码推测: '861'
}
```

### 5. 主进程接收日志
```
📱 [自动检测] 账号 1761723544757 的手机号: 8613800138000
✓ 已自动更新账号 Account 1 的手机号: 8613800138000
```

## 如果仍然出现 wa_unknown

### 查看错误日志

如果看到：
```
[PRELOAD] ⚠️ 未在命令行参数中找到 --account-id
[PRELOAD] ⚠️ window.WA_ACCOUNT_ID 也未获取到
[GET_ID] ❌ 无法获取账号ID，使用临时ID: wa_unknown_xxx
```

**原因**：账号ID没有成功传递到 preload.js

### 解决步骤

1. **检查 webpreferences 格式**
   - 当前：`additionalArguments=['--account-id=${account.id}']`
   - 确保账号ID正确嵌入

2. **检查 window.WA_ACCOUNT_ID 注入**
   ```
   [PRELOAD] 📋 最终账号ID: undefined 类型: undefined
   [PRELOAD] ⚠️ 账号ID未立即获取到，开始轮询等待...
   ```
   - 说明 ChatArea.jsx 的注入也失败了

3. **查看 ChatArea 注入日志**
   ```
   🔥 [Account 1] WebView DOM 就绪，立即注入账号ID: 1761723544757
   ✅ [Account 1] 账号ID注入成功: 1761723544757
   ```
   - 应该能看到这些日志

## 测试步骤

1. **完全关闭应用**（Ctrl+C）

2. **重新启动**
   ```bash
   npm start
   ```

3. **打开 WebView 开发者工具**
   - 右键 WebView → 审查元素
   - 切换到 Console 标签

4. **查找关键日志**
   - 搜索 `[PRELOAD]`
   - 搜索 `[WEBHOOK]`
   - 搜索 `[GET_ID]`

5. **验证账号ID**
   - 应该是 `1761723544757`
   - 不应该是 `wa_unknown_xxx`

## 预期结果

✅ **成功场景**：
```
[PRELOAD] ✅ 从命令行参数解析账号ID: 1761723544757
[WEBHOOK] ✅ 上报手机号: { 手机号: '8613800138000', 账号ID: '1761723544757' }
📱 [自动检测] 账号 1761723544757 的手机号: 8613800138000
✓ 已自动更新账号 Account 1 的手机号: 8613800138000
```

❌ **失败场景**：
```
[PRELOAD] ⚠️ 未在命令行参数中找到 --account-id
[GET_ID] ❌ 无法获取账号ID，使用临时ID: wa_unknown_xxx
⚠️ 未找到账号 wa_unknown_xxx
```

## 已增强的功能

1. ✅ 详细的命令行参数日志
2. ✅ 账号ID获取的多重检查
3. ✅ 每一步都有清晰的日志输出
4. ✅ 失败时明确指出问题所在

---

**重启应用，将终端日志完整复制给我，特别是包含 `[PRELOAD]`、`[WEBHOOK]`、`[GET_ID]` 的部分！**


