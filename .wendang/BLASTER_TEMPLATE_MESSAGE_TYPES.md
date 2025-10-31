# 上下文
文件名：BLASTER_TEMPLATE_MESSAGE_TYPES.md
创建于：2025-10-30
创建者：用户
关联协议：RIPER-5 + Multidimensional + Agent Protocol 

# 任务描述
在 Blaster 模块的 Template 标签页中，实现完整的消息类型选择系统，支持多种 WhatsApp 消息类型（Text、Text With Media、Buttons、Button With Media、List、List With Media、Poll、Poll With Media）。

## 用户需求
1. **添加 Message Type 下拉选择器**，包含 8 种类型：
   - Text（纯文字）
   - Text With Media（图片+文字）
   - Buttons（按钮）
   - Button With Media（按钮+图片）
   - List（列表）
   - List With Media（列表+图片）
   - Poll（投票）
   - Poll With Media（投票+图片）

2. **添加 Template Name 输入框**

3. **根据选择的类型显示不同的表单**：
   - Text：只显示文本编辑器
   - Text With Media：文本编辑器 + 图片上传
   - Buttons：文本编辑器 + Footer + Button Items（可添加多个按钮）
   - Button With Media：文本编辑器 + 图片上传 + Footer + Button Items
   - 其他类型类似

4. **添加文本编辑器工具栏**：
   - Use Column（使用列）
   - 表情符号
   - 粗体（B）
   - 斜体（I）
   - 删除线（S）
   - 等宽字体（M）
   - 列表
   - 其他格式化选项

5. **Buttons 类型特殊界面**：
   - Footer 输入框
   - Button Items 列表
   - Add Button 按钮
   - 每个按钮有 Type（Quick Reply Button）和 Title
   - Remove 按钮删除按钮项

6. **在模板列表中显示类型标签**

# 项目概述
WhatsApp Warmer Electron 应用，Blaster 群发模块，需要支持多种 WhatsApp 消息类型的模板创建和管理。

---
*以下部分由 AI 在协议执行过程中维护*
---

# 分析 (由 研究 模式填充)

## 当前实现
1. **SettingsPanel.jsx**（第 882-1005 行）：
   - 已有模板创建对话框
   - 使用三个按钮选择类型（text、text-image、image）
   - 已有图片上传功能
   - 已有文本输入框

2. **state.js**（第 42-62 行）：
   - addTemplate 函数支持 type、lines、image 参数
   - 模板数据结构：{ id, name, type, lines, image }

3. **blaster.js**（第 188-211 行）：
   - _pickTemplate 函数从模板中获取数据
   - 返回 { type, text, image }

4. **当前支持的类型**：
   - text：纯文字
   - text-image：图文
   - image：纯图片

## 需要修改的文件
1. **src/js/components/SettingsPanel.jsx**：
   - 添加新的 state 变量
   - 修改模板创建对话框
   - 添加 Message Type 下拉选择器
   - 添加 Template Name 输入框
   - 添加文本编辑器工具栏
   - 为不同类型添加特殊表单

2. **src/js/blaster/state.js**：
   - 扩展 addTemplate 函数以支持新的数据结构
   - 扩展模板数据结构以支持 buttons、footer 等字段

3. **src/css/App.css** 或 **src/css/ModernUI.css**：
   - 可能需要添加新的样式

# 提议的解决方案 (由 创新 模式填充)

## 方案 1：完全重构（推荐）
**优点**：
- 清晰的数据结构
- 易于扩展
- 符合 WhatsApp API 规范

**缺点**：
- 修改量较大
- 需要测试所有类型

**实现思路**：
1. 定义统一的消息类型枚举
2. 为每种类型定义数据结构
3. 使用条件渲染显示不同的表单
4. 扩展 state.js 以支持所有类型

## 方案 2：渐进式扩展
**优点**：
- 修改量小
- 风险低

**缺点**：
- 代码可能变得复杂
- 不易维护

**选择**：采用方案 1，完全重构以支持所有消息类型

# 实施计划 (由 计划 模式生成)

## 数据结构设计

### 消息类型枚举
```javascript
const MESSAGE_TYPES = {
  TEXT: 'text',
  TEXT_WITH_MEDIA: 'text-with-media',
  BUTTONS: 'buttons',
  BUTTON_WITH_MEDIA: 'button-with-media',
  LIST: 'list',
  LIST_WITH_MEDIA: 'list-with-media',
  POLL: 'poll',
  POLL_WITH_MEDIA: 'poll-with-media'
};
```

### 模板数据结构
```javascript
{
  id: 'user-1234567890',
  name: 'Template Name',
  type: 'buttons',
  message: 'Message content',
  image: 'data:image/png;base64,...', // 仅 *-with-media 类型
  footer: 'Footer text', // 仅 buttons 和 button-with-media 类型
  buttons: [ // 仅 buttons 和 button-with-media 类型
    { type: 'quick-reply', title: 'Button 1' },
    { type: 'quick-reply', title: 'Button 2' }
  ],
  listItems: [ // 仅 list 和 list-with-media 类型
    { title: 'Item 1', description: 'Description 1' }
  ],
  pollOptions: [ // 仅 poll 和 poll-with-media 类型
    'Option 1',
    'Option 2'
  ]
}
```

## 实施检查清单

1. 修改 SettingsPanel.jsx - 添加新的 state 变量
2. 修改 SettingsPanel.jsx - 添加 Template Name 输入框
3. 修改 SettingsPanel.jsx - 将三个按钮改为 Message Type 下拉选择器
4. 修改 SettingsPanel.jsx - 添加文本编辑器工具栏
5. 修改 SettingsPanel.jsx - 添加 Buttons 类型的特殊表单（Footer + Button Items）
6. 修改 SettingsPanel.jsx - 添加其他类型的特殊表单（List、Poll）
7. 修改 SettingsPanel.jsx - 修改确认上传逻辑以支持新的数据结构
8. 修改 state.js - 扩展 addTemplate 函数
9. 修改模板列表显示 - 添加类型标签
10. 添加必要的 CSS 样式

# 当前执行步骤
> 等待用户确认执行

# 任务进度
*待执行*

# 最终审查
*待完成*

