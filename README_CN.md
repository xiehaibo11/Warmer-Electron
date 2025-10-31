# 🚀 WhatsApp Warmer - 项目深度了解总结

## 📌 项目概览

**WhatsApp Warmer** 是一个基于 Electron + React 的 **WhatsApp 多账号养号软件**，支持自动养号、群发消息、代理配置等功能。

### 核心特性
- ✅ **多账号管理**: 支持最多 100 个账号
- ✅ **自动养号**: 账号配对、自动对话、消息回复
- ✅ **群发功能**: 批量发送消息、模板支持、进度跟踪
- ✅ **代理支持**: HTTP/SOCKS5/SOCKS4 多协议
- ✅ **数据导入**: Excel 手机号导入、代理列表导入
- ✅ **实时报告**: 养号进度实时推送、群发结果统计

---

## 🏗️ 项目架构

### 三层架构
```
┌─────────────────────────────────────┐
│   React UI 层 (src/js/components)   │  ← 用户交互
├─────────────────────────────────────┤
│   业务逻辑层 (warmer.js, blaster.js)│  ← 核心算法
├─────────────────────────────────────┤
│   Electron 主进程 (main.js)         │  ← 系统集成
└─────────────────────────────────────┘
         ↓ IPC 通信 ↓
┌─────────────────────────────────────┐
│   WebView (WhatsApp Web)            │  ← 实际操作
└─────────────────────────────────────┘
```

### 关键文件统计
| 文件 | 行数 | 功能 |
|------|------|------|
| main.js | 1824 | 主进程核心 |
| warmer.js | 1808 | 养号逻辑 |
| App.jsx | 949 | React 主应用 |
| SettingsPanel.jsx | 1180 | 设置面板 |
| blaster.js | 384 | 群发管理 |
| preload.js | 708 | WebView 预加载 |
| **总计** | **~7000+** | **完整应用** |

---

## 🎯 核心功能模块

### 1. 账号管理
- 添加/删除/重命名账号
- 账号状态跟踪 (offline/online/error/banned)
- 账号统计数据 (发送数/接收数/运行时长)

### 2. 手机号导入
- 从 Excel 文件导入手机号
- 自动清洗格式 (去除空格、连字符)
- 按顺序分配给账号
- 自动生成 WhatsApp JID

### 3. 代理管理
- 支持 HTTP/HTTPS/SOCKS4/SOCKS5
- 多种格式解析 (URL/冒号分隔/标准认证)
- 单个账号配置 + 批量导入
- 代理连接验证

### 4. 自动养号
- 账号配对 (1对1)
- 主动发起对话
- 自动消息回复
- 实时报告推送
- 养号时长模式

### 5. 群发功能
- 联系人轮询分配
- 账号轮流发送
- 消息模板 (文本/图片/图文)
- 发送间隔控制
- 每账号限制
- 休息策略
- 工作时间限制

### 6. 自动对话
- WebView 注册管理
- 账号配对与消息转发
- 手机号自动检测
- 头像自动检测

---

## 🔌 IPC 通信体系

### 主要通道 (30+ 个处理器)

**账号管理**:
```javascript
get-accounts, add-account, delete-account, rename-account,
update-account-status, clear-accounts, update-account-stats
```

**手机号导入**:
```javascript
import-phone-numbers, import-phone-numbers-buffer, update-account-phone
```

**代理管理**:
```javascript
update-account-proxy, import-proxy-list, test-proxy
```

**养号进度**:
```javascript
save-warmer-progress, load-warmer-progress, clear-warmer-progress
```

**群发功能**:
```javascript
blaster-start, blaster-stop, blaster-get-status, blaster-contact-open-excel
```

**对话管理**:
```javascript
register-webview, start-auto-conversations, get-conversation-status
```

**系统操作**:
```javascript
clear-all-cache, restart-app, export-report
```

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
  stats: { sent, received, totalTime },
  proxy: { enabled, type, host, port, username, password }
}
```

### 设置对象
```javascript
{
  minInterval: number,           // 最小间隔
  maxInterval: number,           // 最大间隔
  duration: string,              // 工作时间段
  templates: Array,              // 消息模板
  selectedTemplateIndex: number  // 选中模板
}
```

---

## 🔄 核心业务流程

### 养号流程
```
选择账号 → 配置参数 → 点击 START
    ↓
初始化 WarmerManager
    ↓
账号配对 (A↔B, C↔D)
    ↓
循环发送消息 → 等待回复 → 自动回复
    ↓
实时推送报告到 UI
    ↓
用户点击 STOP 或时间到期
```

### 群发流程
```
上传 Excel 文件 → 打开预览窗口
    ↓
选择列 → 提取联系人
    ↓
配置模板与参数
    ↓
点击 START → BlasterManager.start()
    ↓
轮询账号 → 轮询联系人 → 发送消息
    ↓
记录结果 → 生成报告
```

---

## 🛠️ 技术亮点

1. **多进程隔离**: 主进程 + 渲染进程 + WebView 完全隔离
2. **分区隔离**: 每个账号独立 partition，防止 Cookie 混淆
3. **IPC 通信**: 完整的 invoke/send/on 模式，支持双向通信
4. **数据持久化**: JSON 文件存储 + localStorage 缓存
5. **实时推送**: 订阅者模式，UI 实时更新
6. **代理支持**: 多协议、多格式、自动解析
7. **模板系统**: 文本/图片/图文混合消息支持
8. **性能优化**: 硬件加速禁用、内存优化、定期清理

---

## 📁 文件系统

### 用户数据目录
```
userData/
├── settings.json              # 账号列表 + 全局设置
├── warmer-progress.json       # 养号进度
├── accounts/                  # 账号数据
│   └── {accountId}/           # 每个账号独立分区
└── reports/                   # 导出报告
```

### 开发环境特殊处理
- 开发: 进度保存到 `src/json/warmer-progress.json`
- 生产: 进度保存到 `userData/warmer-progress.json`

---

## 🚀 快速开始

```bash
# 安装依赖
npm install

# 启动开发环境
npm start

# 打包为 exe
npm run build

# Unix 系统启动
npm run start:unix
```

---

## 📚 文档导航

| 文档 | 内容 |
|------|------|
| **PROJECT_DEEP_ANALYSIS.md** | 项目架构、功能模块、数据模型 |
| **TECHNICAL_DETAILS.md** | IPC 通信、文件系统、代理解析、性能优化 |
| **FEATURE_MODULES.md** | 8 个功能模块详解、流程图、配置参数 |
| **DEVELOPMENT_GUIDE.md** | 开发任务、调试技巧、常见问题排查 |
| **README_CN.md** | 本文档 - 项目总体概览 |

---

## 🎓 学习路径

### 初级 (了解项目)
1. 阅读本文档 (README_CN.md)
2. 查看 PROJECT_DEEP_ANALYSIS.md 的架构部分
3. 运行 `npm start` 体验应用

### 中级 (理解业务)
1. 学习 FEATURE_MODULES.md 的 8 个功能模块
2. 阅读 main.js 的 IPC 处理器
3. 理解 warmer.js 的养号逻辑

### 高级 (开发扩展)
1. 学习 TECHNICAL_DETAILS.md 的通信机制
2. 参考 DEVELOPMENT_GUIDE.md 进行开发
3. 修改 blaster.js 实现新功能

---

## 🔍 关键概念

### WebView 隔离
每个账号使用独立的 partition，确保：
- Cookie 完全隔离
- LocalStorage 独立
- 缓存分离
- 防止账号混淆

### 账号 ID 注入
```
ChatArea.jsx 创建 WebView
    ↓
执行 JavaScript 注入 ID
    ↓
preload.js 轮询获取 ID
    ↓
获取成功后注册 WebView
    ↓
主进程存储引用
```

### 消息发送机制
```
主进程 → WebView.send('wa-send-message')
    ↓
preload.js 接收
    ↓
DOM 操作填充输入框
    ↓
模拟用户输入事件
    ↓
点击发送按钮或按 Enter
```

---

## 💡 最佳实践

1. **添加新功能**: 先在 main.js 添加 IPC 处理器，再在 React 组件中调用
2. **修改数据结构**: 同时更新 loadSettings() 和 saveSettings()
3. **调试 WebView**: 使用 preload.js 中的日志追踪
4. **性能优化**: 批量操作而非逐个调用 IPC
5. **错误处理**: 所有 IPC 调用都应有 try-catch

---

## 🎯 下一步

- 查看 `需要实现功能.md` 了解待实现的伪按钮消息功能
- 参考 DEVELOPMENT_GUIDE.md 进行开发
- 运行测试验证功能

---

**项目完全深度了解完成！** 🎉

所有关键信息已整理到 4 份详细文档中，涵盖架构、技术、功能、开发等全方位内容。


