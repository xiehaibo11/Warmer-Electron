# WhatsApp Warmer - 项目深度分析

## 📋 项目概述

**项目名称**: WhatsApp Warmer (WhatsApp 多账号养号软件)  
**技术栈**: Electron + React + Node.js  
**版本**: 1.0.0  
**主要功能**: 多账号管理、自动养号、群发消息、代理配置

---

## 🏗️ 项目架构

### 核心层次结构
```
Warmer Electron/
├── main.js                 # Electron 主进程（核心）
├── server.js              # 静态服务器（开发预览）
├── package.json           # 项目配置
└── src/
    ├── html/              # HTML 模板
    │   ├── index.html     # 主应用入口
    │   ├── blaster.html   # 群发功能页面
    │   └── excel-preview.html
    ├── js/
    │   ├── App.jsx        # React 主应用组件
    │   ├── renderer.jsx   # 渲染进程入口
    │   ├── preload.js     # WebView 预加载脚本
    │   ├── warmer.js      # 养号管理器（核心业务逻辑）
    │   ├── blaster/       # 群发模块
    │   │   ├── blaster.js # 群发管理器
    │   │   ├── state.js   # 状态管理
    │   │   └── main.js    # UI 控制
    │   ├── components/    # React 组件库
    │   ├── services/      # API 服务
    │   └── utils/         # 工具函数
    ├── css/               # 样式文件
    └── json/              # 数据存储
```

---

## 🔑 核心功能模块

### 1. **主进程 (main.js)** - 1824 行
**职责**: 应用生命周期、IPC 通信、数据持久化

**关键功能**:
- 窗口管理与 WebView 创建
- 账号数据 CRUD（增删改查）
- 手机号导入（Excel）
- 代理配置管理
- 养号进度保存/加载
- 群发任务调度（Blaster System）
- 自动对话启动（配对账号）

**关键 IPC 处理器**:
```javascript
- get-accounts / add-account / delete-account
- import-phone-numbers / import-phone-numbers-buffer
- update-account-proxy / import-proxy-list
- save-warmer-progress / load-warmer-progress
- blaster-start / blaster-stop / blaster-get-status
- start-auto-conversations / get-conversation-status
```

**数据存储**:
- `settings.json`: 账号列表、全局设置
- `warmer-progress.json`: 养号进度
- 账号数据目录: `userData/accounts/`

---

### 2. **养号管理器 (warmer.js)** - 1808 行
**职责**: 自动养号的核心业务逻辑

**关键类**: `WarmerManager`

**主要功能**:
- 账号轮询与配对
- 消息模板管理
- 自动发送与回复
- 实时报告订阅
- 养号时长模式
- 账号状态监控

**核心方法**:
```javascript
- init(accounts, settings)        // 初始化
- start()                         // 启动养号
- stop()                          // 停止养号
- sendMessage(accountId, text)    // 发送消息
- onReport(handler)               // 订阅报告
```

---

### 3. **群发管理器 (blaster.js)** - 384 行
**职责**: 批量消息发送

**关键类**: `BlasterManager`

**功能**:
- 联系人轮询分配
- 账号轮流发送
- 消息模板支持（文本/图片/图文）
- 发送间隔控制
- 发送结果统计

**消息类型**:
- `text`: 纯文本
- `image`: 纯图片
- `text-image`: 图文混合

---

### 4. **React 组件系统**
**主应用 (App.jsx)**: 949 行
- 状态管理（账号、设置、运行状态）
- 模块切换（养号/群发/验证）
- 对话框管理
- 自动启停调度

**关键组件**:
- `AccountList.jsx`: 账号列表展示
- `ChatArea.jsx`: WebView 容器与聊天区域
- `SettingsPanel.jsx`: 1180 行 - 设置与配置面板
- `ModuleBar.jsx`: 功能模块切换
- `UploadButton.jsx`: 文件上传

---

## 🔄 数据流与通信

### IPC 通信流程
```
Renderer (React) 
    ↓ ipcRenderer.invoke/send
Main Process (Electron)
    ↓ 处理业务逻辑
    ↓ 文件系统操作
    ↓ WebView 管理
Renderer ← ipcRenderer.on (事件推送)
```

### WebView 注册流程
1. `ChatArea.jsx` 创建 WebView
2. `preload.js` 在 WebView 中执行
3. 获取账号 ID（命令行参数 → window 对象）
4. 向主进程注册 WebView (`register-webview`)
5. 主进程存储 WebView 引用用于消息发送

---

## 📊 数据模型

### 账号对象
```javascript
{
  id: string,                    // 唯一标识
  name: string,                  // 账号名称
  status: 'offline'|'online'|'error'|'banned',
  phone: string,                 // 手机号
  jid: string,                   // WhatsApp JID
  avatarUrl: string,             // 头像 URL
  createdAt: ISO8601,
  stats: { sent, received, totalTime },
  proxy: {
    enabled: boolean,
    type: 'http'|'socks5'|'socks4',
    host, port, username, password
  }
}
```

### 设置对象
```javascript
{
  minInterval: number,           // 最小间隔（秒）
  maxInterval: number,           // 最大间隔（秒）
  chatRounds: number,            // 聊天轮次
  duration: string,              // 工作时间段 "09:30-20:30"
  autoScheduleEnabled: boolean,  // 自动启停
  templates: Array,              // 消息模板
  selectedTemplateIndex: number  // 选中模板
}
```

---

## 🎯 关键业务流程

### 养号流程
1. 用户选择账号 → 点击 START
2. `WarmerManager.start()` 初始化
3. 账号配对（1对1）
4. 循环发送消息 → 等待回复 → 自动回复
5. 实时报告推送到 UI
6. 用户点击 STOP 或时间到期

### 群发流程
1. 用户上传 Excel 文件
2. 主进程打开预览窗口
3. 用户选择列 → 提取联系人
4. 配置模板与参数
5. `BlasterManager.start()` 开始发送
6. 轮询账号 → 轮询联系人 → 发送
7. 生成报告

---

## 🛠️ 技术亮点

1. **多进程架构**: 主进程 + 渲染进程 + WebView 隔离
2. **IPC 通信**: 完整的 invoke/send/on 模式
3. **数据持久化**: JSON 文件存储 + localStorage
4. **实时报告**: 订阅者模式推送
5. **代理支持**: HTTP/SOCKS5/SOCKS4 多协议
6. **模板系统**: 文本/图片/图文混合消息

---

## 📝 待实现功能

根据 `需要实现功能.md`:
- **伪按钮消息功能**: 在 blaster.js 中添加 `generateFakeButton()` 和 `generateButtonMessage()`
- 格式: `${color} [ ${text} ](${url})`
- 支持 buttonMode 配置

---

## 🔍 关键文件速查

| 文件 | 行数 | 功能 |
|------|------|------|
| main.js | 1824 | 主进程核心 |
| warmer.js | 1808 | 养号逻辑 |
| App.jsx | 949 | React 主应用 |
| SettingsPanel.jsx | 1180 | 设置面板 |
| blaster.js | 384 | 群发管理 |
| preload.js | 708 | WebView 预加载 |

---

## 🚀 启动命令

```bash
npm start              # 启动应用
npm run build          # 打包为 exe
npm run start:unix     # Unix 系统启动
```

---

## 📌 重要笔记

1. **contextIsolation**: 设置为 false，允许 preload 访问 window
2. **WebView 隔离**: 每个账号独立 partition，避免 Cookie 混淆
3. **性能优化**: 禁用硬件加速、后台节流、GPU 黑名单
4. **编码处理**: Windows 下强制 UTF-8 编码
5. **代理解析**: 支持多种格式 (URL/冒号分隔/标准认证)


