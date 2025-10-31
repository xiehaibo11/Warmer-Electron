# WhatsApp Warmer - 开发指南

## 🚀 快速开始

### 环境要求
- Node.js 14+
- npm 或 yarn
- Windows 10+ (主要开发平台)

### 安装与运行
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

## 📁 项目结构速查

```
src/
├── html/                    # HTML 模板
│   ├── index.html          # 主应用
│   ├── blaster.html        # 群发页面
│   └── excel-preview.html  # Excel 预览
├── js/
│   ├── App.jsx             # React 主应用 (949 行)
│   ├── renderer.jsx        # 渲染进程入口
│   ├── preload.js          # WebView 预加载 (708 行)
│   ├── warmer.js           # 养号管理器 (1808 行)
│   ├── blaster/            # 群发模块
│   │   ├── blaster.js      # 群发管理器 (384 行)
│   │   ├── state.js        # 状态管理 (73 行)
│   │   └── main.js         # UI 控制 (49 行)
│   ├── components/         # React 组件
│   │   ├── AccountList.jsx
│   │   ├── ChatArea.jsx
│   │   ├── SettingsPanel.jsx (1180 行)
│   │   ├── ModuleBar.jsx
│   │   └── buttons/
│   ├── services/           # API 服务
│   ├── utils/              # 工具函数
│   └── vendor/             # 第三方库 (本地)
├── css/                    # 样式文件
├── json/                   # 数据存储
└── assets/                 # 资源文件

main.js                     # Electron 主进程 (1824 行)
server.js                   # 静态服务器 (59 行)
package.json               # 项目配置
```

---

## 🔧 常见开发任务

### 1. 添加新的 IPC 处理器

**在 main.js 中**:
```javascript
// 添加处理器
ipcMain.handle('my-new-handler', async (event, param1, param2) => {
  try {
    // 业务逻辑
    const result = await doSomething(param1, param2);
    return { success: true, data: result };
  } catch (error) {
    return { success: false, message: error.message };
  }
});
```

**在 React 组件中调用**:
```javascript
const { ipcRenderer } = window.require('electron');
const result = await ipcRenderer.invoke('my-new-handler', param1, param2);
```

---

### 2. 添加新的 React 组件

**创建文件**: `src/js/components/MyComponent.jsx`
```javascript
const { useState, useEffect } = React;

function MyComponent({ prop1, prop2, onAction }) {
  const [state, setState] = useState(null);
  
  useEffect(() => {
    // 初始化逻辑
  }, []);
  
  return (
    <div className="my-component">
      {/* JSX 内容 */}
    </div>
  );
}

// 注册到全局
window.MyComponent = MyComponent;
```

**在 index.html 中加载**:
```html
<script type="text/babel" src="../js/components/MyComponent.jsx"></script>
```

---

### 3. 修改 WebView 消息发送逻辑

**文件**: `src/js/blaster/blaster.js` (第 213-316 行)

**关键方法**: `sendToContact(accountId, contact, templateData)`

```javascript
// 获取 WebView
const acc = auto._debug.accountRegistry.get(accountId);
const webview = acc.webview;

// 执行 JavaScript
const script = `(() => {
  // 在 WebView 中执行的代码
  const input = document.querySelector('[contenteditable="true"]');
  input.textContent = "消息内容";
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  // 发送消息
})();`;

return webview.executeJavaScript(script);
```

---

### 4. 添加新的消息模板类型

**在 state.js 中**:
```javascript
// 添加新类型到 addTemplate 函数
const msgType = type || 'text'; // 可选: 'text', 'image', 'text-image', 'video'

// 验证新类型
if (msgType === 'video' && !videoData) return false;
```

**在 blaster.js 中**:
```javascript
// 在 sendToContact 方法中添加新类型处理
if (msgType === 'video') {
  // 视频发送逻辑
  const script = `(() => {
    // 视频上传和发送代码
  })();`;
  return webview.executeJavaScript(script);
}
```

---

### 5. 修改账号数据结构

**在 main.js 中** (第 312-330 行):
```javascript
const newAccount = {
  id: Date.now().toString(),
  name: accountName,
  status: 'offline',
  // 添加新字段
  newField: defaultValue,
  // ...
};
```

**迁移现有数据**:
```javascript
function migrateAccountData(account) {
  if (!account.newField) {
    account.newField = defaultValue;
  }
  return account;
}
```

---

## 🐛 调试技巧

### 1. 打开开发者工具
```javascript
// 在 main.js 中
mainWindow.webContents.openDevTools();
```

### 2. 查看主进程日志
```bash
# 启动时查看控制台输出
npm start
```

### 3. 调试 WebView
```javascript
// 在 preload.js 中添加日志
console.log('[PRELOAD] 账号ID:', WA_ID);

// 在 ChatArea.jsx 中
console.log('[ChatArea] WebView 已创建:', accountId);
```

### 4. 检查 IPC 通信
```javascript
// 在 main.js 中
ipcMain.handle('my-handler', async (event, ...args) => {
  console.log('[IPC] 收到请求:', args);
  // ...
  console.log('[IPC] 返回结果:', result);
  return result;
});
```

---

## 📊 数据流调试

### 追踪账号数据
```javascript
// 在 main.js 中
const settings = loadSettings();
console.log('当前账号:', JSON.stringify(settings.accounts, null, 2));
```

### 追踪 WebView 注册
```javascript
// 在 main.js 中
ipcMain.on('register-webview', (event, { accountId, wcId }) => {
  console.log('[MAIN] 注册 WebView:', accountId, wcId);
  console.log('[MAIN] 当前 WebView 数量:', Object.keys(webviews).length);
});
```

### 追踪群发进度
```javascript
// 在 blaster.js 中
console.log(`Blaster: 发送进度 ${this._idx}/${this.assignments.length}`);
```

---

## 🔍 常见问题排查

### 问题 1: 账号 ID 注入失败
**症状**: 手机号检测失败，出现 `wa_unknown_*` ID

**排查步骤**:
1. 检查 `ChatArea.jsx` 的 `executeJavaScript` 是否成功
2. 查看 `preload.js` 的轮询日志
3. 确认 `contextIsolation: false` 配置

**解决方案**:
```javascript
// 在 ChatArea.jsx 中增加日志
webview.webContents.executeJavaScript(`
  window.WA_ACCOUNT_ID = '${accountId}';
  console.log('[INJECT] 账号ID已注入:', window.WA_ACCOUNT_ID);
`);
```

---

### 问题 2: WebView 消息发送失败
**症状**: 消息未发送，控制台无错误

**排查步骤**:
1. 检查输入框选择器是否正确
2. 验证 WhatsApp Web 界面是否加载完成
3. 检查发送按钮是否存在

**解决方案**:
```javascript
// 在 blaster.js 中增加调试代码
const script = `(() => {
  const input = document.querySelector('[contenteditable="true"]');
  console.log('[DEBUG] 输入框:', input);
  console.log('[DEBUG] 输入框内容:', input?.textContent);
  // ...
})();`;
```

---

### 问题 3: 代理配置不生效
**症状**: 账号仍使用直连，未使用代理

**排查步骤**:
1. 检查代理配置是否完整（host + port）
2. 验证代理格式是否正确
3. 检查 WebView partition 是否正确

**解决方案**:
```javascript
// 在 main.js 中验证代理
const proxy = acc.proxy;
console.log('代理配置:', {
  enabled: proxy.enabled,
  type: proxy.type,
  host: proxy.host,
  port: proxy.port,
  hasAuth: !!proxy.username
});
```

---

## 📝 代码规范

### 命名规范
- 类名: PascalCase (WarmerManager)
- 函数名: camelCase (loadSettings)
- 常量: UPPER_SNAKE_CASE (DATA_DIR)
- 变量: camelCase (accountId)

### 注释规范
```javascript
/**
 * 函数描述
 * @param {type} paramName - 参数描述
 * @returns {type} 返回值描述
 */
function myFunction(paramName) {
  // 实现细节注释
}
```

### 错误处理
```javascript
try {
  // 业务逻辑
} catch (error) {
  console.error('操作失败:', error);
  return { success: false, message: error.message };
}
```

---

## 🚀 性能优化建议

1. **减少 IPC 调用**: 批量操作而非逐个调用
2. **缓存数据**: 使用 localStorage 缓存不常变化的数据
3. **异步操作**: 使用 async/await 避免阻塞
4. **定期清理**: 清除已销毁的 WebView 引用
5. **内存管理**: 及时释放大对象引用

---

## 📚 相关文档

- `PROJECT_DEEP_ANALYSIS.md` - 项目深度分析
- `TECHNICAL_DETAILS.md` - 技术细节
- `FEATURE_MODULES.md` - 功能模块详解


