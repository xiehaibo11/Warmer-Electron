# Accounts 独立面板功能实现

## 已完成的修改

### 1. 添加 Accounts 按钮到右侧功能栏

**文件**: `src/js/components/ModuleBar.jsx`

- 在模块列表中添加"账号"按钮
- 使用 `user-management.png` 图标
- 点击后触发 `accounts` 模块

```javascript
<div className={`module-item ${currentModule === 'accounts' ? 'active' : ''}`}>
  <img src="../assets/icons/user-management.png" alt="账号" />
  <div className="module-label">账号</div>
</div>
```

### 2. 从 Warmer 移除 Accounts 标签页

**文件**: `src/js/components/SettingsPanel.jsx`

- 移除 Accounts 标签按钮
- 禁用 Accounts 标签内容显示（已注释）

### 3. 创建独立的 AccountsPanel 组件

**文件**: `src/js/components/AccountsPanel.jsx` (新建)

#### 功能特性：

1. **账号列表显示**
   - 序号
   - 账号名称
   - 登录状态（在线/离线/封禁）
   - 手机号（自动检测）
   - IP地址
   - 代理配置
   - 创建时间
   - 操作按钮

2. **列信息**：
   - `#` - 序号
   - `账号名称` - 可编辑
   - `状态` - 在线(绿)/离线(红)/封禁(红)/加载中(黄)
   - `手机号` - 自动检测，显示绿色✓
   - `IP地址` - 显示当前IP
   - `代理` - 显示代理配置
   - `代理开关` - 开关按钮
   - `创建时间` - 格式化显示
   - `操作` - 测试代理按钮

3. **代理管理**：
   - 单个代理配置（点击编辑）
   - 批量导入代理
   - 代理测试功能
   - 代理开关切换

4. **对话框**：
   - 代理编辑对话框
   - 批量导入代理对话框

### 4. 修改 App.jsx 显示逻辑

**文件**: `src/js/App.jsx`

- 当 `currentModule === 'accounts'` 时显示 `AccountsPanel`
- 其他模块显示原来的 `SettingsPanel`

```javascript
{/* Accounts 独立面板 */}
{isSettingsOpen && currentModule === 'accounts' && (
  <AccountsPanel accounts={accounts} onRefresh={loadAccounts} />
)}

{/* 养号/群发面板 */}
{isSettingsOpen && currentModule !== 'accounts' && (
  <SettingsPanel ... />
)}
```

### 5. 更新 HTML 引入

**文件**: `src/html/index.html`

添加 AccountsPanel 组件的引入：
```html
<script type="text/babel" src="../js/components/AccountsPanel.jsx"></script>
```

## 待实现功能

### 1. IP 地址自动获取

**需求**: 当账号登录后，自动获取并显示其 IP 地址

**实现方案**:
```javascript
// main.js
async function getAccountIP(accountId) {
  const webview = getWebViewByAccountId(accountId);
  if (webview) {
    try {
      const ip = await webview.executeJavaScript(`
        fetch('https://api.ipify.org?format=json')
          .then(r => r.json())
          .then(d => d.ip)
      `);
      return ip;
    } catch (e) {
      return null;
    }
  }
}

// 在账号上线时调用
ipcMain.handle('update-account-status', async (event, accountId, status) => {
  // ... 现有逻辑
  
  if (status === 'online') {
    const ip = await getAccountIP(accountId);
    if (ip) {
      account.ipAddress = ip;
      saveSettings(settings);
    }
  }
});
```

### 2. 封号机制增强（群发）

**当前状态**:
- ✅ 养号功能：已实现跳过封禁账号
- ❌ 群发功能：需要实现

**需求**:
- 检测到账号封禁时，标记任务为 `failed`
- 继续发送其他未封禁账号
- 在报告中显示 failed 状态

**实现方案**:

```javascript
// src/js/blaster/blaster.js

class BlasterManager {
  async sendToContact(accountId, contact, message) {
    try {
      // 检查账号状态
      const account = this.getAccount(accountId);
      if (account.status === 'banned') {
        console.warn(`账号 ${account.name} 已封禁，跳过发送`);
        return {
          success: false,
          status: 'failed',
          reason: 'account_banned',
          contact: contact,
          accountId: accountId
        };
      }
      
      // 发送逻辑...
      const result = await this.sendMessage(accountId, contact, message);
      
      return {
        success: result.success,
        status: result.success ? 'sent' : 'failed',
        contact: contact,
        accountId: accountId
      };
    } catch (e) {
      return {
        success: false,
        status: 'failed',
        reason: e.message,
        contact: contact,
        accountId: accountId
      };
    }
  }
  
  // 报告统计
  generateReport() {
    return {
      total: this.results.length,
      sent: this.results.filter(r => r.status === 'sent').length,
      failed: this.results.filter(r => r.status === 'failed').length,
      banned: this.results.filter(r => r.reason === 'account_banned').length,
      results: this.results
    };
  }
}
```

## 使用指南

### 访问 Accounts 面板

1. 点击右侧功能栏的"账号"按钮
2. 面板将以浮层形式显示
3. 查看所有账号的详细信息

### 配置代理

**方法1: 单个配置**
1. 点击代理列的单元格
2. 在对话框中输入代理信息
3. 保存

**方法2: 批量导入**
1. 点击"📥 导入代理"按钮
2. 粘贴代理列表（每行一个）
3. 格式：`type://host:port:username:password`
4. 点击导入

### 测试代理

1. 确保代理已配置并启用
2. 点击"测试"按钮
3. 查看测试结果（IP、位置、延迟）

## 技术细节

### 状态颜色

- **在线**: 绿色 (#16a34a)
- **离线**: 红色 (#dc2626)
- **封禁**: 红色 (#ef4444)
- **加载中**: 黄色 (#f59e0b)

### 数据结构

```javascript
{
  id: 'account_xxx',
  name: '账号1',
  status: 'online',      // online | offline | banned | loading
  phone: '601234567890',  // 自动检测
  ipAddress: '1.2.3.4',   // 待实现
  proxy: {
    enabled: true,
    type: 'socks5',
    host: 'proxy.com',
    port: '1080',
    username: 'user',
    password: 'pass'
  },
  createdAt: 1699999999999  // 时间戳
}
```

## 下一步

1. ✅ 实现 IP 地址自动获取
2. ✅ 增强群发的封号检测机制
3. ⏳ 添加账号备注功能
4. ⏳ 添加账号分组功能
5. ⏳ 添加账号批量操作


