# 代理格式示例

## 支持的所有格式

### 1. 标准格式（推荐）

#### 无认证
```
http://127.0.0.1:8080
https://192.168.1.100:8443
socks5://proxy.example.com:1080
socks4://10.0.0.1:1080
```

#### 有认证（@ 分隔）
```
http://username:password@127.0.0.1:8080
socks5://myuser:mypass@proxy.example.com:1080
https://admin:12345@192.168.1.100:8443
```

#### 简化格式（默认 HTTP）
```
127.0.0.1:8080
proxy.example.com:3128
192.168.1.100:8080
```

---

### 2. 冒号分隔格式（动态代理商常用）✨ 新增

这种格式通常用于动态代理服务，其中用户名包含 session 信息。

#### 基本格式
```
username:password:host:port
```
us.novproxy.io:1000:edmund02-region-MY-st-Kuala Lumpur-city-Kuala Lumpur-sid-y36v5Ubq-t-5:edmund1124
#### 实际示例

**示例 1：简单用户名**
```
user123:pass456:proxy.example.com:8080
```
解析结果：
- 用户名：`user123`
- 密码：`pass456`
- 主机：`proxy.example.com`
- 端口：`8080`

**示例 2：包含区域和会话信息的用户名（常见于动态代理）**
```
edmund_1124-zone-resi-ss-nir1mp7ft6e7-sessTime-10:061124:ep.ipflygates.com:6616
```
解析结果：
- 用户名：`edmund_1124-zone-resi-ss-nir1mp7ft6e7-sessTime-10`
- 密码：`061124`
- 主机：`ep.ipflygates.com`
- 端口：`6616`

**示例 3：其他动态代理格式**
```
customer-user123-sessionduration-5:mypassword:gate.proxy.com:9000
user-country-US-session-60:pass123:us.proxy.net:8080
premium-user-zone-resi-city-NY:secretpass:ny.residential.com:7777
```

---

## 批量导入示例

### 混合格式导入

你可以在批量导入时混合使用不同格式，每行一个代理：

```
http://127.0.0.1:8080
socks5://user:pass@192.168.1.100:1080
user123:pass456:proxy1.example.com:8080
edmund_1124-zone-resi-sessTime-10:061124:ep.ipflygates.com:6616
http://admin:admin123@proxy2.example.com:3128
192.168.1.200:8080
customer-zone-us:mypass:us.proxy.com:9000
```

系统会自动识别每一行的格式并正确解析。

---

## 动态代理特殊说明

### 什么是动态代理？

动态代理通常由住宅代理或数据中心代理提供商提供，其特点：

1. **用户名包含 session 信息**
   - 用于控制 IP 轮换策略
   - 示例：`user-sessTime-5`（每5分钟换一次IP）

2. **用户名包含地理位置信息**
   - 指定代理出口的国家、城市等
   - 示例：`user-country-US-city-NY`

3. **用户名包含代理类型信息**
   - 住宅代理：`user-zone-resi`
   - 数据中心代理：`user-zone-datacenter`

### 常见动态代理参数

```
username-parameter:password:host:port
```

**常见参数：**
- `zone-resi` / `zone-datacenter`：代理类型
- `country-XX`：国家代码
- `city-XXX`：城市
- `session-XXX` / `sessTime-XX`：会话时长（分钟）
- `sessid-XXX`：会话ID（固定会话）

### 实际使用示例

**IPFlyGates 代理格式：**
```
edmund_1124-zone-resi-ss-nir1mp7ft6e7-sessTime-10:061124:ep.ipflygates.com:6616
```

**SmartProxy 格式：**
```
user-country-us-session-30:password123:gate.smartproxy.com:7000
```

**BrightData (Luminati) 格式：**
```
lum-customer-user123-zone-residential:password:zproxy.lum-superproxy.io:22225
```

**Oxylabs 格式：**
```
customer-user123-cc-us-sesstime-10:password:pr.oxylabs.io:7777
```

---

## 如何使用

### 方法 1：单个配置

1. 在 Accounts 表格中右键点击 **Proxy** 列
2. 在对话框中：
   - 如果是标准格式，直接填写各字段
   - 如果是冒号分隔格式，可以先批量导入，然后查看自动解析结果

### 方法 2：批量导入（推荐）

1. 点击 **📥 导入代理** 按钮
2. 粘贴代理列表（每行一个，支持混合格式）
3. 点击导入
4. 系统自动解析并分配给每个账号

### 方法 3：从文件导入

如果你有一个包含代理列表的文本文件：

1. 打开文本文件，复制所有内容
2. 点击 **📥 导入代理** 按钮
3. 粘贴并导入

---

## 验证代理配置

导入后，建议进行以下检查：

1. **查看解析结果**
   - 检查 Proxy 列显示的格式是否正确
   - 确认用户名、主机、端口都已正确识别

2. **测试连接**
   - 启用代理开关
   - 点击 **测试** 按钮
   - 查看测试结果（IP、延迟）

3. **查看日志**
   - 按 F12 打开开发者工具
   - 查看控制台日志
   - 应该看到类似：`✓ 解析冒号分隔格式: username:***@host:port`

---

## 常见问题

### Q1: 冒号分隔格式如何识别用户名、密码、主机、端口？

**A**: 系统从右往左识别：
1. 最后一个冒号后的部分 = 端口（必须是纯数字）
2. 倒数第二个部分 = 主机
3. 倒数第三个部分 = 密码
4. 剩余所有部分（可能包含冒号）= 用户名

示例：
```
user-zone-resi-session-5:mypass:proxy.com:8080
         ↓                  ↓        ↓       ↓
      用户名              密码     主机    端口
```

### Q2: 用户名中有冒号怎么办？

**A**: 完全支持！系统会将除最后三个冒号之外的所有部分作为用户名。

示例：
```
complex:user:name:with:colons:password:host:8080
    ← 用户名（包含冒号）→  密码  主机 端口
```

### Q3: 如何知道我的代理格式是否被正确解析？

**A**: 
1. 导入后查看 Proxy 列的显示
2. 按 F12 查看控制台日志
3. 使用测试功能验证连接
4. 如果解析错误，可以右键编辑 Proxy 列手动调整

### Q4: 动态代理每次轮换 IP 后需要重新配置吗？

**A**: 不需要！代理配置（用户名、密码、主机、端口）保持不变，IP 轮换由代理服务器自动处理。

---

## 技术细节

### 解析优先级

1. 检测协议（http://, socks5:// 等）
2. 尝试冒号分隔格式（至少4个部分且最后一个是数字）
3. 尝试 @ 分隔格式（username:password@host:port）
4. 尝试简单 host:port 格式

### 支持的协议

- `http` / `https` - HTTP/HTTPS 代理
- `socks5` - SOCKS5 代理（推荐用于 WhatsApp）
- `socks4` - SOCKS4 代理

### 默认值

- 未指定协议时，默认使用 `http`
- 未指定端口时，HTTP 默认 `8080`，SOCKS 默认 `1080`

---

## 安全提示

1. **保护代理凭证**
   - 代理配置保存在本地 `settings.json` 中
   - 不要分享包含代理信息的配置文件
   - 定期更换密码

2. **使用可信代理**
   - 选择信誉良好的代理提供商
   - 避免使用免费代理
   - 注意保护隐私和数据安全

3. **监控使用情况**
   - 定期检查代理使用流量
   - 监控 IP 轮换是否正常
   - 注意账号是否有异常

---

**最后更新**: 2025-01-XX  
**支持的格式版本**: v1.1

