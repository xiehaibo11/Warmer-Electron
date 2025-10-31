# 群发功能 - Instances 实例集成说明

## 📋 功能概述

在 **Send Message（群发）** 功能中，**Instances 下拉框** 现在会自动显示所有**活跃且有手机号的账号**，用户可以选择从哪个账号发送消息。

---

## 🔄 实现逻辑

### 1. 筛选条件

**活跃账号** 必须同时满足以下条件：
```javascript
account.status === 'online' && account.phone
```

- ✅ **状态为 online**：账号已登录且在线
- ✅ **有手机号**：已自动检测到手机号

### 2. 数据流

```
┌─────────────────────────────────────────────────────────────┐
│  第1步：用户打开 Send Message 界面                         │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ↓
┌─────────────────────────────────────────────────────────────┐
│  第2步：BlasterPanel 组件加载                               │
├─────────────────────────────────────────────────────────────┤
│  • useEffect 触发                                           │
│  • 调用 ipcRenderer.invoke('load-settings')                │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ↓
┌─────────────────────────────────────────────────────────────┐
│  第3步：主进程返回设置数据                                 │
├─────────────────────────────────────────────────────────────┤
│  • main.js 处理 'load-settings' IPC                        │
│  • 调用 loadSettings()                                      │
│  • 返回完整的 settings 对象（包含 accounts 数组）          │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ↓
┌─────────────────────────────────────────────────────────────┐
│  第4步：前端筛选活跃账号                                   │
├─────────────────────────────────────────────────────────────┤
│  const active = settings.accounts.filter(acc =>            │
│    acc.status === 'online' && acc.phone                    │
│  );                                                         │
│                                                             │
│  setActiveAccounts(active);                                │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ↓
┌─────────────────────────────────────────────────────────────┐
│  第5步：渲染 Instances 下拉框                              │
├─────────────────────────────────────────────────────────────┤
│  <select>                                                   │
│    <option value="">Select Instance</option>               │
│    {activeAccounts.map(acc => (                            │
│      <option value={acc.id}>                               │
│        {acc.name} ({acc.phone})                            │
│      </option>                                              │
│    ))}                                                      │
│  </select>                                                  │
└─────────────────────────────────────────────────────────────┘
```

---

## 📁 相关文件

### 1. `src/js/components/BlasterPanel.jsx`

#### 新增状态
```javascript
// 🔥 获取活跃账号列表（状态为 online 且有 phone 的账号）
const [activeAccounts, setActiveAccounts] = useState([]);

// 获取 electron IPC
const ipcRenderer = window.require ? window.require('electron').ipcRenderer : null;
```

#### 加载账号逻辑
```javascript
useEffect(() => {
  const loadAccounts = async () => {
    if (!ipcRenderer) return;
    try {
      const settings = await ipcRenderer.invoke('load-settings');
      if (settings && settings.accounts) {
        // 筛选状态为 online 且有手机号的账号
        const active = settings.accounts.filter(acc => 
          acc.status === 'online' && acc.phone
        );
        setActiveAccounts(active);
        
        // 默认选择第一个账号
        if (active.length > 0 && !selectedInstance) {
          setSelectedInstance(active[0].id);
        }
      }
    } catch (error) {
      console.error('加载账号失败:', error);
    }
  };
  
  loadAccounts();
  
  // 监听账号更新
  if (ipcRenderer) {
    const handleAccountUpdate = () => loadAccounts();
    ipcRenderer.on('account-phone-updated', handleAccountUpdate);
    ipcRenderer.on('account-status-updated', handleAccountUpdate);
    
    return () => {
      ipcRenderer.removeListener('account-phone-updated', handleAccountUpdate);
      ipcRenderer.removeListener('account-status-updated', handleAccountUpdate);
    };
  }
}, []);
```

#### 渲染下拉框
```javascript
<select
  value={selectedInstance}
  onChange={(e) => setSelectedInstance(e.target.value)}
  style={{
    width: '100%',
    padding: '10px 12px',
    border: '1px solid #ddd',
    borderRadius: '4px',
    fontSize: '14px',
    background: '#fff',
    outline: 'none'
  }}
>
  <option value="">Select Instance</option>
  {activeAccounts.map(acc => (
    <option key={acc.id} value={acc.id}>
      {acc.name} ({acc.phone})
    </option>
  ))}
</select>
```

---

### 2. `main.js`

#### 新增 IPC 处理器
```javascript
/**
 * 🔥 加载设置（用于 BlasterPanel 获取账号列表）
 */
ipcMain.handle('load-settings', async (event) => {
  try {
    const settings = loadSettings();
    return settings;
  } catch (error) {
    console.error('❌ 加载设置失败:', error);
    return { accounts: [], settings: {} };
  }
});
```

**作用**：
- 接收来自 `BlasterPanel` 的请求
- 调用 `loadSettings()` 读取 `settings.json`
- 返回完整的设置对象（包括账号列表）

---

## 🎯 Instances 下拉框显示格式

### 选项格式
```
账号名称 (手机号)
```

### 示例
```
test123 (601172100343)
MyAccount (601163863430)
Business01 (60123456789)
```

---

## 🔍 筛选逻辑详解

### 代码
```javascript
const active = settings.accounts.filter(acc => 
  acc.status === 'online' && acc.phone
);
```

### 筛选规则

| 账号状态 | 手机号 | 是否显示 | 原因 |
|---------|--------|---------|------|
| `online` | ✅ 有 | ✅ 是 | 满足所有条件 |
| `online` | ❌ 无 | ❌ 否 | 缺少手机号 |
| `offline` | ✅ 有 | ❌ 否 | 账号未在线 |
| `banned` | ✅ 有 | ❌ 否 | 账号已封禁 |
| `offline` | ❌ 无 | ❌ 否 | 账号未在线且无手机号 |

---

## 🔄 实时更新机制

### 监听事件
```javascript
// 监听账号更新
ipcRenderer.on('account-phone-updated', handleAccountUpdate);
ipcRenderer.on('account-status-updated', handleAccountUpdate);
```

### 触发时机

#### 1. **手机号检测成功** (`account-phone-updated`)
```javascript
// main.js
mainWindow.webContents.send('account-phone-updated', {
  accountId: accountId,
  phone: cleanPhone
});
```

#### 2. **账号状态变化** (`account-status-updated`)
- 账号从 `offline` 变为 `online`
- 账号从 `online` 变为 `banned`
- 账号重新登录

### 更新流程
```
事件触发 → handleAccountUpdate() → loadAccounts() → 重新筛选 → 更新下拉框
```

---

## 🚀 使用流程

### 1. 添加账号并检测手机号
```
1. 点击"添加新账号"
2. 扫码登录 WhatsApp Web
3. 等待5-8秒，手机号自动检测
4. ✅ 账号状态变为 online
5. ✅ 手机号显示在账号列表
```

### 2. 打开 Send Message 界面
```
1. 点击左侧菜单的"发送消息"图标
2. Send Message 界面打开
3. ✅ Instances 下拉框自动加载活跃账号
4. ✅ 默认选中第一个账号
```

### 3. 选择发送账号
```
1. 点击 Instances 下拉框
2. 查看所有活跃账号列表
   格式：test123 (601172100343)
3. 选择要使用的账号
4. ✅ 选中的账号 ID 存储在 selectedInstance 状态
```

### 4. 配置并发送消息
```
1. 导入联系人（手动导入或Excel导入）
2. 输入消息内容
3. 点击"Send Now"
4. ✅ 从选中的账号发送消息
```

---

## 📊 数据结构

### Account 对象（settings.accounts[]）
```javascript
{
  id: "1761755368023",           // 账号ID
  name: "test123",                // 账号名称
  phone: "601172100343",          // ✅ 自动检测的手机号（纯数字）
  jid: "601172100343@c.us",      // WhatsApp JID
  status: "online",               // ✅ 状态（online/offline/banned）
  ipAddress: "100.15.25.14",      // IP地址
  ipLocation: {                   // IP地理位置
    country: "Malaysia",
    city: "Johor Bahru",
    countryCode: "MY"
  },
  proxy: {                        // 代理配置
    enabled: true,
    type: "http",
    host: "us.novproxy.io",
    port: "1000",
    username: "...",
    password: "..."
  }
}
```

### activeAccounts 状态
```javascript
[
  {
    id: "1761755368023",
    name: "test123",
    phone: "601172100343",
    status: "online",
    // ... 其他字段
  },
  {
    id: "1761755368024",
    name: "MyAccount",
    phone: "601163863430",
    status: "online",
    // ... 其他字段
  }
]
```

---

## 🐛 故障排查

### 问题1：Instances 下拉框为空

**原因**：
- 没有活跃账号（所有账号都是 offline 或 banned）
- 账号没有检测到手机号
- IPC 通信失败

**解决方案**：
1. 检查账号列表，确保至少有一个账号状态为 `online`
2. 等待手机号自动检测（启动后5-8秒）
3. 手动刷新：重新打开 Send Message 界面
4. 查看控制台日志（F12 → Console）

---

### 问题2：账号显示但手机号为空

**原因**：
- 手机号尚未检测到
- 检测失败

**解决方案**：
1. 等待更长时间（最多8秒）
2. 查看 `settings.json` 中是否有 `phone` 字段
3. 重新登录 WhatsApp Web

---

### 问题3：下拉框不更新

**原因**：
- 事件监听未生效
- IPC 通道阻塞

**解决方案**：
1. 关闭并重新打开 Send Message 界面
2. 重启应用
3. 查看主进程日志

---

## 💡 最佳实践

### 1. 账号管理
- ✅ **确保账号在线**：发送消息前确认账号状态为 `online`
- ✅ **等待手机号检测**：添加账号后等待5-8秒
- ✅ **定期检查状态**：确保账号没有被封禁

### 2. 界面操作
- ✅ **先选择 Instance**：在配置其他选项前先选择发送账号
- ✅ **查看手机号**：确认显示的手机号正确
- ✅ **测试发送**：先用少量联系人测试

### 3. 性能优化
- ✅ **实时更新**：利用 IPC 事件监听，无需手动刷新
- ✅ **筛选在前端**：减轻主进程负担
- ✅ **默认选择**：自动选中第一个账号，提升用户体验

---

## 🔄 与养号功能的关系

### 数据共享
- **群发功能**和**养号功能**都使用相同的账号列表
- 手机号由 `preload.js` 自动检测，存储在 `settings.json`
- 两个功能都依赖 `account.phone` 字段

### 流程对比

| 特性 | 群发功能 (Blaster) | 养号功能 (Warmer) |
|------|-------------------|------------------|
| 账号选择 | ✅ 用户选择单个账号 | ✅ 自动使用所有在线账号 |
| 手机号使用 | ✅ 发送方账号的手机号 | ✅ 账号之间互相发送 |
| 目标号码 | ✅ 用户导入的联系人 | ✅ 其他账号的手机号 |
| 发送方式 | ✅ 单向群发 | ✅ 双向互动（往返） |

---

## 📞 支持

如有问题，请：
1. 查看控制台日志（F12 → Console）
2. 检查 `settings.json` 文件
3. 查看本文档的故障排查部分
4. 参考 `手机号自动检测与养号功能集成说明.md`

---

**版本**：v2.3  
**更新日期**：2025-10-31  
**作者**：AI Assistant

✅ **Instances 下拉框集成完成！自动显示活跃账号！**

