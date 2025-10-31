# 封号检测机制实现

## 功能概述

当账号被封禁时，自动跳过该账号的所有任务，并在报告中标记为 failed，但不停止整体流程。

## 实现细节

### 1. 养号功能 - 封号跳过 ✅

**文件**: `src/js/warmer.js`

**位置**: `updateValidAccounts()` 方法

**逻辑**:
```javascript
this.validAccounts = this.accounts.filter(account => {
  // 🔥 排除封禁账号
  if (account.status === 'banned') {
    console.log(`⚠️ 跳过封禁账号: ${account.name || account.id}`);
    return false;
  }
  // ... 其他过滤条件
});
```

**效果**:
- 封禁账号不会被加入 `validAccounts` 列表
- 养号任务自动跳过封禁账号
- 终端输出提示信息

**示例场景**:
```
账号列表: 账号1, 账号2(封禁), 账号3
任务安排: 1→2, 2→1, 1→3, 3→1, 2→3, 3→2

执行流程:
✓ 1→2 (执行，但2已封禁，可能失败)
✗ 2→1 (跳过，账号2已封禁)
✓ 1→3 (执行)
✓ 3→1 (执行)
✗ 2→3 (跳过，账号2已封禁)
✗ 3→2 (执行，但2已封禁，可能失败)
```

### 2. 群发功能 - 封号检测 + Failed 标记 ✅

**文件**: `src/js/blaster/blaster.js`

**新增功能**:

#### 2.1 结果统计
```javascript
this.results = [];  // { contact, accountId, accountName, status: 'sent'|'failed', reason: '' }
```

#### 2.2 封号检测逻辑
```javascript
async _runNext() {
  const account = this.accounts.find(a => a.id === pair.accountId);
  
  // 检查账号是否存在
  if (!account) {
    this.results.push({
      contact: pair.contact,
      accountId: pair.accountId,
      accountName: pair.accountName,
      status: 'failed',
      reason: 'account_not_found'
    });
    // 继续下一个
    return;
  }
  
  // 🔥 检查账号是否封禁
  if (account.status === 'banned') {
    console.warn(`Blaster: ⚠️ 账号已封禁，跳过发送`);
    this.results.push({
      contact: pair.contact,
      accountId: pair.accountId,
      accountName: pair.accountName,
      status: 'failed',
      reason: 'account_banned'
    });
    // 继续下一个
    return;
  }
  
  // 执行发送...
}
```

#### 2.3 报告生成
```javascript
printReport() {
  const total = this.results.length;
  const sent = this.results.filter(r => r.status === 'sent').length;
  const failed = this.results.filter(r => r.status === 'failed').length;
  const banned = this.results.filter(r => r.reason === 'account_banned').length;
  
  console.log('\n========== 📊 群发报告 ==========');
  console.log(`总计: ${total} 条`);
  console.log(`✓ 成功: ${sent} 条`);
  console.log(`✗ 失败: ${failed} 条`);
  if (banned > 0) {
    console.log(`⚠️ 账号封禁: ${banned} 条`);
  }
  console.log('================================\n');
  
  // 显示失败详情
  if (failed > 0) {
    console.log('失败详情:');
    this.results.filter(r => r.status === 'failed').forEach((r, i) => {
      const reason = r.reason === 'account_banned' ? '账号封禁' : r.reason;
      console.log(`  ${i + 1}. [${r.accountName}] -> ${r.contact} | 原因: ${reason}`);
    });
  }
}
```

#### 2.4 获取报告数据（供 UI 使用）
```javascript
getReport() {
  return {
    total: this.results.length,
    sent: this.results.filter(r => r.status === 'sent').length,
    failed: this.results.filter(r => r.status === 'failed').length,
    banned: this.results.filter(r => r.reason === 'account_banned').length,
    results: this.results
  };
}
```

## 使用示例

### 群发场景

```
账号列表: 账号1, 账号2(封禁), 账号3
联系人: A, B, C, D, E, F
分配: 1→A, 2→B, 3→C, 1→D, 2→E, 3→F

执行结果:
✓ 账号1 → A  [sent]
✗ 账号2 → B  [failed - account_banned]
✓ 账号3 → C  [sent]
✓ 账号1 → D  [sent]
✗ 账号2 → E  [failed - account_banned]
✓ 账号3 → F  [sent]

========== 📊 群发报告 ==========
总计: 6 条
✓ 成功: 4 条
✗ 失败: 2 条
⚠️ 账号封禁: 2 条
================================

失败详情:
  1. [账号2] -> B | 原因: 账号封禁
  2. [账号2] -> E | 原因: 账号封禁
```

## 失败原因类型

| 原因代码 | 说明 | 是否继续 |
|---------|------|---------|
| `account_banned` | 账号已封禁 | ✅ 是 |
| `account_not_found` | 账号不存在 | ✅ 是 |
| `webview-not-found` | WebView 未找到 | ✅ 是 |
| `open-failed` | 打开聊天失败 | ✅ 是 |
| `input-not-found` | 输入框未找到 | ✅ 是 |
| `unknown` | 未知错误 | ✅ 是 |
| `exception` | 异常 | ✅ 是 |

## 关键特性

### ✅ 已实现

1. **养号功能**
   - 自动过滤封禁账号
   - 不参与养号任务
   - 控制台提示

2. **群发功能**
   - 检测封禁账号
   - 标记为 failed
   - 继续发送其他账号
   - 生成详细报告
   - 统计封禁数量

3. **报告系统**
   - 总计统计
   - 成功/失败分类
   - 封禁账号单独统计
   - 失败详情列表

### 📋 待优化

1. **UI 报告面板**
   - 在群发面板显示实时报告
   - 可视化统计图表
   - 导出报告功能

2. **账号状态监控**
   - 实时检测账号封禁
   - 自动更新状态
   - 封禁通知

3. **重试机制**
   - 失败任务重试选项
   - 排除封禁账号的重试

## 测试方法

### 1. 模拟封禁账号

手动在 settings.json 中设置账号状态：
```json
{
  "accounts": [
    { "id": "account_1", "name": "账号1", "status": "online" },
    { "id": "account_2", "name": "账号2", "status": "banned" },
    { "id": "account_3", "name": "账号3", "status": "online" }
  ]
}
```

### 2. 测试养号

1. 启动养号
2. 观察终端输出
3. 应该看到：`⚠️ 跳过封禁账号: 账号2`
4. 验证账号2不参与任何任务

### 3. 测试群发

1. 导入联系人
2. 启动群发
3. 观察终端输出
4. 完成后查看报告
5. 验证封禁账号的任务都标记为 failed

## 注意事项

1. **状态同步**
   - 确保账号状态及时更新
   - 封禁后立即生效

2. **日志记录**
   - 所有跳过操作都有日志
   - 便于排查问题

3. **不中断流程**
   - 封禁账号不影响其他账号
   - 任务继续执行

4. **报告准确性**
   - 失败原因明确
   - 统计数据准确

## 修改日期

2025-10-29


