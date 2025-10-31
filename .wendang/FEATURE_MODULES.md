# WhatsApp Warmer - 功能模块详解

## 🎯 核心功能模块

### 1️⃣ 账号管理模块

**文件**: `main.js` (第 290-413 行)

**功能**:
- ✅ 添加账号（最多 100 个）
- ✅ 删除账号（清理数据目录）
- ✅ 重命名账号（去重检查）
- ✅ 清空所有账号
- ✅ 更新账号状态（offline/online/error/banned）
- ✅ 获取账号列表

**数据结构**:
```javascript
{
  id: Date.now().toString(),
  name: accountName,
  status: 'offline',
  createdAt: ISO8601,
  stats: { sent: 0, received: 0, totalTime: 0 },
  proxy: { enabled: false, type: 'http', host: '', port: '', username: '', password: '' }
}
```

**关键 IPC 处理器**:
- `get-accounts`: 获取所有账号
- `add-account`: 添加新账号
- `delete-account`: 删除账号
- `rename-account`: 重命名账号
- `update-account-status`: 更新状态
- `clear-accounts`: 清空所有账号

---

### 2️⃣ 手机号导入模块

**文件**: `main.js` (第 494-626 行)

**功能**:
- ✅ 从 Excel 文件导入手机号
- ✅ 支持文件路径和文件缓冲两种方式
- ✅ 自动清洗手机号（去除空格、连字符）
- ✅ 按顺序分配给账号
- ✅ 自动生成 JID (WhatsApp ID)
- ✅ 单个账号手机号编辑

**导入流程**:
```
1. 用户选择 Excel 文件
2. 读取第一列数据
3. 清洗手机号格式
4. 按顺序赋值给账号
5. 生成 JID: ${phone}@c.us
6. 保存到 settings.json
```

**关键 IPC 处理器**:
- `import-phone-numbers`: 从文件路径导入
- `import-phone-numbers-buffer`: 从文件缓冲导入
- `update-account-phone`: 更新单个账号手机号

---

### 3️⃣ 代理管理模块

**文件**: `main.js` (第 631-807 行)

**功能**:
- ✅ 单个账号代理配置
- ✅ 批量导入代理列表
- ✅ 多种代理格式支持
- ✅ 代理连接验证
- ✅ 自动禁用不完整配置

**支持的代理类型**:
- HTTP / HTTPS
- SOCKS4 / SOCKS5
- 带认证信息

**代理格式解析**:
```javascript
// 格式 1: URL 格式
http://user:pass@127.0.0.1:8080
socks5://127.0.0.1:1080

// 格式 2: 冒号分隔
username:password:host:port

// 格式 3: 标准认证
username:password@host:port

// 格式 4: 简化格式
127.0.0.1:8080
```

**关键 IPC 处理器**:
- `update-account-proxy`: 更新代理配置
- `import-proxy-list`: 批量导入代理
- `test-proxy`: 验证代理配置

---

### 4️⃣ 养号模块 (Warmer)

**文件**: `src/js/warmer.js` (1808 行)

**核心类**: `WarmerManager`

**功能**:
- ✅ 账号配对与轮询
- ✅ 自动消息发送
- ✅ 自动消息回复
- ✅ 实时报告推送
- ✅ 养号时长模式
- ✅ 账号状态监控
- ✅ 消息模板管理

**关键方法**:
```javascript
init(accounts, settings)           // 初始化
start()                            // 启动养号
stop()                             // 停止养号
sendMessage(accountId, text)       // 发送消息
onReport(handler)                  // 订阅报告
offReport(handler)                 // 取消订阅
setAllowedAccountIds(ids)          // 设置参与账号
```

**养号流程**:
```
1. 用户选择账号 → 配置参数
2. 点击 START 按钮
3. WarmerManager.start() 初始化
4. 账号配对 (1对1)
5. 循环发送消息
6. 等待对方回复
7. 自动生成回复
8. 实时推送报告到 UI
9. 用户点击 STOP 或时间到期
```

**报告数据**:
```javascript
{
  accountId: string,
  accountName: string,
  sent: number,           // 发送消息数
  received: number,       // 接收消息数
  totalTime: number,      // 运行时长
  status: 'running'|'stopped'|'error'
}
```

---

### 5️⃣ 群发模块 (Blaster)

**文件**: `src/js/blaster/blaster.js` (384 行)

**核心类**: `BlasterManager`

**功能**:
- ✅ 联系人轮询分配
- ✅ 账号轮流发送
- ✅ 消息模板支持
- ✅ 发送间隔控制
- ✅ 每账号限制
- ✅ 休息策略
- ✅ 工作时间限制
- ✅ 发送结果统计

**消息类型**:
```javascript
'text'       // 纯文本消息
'image'      // 纯图片消息
'text-image' // 图文混合消息
```

**群发流程**:
```
1. 用户上传 Excel 文件
2. 主进程打开预览窗口
3. 用户选择列 → 提取联系人
4. 配置模板与参数
5. BlasterManager.start() 开始发送
6. 轮询账号 → 轮询联系人
7. 打开聊天 → 填充消息 → 发送
8. 记录结果 → 生成报告
```

**配置参数**:
```javascript
{
  intervalEnabled: boolean,      // 发送间隔
  intervalSeconds: number,
  avgEnabled: boolean,           // 每账号限制
  avgPerAccount: number,
  restEnabled: boolean,          // 休息策略
  restThreshold: number,
  restMinutes: number,
  workingHoursEnabled: boolean,  // 工作时间
  workingHoursStart: number,
  workingHoursEnd: number,
  templateLines: Array<string>,  // 消息模板
  contacts: Array<string>        // 联系人列表
}
```

**关键 IPC 处理器**:
- `blaster-start`: 启动群发
- `blaster-stop`: 停止群发
- `blaster-get-status`: 获取状态
- `blaster-contact-open-excel`: 打开 Excel 预览

---

### 6️⃣ 自动对话模块

**文件**: `main.js` (第 1159-1421 行)

**功能**:
- ✅ 账号配对 (1对1)
- ✅ 主动发起对话
- ✅ 自动回复消息
- ✅ 对话状态跟踪
- ✅ WebView 注册管理

**对话流程**:
```
1. 所有 WebView 注册完成
2. 初始化账号配对
3. 为每对账号发起第一条消息
4. 接收方自动回复
5. 发送方再次回复
6. 循环进行
```

**关键 IPC 处理器**:
- `register-webview`: 注册 WebView
- `start-auto-conversations`: 启动对话
- `get-conversation-status`: 获取对话状态

**事件监听**:
- `wa-message-received`: 接收消息
- `webview-phone-detected`: 手机号检测
- `webview-avatar-detected`: 头像检测

---

### 7️⃣ 进度保存模块

**文件**: `main.js` (第 999-1059 行)

**功能**:
- ✅ 保存养号进度
- ✅ 加载养号进度
- ✅ 清除养号进度
- ✅ 开发/生产环境区分

**进度数据**:
```javascript
{
  timestamp: ISO8601,
  accountStats: {
    [accountId]: { sent, received, totalTime }
  },
  totalStats: { sent, received, totalTime },
  status: 'running'|'stopped'
}
```

**关键 IPC 处理器**:
- `save-warmer-progress`: 保存进度
- `load-warmer-progress`: 加载进度
- `clear-warmer-progress`: 清除进度

---

### 8️⃣ 缓存清理模块

**文件**: `main.js` (第 1064-1111 行)

**功能**:
- ✅ 清除所有 Session 缓存
- ✅ 清除 Cookie
- ✅ 清除 LocalStorage
- ✅ 清除 IndexDB
- ✅ 应用重启

**关键 IPC 处理器**:
- `clear-all-cache`: 清除缓存
- `restart-app`: 重启应用

---

## 🔗 模块间通信

```
App.jsx (React 主应用)
  ├─→ SettingsPanel (设置面板)
  │    ├─→ 账号管理
  │    ├─→ 手机号导入
  │    ├─→ 代理配置
  │    └─→ 群发配置
  ├─→ ChatArea (WebView 容器)
  │    └─→ 养号/群发执行
  └─→ ModuleBar (模块切换)
       ├─→ 养号模块
       ├─→ 群发模块
       └─→ 验证模块

↓ IPC 通信 ↓

main.js (Electron 主进程)
  ├─→ 账号管理
  ├─→ 手机号导入
  ├─→ 代理管理
  ├─→ 进度保存
  ├─→ 群发调度
  └─→ WebView 管理
```

---

## 📊 状态流转图

### 账号状态
```
offline → online → error
  ↓        ↓
  └─→ banned
```

### 养号状态
```
stopped → running → paused → stopped
```

### 群发状态
```
idle → running → resting → running → completed/stopped
```


