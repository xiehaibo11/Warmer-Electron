# WhatsApp Warmer - 技术细节文档

## 🔧 核心技术栈

### 依赖包
```json
{
  "electron": "^27.0.0",           // 桌面应用框架
  "electron-builder": "^24.6.4",   // 打包工具
  "exceljs": "^4.3.0",             // Excel 读写
  "electron-store": "^8.1.0",      // 数据持久化
  "socks-proxy-agent": "^8.0.5"    // SOCKS 代理支持
}
```

### 前端框架
- React (本地 vendor 版本，离线可用)
- Babel (JSX 转译)
- 原生 CSS (无 CSS-in-JS 框架)

---

## 🔌 IPC 通信详解

### 主要通道

#### 账号管理
```javascript
// 获取所有账号
await ipcRenderer.invoke('get-accounts')
// 返回: Array<Account>

// 添加账号
await ipcRenderer.invoke('add-account', accountName)
// 返回: { success, account }

// 删除账号
await ipcRenderer.invoke('delete-account', accountId)

// 重命名账号
await ipcRenderer.invoke('rename-account', accountId, newName)

// 更新账号状态
await ipcRenderer.invoke('update-account-status', accountId, status)
```

#### 手机号导入
```javascript
// 从文件路径导入
await ipcRenderer.invoke('import-phone-numbers', filePath)

// 从文件缓冲导入（推荐）
await ipcRenderer.invoke('import-phone-numbers-buffer', fileBuffer)

// 更新单个账号手机号
await ipcRenderer.invoke('update-account-phone', accountId, phone)
```

#### 代理管理
```javascript
// 更新单个账号代理
await ipcRenderer.invoke('update-account-proxy', accountId, proxyConfig)

// 批量导入代理列表
await ipcRenderer.invoke('import-proxy-list', proxyListText)

// 测试代理连接
await ipcRenderer.invoke('test-proxy', accountId)
```

#### 养号进度
```javascript
// 保存进度
await ipcRenderer.invoke('save-warmer-progress', progressData)

// 加载进度
const progress = await ipcRenderer.invoke('load-warmer-progress')

// 清除进度
await ipcRenderer.invoke('clear-warmer-progress')
```

#### 群发功能
```javascript
// 启动群发
await ipcRenderer.invoke('blaster-start', config)

// 停止群发
await ipcRenderer.invoke('blaster-stop')

// 获取群发状态
const status = await ipcRenderer.invoke('blaster-get-status')

// 打开 Excel 预览
await ipcRenderer.invoke('blaster-contact-open-excel', fileBuffer)
```

#### 事件监听
```javascript
// 账号状态更新
ipcRenderer.on('account-status-updated', (event, { accountId, status }) => {})

// 手机号自动检测
ipcRenderer.on('account-phone-updated', (event, { accountId, phone }) => {})

// 头像自动检测
ipcRenderer.on('account-avatar-updated', (event, { accountId, avatarUrl }) => {})

// 群发状态推送
ipcRenderer.on('blaster-status', (event, { status, message, ...data }) => {})

// 联系人数据推送
ipcRenderer.on('blaster-contact-data', (event, { contacts, sheetName, columnIndex }) => {})
```

---

## 📁 文件系统结构

### 用户数据目录 (userData)
```
userData/
├── settings.json              # 全局设置 + 账号列表
├── warmer-progress.json       # 养号进度
├── accounts/                  # 账号数据目录
│   ├── {accountId}/           # 每个账号独立分区
│   │   ├── Cache/
│   │   ├── Code Cache/
│   │   └── ...
└── reports/                   # 导出报告
    └── report_*.xlsx
```

### 开发环境特殊处理
```javascript
// 开发环境：进度保存到 src/json/warmer-progress.json
// 打包后：进度保存到 userData/warmer-progress.json
const PROGRESS_FILE = getProgressFilePath();
```

---

## 🌐 WebView 隔离机制

### 分区隔离
```javascript
// 每个账号使用独立 partition
const partition = `persist:account_${accountId}`;

// 优点：
// 1. Cookie 完全隔离
// 2. LocalStorage 独立
// 3. 缓存分离
// 4. 防止账号混淆
```

### 账号 ID 注入流程
```
1. ChatArea.jsx 创建 WebView
2. 执行 JavaScript 注入账号 ID
   window.WA_ACCOUNT_ID = accountId
3. preload.js 轮询获取 ID（最多 10 秒）
4. 获取成功后注册 WebView
5. 主进程存储 WebView 引用
```

### 消息发送机制
```javascript
// 主进程向 WebView 发送消息
webview.send('wa-send-message', { text: message })

// WebView 中的 preload 接收并处理
// 通过 DOM 操作填充输入框
// 模拟用户输入事件
// 点击发送按钮或按 Enter
```

---

## 🔐 代理配置解析

### 支持的格式
```javascript
// 1. URL 格式
http://127.0.0.1:8080
socks5://user:pass@127.0.0.1:1080

// 2. 冒号分隔格式
username:password:host:port

// 3. 标准认证格式
username:password@host:port

// 4. 简化格式
127.0.0.1:8080
```

### 解析逻辑
```javascript
function parseProxyString(proxyStr) {
  // 1. 检测协议 (http/https/socks4/socks5)
  // 2. 提取认证信息 (username:password)
  // 3. 提取主机和端口
  // 4. 返回标准化对象
  return { type, host, port, username, password }
}
```

---

## 📊 群发配置对象

```javascript
{
  intervalEnabled: boolean,      // 启用发送间隔
  intervalSeconds: number,       // 间隔秒数
  avgEnabled: boolean,           // 启用每账号限制
  avgPerAccount: number,         // 每账号最多发送数
  restEnabled: boolean,          // 启用休息策略
  restThreshold: number,         // 休息阈值（发送数）
  restMinutes: number,           // 休息时长
  workingHoursEnabled: boolean,  // 启用工作时间
  workingHoursStart: number,     // 开始小时
  workingHoursEnd: number,       // 结束小时
  templateLines: Array<string>,  // 消息模板行
  contacts: Array<string>        // 联系人列表
}
```

---

## 🎨 消息模板系统

### 模板对象
```javascript
{
  id: string,                    // 唯一标识
  name: string,                  // 模板名称
  type: 'text'|'image'|'text-image',
  lines: Array<string>,          // 文本行（轮询使用）
  image: string|null             // Base64 图片数据
}
```

### 消息发送流程
```javascript
// 1. 选择模板
const template = BlasterState.getSelectedTemplate()

// 2. 轮询选择文本行
const textLine = template.lines[index % template.lines.length]

// 3. 根据类型发送
if (type === 'text') {
  // 纯文本：填充输入框 → 发送
} else if (type === 'image' || type === 'text-image') {
  // 图片：转换 Base64 → Blob → 粘贴事件 → 发送
}
```

---

## 🔄 养号配对逻辑

### 简单配对算法
```javascript
// 账号列表: [A, B, C, D]
// 配对结果: A↔B, C↔D

for (let i = 0; i < accountIds.length; i += 2) {
  if (i + 1 < accountIds.length) {
    accountPairs.set(accountIds[i], accountIds[i+1])
    accountPairs.set(accountIds[i+1], accountIds[i])
  }
}
```

### 消息流
```
A 发送消息 → B 接收
B 自动回复 → A 接收
A 自动回复 → B 接收
... 循环
```

---

## 🛡️ 错误处理

### 常见错误代码
```javascript
'account_not_found'      // 账号不存在
'account_banned'         // 账号被封禁
'webview-not-found'      // WebView 不可用
'input-not-found'        // 输入框不存在
'send-button-not-found'  // 发送按钮不存在
'image-data-missing'     // 图片数据缺失
'unsupported-message-type' // 不支持的消息类型
```

---

## 🚀 性能优化

### Electron 优化
```javascript
app.commandLine.appendSwitch('disable-software-rasterizer')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=4096')
app.disableHardwareAcceleration()
```

### 定期清理
```javascript
// 每 30 秒清理已销毁的 WebView 引用
setInterval(cleanupWebviews, 30000)

// 清除所有缓存
await session.clearCache()
await session.clearStorageData()
```


