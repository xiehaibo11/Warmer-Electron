/**
 * 设置面板组件
 * 功能：
 * 1. 账号选择
 * 2. 养号参数设置
 * 3. 开始/停止养号
 * 4. 统计数据显示
 * 5. 导出报告
 */

const { useState, useEffect, useCallback } = React;
const InputDialogComp = window.InputDialog;

function SettingsPanel({
  accounts,
  selectedAccount,
  onSelectAccount,
  settings,
  onSaveSettings,
  isRunning,
  onToggleWarming,
  stats,
  onExportReport,
  isCollapsed,
  onToggleCollapse,
  currentModule
}) {
  const [localSettings, setLocalSettings] = useState(() => ({
    ...settings,
    templates: settings.templates || [],
    duration: settings.duration || '09:30-20:30' // ✅ 添加默认值
  }));
  const [activeTab, setActiveTab] = useState('task'); // task, progress, accounts, template
  const [activeBlasterTab, setActiveBlasterTab] = useState('task'); // blaster: task, contact, template
  const [phoneEditDialog, setPhoneEditDialog] = useState({ open: false, accountId: null, initialValue: '' });
  
  // ✅ 处理 template-manager 模块：自动切换到 Template 标签页
  useEffect(() => {
    if (currentModule === 'template-manager') {
      setActiveTab('template');
    }
  }, [currentModule]);
  const [proxyEditDialog, setProxyEditDialog] = useState({ 
    open: false, 
    accountId: null, 
    config: { enabled: false, type: 'http', host: '', port: '', username: '', password: '' }
  });
  const [proxyImportDialog, setProxyImportDialog] = useState({ open: false, text: '' });
  const [blasterContacts, setBlasterContacts] = useState([]);
  const [blasterContactsMeta, setBlasterContactsMeta] = useState({ sheetName: '', columnIndex: 0, count: 0 });
  const [newTemplate, setNewTemplate] = useState('');
  
  // Template 创建对话框
  const [createTemplateDialog, setCreateTemplateDialog] = useState({
    open: false,
    templateName: '',
    messageType: 'Text',
    templateType: 'warmer', // 新增：模板类型 'warmer' | 'blaster'
    message: '',
    editingIndex: null,  // null表示新建，数字表示编辑第几个模板
    // Media 相关
    mediaCaption: '',
    mediaUrl: '',
    mediaFileName: '', // 新增：媒体文件名
    // Caption Button 相关
    captionWithButton: false,
    captionButtonFooter: '',
    captionButtonItems: [],
    // Buttons 相关
    buttonFooter: '',
    buttonItems: [],
    // List/Menu 相关
    listMenuTitle: '',
    listFooter: '',
    listButtonText: '',
    listSectionTitle: '',
    listMenuItems: []
  });
  const [messageTypeDropdownOpen, setMessageTypeDropdownOpen] = useState(false);
  const [captionDialogOpen, setCaptionDialogOpen] = useState(false);
  
  // Preview 预览窗口状态
  const [previewDialog, setPreviewDialog] = useState({
    open: false,
    template: null,
    position: { x: 0, y: 0 }
  });
  const [useColumnDropdownOpen, setUseColumnDropdownOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [emojiCategory, setEmojiCategory] = useState(1); // 0: Recently, 1: Smileys, 2: Animals, 3: Food, 4: Activities, 5: Travel, 6: Objects, 7: Symbols, 8: Flags
  const [spintaxDialogOpen, setSpintaxDialogOpen] = useState(false);
  const [spintaxInput, setSpintaxInput] = useState('');
  
  // 表情分类数据
  const emojiCategories = {
    0: { // Recently used
      name: 'Recently used',
      icon: '🕐',
      emojis: ['👍', '😃', '😭', '😍', '😂', '😘', '😁', '😄', '🙏', '😎', '😢', '🎂', '🎁', '😇', '❤️']
    },
    1: { // Smileys & People
      name: 'Smileys & People',
      icon: '😊',
      emojis: [
        '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉', '😊',
        '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙', '😋', '😛', '😜', '🤪',
        '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶', '😏',
        '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕',
        '🤢', '🤮', '🤧', '🥵', '🥶', '😵', '🤯', '🤠', '🥳', '😎', '🤓', '🧐',
        '😕', '😟', '🙁', '😮', '😯', '😲', '😳', '🥺', '😦', '😧', '😨', '😰',
        '😥', '😢', '😭', '😱', '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤',
        '😡', '😠', '🤬', '😈', '👿', '💀', '☠️', '💩', '🤡', '👹', '👺', '👻',
        '👽', '👾', '🤖', '😺', '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾'
      ]
    },
    2: { // Animals & Nature
      name: 'Animals & Nature',
      icon: '🐻',
      emojis: [
        '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮',
        '🐷', '🐽', '🐸', '🐵', '🙈', '🙉', '🙊', '🐒', '🐔', '🐧', '🐦', '🐤',
        '🐣', '🐥', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛',
        '🦋', '🐌', '🐞', '🐜', '🦟', '🦗', '🕷', '🕸', '🦂', '🐢', '🐍', '🦎',
        '🦖', '🦕', '🐙', '🦑', '🦐', '🦞', '🦀', '🐡', '🐠', '🐟', '🐬', '🐳',
        '🐋', '🦈', '🐊', '🐅', '🐆', '🦓', '🦍', '🦧', '🐘', '🦛', '🦏', '🐪',
        '🐫', '🦒', '🦘', '🐃', '🐂', '🐄', '🐎', '🐖', '🐏', '🐑', '🦙', '🐐',
        '🦌', '🐕', '🐩', '🦮', '🐕‍🦺', '🐈', '🐓', '🦃', '🦚', '🦜', '🦢', '🦩',
        '🕊', '🐇', '🦝', '🦨', '🦡', '🦦', '🦥', '🐁', '🐀', '🐿', '🦔'
      ]
    },
    3: { // Food & Drink
      name: 'Food & Drink',
      icon: '🍎',
      emojis: [
        '🍇', '🍈', '🍉', '🍊', '🍋', '🍌', '🍍', '🥭', '🍎', '🍏', '🍐', '🍑',
        '🍒', '🍓', '🥝', '🍅', '🥥', '🥑', '🍆', '🥔', '🥕', '🌽', '🌶', '🥒',
        '🥬', '🥦', '🧄', '🧅', '🍄', '🥜', '🌰', '🍞', '🥐', '🥖', '🥨', '🥯',
        '🥞', '🧇', '🧀', '🍖', '🍗', '🥩', '🥓', '🍔', '🍟', '🍕', '🌭', '🥪',
        '🌮', '🌯', '🥙', '🧆', '🥚', '🍳', '🥘', '🍲', '🥣', '🥗', '🍿', '🧈',
        '🧂', '🥫', '🍱', '🍘', '🍙', '🍚', '🍛', '🍜', '🍝', '🍠', '🍢', '🍣',
        '🍤', '🍥', '🥮', '🍡', '🥟', '🥠', '🥡', '🦀', '🦞', '🦐', '🦑', '🦪',
        '🍦', '🍧', '🍨', '🍩', '🍪', '🎂', '🍰', '🧁', '🥧', '🍫', '🍬', '🍭',
        '🍮', '🍯', '🍼', '🥛', '☕', '🍵', '🍶', '🍾', '🍷', '🍸', '🍹', '🍺'
      ]
    },
    4: { // Activities
      name: 'Activities',
      icon: '⚽',
      emojis: [
        '⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱', '🪀', '🏓',
        '🏸', '🏒', '🏑', '🥍', '🏏', '🥅', '⛳', '🪁', '🏹', '🎣', '🤿', '🥊',
        '🥋', '🎽', '🛹', '🛷', '⛸', '🥌', '🎿', '⛷', '🏂', '🪂', '🏋️', '🤼',
        '🤸', '🤺', '⛹️', '🤾', '🏌️', '🏇', '🧘', '🏊', '🤽', '🚣', '🧗', '🚴',
        '🚵', '🤹', '🎪', '🎭', '🩰', '🎨', '🎬', '🎤', '🎧', '🎼', '🎹', '🥁',
        '🎷', '🎺', '🎸', '🪕', '🎻', '🎲', '♟', '🎯', '🎳', '🎮', '🎰', '🧩'
      ]
    },
    5: { // Travel & Places
      name: 'Travel & Places',
      icon: '🚗',
      emojis: [
        '🚗', '🚕', '🚙', '🚌', '🚎', '🏎', '🚓', '🚑', '🚒', '🚐', '🚚', '🚛',
        '🚜', '🦯', '🦽', '🦼', '🛴', '🚲', '🛵', '🏍', '🛺', '🚨', '🚔', '🚍',
        '🚘', '🚖', '🚡', '🚠', '🚟', '🚃', '🚋', '🚞', '🚝', '🚄', '🚅', '🚈',
        '🚂', '🚆', '🚇', '🚊', '🚉', '✈️', '🛫', '🛬', '🛩', '💺', '🛰', '🚀',
        '🛸', '🚁', '🛶', '⛵', '🚤', '🛥', '🛳', '⛴', '🚢', '⚓', '⛽', '🚧',
        '🚦', '🚥', '🚏', '🗺', '🗿', '🗽', '🗼', '🏰', '🏯', '🏟', '🎡', '🎢',
        '🎠', '⛲', '⛱', '🏖', '🏝', '🏜', '🌋', '⛰', '🏔', '🗻', '🏕', '⛺',
        '🏠', '🏡', '🏘', '🏚', '🏗', '🏭', '🏢', '🏬', '🏣', '🏤', '🏥', '🏦'
      ]
    },
    6: { // Objects
      name: 'Objects',
      icon: '💡',
      emojis: [
        '⌚', '📱', '📲', '💻', '⌨️', '🖥', '🖨', '🖱', '🖲', '🕹', '🗜', '💽',
        '💾', '💿', '📀', '📼', '📷', '📸', '📹', '🎥', '📽', '🎞', '📞', '☎️',
        '📟', '📠', '📺', '📻', '🎙', '🎚', '🎛', '🧭', '⏱', '⏲', '⏰', '🕰',
        '⌛', '⏳', '📡', '🔋', '🔌', '💡', '🔦', '🕯', '🪔', '🧯', '🛢', '💸',
        '💵', '💴', '💶', '💷', '💰', '💳', '💎', '⚖️', '🧰', '🔧', '🔨', '⚒',
        '🛠', '⛏', '🔩', '⚙️', '🧱', '⛓', '🧲', '🔫', '💣', '🧨', '🪓', '🔪',
        '🗡', '⚔️', '🛡', '🚬', '⚰️', '⚱️', '🏺', '🔮', '📿', '🧿', '💈', '⚗️',
        '🔭', '🔬', '🕳', '🩹', '🩺', '💊', '💉', '🩸', '🧬', '🦠', '🧫', '🧪'
      ]
    },
    7: { // Symbols
      name: 'Symbols',
      icon: '🎵',
      emojis: [
        '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❣️', '💕',
        '💞', '💓', '💗', '💖', '💘', '💝', '💟', '☮️', '✝️', '☪️', '🕉', '☸️',
        '✡️', '🔯', '🕎', '☯️', '☦️', '🛐', '⛎', '♈', '♉', '♊', '♋', '♌',
        '♍', '♎', '♏', '♐', '♑', '♒', '♓', '🆔', '⚛️', '🉑', '☢️', '☣️',
        '📴', '📳', '🈶', '🈚', '🈸', '🈺', '🈷️', '✴️', '🆚', '💮', '🉐', '㊙️',
        '㊗️', '🈴', '🈵', '🈹', '🈲', '🅰️', '🅱️', '🆎', '🆑', '🅾️', '🆘', '❌',
        '⭕', '🛑', '⛔', '📛', '🚫', '💯', '💢', '♨️', '🚷', '🚯', '🚳', '🚱',
        '🔞', '📵', '🚭', '❗', '❕', '❓', '❔', '‼️', '⁉️', '🔅', '🔆', '〽️'
      ]
    },
    8: { // Flags
      name: 'Flags',
      icon: '🏳️',
      emojis: [
        '🏁', '🚩', '🎌', '🏴', '🏳️', '🏳️‍🌈', '🏳️‍⚧️', '🏴‍☠️', '🇦🇨', '🇦🇩', '🇦🇪', '🇦🇫',
        '🇦🇬', '🇦🇮', '🇦🇱', '🇦🇲', '🇦🇴', '🇦🇶', '🇦🇷', '🇦🇸', '🇦🇹', '🇦🇺', '🇦🇼', '🇦🇽',
        '🇦🇿', '🇧🇦', '🇧🇧', '🇧🇩', '🇧🇪', '🇧🇫', '🇧🇬', '🇧🇭', '🇧🇮', '🇧🇯', '🇧🇱', '🇧🇲',
        '🇧🇳', '🇧🇴', '🇧🇶', '🇧🇷', '🇧🇸', '🇧🇹', '🇧🇻', '🇧🇼', '🇧🇾', '🇧🇿', '🇨🇦', '🇨🇨',
        '🇨🇩', '🇨🇫', '🇨🇬', '🇨🇭', '🇨🇮', '🇨🇰', '🇨🇱', '🇨🇲', '🇨🇳', '🇨🇴', '🇨🇵', '🇨🇷'
      ]
    }
  };
  
  // Blaster Template: modal & state
  const [blasterTplDialogOpen, setBlasterTplDialogOpen] = useState(false);
  const [blasterTplInput, setBlasterTplInput] = useState('');
  const [blasterTplType, setBlasterTplType] = useState('text'); // 'text' | 'text-image' | 'image'
  const [blasterTplImage, setBlasterTplImage] = useState(null); // base64 image data
  const [blasterStateData, setBlasterStateData] = useState(() => {
    try { return window.BlasterState ? window.BlasterState.get() : { templates: [], selectedTemplateIndex: '' }; } catch (_) { return { templates: [], selectedTemplateIndex: '' }; }
  });
  useEffect(() => {
    let ipc;
    try { ipc = window.require && window.require('electron').ipcRenderer; } catch (_) {}
    if (!ipc) return;
    const handler = (event, payload) => {
      const list = Array.isArray(payload && payload.contacts) ? payload.contacts : [];
      setBlasterContacts(list);
      setBlasterContactsMeta({
        sheetName: payload.sheetName || '',
        columnIndex: Number(payload.columnIndex) || 0,
        count: Number(payload.count) || list.length
      });
    };
    ipc.on('blaster-contact-data', handler);
    return () => { try { ipc && ipc.removeListener('blaster-contact-data', handler); } catch(_) {} };
  }, []);

  const handleBlasterUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const { ipcRenderer } = window.require('electron');
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      // 优先使用 invoke；若主进程未注册 handle，则降级为 send
      try {
        if (ipcRenderer.invoke) {
          await ipcRenderer.invoke('blaster-contact-open-excel', buffer);
        } else {
          ipcRenderer.send('blaster-contact-open-excel', buffer);
        }
      } catch (errInvoke) {
        // 降级尝试使用 send
        try {
          ipcRenderer.send('blaster-contact-open-excel', buffer);
        } catch (errSend) {
          throw errSend;
        }
      }
    } catch (err) {
      alert(`上传失败：${err.message}`);
    } finally {
      e.target.value = '';
    }
  };

  // 计算模板行数的工具函数
  const countTemplateLines = (tpl) => {
    if (!tpl) return 0;
    return String(tpl)
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(s => s.length > 0).length;
  };

  // 文案去重与规范化：确保按行读取且每行不重复
  const sanitizeTemplateText = (raw) => {
    const lines = String(raw || '')
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(s => s.length > 0)
      .map(s => {
        // 如果整行是重复两次的完全相同片段（例如："Hello...Hello..."），只保留一次
        const len = s.length;
        if (len % 2 === 0) {
          const half = len / 2;
          const a = s.slice(0, half);
          const b = s.slice(half);
          if (a === b) return a;
        }
        // 尝试按句号/问号/叹号分割并去除连续重复句子
        const parts = s.split(/([.!?。！？])\s*/).filter(p => p && p.trim().length > 0);
        if (parts.length > 2) {
          const dedup = [];
          for (let i = 0; i < parts.length; i++) {
            const cur = parts[i].trim();
            const prev = dedup[dedup.length - 1];
            if (!prev || prev !== cur) dedup.push(cur);
          }
          const joined = dedup.join(' ');
          if (joined.length < s.length) return joined;
        }
        return s;
      });
    return lines.join('\n');
  };

  // 句子分割：将一行文本拆分为"句子"，用于按句展示
  const splitSentences = (line) => {
    const text = String(line || '').trim();
    if (!text) return [];
    const m = text.match(/[^.!?。！？]+[.!?。！？]?/g);
    return m ? m.map(s => s.trim()).filter(s => s.length > 0) : [text];
  };

  // Spintax 插入函数
  const handleInsertSpintax = () => {
    if (!spintaxInput.trim()) return;
    
    // 格式化为 {option1|option2|option3}
    const formattedSpintax = `{${spintaxInput.trim()}}`;
    
    setCreateTemplateDialog({ 
      ...createTemplateDialog, 
      message: createTemplateDialog.message + formattedSpintax
    });
    setSpintaxInput('');
    setSpintaxDialogOpen(false);
  };

  /**
   * Caption 按钮管理函数
   */
  const handleAddCaptionButton = () => {
    const newButton = {
      id: Date.now(),
      type: 'Quick Reply Button',
      title: '',
      phoneNumber: '',
      url: ''
    };
    setCreateTemplateDialog(prev => ({
      ...prev,
      captionButtonItems: [...(prev.captionButtonItems || []), newButton]
    }));
  };

  const handleRemoveCaptionButton = (buttonId) => {
    setCreateTemplateDialog(prev => ({
      ...prev,
      captionButtonItems: prev.captionButtonItems.filter(btn => btn.id !== buttonId)
    }));
  };

  const handleUpdateCaptionButton = (buttonId, field, value) => {
    setCreateTemplateDialog(prev => ({
      ...prev,
      captionButtonItems: prev.captionButtonItems.map(btn =>
        btn.id === buttonId ? { ...btn, [field]: value } : btn
      )
    }));
  };

  /**
   * 更新本地设置
   */
  useEffect(() => {
    setLocalSettings({
      ...settings,
      templates: settings.templates || []
    });
  }, [settings]);

  // BlasterState 变化订阅，保持模板与选中实时同步
  useEffect(() => {
    if (!window.BlasterState || typeof window.BlasterState.onChange !== 'function') return;
    const unsubscribe = window.BlasterState.onChange((s) => setBlasterStateData(s));
    return () => { try { unsubscribe && unsubscribe(); } catch (_) {} };
  }, []);

  /**
   * 处理设置变更
   */
  const handleSettingChange = (key, value) => {
    const newSettings = { ...localSettings, [key]: value };
    setLocalSettings(newSettings);
    onSaveSettings(newSettings);
  };

  // 批量更新设置，避免连续调用使用旧状态导致覆盖问题
  const handleSettingsBatchUpdate = (updates) => {
    const newSettings = { ...localSettings, ...(updates || {}) };
    setLocalSettings(newSettings);
    onSaveSettings(newSettings);
  };

  /**
   * 格式化时间
   */
  const formatTime = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const collapseLabel = isCollapsed ? '⟨ 展开' : '⟩ 收起';

  return (
    <>
      {/* 面板头部 */}
      <div className="settings-header" style={{
        padding: '14px 16px',
        borderBottom: '1px solid var(--app-border)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: 'var(--app-surface-2)',
        flexShrink: 0
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <div className="settings-title" style={{ fontSize: '20px', fontWeight: '600', color: 'var(--app-text)' }}>
            {currentModule === 'blaster' ? 'Blaster' : currentModule === 'template-manager' ? 'Templates' : 'WARMER'}
          </div>
          
          {/* 标签切换 - Smart Engagement（只显示 Task） */}
          {!isCollapsed && currentModule !== 'blaster' && currentModule !== 'template-manager' && (
            <div style={{ display: 'flex', gap: '8px' }}>
      <button
                onClick={() => setActiveTab('task')}
                onMouseEnter={(e) => {
                  if (activeTab === 'task') {
                    e.currentTarget.style.color = '#FFD700';
                    e.currentTarget.style.borderColor = '#FFD700';
                  } else {
                    e.currentTarget.style.background = 'rgba(212, 175, 55, 0.1)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (activeTab === 'task') {
                    e.currentTarget.style.color = '#D4AF37';
                    e.currentTarget.style.borderColor = '#D4AF37';
                  } else {
                    e.currentTarget.style.background = 'transparent';
                  }
                }}
                style={{
                  padding: '6px 16px',
                  background: activeTab === 'task' ? 'linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 100%)' : 'transparent',
                  color: activeTab === 'task' ? '#D4AF37' : 'var(--app-text-secondary)',
                  border: activeTab === 'task' ? '1px solid #D4AF37' : '1px solid transparent',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '500',
                  outline: 'none',
                  transition: 'all 0.3s ease'
                }}
              >
                Task
      </button>
      </div>
          )}

          {/* 标签切换 - Blaster */}
      {!isCollapsed && currentModule === 'blaster' && (
            <div style={{ display: 'flex', gap: '8px' }}>
        <button
          onClick={() => setActiveBlasterTab('task')}
          onMouseEnter={(e) => {
            if (activeBlasterTab === 'task') {
              e.currentTarget.style.color = '#FFD700';
              e.currentTarget.style.borderColor = '#FFD700';
            } else {
              e.currentTarget.style.background = 'rgba(212, 175, 55, 0.1)';
            }
          }}
          onMouseLeave={(e) => {
            if (activeBlasterTab === 'task') {
              e.currentTarget.style.color = '#D4AF37';
              e.currentTarget.style.borderColor = '#D4AF37';
            } else {
              e.currentTarget.style.background = 'transparent';
            }
          }}
                style={{
                  padding: '6px 16px',
                  background: activeBlasterTab === 'task' ? 'linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 100%)' : 'transparent',
                  color: activeBlasterTab === 'task' ? '#D4AF37' : 'var(--app-text-secondary)',
                  border: activeBlasterTab === 'task' ? '1px solid #D4AF37' : '1px solid transparent',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '500',
                  outline: 'none',
                  transition: 'all 0.3s ease'
                }}
        >
          Task
        </button>
        <button
          onClick={() => setActiveBlasterTab('contact')}
          onMouseEnter={(e) => {
            if (activeBlasterTab === 'contact') {
              e.currentTarget.style.color = '#FFD700';
              e.currentTarget.style.borderColor = '#FFD700';
            } else {
              e.currentTarget.style.background = 'rgba(212, 175, 55, 0.1)';
            }
          }}
          onMouseLeave={(e) => {
            if (activeBlasterTab === 'contact') {
              e.currentTarget.style.color = '#D4AF37';
              e.currentTarget.style.borderColor = '#D4AF37';
            } else {
              e.currentTarget.style.background = 'transparent';
            }
          }}
                style={{
                  padding: '6px 16px',
                  background: activeBlasterTab === 'contact' ? 'linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 100%)' : 'transparent',
                  color: activeBlasterTab === 'contact' ? '#D4AF37' : 'var(--app-text-secondary)',
                  border: activeBlasterTab === 'contact' ? '1px solid #D4AF37' : '1px solid transparent',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '500',
                  outline: 'none',
                  transition: 'all 0.3s ease'
                }}
        >
          Contact
        </button>
        <button
          onClick={() => setActiveBlasterTab('template')}
          onMouseEnter={(e) => {
            if (activeBlasterTab === 'template') {
              e.currentTarget.style.color = '#FFD700';
              e.currentTarget.style.borderColor = '#FFD700';
            } else {
              e.currentTarget.style.background = 'rgba(212, 175, 55, 0.1)';
            }
          }}
          onMouseLeave={(e) => {
            if (activeBlasterTab === 'template') {
              e.currentTarget.style.color = '#D4AF37';
              e.currentTarget.style.borderColor = '#D4AF37';
            } else {
              e.currentTarget.style.background = 'transparent';
            }
          }}
                style={{
                  padding: '6px 16px',
                  background: activeBlasterTab === 'template' ? 'linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 100%)' : 'transparent',
                  color: activeBlasterTab === 'template' ? '#D4AF37' : '#666',
                  border: activeBlasterTab === 'template' ? '1px solid #D4AF37' : '1px solid transparent',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '500',
                  transition: 'all 0.3s ease',
                  outline: 'none'
                }}
        >
          Template
        </button>
      </div>
      )}
        </div>

        <button
          onClick={onToggleCollapse}
          style={{
            background: 'transparent',
            border: 'none',
            fontSize: '24px',
            cursor: 'pointer',
            padding: '0 8px',
            color: 'var(--app-text-light)',
            outline: 'none'
          }}
        >
          ✕
        </button>
      </div>

      {/* 内容容器 - 所有内容包装在这里以支持滚动 */}
      <div style={{ 
        flex: 1, 
        overflow: 'auto', 
        background: 'var(--app-bg-secondary)',
        width: '100%',
        boxSizing: 'border-box',
        maxWidth: 'none'
      }}>

      {/* Blaster 标签内容 */}
       {!isCollapsed && currentModule === 'blaster' && activeBlasterTab === 'task' && (
         <div className="settings-content blaster-iframe-container">
           <iframe
             src="./blaster.html"
             title="Blaster"
             style={{ width: '100%', height: '100%', border: 'none' }}
           />
         </div>
       )}
       {!isCollapsed && currentModule === 'blaster' && activeBlasterTab === 'contact' && (
         <div className="settings-content">
           <div className="section-card">
             <div className="section-header">
               <div className="section-title">👥 Contact</div>
               <div className="section-actions">
                 <label className="btn btn-secondary" style={{ position: 'relative' }}>
                   📥 上传文件
                   <input type="file" onChange={handleBlasterUpload} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }} />
                 </label>
                 <button className="btn" onClick={() => setBlasterContacts([])}>清空</button>
               </div>
             </div>
             <div className="section-desc">
               {blasterContacts.length ? `已选择：${blasterContactsMeta.sheetName} / Column ${blasterContactsMeta.columnIndex + 1}（${blasterContactsMeta.count} 条）` : '上传 Excel 后，在新窗口选择 Sheet 与列'}
             </div>
             <div className="stats-table-container">
               <table className="stats-table accounts-table">
                 <thead>
                   <tr>
                     <th style={{ width: '60px' }}>#</th>
                     <th>Contact</th>
                   </tr>
                 </thead>
                 <tbody>
                   {blasterContacts.length === 0 ? (
                     <tr>
                       <td colSpan="2" className="empty-stats">暂无联系人</td>
                     </tr>
                   ) : (
                     blasterContacts.map((c, i) => (
                       <tr key={i}>
                         <td>{i + 1}</td>
                         <td>{String(c)}</td>
                       </tr>
                     ))
                   )}
                 </tbody>
               </table>
             </div>
           </div>
         </div>
       )}
       {!isCollapsed && currentModule === 'blaster' && activeBlasterTab === 'template' && (
         <div className="settings-content">
           <div className="section-card">
             <div className="section-header">
               <div className="section-title">📝 Template</div>
               <div className="section-actions">
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setBlasterTplInput('');
                    setBlasterTplType('text');
                    setBlasterTplImage(null);
                    setBlasterTplDialogOpen(true);
                  }}
                >
                  📤 上传文案
                </button>
                 <button
                   className="btn danger"
                   onClick={() => {
                     const idx = blasterStateData.selectedTemplateIndex;
                     const nidx = Number(idx);
                     if (idx === '' || idx == null || Number.isNaN(nidx)) { alert('请先点击模板卡片选择要删除的模板'); return; }
                     const ok = confirm(`确认删除模板 Template ${nidx + 1}？`);
                     if (!ok) return;
                     const list = Array.isArray(blasterStateData.templates) ? [...blasterStateData.templates] : [];
                     list.splice(nidx, 1);
                     const newIdx = list.length ? Math.min(nidx, list.length - 1) : '';
                     if (window.BlasterState) {
                       window.BlasterState.setTemplates(list);
                       window.BlasterState.set({ selectedTemplateIndex: newIdx });
                     }
                   }}
                 >
                   删除选中
                 </button>
               </div>
             </div>
             <div className="section-desc">支持 emoji、空格、以及所有语言的文本</div>
             <div className="setting-group">
               <label className="setting-label">Templates List</label>
               <div className="templates-grid">
                 {(!blasterStateData.templates || blasterStateData.templates.length === 0) ? (
                   <div className="empty-stats">暂无模板</div>
                 ) : (
                  blasterStateData.templates.map((tpl, idx) => {
                    const isSelected = Number(blasterStateData.selectedTemplateIndex) === idx;
                    const text = Array.isArray(tpl.lines) ? tpl.lines.join('\n') : '';
                    const type = tpl.type || 'text';
                    const typeLabel = type === 'text' ? '📝 纯文字' : type === 'image' ? '🖼️ 纯图片' : '📝🖼️ 图文';
                    return (
                      <div
                        key={tpl.id || idx}
                        className={`template-card ${isSelected ? 'selected' : ''}`}
                        title="点击选择模板，悬浮预览文案内容"
                        onClick={() => window.BlasterState && window.BlasterState.set({ selectedTemplateIndex: idx })}
                      >
                        <div className="selected-icon">✓</div>
                        <div className="template-card-title">{tpl.name || `Template ${idx + 1}`}</div>
                        <div className="template-card-meta">
                          <span style={{marginRight: '8px', fontSize: '12px', color: '#64748b'}}>{typeLabel}</span>
                          {type !== 'image' && <span>{Array.isArray(tpl.lines) ? tpl.lines.length : countTemplateLines(text)} lines</span>}
                        </div>
                        <div className="template-preview">
                          <div className="template-preview-title">{(tpl.name || `Template ${idx + 1}`)} 内容预览</div>
                          {tpl.image && <img src={tpl.image} alt="preview" style={{maxWidth: '100%', maxHeight: '150px', marginBottom: '8px', borderRadius: '4px'}} />}
                          {type !== 'image' && <pre className="template-preview-content">{text}</pre>}
                        </div>
                      </div>
                    );
                  })
                 )}
               </div>
             </div>
           </div>
         </div>
       )}
 
       {/* Task 标签内容（仅 Smart Engagement） */}
      {!isCollapsed && currentModule !== 'blaster' && activeTab === 'task' && (
          <div className="settings-content task-grid-layout">
            {/* 左列 */}
            <div className="task-column task-column-left">
              {/* 模版选择 */}
              <div className="setting-group compact">
                <label className="setting-label">Select Template</label>
                <div className="input-group">
                  <select
                    className="setting-select"
                    value={
                      typeof localSettings.selectedTemplateIndex === 'number'
                        ? String(localSettings.selectedTemplateIndex)
                        : ''
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      const idx = val === '' ? null : parseInt(val);
                      handleSettingChange('selectedTemplateIndex', idx);
                    }}
                  >
                    <option value="">-- 不使用模板（使用默认示例） --</option>
                    {(localSettings.templates || []).map((tpl, idx) => {
                      const templateName = typeof tpl === 'object' ? tpl.name : `Template ${idx + 1}`;
                      const templateContent = typeof tpl === 'object' ? tpl.message : tpl;
                      return (
                        <option key={idx} value={String(idx)}>
                          {templateName} ({countTemplateLines(templateContent)} lines)
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="setting-hint">
                  将从所选模板中按行顺序分配消息给所有在线账号的配对
                </div>
              </div>

              {/* Time Interval */}
              <div className="setting-group compact">
                <label className="setting-label">Time Interval</label>
                <div className="input-group">
                  <input
                    type="number"
                    className="setting-input"
                    value={localSettings.minInterval}
                    onChange={(e) => handleSettingChange('minInterval', parseInt(e.target.value))}
                    min="10"
                  />
                  <span>~</span>
                  <input
                    type="number"
                    className="setting-input"
                    value={localSettings.maxInterval}
                    onChange={(e) => handleSettingChange('maxInterval', parseInt(e.target.value))}
                    min="10"
                  />
                  <span>Seconds</span>
                </div>
              </div>

              {/* Duration */}
              <div className="setting-group compact">
                <label className="setting-label">Duration</label>
                <div className="input-group">
                  <input
                    type="text"
                    className="setting-input"
                    value={(localSettings.duration || '09:30-20:30').split('-')[0]}
                    onChange={(e) => {
                      const [, end] = (localSettings.duration || '09:30-20:30').split('-');
                      handleSettingChange('duration', `${e.target.value}-${end}`);
                    }}
                    placeholder="09:30"
                  />
                  <span>~</span>
                  <input
                    type="text"
                    className="setting-input"
                    value={(localSettings.duration || '09:30-20:30').split('-')[1]}
                    onChange={(e) => {
                      const [start] = (localSettings.duration || '09:30-20:30').split('-');
                      handleSettingChange('duration', `${start}-${e.target.value}`);
                    }}
                    placeholder="20:30"
                  />
                </div>
              </div>
            </div>

            {/* 右列 */}
            <div className="task-column task-column-right">
              {/* Team 选项 */}
              <div className="setting-group compact">
                <label className="setting-label">Team</label>
                <div className="checkbox-group">
                  <label className="checkbox-label">
                    <input type="checkbox" defaultChecked />
                    Initiate Chat
                  </label>
                </div>
              </div>

              {/* 每账号平均消息数 */}
              <div className="setting-group compact">
                <label className="setting-label">每账号平均消息数</label>
                <div className="input-group">
                  <label className="switch" style={{ opacity: 1 }}>
                    <input type="checkbox" />
                    <span className="slider round"></span>
                  </label>
                  <input
                    type="number"
                    className="setting-input"
                    defaultValue="5"
                    min="1"
                    style={{ width: '80px' }}
                  />
                </div>
                <div className="setting-hint">开启后将按每个账号平均发送条数</div>
              </div>

              {/* 消息发送休息策略 */}
              <div className="setting-group compact">
                <label className="setting-label">消息发送休息策略</label>
                <div className="input-group">
                  <label className="switch" style={{ opacity: 1 }}>
                    <input type="checkbox" />
                    <span className="slider round"></span>
                  </label>
                  <span>每</span>
                  <input
                    type="number"
                    className="setting-input"
                    defaultValue="5"
                    min="1"
                    style={{ width: '60px' }}
                  />
                </div>
                <div className="input-group" style={{ marginTop: '8px' }}>
                  <span>条消息后休息</span>
                  <input
                    type="number"
                    className="setting-input"
                    defaultValue="5"
                    min="1"
                    style={{ width: '60px' }}
                  />
                  <span>分钟，循环执行</span>
                </div>
              </div>

              {/* 按时段自动启停 */}
              <div className="setting-group compact">
                <label className="setting-label">按时段自动启停</label>
                <div className="switch-group">
                  <label className="switch" style={{ opacity: 1 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(localSettings.autoScheduleEnabled)}
                      onChange={(e) => handleSettingChange('autoScheduleEnabled', e.target.checked)}
                    />
                    <span className="slider round"></span>
                  </label>
                  <span className="switch-hint">开启后将在设定时段自动开始与结束，并每日重复</span>
                </div>
              </div>
            </div>

            {/* 底部按钮区域（跨两列） */}
            <div className="task-actions-row">
              <button
                className={`btn-start ${isRunning ? 'running' : ''}`}
                onClick={onToggleWarming}
              >
                {isRunning ? '⏹️ 停止' : '▶️ 开始'}
              </button>
            </div>
          </div>
        )}

      

      {/* Template 标签内容（仅 Template Manager） */}
      {!isCollapsed && currentModule === 'template-manager' && activeTab === 'template' && (
                <div style={{ 
          height: '100%',
                  display: 'flex', 
          flexDirection: 'column',
          background: 'var(--app-bg-secondary)',
          position: 'relative'
        }}>
          {/* 右上角添加按钮 */}
          <div style={{
            position: 'absolute',
            top: '20px',
            right: '20px',
            zIndex: 10
          }}>
                  <button
                    style={{
                      background: 'var(--app-info)',
                      color: '#fff',
                      border: 'none',
                      padding: '10px 20px',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontSize: '14px',
                      fontWeight: '500',
                transition: 'all 0.2s',
                boxShadow: '0 2px 4px rgba(0,188,212,0.3)'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = '#00acc1';
                e.currentTarget.style.boxShadow = '0 4px 8px rgba(0,188,212,0.4)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'var(--app-info)';
                e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,188,212,0.3)';
                    }}
                    onClick={() => {
                setCreateTemplateDialog({
                  open: true,
                  templateName: '',
                  messageType: 'Text',
                  templateType: 'warmer', // 默认类型
                  message: '',
                  editingIndex: null,
                  mediaCaption: '',
                  mediaUrl: '',
                  mediaFileName: '',
                  buttonFooter: '',
                  buttonItems: [],
                  listMenuTitle: '',
                  listFooter: '',
                  listButtonText: '',
                  listSectionTitle: '',
                  listMenuItems: []
                });
                    }}
                  >
                    Add Template
                  </button>
                </div>
                
          {/* 模板内容区域 */}
          <div style={{ flex: 1, padding: '20px', overflow: 'auto' }}>
            {(!localSettings.templates || localSettings.templates.length === 0) ? (
              /* 空状态 */
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%'
              }}>
                {/* 蓝色文件夹图标 */}
                <div style={{ marginBottom: '20px' }}>
                  <svg width="80" height="80" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M65 20H35L30 15H15C12.25 15 10 17.25 10 20V60C10 62.75 12.25 65 15 65H65C67.75 65 70 62.75 70 60V25C70 22.25 67.75 20 65 20Z" fill="#7BB8E7"/>
                  </svg>
                </div>
                
                {/* No Template Found 文字 */}
                <div style={{
                  fontSize: '16px',
                  fontWeight: '400',
                  color: 'var(--app-text-light)',
                  marginBottom: '24px'
                }}>
                  No Template Found
                </div>
                
                {/* 添加按钮 */}
                <button
                  style={{
                    background: 'var(--app-info)',
                    color: '#fff',
                    border: 'none',
                    padding: '10px 24px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: '500',
                    transition: 'all 0.2s',
                    boxShadow: '0 2px 4px rgba(0,188,212,0.3)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#00acc1';
                    e.currentTarget.style.boxShadow = '0 4px 8px rgba(0,188,212,0.4)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'var(--app-info)';
                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,188,212,0.3)';
                  }}
                  onClick={() => {
                    setCreateTemplateDialog({
                      open: true,
                      templateName: '',
                      messageType: 'Text',
                      templateType: 'warmer', // 默认类型
                      message: '',
                      editingIndex: null,
                      mediaCaption: '',
                      mediaUrl: '',
                      buttonFooter: '',
                      buttonItems: [],
                      listMenuTitle: '',
                      listFooter: '',
                      listButtonText: '',
                      listSectionTitle: '',
                      listMenuItems: []
                    });
                  }}
                >
                  Add Template
                </button>
              </div>
            ) : (
              /* 模板表格 */
              <div style={{
                background: 'var(--app-surface)',
                borderRadius: '8px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                overflow: 'hidden'
              }}>
                <table style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '14px',
                  tableLayout: 'fixed'
                }}>
                  <thead>
                    <tr style={{ background: 'var(--app-surface-2)' }}>
                      <th style={{
                        padding: '16px 12px',
                        textAlign: 'left',
                        borderBottom: '2px solid var(--app-border-light)',
                        fontWeight: '600',
                        color: 'var(--app-text-secondary)',
                        width: '50px'
                      }}>SN</th>
                      <th style={{
                        padding: '16px 12px',
                        textAlign: 'left',
                        borderBottom: '2px solid var(--app-border-light)',
                        fontWeight: '600',
                        color: 'var(--app-text-secondary)',
                        width: '120px'
                      }}>Name</th>
                      <th style={{
                        padding: '16px 12px',
                        textAlign: 'left',
                        borderBottom: '2px solid var(--app-border-light)',
                        fontWeight: '600',
                        color: 'var(--app-text-secondary)',
                        width: '100px'
                      }}>Message Type</th>
                      <th style={{
                        padding: '16px 12px',
                        textAlign: 'left',
                        borderBottom: '2px solid var(--app-border-light)',
                        fontWeight: '600',
                        color: 'var(--app-text-secondary)',
                        width: '180px'
                      }}>Message</th>
                      <th style={{
                        padding: '16px 12px',
                        textAlign: 'center',
                        borderBottom: '2px solid var(--app-border-light)',
                        fontWeight: '600',
                        color: 'var(--app-text-secondary)',
                        width: '96px'
                      }}>Preview</th>
                      <th style={{
                        padding: '16px 12px',
                        textAlign: 'right',
                        borderBottom: '2px solid var(--app-border-light)',
                        fontWeight: '600',
                        color: 'var(--app-text-secondary)',
                        width: '150px'
                      }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(localSettings.templates || []).map((template, index) => (
                      <tr key={template.id || index} style={{
                        borderBottom: '1px solid var(--app-border-light)',
                        transition: 'background-color 0.2s'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--app-surface-hover)'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <td style={{ padding: '16px 12px', color: 'var(--app-text-secondary)' }}>
                          {index + 1}
                        </td>
                        <td style={{ padding: '16px 12px', fontWeight: '500', color: 'var(--app-text)' }}>
                          {template.name}
                          {/* 类型标签 */}
                          <span style={{
                            marginLeft: '8px',
                            padding: '2px 8px',
                            background: template.type === 'blaster' ? '#ff6b6b' : '#00bcd4',
                            borderRadius: '10px',
                            fontSize: '10px',
                            color: '#fff',
                            fontWeight: '600',
                            textTransform: 'uppercase'
                          }}>
                            {template.type === 'blaster' ? 'Blaster' : 'Warmer'}
                          </span>
                        </td>
                        <td style={{ padding: '16px 12px' }}>
                          <span style={{
                            padding: '4px 12px',
                            background: 'var(--app-border-light)',
                            borderRadius: '4px',
                            fontSize: '12px',
                            color: 'var(--app-text-secondary)',
                            fontWeight: '500'
                          }}>
                            {template.messageType || 'Text'}
                          </span>
                        </td>
                        <td style={{ 
                          padding: '16px 12px', 
                          color: 'var(--app-text-light)',
                          width: '180px',
                          maxWidth: '180px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}>
                          {template.message && template.message.length > 50 
                            ? template.message.substring(0, 50) + '...' 
                            : template.message}
                        </td>
                        <td style={{ padding: '16px 12px', textAlign: 'center' }}>
                          <button
                            style={{
                              padding: '6px 16px',
                              background: 'var(--app-text-secondary)',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '12px',
                              fontWeight: '500',
                              transition: 'background-color 0.2s'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.background = '#5a6268'}
                            onMouseLeave={(e) => e.currentTarget.style.background = 'var(--app-text-secondary)'}
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              const previewWidth = 223;
                              const previewHeight = 86;
                              
                              setPreviewDialog({
                                open: true,
                                template: template,
                                position: { 
                                  x: rect.left + (rect.width / 2) - (previewWidth / 2), // 按钮中心 - 预览窗口宽度的一半
                                  y: rect.top - previewHeight - 10 // 按钮上方，向上偏移10px
                                }
                              });
                            }}
                          >
                            Preview
                          </button>
                        </td>
                        <td style={{ padding: '16px 12px', textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                            <button
                              style={{
                                padding: '6px 12px',
                                background: 'transparent',
                                color: '#495057',
                                border: '1px solid #dee2e6',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontSize: '12px',
                                fontWeight: '500',
                                transition: 'all 0.2s',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.background = '#f8f9fa';
                                e.currentTarget.style.borderColor = '#adb5bd';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.background = 'transparent';
                                e.currentTarget.style.borderColor = '#dee2e6';
                              }}
                              onClick={() => {
                                // 打开编辑对话框，预填充当前模板数据
                                setCreateTemplateDialog({
                                  open: true,
                                  templateName: template.name,
                                  messageType: template.messageType || 'Text',
                                  templateType: template.type || 'warmer', // 加载现有类型
                                  message: template.message,
                                  editingIndex: index,  // 添加编辑索引标识
                                  mediaCaption: template.mediaCaption || '',
                                  mediaUrl: template.mediaUrl || '',
                                  mediaFileName: template.mediaFileName || '',
                                  captionWithButton: template.captionWithButton || false,
                                  captionButtonFooter: template.captionButtonFooter || '',
                                  captionButtonItems: template.captionButtonItems || [],
                                  buttonFooter: template.buttonFooter || '',
                                  buttonItems: template.buttonItems || [],
                                  listMenuTitle: template.listMenuTitle || '',
                                  listFooter: template.listFooter || '',
                                  listButtonText: template.listButtonText || '',
                                  listSectionTitle: template.listSectionTitle || '',
                                  listMenuItems: template.listMenuItems || []
                                });
                              }}
                            >
                              ✏️ Edit
                            </button>
                            <button
                              style={{
                                padding: '6px 12px',
                                background: 'transparent',
                                color: '#dc3545',
                                border: '1px solid #dc3545',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontSize: '12px',
                                fontWeight: '500',
                                transition: 'all 0.2s',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.background = '#dc3545';
                                e.currentTarget.style.color = '#fff';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.background = 'transparent';
                                e.currentTarget.style.color = '#dc3545';
                              }}
                              onClick={() => {
                                if (confirm(`Are you sure you want to delete "${template.name}"?`)) {
                                  const updatedTemplates = (localSettings.templates || []).filter((_, i) => i !== index);
                                  handleSettingChange('templates', updatedTemplates);
                                }
                              }}
                            >
                              🗑️ Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Template 对话框 */}
      {createTemplateDialog.open && (
                  <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999
        }} onClick={() => {
          setCreateTemplateDialog({ ...createTemplateDialog, open: false });
          setMessageTypeDropdownOpen(false);
          setUseColumnDropdownOpen(false);
          setEmojiPickerOpen(false);
        }}>
          <div style={{
            width: '900px',
            maxHeight: '90vh',
            background: 'var(--app-surface)',
            borderRadius: '8px',
            display: 'flex',
            flexDirection: 'column',
            position: 'relative'
          }} onClick={(e) => {
            e.stopPropagation();
            // 点击对话框内部但不是下拉菜单时，关闭下拉菜单
            if (e.target.tagName !== 'BUTTON' && !e.target.closest('[data-dropdown]')) {
              setMessageTypeDropdownOpen(false);
              setUseColumnDropdownOpen(false);
              setEmojiPickerOpen(false);
            }
          }}>
            {/* 标题栏 */}
            <div style={{
              padding: '20px 24px',
              borderBottom: '1px solid var(--app-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: 'var(--app-text)' }}>
                {createTemplateDialog.editingIndex !== null ? 'Edit Template' : 'Create Templates'}
              </h3>
              <button
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '24px',
                  color: 'var(--app-text-light)',
                  cursor: 'pointer',
                  padding: '0',
                  width: '24px',
                  height: '24px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                onClick={() => {
                  setCreateTemplateDialog({ ...createTemplateDialog, open: false });
                  setMessageTypeDropdownOpen(false);
                  setUseColumnDropdownOpen(false);
                  setEmojiPickerOpen(false);
                }}
              >
                ×
              </button>
            </div>

            {/* 内容区域 */}
            <div style={{
              flex: 1,
              padding: '24px',
              overflow: 'auto'
            }}>
              {/* Template Name、Type 和 Message Type 在同一行 */}
              <div style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
                {/* Template Name */}
                <div style={{ flex: 1 }}>
                  <label style={{
                    display: 'block',
                    fontSize: '14px',
                    fontWeight: '500',
                    color: 'var(--app-text)',
                    marginBottom: '8px'
                  }}>
                    <span style={{ color: 'var(--app-danger)' }}>* </span>
                    Template Name
                  </label>
                  <input
                    type="text"
                    placeholder="Template Name"
                    value={createTemplateDialog.templateName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setCreateTemplateDialog(prev => ({ ...prev, templateName: value }));
                    }}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: '1px solid var(--app-border)',
                      borderRadius: '6px',
                      fontSize: '14px',
                      outline: 'none',
                      boxSizing: 'border-box',
                      background: 'var(--app-surface)',
                      color: 'var(--app-text)'
                    }}
                  />
                </div>

                {/* Template Type - 新增：区分 Warmer / Blaster */}
                <div style={{ flex: 1 }}>
                  <label style={{
                    display: 'block',
                    fontSize: '14px',
                    fontWeight: '500',
                    color: 'var(--app-text)',
                    marginBottom: '8px'
                  }}>
                    <span style={{ color: 'var(--app-danger)' }}>* </span>
                    Template Type
                  </label>
                  <select
                    value={createTemplateDialog.templateType}
                    onChange={(e) => setCreateTemplateDialog({ ...createTemplateDialog, templateType: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: '1px solid var(--app-border)',
                      borderRadius: '6px',
                      fontSize: '14px',
                      outline: 'none',
                      boxSizing: 'border-box',
                      background: 'var(--app-surface)',
                      color: 'var(--app-text)',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="warmer">Warmer (养号)</option>
                    <option value="blaster">Blaster (群发)</option>
                  </select>
                </div>

                {/* Message Type */}
                <div style={{ flex: 1, position: 'relative' }}>
                  <label style={{
                    display: 'block',
                    fontSize: '14px',
                    fontWeight: '500',
                    color: 'var(--app-text)',
                    marginBottom: '8px'
                  }}>
                    <span style={{ color: 'var(--app-danger)' }}>* </span>
                    Message Type
                  </label>
                  <div style={{ position: 'relative' }} data-dropdown="true">
                    {/* 自定义下拉框按钮 */}
                    <button
                      type="button"
                      onClick={() => setMessageTypeDropdownOpen(!messageTypeDropdownOpen)}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        border: '1px solid var(--app-border)',
                        borderRadius: '6px',
                        fontSize: '14px',
                        outline: 'none',
                        background: 'var(--app-surface)',
                        cursor: 'pointer',
                        boxSizing: 'border-box',
                        textAlign: 'left',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <span>{createTemplateDialog.messageType}</span>
                      <span style={{ color: '#4caf50', fontSize: '18px' }}>✓</span>
                    </button>

                    {/* 下拉菜单 */}
                    {messageTypeDropdownOpen && (
                      <div 
                        data-dropdown="true"
                        className="message-type-dropdown"
                              style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          right: 0,
                          marginTop: '4px',
                          background: 'var(--app-surface)',
                          border: '1px solid var(--app-border)',
                          borderRadius: '6px',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                          zIndex: 1000,
                          maxHeight: '300px',
                          overflowY: 'auto'
                        }}
                      >
                        {[
                          'Text',
                          'Text With Media',
                          'Buttons',
                          'Button With Media',
                          'List',
                          'List With Media',
                          'Poll',
                          'Poll With Media'
                        ].map((type, index) => (
                          <div
                            key={type}
                            onClick={() => {
                              setCreateTemplateDialog({ ...createTemplateDialog, messageType: type });
                              setMessageTypeDropdownOpen(false);
                            }}
                            style={{
                              padding: '12px 16px',
                              cursor: 'pointer',
                              fontSize: '14px',
                              color: 'var(--app-text)',
                              background: createTemplateDialog.messageType === type ? 'var(--app-accent-light)' : 'var(--app-surface)',
                              borderBottom: index < 7 ? '1px solid var(--app-border-light)' : 'none',
                              transition: 'background 0.2s'
                              }}
                              onMouseEnter={(e) => {
                              if (createTemplateDialog.messageType !== type) {
                                e.currentTarget.style.background = 'var(--app-surface-hover)';
                              }
                              }}
                              onMouseLeave={(e) => {
                              e.currentTarget.style.background = createTemplateDialog.messageType === type ? 'var(--app-accent-light)' : 'var(--app-surface)';
                            }}
                          >
                            {type}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Message 富文本编辑器 */}
              <div>
                <label style={{
                  display: 'block',
                  fontSize: '14px',
                  fontWeight: '500',
                  color: 'var(--app-text)',
                  marginBottom: '8px'
                }}>
                  <span style={{ color: 'var(--app-danger)' }}>* </span>
                  Message
                </label>

                {/* 工具栏 */}
                <div style={{
                  display: 'flex',
                  gap: '4px',
                  padding: '8px',
                  border: '1px solid var(--app-border)',
                  borderBottom: 'none',
                  borderRadius: '6px 6px 0 0',
                  background: 'var(--app-surface-2)',
                  position: 'relative'
                }}>
                  {/* Use Column 按钮 */}
                  <div style={{ position: 'relative' }} data-dropdown="true">
                                <button
                      type="button"
                      onClick={() => setUseColumnDropdownOpen(!useColumnDropdownOpen)}
                                  style={{
                        padding: '6px 10px',
                                    background: 'var(--app-surface)',
                        border: '1px solid var(--app-border)',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                        fontSize: '12px',
                                    color: 'var(--app-text-secondary)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <span>☰</span> Use Column
                    </button>

                    {/* Use Column 下拉菜单 */}
                    {useColumnDropdownOpen && (
                      <div
                        data-dropdown="true"
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          marginTop: '4px',
                          background: 'var(--app-surface)',
                          border: '1px solid var(--app-border)',
                          borderRadius: '6px',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                          zIndex: 1001,
                          minWidth: '160px',
                          maxHeight: '400px',
                          overflowY: 'auto'
                        }}
                      >
                        {[
                          'Name',
                          'Number',
                          'Variable 1',
                          'Variable 2',
                          'Variable 3',
                          'Variable 4',
                          'Variable 5',
                          'Variable 6',
                          'Variable 7',
                          'Variable 8',
                          'Variable 9',
                          'Variable 10',
                          'Random Text'
                        ].map((column, index) => (
                          <div
                            key={column}
                            onClick={() => {
                              // 将选中的变量插入到消息文本框中
                              const variableName = column === 'Random Text' ? 'random' : column.toLowerCase().replace(/ /g, '_');
                              const variable = `{{${variableName}}}`;
                              setCreateTemplateDialog({ 
                                ...createTemplateDialog, 
                                message: createTemplateDialog.message + variable 
                              });
                              setUseColumnDropdownOpen(false);
                            }}
                            style={{
                              padding: '10px 16px',
                                    cursor: 'pointer',
                                    fontSize: '13px',
                              color: 'var(--app-text)',
                              background: 'var(--app-surface)',
                              borderBottom: index < 12 ? '1px solid var(--app-border-light)' : 'none',
                              transition: 'background 0.2s'
                                  }}
                                  onMouseEnter={(e) => {
                              e.currentTarget.style.background = 'var(--app-surface-hover)';
                                  }}
                                  onMouseLeave={(e) => {
                              e.currentTarget.style.background = 'var(--app-surface)';
                            }}
                          >
                            {column}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  
                  {/* Emoji 按钮 */}
                  <div style={{ position: 'relative' }} data-dropdown="true">
                    <button 
                      type="button"
                      title="Insert Emoji"
                      onClick={() => setEmojiPickerOpen(!emojiPickerOpen)}
                      style={{
                        padding: '6px 10px',
                        background: 'var(--app-surface)',
                        border: '1px solid var(--app-border)',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '16px',
                                    color: 'var(--app-text-secondary)',
                        minWidth: '36px',
                        height: '36px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >😊</button>

                    {/* Emoji Picker 弹窗 */}
                    {emojiPickerOpen && (
                      <div
                        data-dropdown="true"
                        style={{
                          position: 'fixed',
                          top: '50%',
                          left: '50%',
                          transform: 'translate(-50%, -50%)',
                          width: '600px',
                          height: '475px',
                          background: 'var(--app-surface)',
                          borderRadius: '12px',
                          boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
                          zIndex: 10000,
                          display: 'flex',
                          flexDirection: 'column',
                          overflow: 'hidden'
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* 标签栏 */}
                        <div style={{
                          display: 'flex',
                          borderBottom: '2px solid #f0f0f0',
                          padding: '12px 16px',
                          gap: '8px',
                          overflowX: 'auto'
                        }}>
                          {Object.keys(emojiCategories).map((catIdx) => {
                            const idx = parseInt(catIdx);
                            return (
                              <button
                                key={idx}
                                onClick={() => setEmojiCategory(idx)}
                                style={{
                                  padding: '8px 12px',
                                  background: idx === emojiCategory ? 'var(--app-accent-light)' : 'transparent',
                                  border: 'none',
                                  borderBottom: idx === emojiCategory ? '3px solid var(--app-accent)' : '3px solid transparent',
                                  cursor: 'pointer',
                                  fontSize: '20px',
                                  borderRadius: '4px 4px 0 0',
                                    transition: 'all 0.2s'
                                  }}
                                  onMouseEnter={(e) => {
                                  if (idx !== emojiCategory) {
                                    e.currentTarget.style.background = 'var(--app-surface-hover)';
                                  }
                                  }}
                                  onMouseLeave={(e) => {
                                  if (idx !== emojiCategory) {
                                    e.currentTarget.style.background = 'transparent';
                                  }
                                }}
                              >
                                {emojiCategories[idx].icon}
                              </button>
                            );
                          })}
                        </div>

                        {/* 搜索框 */}
                        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--app-border-light)' }}>
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            background: 'var(--app-surface-2)',
                            borderRadius: '8px',
                            padding: '8px 12px'
                          }}>
                            <span style={{ marginRight: '8px', color: 'var(--app-text-light)' }}>🔍</span>
                            <input
                              type="text"
                              placeholder="Search"
                              style={{
                                flex: 1,
                                border: 'none',
                                background: 'transparent',
                                outline: 'none',
                                fontSize: '14px'
                              }}
                            />
                          </div>
                        </div>

                        {/* 表情显示区域 */}
                        <div style={{
                          flex: 1,
                          overflowY: 'auto',
                          padding: '16px'
                        }}>
                          <div style={{
                            fontSize: '13px',
                            color: 'var(--app-text-secondary)',
                            marginBottom: '12px',
                            fontWeight: '500'
                          }}>
                            {emojiCategories[emojiCategory].name}
                          </div>
                          <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(12, 1fr)',
                            gap: '8px'
                          }}>
                            {emojiCategories[emojiCategory].emojis.map((emoji, idx) => (
                              <button
                                key={idx}
                                  onClick={() => {
                                  // 根据当前打开的对话框，决定插入到哪个字段
                                  if (captionDialogOpen) {
                                    // Caption 对话框打开时，插入到 mediaCaption
                                    setCreateTemplateDialog(prev => ({ 
                                      ...prev, 
                                      mediaCaption: prev.mediaCaption + emoji 
                                    }));
                                  } else {
                                    // 否则插入到 message
                                    setCreateTemplateDialog(prev => ({ 
                                      ...prev, 
                                      message: prev.message + emoji 
                                    }));
                                  }
                                  setEmojiPickerOpen(false);
                                }}
                                style={{
                                  padding: '8px',
                                  background: 'transparent',
                                  border: 'none',
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                  fontSize: '24px',
                                  transition: 'background 0.2s'
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.background = '#f0f0f0';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.background = 'transparent';
                                }}
                              >
                                {emoji}
                                </button>
                            ))}
                          </div>
                        </div>

                        {/* 底部提示 */}
                        <div style={{
                          padding: '12px 16px',
                          borderTop: '1px solid var(--app-border-light)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          background: 'var(--app-surface-2)'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '24px' }}>☝️</span>
                            <span style={{ fontSize: '13px', color: 'var(--app-text-light)' }}>Pick an emoji...</span>
                          </div>
                          <span style={{ fontSize: '24px' }}>🟡</span>
                        </div>
                      </div>
                    )}
                  </div>
                  
                  {/* Bold 按钮 */}
                                  <button
                    type="button"
                    title="Bold"
                    onClick={() => {
                      setCreateTemplateDialog(prev => ({ 
                        ...prev, 
                        message: prev.message + '**'
                      }));
                    }}
                                    style={{
                      padding: '6px 10px',
                                      background: 'var(--app-surface)',
                      border: '1px solid var(--app-border)',
                                      borderRadius: '4px',
                                      cursor: 'pointer',
                      fontSize: '14px',
                      fontWeight: 'bold',
                      color: 'var(--app-text)',
                      minWidth: '36px',
                      height: '36px',
                      fontFamily: 'Arial, sans-serif'
                    }}
                  >B</button>
                  
                  {/* Italic 按钮 */}
                  <button 
                    type="button"
                    title="Italic"
                    onClick={() => {
                      setCreateTemplateDialog(prev => ({ 
                        ...prev, 
                        message: prev.message + '__'
                      }));
                    }}
                    style={{
                      padding: '6px 10px',
                      background: 'var(--app-surface)',
                      border: '1px solid var(--app-border)',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      minWidth: '36px',
                      height: '36px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <img 
                      src="../assets/icons/字体斜体.png" 
                      alt="Italic"
                      style={{
                        width: '20px',
                        height: '20px',
                        objectFit: 'contain',
                        opacity: 0.7
                      }}
                      onError={(e) => {
                        console.error('Failed to load 字体斜体.png');
                        e.target.style.display = 'none';
                        const span = document.createElement('span');
                        span.textContent = 'I';
                        span.style.fontSize = '14px';
                        span.style.fontStyle = 'italic';
                        span.style.fontFamily = 'Georgia, serif';
                        e.target.parentElement.appendChild(span);
                      }}
                    />
                  </button>
                  
                  {/* Strikethrough 按钮 */}
                  <button 
                    type="button"
                    title="Strikethrough"
                                    onClick={() => {
                      setCreateTemplateDialog(prev => ({ 
                        ...prev, 
                        message: prev.message + '~~'
                      }));
                    }}
                    style={{
                      padding: '6px 10px',
                      background: 'var(--app-surface)',
                      border: '1px solid var(--app-border)',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '14px',
                      textDecoration: 'line-through',
                      color: 'var(--app-text)',
                      minWidth: '36px',
                      height: '36px',
                      fontFamily: 'Arial, sans-serif'
                    }}
                  >S</button>
                  
                  {/* Monospace 按钮 */}
                  <button 
                    type="button"
                    title="Monospace"
                    onClick={() => {
                      setCreateTemplateDialog({ 
                        ...createTemplateDialog, 
                        message: createTemplateDialog.message + '```'
                      });
                    }}
                    style={{
                      padding: '6px 10px',
                      background: 'var(--app-surface)',
                      border: '1px solid var(--app-border)',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      minWidth: '36px',
                      height: '36px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <img 
                      src="../assets/icons/medium-B.png" 
                      alt="Monospace"
                      style={{
                        width: '20px',
                        height: '20px',
                        objectFit: 'contain',
                        opacity: 0.7
                      }}
                      onError={(e) => {
                        console.error('Failed to load medium-B.png');
                        e.target.style.display = 'none';
                        const span = document.createElement('span');
                        span.textContent = 'M';
                        span.style.fontSize = '14px';
                        span.style.fontFamily = 'Courier New, monospace';
                        e.target.parentElement.appendChild(span);
                      }}
                    />
                                  </button>
                  
                  {/* List 按钮 */}
                                  <button
                    type="button"
                    title="Bulleted list"
                    onClick={() => {
                      setCreateTemplateDialog({ 
                        ...createTemplateDialog, 
                        message: createTemplateDialog.message + '- '
                      });
                    }}
                                    style={{
                      padding: '6px 10px',
                                      background: 'var(--app-surface)',
                      border: '1px solid var(--app-border)',
                                      borderRadius: '4px',
                                      cursor: 'pointer',
                      minWidth: '36px',
                      height: '36px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <img 
                      src="../assets/icons/项目符号.png" 
                      alt="List"
                      style={{
                        width: '20px',
                        height: '20px',
                        objectFit: 'contain',
                        opacity: 0.7
                      }}
                      onError={(e) => {
                        console.error('Failed to load 项目符号.png');
                        e.target.style.display = 'none';
                        const span = document.createElement('span');
                        span.textContent = '☰';
                        span.style.fontSize = '16px';
                        e.target.parentElement.appendChild(span);
                      }}
                    />
                  </button>
                  
                  {/* Quote 按钮 */}
                  <button 
                    type="button"
                    title="Quote"
                    onClick={() => {
                      setCreateTemplateDialog({ 
                        ...createTemplateDialog, 
                        message: createTemplateDialog.message + '> '
                      });
                    }}
                    style={{
                      padding: '6px 10px',
                      background: 'var(--app-surface)',
                      border: '1px solid var(--app-border)',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '16px',
                      color: 'var(--app-text)',
                      minWidth: '36px',
                      height: '36px'
                    }}
                  >"</button>
                  
                  {/* Code Block 按钮 */}
                  <button 
                    type="button"
                    title="Inline code"
                    onClick={() => {
                      setCreateTemplateDialog({ 
                        ...createTemplateDialog, 
                        message: createTemplateDialog.message + '``'
                      });
                    }}
                    style={{
                      padding: '6px 10px',
                      background: 'var(--app-surface)',
                      border: '1px solid var(--app-border)',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      minWidth: '36px',
                      height: '36px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <img 
                      src="../assets/icons/terminal-box-line.png" 
                      alt="Code Block"
                      style={{
                        width: '20px',
                        height: '20px',
                        objectFit: 'contain',
                        opacity: 0.7
                      }}
                      onError={(e) => {
                        console.error('Failed to load terminal-box-line.png');
                        e.target.style.display = 'none';
                        const span = document.createElement('span');
                        span.textContent = '{}';
                        span.style.fontSize = '14px';
                        span.style.fontFamily = 'monospace';
                        e.target.parentElement.appendChild(span);
                      }}
                    />
                  </button>
                  
                  {/* Add Spintax 按钮 */}
                  <button 
                    type="button"
                    title="Add Spintax"
                    onClick={() => setSpintaxDialogOpen(true)}
                    style={{
                      padding: '6px 10px',
                      background: 'var(--app-surface)',
                      border: '1px solid var(--app-border)',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      minWidth: '36px',
                      height: '36px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <img 
                      src="../assets/icons/刷新图标.png" 
                      alt="Add Spintax"
                      style={{
                        width: '20px',
                        height: '20px',
                        objectFit: 'contain',
                        opacity: 0.7,
                        filter: 'var(--icon-filter, none)'
                      }}
                      onError={(e) => {
                        console.error('Failed to load 刷新图标.png');
                        e.target.style.display = 'none';
                        const span = document.createElement('span');
                        span.textContent = '{}';
                        span.style.fontSize = '16px';
                        e.target.parentElement.appendChild(span);
                      }}
                    />
                  </button>
                </div>

                {/* 文本输入区域 */}
                <textarea
                  placeholder="Message"
                  value={createTemplateDialog.message}
                  onChange={(e) => {
                    const value = e.target.value;
                    setCreateTemplateDialog(prev => ({ ...prev, message: value }));
                  }}
                  style={{
                    width: '100%',
                    minHeight: '180px',
                    padding: '12px',
                    border: '1px solid var(--app-border)',
                    borderRadius: '0 0 6px 6px',
                    fontSize: '14px',
                    fontFamily: 'inherit',
                    outline: 'none',
                    resize: 'vertical',
                    boxSizing: 'border-box'
                  }}
                />

                {/* 提示文字 */}
                <div style={{
                  fontSize: '12px',
                  color: 'var(--app-text-light)',
                  marginTop: '8px'
                }}>
                  Use <strong>{'{{name}}'}</strong> for replace whatsapp profile name.
                </div>
              </div>

              {/* 动态组件区域 - 根据 Message Type 显示 */}
              {(createTemplateDialog.messageType === 'Text With Media' || createTemplateDialog.messageType === 'Button With Media') && (
                <div style={{ marginBottom: '20px' }}>
                  <MediaSection 
                    messageType={createTemplateDialog.messageType}
                    onShowCaptionDialog={() => setCaptionDialogOpen(true)}
                    mediaUrl={createTemplateDialog.mediaUrl}
                    onMediaUrlChange={(url) => setCreateTemplateDialog(prev => ({ ...prev, mediaUrl: url }))}
                    mediaFileName={createTemplateDialog.mediaFileName}
                    onMediaFileNameChange={(name) => setCreateTemplateDialog(prev => ({ ...prev, mediaFileName: name }))}
                  />
                </div>
              )}

              {(createTemplateDialog.messageType === 'Buttons' || createTemplateDialog.messageType === 'Button With Media') && (
                <ButtonsSection
                  messageType={createTemplateDialog.messageType}
                  footer={createTemplateDialog.buttonFooter || ''}
                  onFooterChange={(value) => setCreateTemplateDialog(prev => ({ ...prev, buttonFooter: value }))}
                  items={createTemplateDialog.buttonItems || []}
                  onAddItem={() => {
                    const newButton = {
                      id: Date.now().toString(),
                      type: 'Quick Reply Button',
                      title: '',
                      phoneNumber: '',
                      url: ''
                    };
                    setCreateTemplateDialog(prev => ({
                      ...prev,
                      buttonItems: [...(prev.buttonItems || []), newButton]
                    }));
                  }}
                  onRemoveItem={(id) => {
                    setCreateTemplateDialog(prev => ({
                      ...prev,
                      buttonItems: (prev.buttonItems || []).filter(item => item.id !== id)
                    }));
                  }}
                  onUpdateItem={(id, field, value) => {
                    setCreateTemplateDialog(prev => ({
                      ...prev,
                      buttonItems: (prev.buttonItems || []).map(item =>
                        item.id === id ? { ...item, [field]: value } : item
                      )
                    }));
                  }}
                />
              )}

              {(createTemplateDialog.messageType === 'List' || createTemplateDialog.messageType === 'List With Media') && (
                <ListMenuSection
                  messageType={createTemplateDialog.messageType}
                  menuTitle={createTemplateDialog.listMenuTitle || ''}
                  onMenuTitleChange={(value) => setCreateTemplateDialog(prev => ({ ...prev, listMenuTitle: value }))}
                  footer={createTemplateDialog.listFooter || ''}
                  onFooterChange={(value) => setCreateTemplateDialog(prev => ({ ...prev, listFooter: value }))}
                  buttonText={createTemplateDialog.listButtonText || ''}
                  onButtonTextChange={(value) => setCreateTemplateDialog(prev => ({ ...prev, listButtonText: value }))}
                  sectionTitle={createTemplateDialog.listSectionTitle || ''}
                  onSectionTitleChange={(value) => setCreateTemplateDialog(prev => ({ ...prev, listSectionTitle: value }))}
                  items={createTemplateDialog.listMenuItems || []}
                  onAddItem={() => {
                    const newItem = {
                      id: Date.now().toString(),
                      title: '',
                      description: ''
                    };
                    setCreateTemplateDialog(prev => ({
                      ...prev,
                      listMenuItems: [...(prev.listMenuItems || []), newItem]
                    }));
                  }}
                  onRemoveItem={(id) => {
                    setCreateTemplateDialog(prev => ({
                      ...prev,
                      listMenuItems: (prev.listMenuItems || []).filter(item => item.id !== id)
                    }));
                  }}
                  onUpdateItem={(id, field, value) => {
                    setCreateTemplateDialog(prev => ({
                      ...prev,
                      listMenuItems: (prev.listMenuItems || []).map(item =>
                        item.id === id ? { ...item, [field]: value } : item
                      )
                    }));
                  }}
                />
              )}
            </div>

            {/* 底部按钮 */}
            <div style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--app-border-light)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '12px'
            }}>
              <button
                style={{
                  padding: '10px 24px',
                  background: 'var(--app-surface)',
                  border: '1px solid var(--app-border)',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '500',
                  color: 'var(--app-text-secondary)',
                                      transition: 'all 0.2s'
                                    }}
                                    onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--app-surface-hover)';
                                    }}
                                    onMouseLeave={(e) => {
                                      e.currentTarget.style.background = 'var(--app-surface)';
                }}
                onClick={() => setCreateTemplateDialog({ ...createTemplateDialog, open: false })}
              >
                Cancel
              </button>
              <button
                style={{
                  padding: '10px 24px',
                  background: 'var(--app-info)',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '500',
                  color: '#fff',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#00acc1';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'var(--app-info)';
                                    }}
                                    onClick={() => {
                  if (!createTemplateDialog.templateName.trim()) {
                    alert('Please enter a template name');
                    return;
                  }
                  
                  // 某些类型的 Message 是必填的
                  const messageRequiredTypes = ['Text', 'Text With Media'];
                  if (messageRequiredTypes.includes(createTemplateDialog.messageType) && !createTemplateDialog.message.trim()) {
                    alert('Please enter a message');
                    return;
                  }
                  
                  // Buttons 类型需要验证按钮
                  if ((createTemplateDialog.messageType === 'Buttons' || createTemplateDialog.messageType === 'Button With Media')) {
                    if (!createTemplateDialog.buttonFooter.trim()) {
                      alert('Please enter button footer');
                      return;
                    }
                    if (!createTemplateDialog.buttonItems || createTemplateDialog.buttonItems.length === 0) {
                      alert('Please add at least one button');
                      return;
                    }
                    // 验证每个按钮的必填字段
                    for (const btn of createTemplateDialog.buttonItems) {
                      if (!btn.title.trim()) {
                        alert('Please enter button title');
                        return;
                      }
                      if (btn.type === 'Call Button' && !btn.phoneNumber.trim()) {
                        alert('Please enter phone number for Call Button');
                        return;
                      }
                      if (btn.type === 'URL Button' && !btn.url.trim()) {
                        alert('Please enter URL for URL Button');
                        return;
                      }
                    }
                  }
                  
                  // Button With Media 需要验证媒体
                  if (createTemplateDialog.messageType === 'Button With Media' && !createTemplateDialog.mediaUrl.trim()) {
                    alert('Please upload or enter media URL');
                    return;
                  }
                  
                  // List/Menu 类型需要验证列表项
                  if ((createTemplateDialog.messageType === 'List' || createTemplateDialog.messageType === 'List With Media')) {
                    if (!createTemplateDialog.listMenuTitle.trim()) {
                      alert('Please enter list menu title');
                      return;
                    }
                    if (!createTemplateDialog.listMenuItems || createTemplateDialog.listMenuItems.length === 0) {
                      alert('Please add at least one list item');
                      return;
                    }
                  }
                  
                  const currentTemplates = localSettings.templates || [];
                  
                  if (createTemplateDialog.editingIndex !== null) {
                    // 编辑模式：更新现有模板
                    const updatedTemplates = [...currentTemplates];
                    const existingTemplate = updatedTemplates[createTemplateDialog.editingIndex];
                    updatedTemplates[createTemplateDialog.editingIndex] = {
                      ...existingTemplate,  // 保留原有的id和createdAt
                      name: createTemplateDialog.templateName.trim(),
                      type: createTemplateDialog.templateType, // 新增：模板类型
                      messageType: createTemplateDialog.messageType,
                      message: createTemplateDialog.message.trim(),
                      mediaCaption: createTemplateDialog.mediaCaption,
                      mediaUrl: createTemplateDialog.mediaUrl,
                      mediaFileName: createTemplateDialog.mediaFileName,
                      captionWithButton: createTemplateDialog.captionWithButton,
                      captionButtonFooter: createTemplateDialog.captionButtonFooter,
                      captionButtonItems: createTemplateDialog.captionButtonItems,
                      buttonFooter: createTemplateDialog.buttonFooter,
                      buttonItems: createTemplateDialog.buttonItems,
                      listMenuTitle: createTemplateDialog.listMenuTitle,
                      listFooter: createTemplateDialog.listFooter,
                      listButtonText: createTemplateDialog.listButtonText,
                      listSectionTitle: createTemplateDialog.listSectionTitle,
                      listMenuItems: createTemplateDialog.listMenuItems,
                      updatedAt: new Date().toISOString()  // 添加更新时间
                    };
                    handleSettingChange('templates', updatedTemplates);
                  } else {
                    // 新建模式：创建新模板
                    const newTemplate = {
                      id: Date.now().toString(),
                      name: createTemplateDialog.templateName.trim(),
                      type: createTemplateDialog.templateType, // 新增：模板类型 'warmer' | 'blaster'
                      messageType: createTemplateDialog.messageType,
                      message: createTemplateDialog.message.trim(),
                      mediaCaption: createTemplateDialog.mediaCaption,
                      mediaUrl: createTemplateDialog.mediaUrl,
                      mediaFileName: createTemplateDialog.mediaFileName,
                      captionWithButton: createTemplateDialog.captionWithButton,
                      captionButtonFooter: createTemplateDialog.captionButtonFooter,
                      captionButtonItems: createTemplateDialog.captionButtonItems,
                      buttonFooter: createTemplateDialog.buttonFooter,
                      buttonItems: createTemplateDialog.buttonItems,
                      listMenuTitle: createTemplateDialog.listMenuTitle,
                      listFooter: createTemplateDialog.listFooter,
                      listButtonText: createTemplateDialog.listButtonText,
                      listSectionTitle: createTemplateDialog.listSectionTitle,
                      listMenuItems: createTemplateDialog.listMenuItems,
                      createdAt: new Date().toISOString()
                    };
                    const updatedTemplates = [...currentTemplates, newTemplate];
                    handleSettingChange('templates', updatedTemplates);
                  }
                  
                  // 关闭对话框
                  setCreateTemplateDialog({ 
                    open: false, 
                    templateName: '', 
                    messageType: 'Text',
                    templateType: 'warmer', // 重置为默认值
                    message: '',
                    editingIndex: null,
                    mediaCaption: '',
                    mediaUrl: '',
                    mediaFileName: '',
                    captionWithButton: false,
                    captionButtonFooter: '',
                    captionButtonItems: [],
                    buttonFooter: '',
                    buttonItems: [],
                    listMenuTitle: '',
                    listFooter: '',
                    listButtonText: '',
                    listSectionTitle: '',
                    listMenuItems: []
                  });
                }}
              >
                {createTemplateDialog.editingIndex !== null ? 'Update' : 'Create'}
                                  </button>
                                </div>
          </div>
        </div>
      )}

      {/* Caption 对话框 */}
      {captionDialogOpen && (
        <CaptionDialog
          show={captionDialogOpen}
          onClose={() => setCaptionDialogOpen(false)}
          caption={createTemplateDialog.mediaCaption}
          onCaptionChange={(value) => setCreateTemplateDialog(prev => ({ ...prev, mediaCaption: value }))}
          useColumn={false}
          onUseColumnChange={() => {}}
          withButton={createTemplateDialog.captionWithButton}
          onWithButtonChange={(checked) => setCreateTemplateDialog(prev => ({ ...prev, captionWithButton: checked }))}
          footer={createTemplateDialog.captionButtonFooter}
          onFooterChange={(value) => setCreateTemplateDialog(prev => ({ ...prev, captionButtonFooter: value }))}
          buttonItems={createTemplateDialog.captionButtonItems}
          onAddButton={handleAddCaptionButton}
          onRemoveButton={handleRemoveCaptionButton}
          onUpdateButton={handleUpdateCaptionButton}
          onOpenEmojiPicker={() => setEmojiPickerOpen(true)}
        />
      )}

      {/* Accounts 标签页已移至独立面板 */}
      {false && !isCollapsed && currentModule !== 'blaster' && activeTab === 'accounts' && (
        <div className="settings-content">
          {/* 导入按钮（移动到表格区域顶部右侧） */}
          <div className="section-card table-section">
            <div className="section-header">
              <div className="section-title">👥 Accounts</div>
              <div className="section-actions">
                <button 
                  className="btn btn-secondary" 
                  onClick={() => setProxyImportDialog({ open: true, text: '' })}
                  title="批量导入代理配置"
                >
                  📥 导入代理
                </button>
              </div>
            </div>
            <div className="section-desc">✨ 手机号自动检测；右击代理单元格可配置代理；支持批量导入（格式：host:port:username:password）</div>
            <div className="stats-table-container">
              <table className="stats-table accounts-table">
                <thead>
                  <tr>
                    <th className="col-index">#</th>
                    <th className="col-webview">WebView</th>
                    <th className="col-status">Status</th>
                    <th className="col-phone">Phone (自动检测)</th>
                    <th className="col-proxy">Proxy</th>
                    <th className="col-proxy-switch">代理开关</th>
                    <th className="col-proxy-edit">编辑</th>
                    <th className="col-proxy-test">测试</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="empty-stats">暂无账号</td>
                    </tr>
                  ) : (
                    accounts.map((acc, idx) => {
                      const proxy = acc.proxy || {};
                      const proxyText = proxy.host && proxy.port 
                        ? `${proxy.type}://${proxy.host}:${proxy.port}${proxy.username ? ' 🔐' : ''}`
                        : '-';
                      const proxyStatus = proxy.enabled && proxy.host ? '🟢' : '';
                      return (
                        <tr key={acc.id}>
                          <td className="col-index">{idx + 1}</td>
                          <td className="col-webview">webview{idx + 1}</td>
                          <td className={`col-status status-${acc.status || 'offline'}`}
                              title={acc.status === 'online' ? '已登录' : (acc.status === 'loading' ? '加载中' : '未登录')}
                          >
                            {acc.status || 'offline'}
                          </td>
                          <td
                            className="col-phone"
                            title={acc.phone ? `手机号（自动检测）: ${acc.phone}` : '等待自动检测...'}
                            style={{ 
                              fontFamily: 'ui-monospace, "SF Mono", Consolas, monospace',
                              fontSize: '13px',
                              color: acc.phone ? '#16a34a' : '#94a3b8'
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'center' }}>
                              {acc.phone || '未检测'}
                              {acc.phone && <span style={{ fontSize: '12px', opacity: 0.6 }}>✓</span>}
                            </span>
                          </td>
                          <td
                            className="col-proxy editable"
                            title={proxy.enabled && proxy.host ? `代理已启用\n${proxyText}\n点击或右击编辑` : '点击或右击配置代理'}
                            style={{ cursor: 'pointer' }}
                            onClick={() => {
                              setProxyEditDialog({ 
                                open: true, 
                                accountId: acc.id, 
                                config: proxy.host ? { ...proxy } : { enabled: false, type: 'http', host: '', port: '', username: '', password: '' }
                              });
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setProxyEditDialog({ 
                                open: true, 
                                accountId: acc.id, 
                                config: proxy.host ? { ...proxy } : { enabled: false, type: 'http', host: '', port: '', username: '', password: '' }
                              });
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'center' }}>
                              {proxyStatus} {proxyText}
                              <span style={{ fontSize: '12px', opacity: 0.6 }}>✏️</span>
                            </span>
                          </td>
                          <td className="col-proxy-switch">
                            <label className="switch" style={{ opacity: 1, margin: '0 auto' }}>
                              <input
                                type="checkbox"
                                checked={Boolean(proxy.enabled)}
                                onChange={async (e) => {
                                  try {
                                    const { ipcRenderer } = window.require('electron');
                                    const result = await ipcRenderer.invoke('update-account-proxy', acc.id, { 
                                      ...proxy,
                                      enabled: e.target.checked 
                                    });
                                    if (result && result.success) {
                                      if (window.App && typeof window.App.loadAccounts === 'function') {
                                        window.App.loadAccounts();
                                      }
                                    } else {
                                      alert(`更新失败：${(result && result.message) || '未知错误'}`);
                                    }
                                  } catch (err) {
                                    alert(`更新代理开关出错：${err.message}`);
                                  }
                                }}
                              />
                              <span className="slider round"></span>
                            </label>
                          </td>
                          <td className="col-proxy-edit">
                            <button
                              className="btn btn-secondary btn-small"
                              onClick={() => {
                                setProxyEditDialog({ 
                                  open: true, 
                                  accountId: acc.id, 
                                  config: proxy.host ? { ...proxy } : { enabled: false, type: 'http', host: '', port: '', username: '', password: '' }
                                });
                              }}
                              title="配置代理"
                            >
                              ⚙️ 编辑
                            </button>
                          </td>
                          <td className="col-proxy-test">
                            <button
                              className="btn btn-secondary btn-small"
                              disabled={!proxy.enabled || !proxy.host || !proxy.port}
                              onClick={async () => {
                                try {
                                  const { ipcRenderer } = window.require('electron');
                                  const testBtn = document.activeElement;
                                  const originalText = testBtn.textContent;
                                  testBtn.textContent = '测试中...';
                                  testBtn.disabled = true;
                                  
                                  const result = await ipcRenderer.invoke('test-proxy', acc.id);
                                  
                                  testBtn.textContent = originalText;
                                  testBtn.disabled = false;
                                  
                                  if (result && result.success) {
                                    alert(`✓ 代理连接成功\n\nIP: ${result.ip}\n位置: ${result.location || '未知'}\n延迟: ${result.latency}ms`);
                                  } else {
                                    alert(`✗ 代理连接失败\n\n${(result && result.message) || '未知错误'}`);
                                  }
                                } catch (err) {
                                  alert(`测试代理出错：${err.message}`);
                                }
                              }}
                              title={!proxy.enabled || !proxy.host || !proxy.port ? '请先配置并启用代理' : '测试代理连接'}
                            >
                              测试
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {!isCollapsed && InputDialogComp && (
        <InputDialogComp
          isOpen={phoneEditDialog.open}
          title="编辑手机号"
          placeholder="例如 +60123456789"
          initialValue={phoneEditDialog.initialValue}
          onConfirm={async (newValue) => {
            try {
              const { ipcRenderer } = window.require('electron');
              const result = await ipcRenderer.invoke('update-account-phone', phoneEditDialog.accountId, (newValue || '').trim());
              if (result && result.success) {
                setPhoneEditDialog({ open: false, accountId: null, initialValue: '' });
                if (window.App && typeof window.App.loadAccounts === 'function') {
                  window.App.loadAccounts();
                }
              } else {
                alert(`更新失败：${(result && result.message) || '未知错误'}`);
              }
            } catch (err) {
              alert(`更新手机号出错：${err.message}`);
            }
          }}
          onCancel={() => setPhoneEditDialog({ open: false, accountId: null, initialValue: '' })}
        />
      )}

      {blasterTplDialogOpen && (
        <div className="dialog-overlay">
          <div className="dialog-box" style={{ minWidth: '600px' }}>
            <div className="dialog-header">
              <h3>上传文案</h3>
            </div>
            <div className="dialog-content">
              {/* 消息类型选择器 */}
              <div style={{ marginBottom: '16px' }}>
                <label className="setting-label" style={{ marginBottom: '8px', display: 'block' }}>消息类型</label>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <button
                    className={`btn ${blasterTplType === 'text' ? 'primary' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => { setBlasterTplType('text'); setBlasterTplImage(null); }}
                  >
                    📝 纯文字
                  </button>
                  <button
                    className={`btn ${blasterTplType === 'text-image' ? 'primary' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => setBlasterTplType('text-image')}
                  >
                    📝🖼️ 图文
                  </button>
                  <button
                    className={`btn ${blasterTplType === 'image' ? 'primary' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => { setBlasterTplType('image'); setBlasterTplInput(''); }}
                  >
                    🖼️ 纯图片
                  </button>
                </div>
              </div>

              {/* 图片上传 */}
              {(blasterTplType === 'text-image' || blasterTplType === 'image') && (
                <div style={{ marginBottom: '16px' }}>
                  <label className="setting-label" style={{ marginBottom: '8px', display: 'block' }}>上传图片</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files && e.target.files[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        setBlasterTplImage(ev.target.result);
                      };
                      reader.readAsDataURL(file);
                    }}
                    style={{ marginBottom: '8px' }}
                  />
                  {blasterTplImage && (
                    <div style={{ marginTop: '8px' }}>
                      <img src={blasterTplImage} alt="preview" style={{ maxWidth: '100%', maxHeight: '200px', borderRadius: '4px', border: '1px solid #e2e8f0' }} />
                      <button
                        className="btn danger small"
                        style={{ marginTop: '8px' }}
                        onClick={() => setBlasterTplImage(null)}
                      >
                        删除图片
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 文字输入 */}
              {blasterTplType !== 'image' && (
                <div>
                  <label className="setting-label" style={{ marginBottom: '8px', display: 'block' }}>文案内容</label>
                  <textarea
                    className="dialog-input"
                    style={{ width: '100%', minHeight: '160px', resize: 'vertical' }}
                    value={blasterTplInput}
                    onChange={(e) => setBlasterTplInput(e.target.value)}
                    placeholder="支持所有语言与Emoji，例如：你好 🌟 | مرحبا | Привет | Hello 😊"
                  />
                </div>
              )}
            </div>
            <div className="dialog-footer">
              <button className="dialog-btn dialog-btn-cancel" onClick={() => { 
                setBlasterTplDialogOpen(false); 
                setBlasterTplInput(''); 
                setBlasterTplType('text');
                setBlasterTplImage(null);
              }}>取消</button>
              <button
                className="dialog-btn dialog-btn-confirm"
                onClick={() => {
                  // 验证
                  if (blasterTplType === 'text' && (!blasterTplInput || !blasterTplInput.trim())) {
                    alert('纯文字消息必须输入文案内容');
                    return;
                  }
                  if (blasterTplType === 'image' && !blasterTplImage) {
                    alert('纯图片消息必须上传图片');
                    return;
                  }
                  if (blasterTplType === 'text-image' && ((!blasterTplInput || !blasterTplInput.trim()) || !blasterTplImage)) {
                    alert('图文消息必须同时输入文案和上传图片');
                    return;
                  }

                  const text = sanitizeTemplateText(blasterTplInput);
                  try {
                    if (window.BlasterState && typeof window.BlasterState.addTemplate === 'function') {
                      window.BlasterState.addTemplate(null, text, blasterTplType, blasterTplImage);
                    }
                    setBlasterTplDialogOpen(false);
                    setBlasterTplInput('');
                    setBlasterTplType('text');
                    setBlasterTplImage(null);
                  } catch (e) { alert(`上传失败：${e.message}`); }
                }}
              >
                确认上传
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 代理配置编辑对话框 */}
      {proxyEditDialog.open && (
        <div className="dialog-overlay">
          <div className="dialog-box" style={{ minWidth: '500px' }}>
            <div className="dialog-header">
              <h3>配置代理</h3>
            </div>
            <div className="dialog-content">
              <div className="setting-group" style={{ marginBottom: '15px' }}>
                <label className="setting-label">代理类型</label>
                <select
                  className="setting-select"
                  value={proxyEditDialog.config.type}
                  onChange={(e) => setProxyEditDialog(prev => ({ 
                    ...prev, 
                    config: { ...prev.config, type: e.target.value } 
                  }))}
                >
                  <option value="http">HTTP</option>
                  <option value="https">HTTPS</option>
                  <option value="socks5">SOCKS5</option>
                  <option value="socks4">SOCKS4</option>
                </select>
              </div>
              <div className="input-group" style={{ marginBottom: '15px' }}>
                <input
                  type="text"
                  className="setting-input"
                  placeholder="代理主机 (例如: 127.0.0.1)"
                  value={proxyEditDialog.config.host || ''}
                  onChange={(e) => setProxyEditDialog(prev => ({ 
                    ...prev, 
                    config: { ...prev.config, host: e.target.value } 
                  }))}
                  style={{ flex: 2 }}
                />
                <span>:</span>
                <input
                  type="text"
                  className="setting-input"
                  placeholder="端口"
                  value={proxyEditDialog.config.port || ''}
                  onChange={(e) => setProxyEditDialog(prev => ({ 
                    ...prev, 
                    config: { ...prev.config, port: e.target.value } 
                  }))}
                  style={{ flex: 1 }}
                />
              </div>
              <div className="setting-group" style={{ marginBottom: '15px' }}>
                <label className="setting-label">认证信息（可选）</label>
                <input
                  type="text"
                  className="setting-input"
                  placeholder="用户名"
                  value={proxyEditDialog.config.username || ''}
                  onChange={(e) => setProxyEditDialog(prev => ({ 
                    ...prev, 
                    config: { ...prev.config, username: e.target.value } 
                  }))}
                  style={{ marginBottom: '8px' }}
                />
                <input
                  type="password"
                  className="setting-input"
                  placeholder="密码"
                  value={proxyEditDialog.config.password || ''}
                  onChange={(e) => setProxyEditDialog(prev => ({ 
                    ...prev, 
                    config: { ...prev.config, password: e.target.value } 
                  }))}
                />
              </div>
              <div className="setting-hint">
                格式示例：http://127.0.0.1:8080 或 socks5://user:pass@127.0.0.1:1080
              </div>
            </div>
            <div className="dialog-footer">
              <button 
                className="dialog-btn dialog-btn-cancel" 
                onClick={() => setProxyEditDialog({ open: false, accountId: null, config: {} })}
              >
                取消
              </button>
              <button
                className="dialog-btn dialog-btn-confirm"
                onClick={async () => {
                  try {
                    const { ipcRenderer } = window.require('electron');
                    const result = await ipcRenderer.invoke('update-account-proxy', proxyEditDialog.accountId, proxyEditDialog.config);
                    if (result && result.success) {
                      setProxyEditDialog({ open: false, accountId: null, config: {} });
                      if (window.App && typeof window.App.loadAccounts === 'function') {
                        window.App.loadAccounts();
                      }
                      alert('代理配置已保存');
                    } else {
                      alert(`保存失败：${(result && result.message) || '未知错误'}`);
                    }
                  } catch (err) {
                    alert(`保存代理配置出错：${err.message}`);
                  }
                }}
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* 批量导入代理对话框 */}
      {proxyImportDialog.open && (
        <div className="dialog-overlay">
          <div className="dialog-box" style={{ minWidth: '600px' }}>
            <div className="dialog-header">
              <h3>批量导入代理</h3>
            </div>
            <div className="dialog-content">
              <div className="setting-hint" style={{ marginBottom: '10px' }}>
                每行一个代理，按账号顺序分配。支持格式：<br/>
                • http://127.0.0.1:8080<br/>
                • socks5://user:pass@127.0.0.1:1080<br/>
                • host:port:username:password (冒号分隔，4个部分)<br/>
                • username:password:host:port (冒号分隔，4个部分)<br/>
                • user:pass@127.0.0.1:8080<br/>
                • 127.0.0.1:8080 (默认 http)
              </div>
              <textarea
                className="dialog-input"
                style={{ width: '100%', minHeight: '200px', resize: 'vertical', fontFamily: 'monospace' }}
                value={proxyImportDialog.text}
                onChange={(e) => setProxyImportDialog(prev => ({ ...prev, text: e.target.value }))}
                placeholder="http://127.0.0.1:8080&#10;socks5://user:pass@127.0.0.1:1080&#10;us.novproxy.io:1000:user-region-MY:password123&#10;http://192.168.1.100:3128"
              />
            </div>
            <div className="dialog-footer">
              <button 
                className="dialog-btn dialog-btn-cancel" 
                onClick={() => setProxyImportDialog({ open: false, text: '' })}
              >
                取消
              </button>
              <button
                className="dialog-btn dialog-btn-confirm"
                onClick={async () => {
                  try {
                    const { ipcRenderer } = window.require('electron');
                    const result = await ipcRenderer.invoke('import-proxy-list', proxyImportDialog.text);
                    if (result && result.success) {
                      setProxyImportDialog({ open: false, text: '' });
                      if (window.App && typeof window.App.loadAccounts === 'function') {
                        window.App.loadAccounts();
                      }
                      alert(`成功导入 ${result.importedCount} 个代理配置`);
                    } else {
                      alert(`导入失败：${(result && result.message) || '未知错误'}`);
                    }
                  } catch (err) {
                    alert(`导入代理出错：${err.message}`);
                  }
                }}
              >
                导入
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview 预览窗口 */}
      {previewDialog.open && (
        <>
          {/* 背景遮罩 */}
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'transparent',
              zIndex: 999
            }}
            onClick={() => setPreviewDialog({ open: false, template: null, position: { x: 0, y: 0 } })}
          />
          
          {/* 预览窗口 */}
          <div
            style={{
              position: 'fixed',
              left: `${previewDialog.position.x}px`,
              top: `${previewDialog.position.y}px`,
              width: '223px',
              height: '86px',
              background: 'var(--app-surface)',
              border: '1px solid #dee2e6',
              borderRadius: '8px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
              zIndex: 1000,
              padding: '12px',
              fontSize: '12px',
              overflow: 'hidden'
            }}
          >
            <div style={{
              fontWeight: '600',
              color: '#495057',
              marginBottom: '6px',
              fontSize: '13px'
            }}>
              Preview
            </div>
            <div style={{
              color: '#6c757d',
              lineHeight: '1.4',
              wordBreak: 'break-word',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical'
            }}>
              {previewDialog.template?.message || 'No message content'}
            </div>
          </div>
        </>
      )}

      {/* Spintax 对话框 */}
      {spintaxDialogOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', zIndex: 10003
        }}>
          <div style={{
            background: 'var(--app-surface)', borderRadius: '8px', width: '520px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.15)', padding: '20px'
          }}>
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              marginBottom: '16px'
            }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: 'var(--app-text)' }}>addSpintax</h3>
              <button onClick={() => {
                setSpintaxDialogOpen(false);
                setSpintaxInput('');
              }} style={{
                background: 'transparent', border: 'none', fontSize: '20px',
                color: 'var(--app-text-light)', cursor: 'pointer', padding: '0 4px', lineHeight: '1'
              }}>✕</button>
            </div>

            <input type="text" value={spintaxInput}
              onChange={(e) => setSpintaxInput(e.target.value)}
              onKeyPress={(e) => { if (e.key === 'Enter') handleInsertSpintax(); }}
              placeholder="enterSpintax" style={{
                width: '100%', padding: '10px 12px', border: '1px solid var(--app-border)',
                borderRadius: '4px', fontSize: '14px', outline: 'none', boxSizing: 'border-box',
                marginBottom: '16px', background: 'var(--app-surface)', color: 'var(--app-text)'
              }}
              autoFocus
            />

            <div style={{
              display: 'flex', justifyContent: 'flex-end', gap: '10px'
            }}>
              <button onClick={() => {
                setSpintaxDialogOpen(false);
                setSpintaxInput('');
              }} style={{
                padding: '8px 20px', background: 'var(--app-surface)', color: 'var(--app-text)',
                border: '1px solid var(--app-border)', borderRadius: '4px', cursor: 'pointer', fontSize: '14px'
              }}>Cancel</button>
              <button onClick={handleInsertSpintax} style={{
                padding: '8px 20px', background: 'var(--app-info)', color: '#fff',
                border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '14px', fontWeight: '500'
              }}>Insert</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

window.SettingsPanel = SettingsPanel;
