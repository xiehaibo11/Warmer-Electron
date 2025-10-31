# Templates 表格样式优化说明

## 📋 功能概述

将 **自动养号（Settings Panel）** 中的 **Templates** 部分从卡片式布局改为**表格式布局**，提供更清晰、更专业的模板管理界面。

---

## 🎯 优化内容

### Before（之前）- 卡片式布局
```
┌─────────────┬─────────────┬─────────────┐
│  Template 1 │  Template 2 │  Template 3 │
│  (10 lines) │  (15 lines) │  (8 lines)  │
│     ✓       │             │             │
└─────────────┴─────────────┴─────────────┘
```

### After（现在）- 表格式布局
```
┌────┬──────────────┬──────────────┬──────────────┬─────────┬────────────────────┐
│ SN │ Name         │ Message Type │ Message      │ Preview │ Action             │
├────┼──────────────┼──────────────┼──────────────┼─────────┼────────────────────┤
│ 1  │ Template 1   │ Text         │ Hello...     │ Preview │ ✏️ Edit  🗑️ Delete │
│ 2  │ Template 2   │ Text         │ Hi there...  │ Preview │ ✏️ Edit  🗑️ Delete │
│ 3  │ Template 3   │ Text         │ Good day...  │ Preview │ ✏️ Edit  🗑️ Delete │
└────┴──────────────┴──────────────┴──────────────┴─────────┴────────────────────┘
```

---

## 🎨 UI 设计

### 1. 表头（Header）
```
┌─────────────────────────────────────────────────────────────┐
│  Templates                               [Add Template]     │
└─────────────────────────────────────────────────────────────┘
```

**样式**：
- 标题："Templates"（粗体）
- 按钮："Add Template"（青色，右对齐）

### 2. 表格列（Columns）

| 列名 | 宽度 | 对齐 | 说明 |
|------|------|------|------|
| **SN** | 60px | 左 | 序号（1, 2, 3...） |
| **Name** | 150px | 左 | 模板名称（Template 1, Template 2...） |
| **Message Type** | 150px | 左 | 消息类型（Text 标签） |
| **Message** | 自适应 | 左 | 消息内容预览（最多50字符） |
| **Preview** | 100px | 居中 | Preview 按钮 |
| **Action** | 180px | 右 | Edit 和 Delete 按钮 |

### 3. 数据行（Rows）

**样式特点**：
- 🎨 **斑马纹**：偶数行白色，奇数行浅灰色
- 🖱️ **悬停效果**：鼠标悬停时背景变为 `#f5f5f5`
- ✅ **选中状态**：选中的模板行背景为 `#e7f3ff`（浅蓝色）
- 📏 **行高**：统一行高，内边距 12px 16px

### 4. 按钮样式

#### Preview 按钮
```css
background: #fff
border: 1px solid #ced4da
color: #495057
padding: 6px 16px
```

#### Edit 按钮
```css
background: #fff
border: 1px solid #ced4da
color: #495057
icon: ✏️
```

#### Delete 按钮
```css
background: #fff
border: 1px solid #dc3545
color: #dc3545
icon: 🗑️
```

### 5. 分页器（Pagination）

```
┌────────────────────────────────────────┐
│        < [1] >                         │
└────────────────────────────────────────┘
```

**位置**：表格底部
**样式**：灰色背景，按钮居中

---

## 📊 表格结构

```html
<div className="setting-group">
  <!-- 表头 -->
  <div className="setting-group-header">
    <label>Templates</label>
    <button>Add Template</button>
  </div>
  
  <!-- 表格 -->
  <div style="border: 1px solid #ddd; border-radius: 8px;">
    <table>
      <thead>
        <tr>
          <th>SN</th>
          <th>Name</th>
          <th>Message Type</th>
          <th>Message</th>
          <th>Preview</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        {templates.map((tpl, idx) => (
          <tr>
            <td>{idx + 1}</td>
            <td>Template {idx + 1}</td>
            <td><span>Text</span></td>
            <td>{preview}</td>
            <td><button>Preview</button></td>
            <td>
              <button>✏️ Edit</button>
              <button>🗑️ Delete</button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    
    <!-- 分页 -->
    <div className="pagination">
      <button disabled>&lt;</button>
      <button>1</button>
      <button disabled>&gt;</button>
    </div>
  </div>
</div>
```

---

## 🔧 功能实现

### 1. Add Template 按钮
```javascript
onClick={() => {
  const text = sanitizeTemplateText(newTemplate);
  if (!text || text.trim().length === 0) {
    alert('模板内容不能为空');
    return;
  }
  const templates = [...localSettings.templates];
  templates.push(text);
  setNewTemplate('');
  handleSettingChange('templates', templates);
}}
```

**功能**：
- 验证模板内容不为空
- 添加新模板到列表
- 清空输入框

### 2. Preview 按钮
```javascript
onClick={() => {
  alert(`Template ${idx + 1} 内容预览：\n\n${String(tpl)}`);
}}
```

**功能**：
- 弹出对话框显示完整模板内容
- 支持多行文本预览

### 3. Edit 按钮
```javascript
onClick={() => {
  const newText = prompt(`编辑 Template ${idx + 1}:`, tpl);
  if (newText !== null && newText.trim()) {
    const templates = [...localSettings.templates];
    templates[idx] = sanitizeTemplateText(newText);
    handleSettingChange('templates', templates);
  }
}}
```

**功能**：
- 弹出输入框，显示当前模板内容
- 允许用户编辑
- 保存更新后的模板

### 4. Delete 按钮
```javascript
onClick={() => {
  const ok = confirm(`确认删除 Template ${idx + 1}？`);
  if (!ok) return;
  const templates = [...localSettings.templates];
  templates.splice(idx, 1);
  const newIdx = templates.length ? Math.min(idx, templates.length - 1) : null;
  handleSettingsBatchUpdate({ templates, selectedTemplateIndex: newIdx });
}}
```

**功能**：
- 确认删除提示
- 从列表中移除模板
- 自动调整选中索引

---

## 🎨 颜色方案

| 元素 | 颜色 | 说明 |
|------|------|------|
| 表头背景 | `#f8f9fa` | 浅灰色 |
| 表头文字 | `#495057` | 深灰色 |
| 边框 | `#dee2e6` | 灰色 |
| 偶数行背景 | `#fff` | 白色 |
| 奇数行背景 | `#fafafa` | 浅灰色 |
| 悬停背景 | `#f5f5f5` | 中灰色 |
| 选中背景 | `#e7f3ff` | 浅蓝色 |
| Add Template 按钮 | `#17a2b8` | 青色 |
| Edit 按钮文字 | `#495057` | 深灰色 |
| Delete 按钮文字 | `#dc3545` | 红色 |

---

## 📝 Message Type 标签

```html
<span style={{
  padding: '4px 12px',
  background: '#e9ecef',
  borderRadius: '4px',
  fontSize: '12px',
  color: '#495057'
}}>
  Text
</span>
```

**样式**：
- 灰色背景标签
- 圆角边框
- 小号字体

---

## 🔍 Message 列预览

```javascript
const preview = String(tpl).substring(0, 50);
```

**特点**：
- 最多显示 50 个字符
- 超出部分显示 `...`
- 文本溢出隐藏（`text-overflow: ellipsis`）
- 单行显示（`white-space: nowrap`）

**示例**：
```
原始内容：
"Hello! How are you today? I hope you're doing well and having a great day!"

显示内容：
"Hello! How are you today? I hope you're doing we..."
```

---

## 📱 响应式设计

### 最小宽度
- 整个表格：`100%`
- SN 列：`60px`
- Name 列：`150px`
- Message Type 列：`150px`
- Preview 列：`100px`
- Action 列：`180px`

### 滚动
- 表格容器：`overflow: hidden`
- 内容超出时自动显示横向滚动条

---

## 🎯 用户体验优化

### 1. 视觉层次
- ✅ 清晰的表格边框
- ✅ 斑马纹提升可读性
- ✅ 选中状态明显

### 2. 交互反馈
- ✅ 悬停效果
- ✅ 按钮点击反馈
- ✅ 确认对话框

### 3. 信息密度
- ✅ 一行显示完整信息
- ✅ Preview 按钮查看详情
- ✅ 操作按钮集中在右侧

### 4. 空状态
```
┌─────────────────────────────────────────┐
│  暂无模板，点击右上角 "Add Template" 添加 │
└─────────────────────────────────────────┘
```

---

## 📊 数据流

```
用户点击 "Add Template"
  ↓
验证输入内容
  ↓
添加到 templates 数组
  ↓
调用 handleSettingChange('templates', templates)
  ↓
保存到 settings.json
  ↓
表格重新渲染
  ↓
显示新模板
```

---

## 🔄 与养号功能的集成

### 1. 模板选择
- 表格中的每一行代表一个可用模板
- 点击行可以选中模板（背景变蓝）
- 选中的模板用于养号消息

### 2. 模板使用
```javascript
// 在 warmer.js 中
const templateLines = settings.templates[settings.selectedTemplateIndex];
const message = templateLines[messageIndex];
```

### 3. 模板格式
```
每个模板是一个字符串
多行内容用 \n 分隔
每一行是一条消息
```

**示例**：
```
Template 1:
"Hello!\nHow are you?\nNice to meet you!"

使用时分解为：
- Message 1: "Hello!"
- Message 2: "How are you?"
- Message 3: "Nice to meet you!"
```

---

## 💡 最佳实践

### 1. 模板内容
- ✅ 自然的对话语句
- ✅ 适当的问候和回应
- ✅ 避免重复内容
- ✅ 包含 emoji 增加真实感

### 2. 模板数量
- 建议：3-5 个模板
- 每个模板 10-20 行
- 总计 30-100 条消息

### 3. 模板管理
- ✅ 定期更新模板内容
- ✅ 删除不常用的模板
- ✅ 根据效果调整消息

---

## 📞 技术支持

如有问题，请：
1. 检查模板内容是否正确
2. 确认 Add Template 按钮可用
3. 查看控制台日志（F12 → Console）

---

**版本**：v2.5  
**更新日期**：2025-10-31  
**作者**：AI Assistant

✅ **Templates 表格样式优化完成！**

