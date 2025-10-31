/**
 * Blaster 群发面板组件
 * 完整的群发消息界面
 */

const { useState, useEffect, useRef } = React;

function BlasterPanel({ onClose }) {
  // 🔥 获取活跃账号列表（状态为 online 且有 phone 的账号）
  const [activeAccounts, setActiveAccounts] = useState([]);
  
  // 获取 electron IPC
  const ipcRenderer = window.require ? window.require('electron').ipcRenderer : null;
  
  // 加载活跃账号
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
  
  // 添加滚动条样式和移除outline到 head
  useEffect(() => {
    const styleId = 'blaster-scrollbar-style';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        .blaster-variables-scroll {
          scrollbar-width: thin;
          scrollbar-color: #888 #f0f0f0;
        }
        .blaster-variables-scroll::-webkit-scrollbar {
          height: 10px;
          background: #f0f0f0;
        }
        .blaster-variables-scroll::-webkit-scrollbar-track {
          background: #f0f0f0;
          border-radius: 0;
        }
        .blaster-variables-scroll::-webkit-scrollbar-thumb {
          background: #888;
          border-radius: 0;
          border: 2px solid #f0f0f0;
        }
        .blaster-variables-scroll::-webkit-scrollbar-thumb:hover {
          background: #666;
        }
        /* 移除所有元素的 outline 和 focus 边框 */
        * {
          outline: none !important;
        }
        *:focus {
          outline: none !important;
          box-shadow: none !important;
        }
        input, select, textarea, button {
          outline: none !important;
        }
        input:focus, select:focus, textarea:focus, button:focus {
          outline: none !important;
          box-shadow: none !important;
          border-color: #ddd !important;
        }
        input:active, select:active, textarea:active, button:active {
          outline: none !important;
          box-shadow: none !important;
        }
        input[type="checkbox"]:focus {
          outline: none !important;
          box-shadow: none !important;
        }
      `;
      document.head.appendChild(style);
    }
    return () => {
      const style = document.getElementById(styleId);
      if (style) style.remove();
    };
  }, []);

  // 模板和实例
  const [template, setTemplate] = useState('');
  const [selectedInstance, setSelectedInstance] = useState('');
  const [messageType, setMessageType] = useState('Text');
  
  // WARMER模板数据
  const [warmerTemplates, setWarmerTemplates] = useState([]);
  
  // 加载WARMER模板
  useEffect(() => {
    const loadWarmerTemplates = async () => {
      if (!ipcRenderer) return;
      try {
        const settings = await ipcRenderer.invoke('load-settings');
        if (settings && settings.settings && settings.settings.templates && Array.isArray(settings.settings.templates)) {
          setWarmerTemplates(settings.settings.templates);
        }
      } catch (error) {
        console.error('加载WARMER模板失败:', error);
      }
    };
    
    loadWarmerTemplates();
  }, []);
  
  // 联系人列表
  const [contacts, setContacts] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  
  // 复选框状态
  const [excludeUnsubscribes, setExcludeUnsubscribes] = useState(true);
  
  // 消息内容
  const [messageContent, setMessageContent] = useState('');
  const [useColumn, setUseColumn] = useState(false);
  
  // Media相关状态
  const [mediaTab, setMediaTab] = useState('Gallery'); // 'Gallery' 或 'Url'
  const [mediaFile, setMediaFile] = useState(null);
  
  // Buttons相关状态
  const [buttonFooter, setButtonFooter] = useState('');
  const [buttonItems, setButtonItems] = useState([
    { id: 1, type: 'Quick Reply Button', title: '' }
  ]);
  
  // 活动名称
  const [campaignName, setCampaignName] = useState('');
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  
  // 手动导入弹窗
  const [manualImportOpen, setManualImportOpen] = useState(false);
  const [manualImportText, setManualImportText] = useState('');
  
  // Excel 导入流程
  const [excelImportStep, setExcelImportStep] = useState(0);
  const [excelSheetData, setExcelSheetData] = useState([]);
  const [excelHeaderRow, setExcelHeaderRow] = useState(0);
  const [excelColumnMapping, setExcelColumnMapping] = useState({
    name: -1, phone: -1,
    variable1: -1, variable2: -1, variable3: -1, variable4: -1, variable5: -1,
    variable6: -1, variable7: -1, variable8: -1, variable9: -1, variable10: -1
  });
  const [parsedContacts, setParsedContacts] = useState([]);
  
  const fileInputRef = useRef(null);

  // 手动导入
  const handleManualImport = () => {
    if (!manualImportText.trim()) return;
    
    const lines = manualImportText.split('\n').map(l => l.trim()).filter(Boolean);
    const newContacts = lines.map(line => {
      const parts = line.split(',').map(p => p.trim());
      if (parts.length >= 2) {
        return {
          name: parts[0],
          phone: parts[1],
          variable1: '', variable2: '', variable3: '', variable4: '', variable5: '',
          variable6: '', variable7: '', variable8: '', variable9: '', variable10: ''
        };
      } else {
        return {
          name: '',
          phone: parts[0],
          variable1: '', variable2: '', variable3: '', variable4: '', variable5: '',
          variable6: '', variable7: '', variable8: '', variable9: '', variable10: ''
        };
      }
    });
    
    setContacts([...contacts, ...newContacts]);
    setManualImportOpen(false);
    setManualImportText('');
  };

  // Excel 上传
  const handleExcelUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    
    try {
      const ExcelJS = window.require && window.require('exceljs');
      if (!ExcelJS) {
        alert('ExcelJS 未加载');
        return;
      }
      
      const arrayBuffer = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);
      
      const worksheet = workbook.getWorksheet(1);
      if (!worksheet) {
        alert('未找到工作表');
        return;
      }
      
      const rows = [];
      worksheet.eachRow((row, rowNumber) => {
        const cells = [];
        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          let value = cell.value;
          if (value && typeof value === 'object') {
            if (value.text) value = value.text;
            else if (value.richText) value = value.richText.map(rt => rt.text).join('');
            else if (value.result) value = value.result;
          }
          cells.push(value == null ? '' : String(value));
        });
        rows.push(cells);
      });
      
      setExcelSheetData(rows);
      setExcelImportStep(2);
      
    } catch (err) {
      alert(`读取文件失败：${err.message}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSelectHeaderRow = (rowIndex) => {
    setExcelHeaderRow(rowIndex);
    setExcelImportStep(3);
  };

  const handleMatchColumns = () => {
    const headerRow = excelSheetData[excelHeaderRow] || [];
    const dataRows = excelSheetData.slice(excelHeaderRow + 1);
    
    const parsed = dataRows.map(row => {
      const contact = {
        name: '', phone: '',
        variable1: '', variable2: '', variable3: '', variable4: '', variable5: '',
        variable6: '', variable7: '', variable8: '', variable9: '', variable10: ''
      };
      
      if (excelColumnMapping.name >= 0) contact.name = row[excelColumnMapping.name] || '';
      if (excelColumnMapping.phone >= 0) contact.phone = row[excelColumnMapping.phone] || '';
      if (excelColumnMapping.variable1 >= 0) contact.variable1 = row[excelColumnMapping.variable1] || '';
      if (excelColumnMapping.variable2 >= 0) contact.variable2 = row[excelColumnMapping.variable2] || '';
      if (excelColumnMapping.variable3 >= 0) contact.variable3 = row[excelColumnMapping.variable3] || '';
      if (excelColumnMapping.variable4 >= 0) contact.variable4 = row[excelColumnMapping.variable4] || '';
      if (excelColumnMapping.variable5 >= 0) contact.variable5 = row[excelColumnMapping.variable5] || '';
      if (excelColumnMapping.variable6 >= 0) contact.variable6 = row[excelColumnMapping.variable6] || '';
      if (excelColumnMapping.variable7 >= 0) contact.variable7 = row[excelColumnMapping.variable7] || '';
      if (excelColumnMapping.variable8 >= 0) contact.variable8 = row[excelColumnMapping.variable8] || '';
      if (excelColumnMapping.variable9 >= 0) contact.variable9 = row[excelColumnMapping.variable9] || '';
      if (excelColumnMapping.variable10 >= 0) contact.variable10 = row[excelColumnMapping.variable10] || '';
      
      return contact;
    }).filter(c => c.phone);
    
    setParsedContacts(parsed);
    setExcelImportStep(4);
  };

  const handleConfirmImport = () => {
    setContacts([...contacts, ...parsedContacts]);
    setParsedContacts([]);
    setExcelImportStep(0);
    setExcelSheetData([]);
  };

  const handleEditContact = (index, field, value) => {
    const newContacts = [...contacts];
    newContacts[index][field] = value;
    setContacts(newContacts);
  };

  const handleDeleteContact = (index) => {
    const newContacts = contacts.filter((_, i) => i !== index);
    setContacts(newContacts);
  };

  // 清除无效号码
  const handleClearInvalidNumbers = () => {
    // 验证手机号：至少8位数字
    const validContacts = contacts.filter(contact => {
      const phone = contact.phone.replace(/\D/g, ''); // 移除非数字字符
      return phone.length >= 8; // 至少8位数字
    });
    
    const removedCount = contacts.length - validContacts.length;
    
    if (removedCount > 0) {
      setContacts(validContacts);
      alert(`${removedCount} Invalid Number${removedCount > 1 ? 's' : ''} Removed`);
    } else {
      alert('No invalid numbers found');
    }
  };

  // 清除重复号码
  const handleRemoveDuplicates = () => {
    const uniqueNumbers = new Set();
    const uniqueContacts = [];
    
    contacts.forEach(contact => {
      const phone = contact.phone.replace(/\D/g, '');
      if (phone && !uniqueNumbers.has(phone)) {
        uniqueNumbers.add(phone);
        uniqueContacts.push(contact);
      }
    });
    
    const removedCount = contacts.length - uniqueContacts.length;
    
    if (removedCount > 0) {
      setContacts(uniqueContacts);
      alert(`${removedCount} Duplicate Number${removedCount > 1 ? 's' : ''} Removed`);
    } else {
      alert('No duplicate numbers found');
    }
  };

  // 国家代码弹窗
  const [countryCodeDialogOpen, setCountryCodeDialogOpen] = useState(false);
  const [selectedCountryCode, setSelectedCountryCode] = useState('+91');
  
  // Create Contact List 弹窗
  const [createContactListOpen, setCreateContactListOpen] = useState(false);
  const [contactListName, setContactListName] = useState('');
  
  // 表情选择器
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [activeEmojiTab, setActiveEmojiTab] = useState('smileys');
  
  // 表情数据
  const emojiData = {
    recent: ['👍', '😀', '😘', '😍', '😂', '🤣', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙', '🥲', '😋', '😛', '😜', '🤪'],
    smileys: [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '🫠', '😉', '😊', '😇',
      '🥰', '😍', '🤩', '😘', '😗', '☺️', '😚', '😙', '🥲', '😋', '😛', '😜', '🤪', '😝',
      '🤑', '🤗', '🤭', '🫢', '🫣', '🤫', '🤔', '🫡', '🤐', '🤨', '😐', '😑', '😶', '🫥',
      '😶‍🌫️', '😏', '😒', '🙄', '😬', '😮‍💨', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷',
      '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '🥴', '😵', '😵‍💫', '🤯', '🤠', '🥳',
      '🥸', '😎', '🤓', '🧐', '😕', '🫤', '😟', '🙁', '☹️', '😮', '😯', '😲', '😳',
      '🥺', '🥹', '😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱', '😖', '😣', '😞',
      '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬', '😈', '👿', '💀', '☠️', '💩'
    ],
    people: [
      '👶', '👧', '🧒', '👦', '👩', '🧑', '👨', '👩‍🦱', '🧑‍🦱', '👨‍🦱', '👩‍🦰', '🧑‍🦰', '👨‍🦰',
      '👱‍♀️', '👱', '👱‍♂️', '👩‍🦳', '🧑‍🦳', '👨‍🦳', '👩‍🦲', '🧑‍🦲', '👨‍🦲', '🧔‍♀️', '🧔', '🧔‍♂️',
      '👵', '🧓', '👴', '👲', '👳‍♀️', '👳', '👳‍♂️', '🧕', '👮‍♀️', '👮', '👮‍♂️', '👷‍♀️', '👷',
      '👷‍♂️', '💂‍♀️', '💂', '💂‍♂️', '🕵️‍♀️', '🕵️', '🕵️‍♂️', '👩‍⚕️', '🧑‍⚕️', '👨‍⚕️', '👩‍🌾', '🧑‍🌾',
      '👨‍🌾', '👩‍🍳', '🧑‍🍳', '👨‍🍳', '👩‍🎓', '🧑‍🎓', '👨‍🎓', '👩‍🎤', '🧑‍🎤', '👨‍🎤', '👩‍🏫', '🧑‍🏫',
      '👨‍🏫', '👩‍🏭', '🧑‍🏭', '👨‍🏭', '👩‍💻', '🧑‍💻', '👨‍💻', '👩‍💼', '🧑‍💼', '👨‍💼', '👩‍🔧', '🧑‍🔧'
    ],
    nature: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐽',
      '🐸', '🐵', '🙈', '🙉', '🙊', '🐒', '🐔', '🐧', '🐦', '🐤', '🐣', '🐥', '🦆', '🦅',
      '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🪱', '🐛', '🦋', '🐌', '🐞', '🐜', '🪰',
      '🪲', '🪳', '🦟', '🦗', '🕷️', '🕸️', '🦂', '🐢', '🐍', '🦎', '🦖', '🦕', '🐙', '🦑',
      '🦐', '🦞', '🦀', '🐡', '🐠', '🐟', '🐬', '🐳', '🐋', '🦈', '🐊', '🐅', '🐆', '🦓',
      '🦍', '🦧', '🦣', '🐘', '🦛', '🦏', '🐪', '🐫', '🦒', '🦘', '🦬', '🐃', '🐂', '🐄',
      '🐎', '🐖', '🐏', '🐑', '🦙', '🐐', '🦌', '🐕', '🐩', '🦮', '🐕‍🦺', '🐈', '🐈‍⬛', '🪶'
    ],
    food: [
      '🍇', '🍈', '🍉', '🍊', '🍋', '🍌', '🍍', '🥭', '🍎', '🍏', '🍐', '🍑', '🍒', '🍓',
      '🫐', '🥝', '🍅', '🫒', '🥥', '🥑', '🍆', '🥔', '🥕', '🌽', '🌶️', '🫑', '🥒', '🥬',
      '🥦', '🧄', '🧅', '🍄', '🥜', '🫘', '🌰', '🍞', '🥐', '🥖', '🫓', '🥨', '🥯', '🥞',
      '🧇', '🧀', '🍖', '🍗', '🥩', '🥓', '🍔', '🍟', '🍕', '🌭', '🥪', '🌮', '🌯', '🫔',
      '🥙', '🧆', '🥚', '🍳', '🥘', '🍲', '🫕', '🥣', '🥗', '🍿', '🧈', '🧂', '🥫', '🍱',
      '🍘', '🍙', '🍚', '🍛', '🍜', '🍝', '🍠', '🍢', '🍣', '🍤', '🍥', '🥮', '🍡', '🥟',
      '🥠', '🥡', '🦀', '🦞', '🦐', '🦑', '🦪', '🍦', '🍧', '🍨', '🍩', '🍪', '🎂', '🍰'
    ],
    activities: [
      '⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱', '🪀', '🏓', '🏸', '🏒',
      '🏑', '🥍', '🏏', '🪃', '🥅', '⛳', '🪁', '🏹', '🎣', '🤿', '🥊', '🥋', '🎽', '🛹',
      '🛼', '🛷', '⛸️', '🥌', '🎿', '⛷️', '🏂', '🪂', '🏋️‍♀️', '🏋️', '🏋️‍♂️', '🤼‍♀️', '🤼', '🤼‍♂️',
      '🤸‍♀️', '🤸', '🤸‍♂️', '⛹️‍♀️', '⛹️', '⛹️‍♂️', '🤺', '🤾‍♀️', '🤾', '🤾‍♂️', '🏌️‍♀️', '🏌️', '🏌️‍♂️',
      '🏇', '🧘‍♀️', '🧘', '🧘‍♂️', '🏄‍♀️', '🏄', '🏄‍♂️', '🏊‍♀️', '🏊', '🏊‍♂️', '🤽‍♀️', '🤽', '🤽‍♂️',
      '🚣‍♀️', '🚣', '🚣‍♂️', '🧗‍♀️', '🧗', '🧗‍♂️', '🚵‍♀️', '🚵', '🚵‍♂️', '🚴‍♀️', '🚴', '🚴‍♂️', '🏆'
    ],
    travel: [
      '🚗', '🚕', '🚙', '🚌', '🚎', '🏎️', '🚓', '🚑', '🚒', '🚐', '🛻', '🚚', '🚛', '🚜',
      '🦯', '🦽', '🦼', '🛴', '🚲', '🛵', '🏍️', '🛺', '🚨', '🚔', '🚍', '🚘', '🚖', '🚡',
      '🚠', '🚟', '🚃', '🚋', '🚞', '🚝', '🚄', '🚅', '🚈', '🚂', '🚆', '🚇', '🚊', '🚉',
      '✈️', '🛫', '🛬', '🛩️', '💺', '🛰️', '🚀', '🛸', '🚁', '🛶', '⛵', '🚤', '🛥️', '🛳️',
      '⛴️', '🚢', '⚓', '🪝', '⛽', '🚧', '🚦', '🚥', '🚏', '🗺️', '🗿', '🗽', '🗼', '🏰',
      '🏯', '🏟️', '🎡', '🎢', '🎠', '⛲', '⛱️', '🏖️', '🏝️', '🏜️', '🌋', '⛰️', '🏔️', '🗻'
    ],
    objects: [
      '⌚', '📱', '📲', '💻', '⌨️', '🖥️', '🖨️', '🖱️', '🖲️', '🕹️', '🗜️', '💽', '💾', '💿',
      '📀', '📼', '📷', '📸', '📹', '🎥', '📽️', '🎞️', '📞', '☎️', '📟', '📠', '📺', '📻',
      '🎙️', '🎚️', '🎛️', '🧭', '⏱️', '⏲️', '⏰', '🕰️', '⌛', '⏳', '📡', '🔋', '🔌', '💡',
      '🔦', '🕯️', '🪔', '🧯', '🛢️', '💸', '💵', '💴', '💶', '💷', '🪙', '💰', '💳', '💎',
      '⚖️', '🪜', '🧰', '🪛', '🔧', '🔨', '⚒️', '🛠️', '⛏️', '🪚', '🔩', '⚙️', '🪤', '🧱',
      '⛓️', '🧲', '🔫', '💣', '🧨', '🪓', '🔪', '🗡️', '⚔️', '🛡️', '🚬', '⚰️', '🪦', '⚱️'
    ],
    symbols: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❤️‍🔥', '❤️‍🩹', '❣️', '💕',
      '💞', '💓', '💗', '💖', '💘', '💝', '💟', '☮️', '✝️', '☪️', '🕉️', '☸️', '✡️', '🔯',
      '🕎', '☯️', '☦️', '🛐', '⛎', '♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐',
      '♑', '♒', '♓', '🆔', '⚛️', '🉑', '☢️', '☣️', '📴', '📳', '🈶', '🈚', '🈸', '🈺',
      '🈷️', '✴️', '🆚', '💮', '🉐', '㊙️', '㊗️', '🈴', '🈵', '🈹', '🈲', '🅰️', '🅱️', '🆎',
      '🆑', '🅾️', '🆘', '❌', '⭕', '🛑', '⛔', '📛', '🚫', '💯', '💢', '♨️', '🚷', '🚯',
      '🚳', '🚱', '🔞', '📵', '🚭', '❗', '❕', '❓', '❔', '‼️', '⁉️', '🔅', '🔆', '〽️'
    ],
    flags: [
      '🏁', '🚩', '🎌', '🏴', '🏳️', '🏳️‍🌈', '🏳️‍⚧️', '🏴‍☠️', '🇦🇨', '🇦🇩', '🇦🇪', '🇦🇫', '🇦🇬', '🇦🇮',
      '🇦🇱', '🇦🇲', '🇦🇴', '🇦🇶', '🇦🇷', '🇦🇸', '🇦🇹', '🇦🇺', '🇦🇼', '🇦🇽', '🇦🇿', '🇧🇦', '🇧🇧', '🇧🇩',
      '🇧🇪', '🇧🇫', '🇧🇬', '🇧🇭', '🇧🇮', '🇧🇯', '🇧🇱', '🇧🇲', '🇧🇳', '🇧🇴', '🇧🇶', '🇧🇷', '🇧🇸', '🇧🇹',
      '🇧🇻', '🇧🇼', '🇧🇾', '🇧🇿', '🇨🇦', '🇨🇨', '🇨🇩', '🇨🇫', '🇨🇬', '🇨🇭', '🇨🇮', '🇨🇰', '🇨🇱', '🇨🇲',
      '🇨🇳', '🇨🇴', '🇨🇵', '🇨🇷', '🇨🇺', '🇨🇻', '🇨🇼', '🇨🇽', '🇨🇾', '🇨🇿', '🇩🇪', '🇩🇬', '🇩🇯', '🇩🇰'
    ]
  };
  
  // 插入表情
  const handleInsertEmoji = (emoji) => {
    setMessageContent(prev => prev + emoji);
  };
  
  // 插入格式化符号
  const handleFormatText = (formatType) => {
    let symbols = '';
    switch(formatType) {
      case 'bold':
        symbols = '**';
        break;
      case 'italic':
        symbols = '__';
        break;
      case 'strikethrough':
        symbols = '~~';
        break;
      case 'monospace':
        symbols = '```';
        break;
      default:
        return;
    }
    setMessageContent(prev => prev + symbols);
  };

  // 常用国家代码列表
  const countryCodes = [
    { code: '+1', name: '[US] United States', value: '1' },
    { code: '+7', name: '[RU] Russia', value: '7' },
    { code: '+20', name: '[EG] Egypt', value: '20' },
    { code: '+27', name: '[ZA] South Africa', value: '27' },
    { code: '+30', name: '[GR] Greece', value: '30' },
    { code: '+31', name: '[NL] Netherlands', value: '31' },
    { code: '+32', name: '[BE] Belgium', value: '32' },
    { code: '+33', name: '[FR] France', value: '33' },
    { code: '+34', name: '[ES] Spain', value: '34' },
    { code: '+36', name: '[HU] Hungary', value: '36' },
    { code: '+39', name: '[IT] Italy', value: '39' },
    { code: '+40', name: '[RO] Romania', value: '40' },
    { code: '+41', name: '[CH] Switzerland', value: '41' },
    { code: '+43', name: '[AT] Austria', value: '43' },
    { code: '+44', name: '[GB] United Kingdom', value: '44' },
    { code: '+45', name: '[DK] Denmark', value: '45' },
    { code: '+46', name: '[SE] Sweden', value: '46' },
    { code: '+47', name: '[NO] Norway', value: '47' },
    { code: '+48', name: '[PL] Poland', value: '48' },
    { code: '+49', name: '[DE] Germany', value: '49' },
    { code: '+51', name: '[PE] Peru', value: '51' },
    { code: '+52', name: '[MX] Mexico', value: '52' },
    { code: '+53', name: '[CU] Cuba', value: '53' },
    { code: '+54', name: '[AR] Argentina', value: '54' },
    { code: '+55', name: '[BR] Brazil', value: '55' },
    { code: '+56', name: '[CL] Chile', value: '56' },
    { code: '+57', name: '[CO] Colombia', value: '57' },
    { code: '+58', name: '[VE] Venezuela', value: '58' },
    { code: '+60', name: '[MY] Malaysia', value: '60' },
    { code: '+61', name: '[AU] Australia', value: '61' },
    { code: '+62', name: '[ID] Indonesia', value: '62' },
    { code: '+63', name: '[PH] Philippines', value: '63' },
    { code: '+64', name: '[NZ] New Zealand', value: '64' },
    { code: '+65', name: '[SG] Singapore', value: '65' },
    { code: '+66', name: '[TH] Thailand', value: '66' },
    { code: '+81', name: '[JP] Japan', value: '81' },
    { code: '+82', name: '[KR] South Korea', value: '82' },
    { code: '+84', name: '[VN] Vietnam', value: '84' },
    { code: '+86', name: '[CN] China', value: '86' },
    { code: '+90', name: '[TR] Turkey', value: '90' },
    { code: '+91', name: '[IN] India', value: '91' },
    { code: '+92', name: '[PK] Pakistan', value: '92' },
    { code: '+93', name: '[AF] Afghanistan', value: '93' },
    { code: '+94', name: '[LK] Sri Lanka', value: '94' },
    { code: '+95', name: '[MM] Myanmar', value: '95' },
    { code: '+98', name: '[IR] Iran', value: '98' },
    { code: '+212', name: '[MA] Morocco', value: '212' },
    { code: '+213', name: '[DZ] Algeria', value: '213' },
    { code: '+216', name: '[TN] Tunisia', value: '216' },
    { code: '+218', name: '[LY] Libya', value: '218' },
    { code: '+220', name: '[GM] Gambia', value: '220' },
    { code: '+221', name: '[SN] Senegal', value: '221' },
    { code: '+222', name: '[MR] Mauritania', value: '222' },
    { code: '+223', name: '[ML] Mali', value: '223' },
    { code: '+224', name: '[GN] Guinea', value: '224' },
    { code: '+225', name: '[CI] Ivory Coast', value: '225' },
    { code: '+226', name: '[BF] Burkina Faso', value: '226' },
    { code: '+227', name: '[NE] Niger', value: '227' },
    { code: '+228', name: '[TG] Togo', value: '228' },
    { code: '+229', name: '[BJ] Benin', value: '229' },
    { code: '+230', name: '[MU] Mauritius', value: '230' },
    { code: '+231', name: '[LR] Liberia', value: '231' },
    { code: '+232', name: '[SL] Sierra Leone', value: '232' },
    { code: '+233', name: '[GH] Ghana', value: '233' },
    { code: '+234', name: '[NG] Nigeria', value: '234' },
    { code: '+235', name: '[TD] Chad', value: '235' },
    { code: '+236', name: '[CF] Central African Republic', value: '236' },
    { code: '+237', name: '[CM] Cameroon', value: '237' },
    { code: '+238', name: '[CV] Cape Verde', value: '238' },
    { code: '+239', name: '[ST] Sao Tome and Principe', value: '239' },
    { code: '+240', name: '[GQ] Equatorial Guinea', value: '240' },
    { code: '+241', name: '[GA] Gabon', value: '241' },
    { code: '+242', name: '[CG] Republic of the Congo', value: '242' },
    { code: '+243', name: '[CD] Democratic Republic of the Congo', value: '243' },
    { code: '+244', name: '[AO] Angola', value: '244' },
    { code: '+245', name: '[GW] Guinea-Bissau', value: '245' },
    { code: '+246', name: '[IO] British Indian Ocean Territory', value: '246' },
    { code: '+248', name: '[SC] Seychelles', value: '248' },
    { code: '+249', name: '[SD] Sudan', value: '249' },
    { code: '+250', name: '[RW] Rwanda', value: '250' },
    { code: '+251', name: '[ET] Ethiopia', value: '251' },
    { code: '+252', name: '[SO] Somalia', value: '252' },
    { code: '+253', name: '[DJ] Djibouti', value: '253' },
    { code: '+254', name: '[KE] Kenya', value: '254' },
    { code: '+255', name: '[TZ] Tanzania', value: '255' },
    { code: '+256', name: '[UG] Uganda', value: '256' },
    { code: '+257', name: '[BI] Burundi', value: '257' },
    { code: '+258', name: '[MZ] Mozambique', value: '258' },
    { code: '+260', name: '[ZM] Zambia', value: '260' },
    { code: '+261', name: '[MG] Madagascar', value: '261' },
    { code: '+262', name: '[RE] Reunion', value: '262' },
    { code: '+263', name: '[ZW] Zimbabwe', value: '263' },
    { code: '+264', name: '[NA] Namibia', value: '264' },
    { code: '+265', name: '[MW] Malawi', value: '265' },
    { code: '+266', name: '[LS] Lesotho', value: '266' },
    { code: '+267', name: '[BW] Botswana', value: '267' },
    { code: '+268', name: '[SZ] Swaziland', value: '268' },
    { code: '+269', name: '[KM] Comoros', value: '269' },
    { code: '+351', name: '[PT] Portugal', value: '351' },
    { code: '+352', name: '[LU] Luxembourg', value: '352' },
    { code: '+353', name: '[IE] Ireland', value: '353' },
    { code: '+354', name: '[IS] Iceland', value: '354' },
    { code: '+355', name: '[AL] Albania', value: '355' },
    { code: '+356', name: '[MT] Malta', value: '356' },
    { code: '+357', name: '[CY] Cyprus', value: '357' },
    { code: '+358', name: '[FI] Finland', value: '358' },
    { code: '+359', name: '[BG] Bulgaria', value: '359' },
    { code: '+370', name: '[LT] Lithuania', value: '370' },
    { code: '+371', name: '[LV] Latvia', value: '371' },
    { code: '+372', name: '[EE] Estonia', value: '372' },
    { code: '+373', name: '[MD] Moldova', value: '373' },
    { code: '+374', name: '[AM] Armenia', value: '374' },
    { code: '+375', name: '[BY] Belarus', value: '375' },
    { code: '+376', name: '[AD] Andorra', value: '376' },
    { code: '+377', name: '[MC] Monaco', value: '377' },
    { code: '+378', name: '[SM] San Marino', value: '378' },
    { code: '+380', name: '[UA] Ukraine', value: '380' },
    { code: '+381', name: '[RS] Serbia', value: '381' },
    { code: '+382', name: '[ME] Montenegro', value: '382' },
    { code: '+385', name: '[HR] Croatia', value: '385' },
    { code: '+386', name: '[SI] Slovenia', value: '386' },
    { code: '+387', name: '[BA] Bosnia and Herzegovina', value: '387' },
    { code: '+389', name: '[MK] North Macedonia', value: '389' },
    { code: '+420', name: '[CZ] Czech Republic', value: '420' },
    { code: '+421', name: '[SK] Slovakia', value: '421' },
    { code: '+423', name: '[LI] Liechtenstein', value: '423' },
    { code: '+500', name: '[FK] Falkland Islands', value: '500' },
    { code: '+502', name: '[GT] Guatemala', value: '502' },
    { code: '+503', name: '[SV] El Salvador', value: '503' },
    { code: '+504', name: '[HN] Honduras', value: '504' },
    { code: '+505', name: '[NI] Nicaragua', value: '505' },
    { code: '+506', name: '[CR] Costa Rica', value: '506' },
    { code: '+507', name: '[PA] Panama', value: '507' },
    { code: '+509', name: '[HT] Haiti', value: '509' },
    { code: '+591', name: '[BO] Bolivia', value: '591' },
    { code: '+592', name: '[GY] Guyana', value: '592' },
    { code: '+593', name: '[EC] Ecuador', value: '593' },
    { code: '+595', name: '[PY] Paraguay', value: '595' },
    { code: '+597', name: '[SR] Suriname', value: '597' },
    { code: '+598', name: '[UY] Uruguay', value: '598' },
    { code: '+670', name: '[TL] Timor-Leste', value: '670' },
    { code: '+673', name: '[BN] Brunei', value: '673' },
    { code: '+674', name: '[NR] Nauru', value: '674' },
    { code: '+675', name: '[PG] Papua New Guinea', value: '675' },
    { code: '+676', name: '[TO] Tonga', value: '676' },
    { code: '+677', name: '[SB] Solomon Islands', value: '677' },
    { code: '+678', name: '[VU] Vanuatu', value: '678' },
    { code: '+679', name: '[FJ] Fiji', value: '679' },
    { code: '+852', name: '[HK] Hong Kong', value: '852' },
    { code: '+853', name: '[MO] Macau', value: '853' },
    { code: '+855', name: '[KH] Cambodia', value: '855' },
    { code: '+856', name: '[LA] Laos', value: '856' },
    { code: '+880', name: '[BD] Bangladesh', value: '880' },
    { code: '+886', name: '[TW] Taiwan', value: '886' },
    { code: '+960', name: '[MV] Maldives', value: '960' },
    { code: '+961', name: '[LB] Lebanon', value: '961' },
    { code: '+962', name: '[JO] Jordan', value: '962' },
    { code: '+963', name: '[SY] Syria', value: '963' },
    { code: '+964', name: '[IQ] Iraq', value: '964' },
    { code: '+965', name: '[KW] Kuwait', value: '965' },
    { code: '+966', name: '[SA] Saudi Arabia', value: '966' },
    { code: '+967', name: '[YE] Yemen', value: '967' },
    { code: '+968', name: '[OM] Oman', value: '968' },
    { code: '+970', name: '[PS] Palestine', value: '970' },
    { code: '+971', name: '[AE] United Arab Emirates', value: '971' },
    { code: '+972', name: '[IL] Israel', value: '972' },
    { code: '+973', name: '[BH] Bahrain', value: '973' },
    { code: '+974', name: '[QA] Qatar', value: '974' },
    { code: '+975', name: '[BT] Bhutan', value: '975' },
    { code: '+976', name: '[MN] Mongolia', value: '976' },
    { code: '+977', name: '[NP] Nepal', value: '977' },
    { code: '+992', name: '[TJ] Tajikistan', value: '992' },
    { code: '+993', name: '[TM] Turkmenistan', value: '993' },
    { code: '+994', name: '[AZ] Azerbaijan', value: '994' },
    { code: '+995', name: '[GE] Georgia', value: '995' },
    { code: '+996', name: '[KG] Kyrgyzstan', value: '996' },
    { code: '+998', name: '[UZ] Uzbekistan', value: '998' }
  ];

  // 下载样本文件
  const handleDownloadSample = () => {
    try {
      const ExcelJS = window.require && window.require('exceljs');
      if (!ExcelJS) {
        alert('ExcelJS not available');
        return;
      }

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Sample');

      // 添加表头
      worksheet.columns = [
        { header: 'Name', key: 'name', width: 20 },
        { header: 'Phone', key: 'phone', width: 20 },
        { header: 'Variable 1', key: 'variable1', width: 15 },
        { header: 'Variable 2', key: 'variable2', width: 15 },
        { header: 'Variable 3', key: 'variable3', width: 15 },
        { header: 'Variable 4', key: 'variable4', width: 15 },
        { header: 'Variable 5', key: 'variable5', width: 15 },
        { header: 'Variable 6', key: 'variable6', width: 15 },
        { header: 'Variable 7', key: 'variable7', width: 15 },
        { header: 'Variable 8', key: 'variable8', width: 15 },
        { header: 'Variable 9', key: 'variable9', width: 15 },
        { header: 'Variable 10', key: 'variable10', width: 15 }
      ];

      // 添加示例数据
      worksheet.addRow({
        name: 'John Doe',
        phone: '60123456789',
        variable1: 'Value 1',
        variable2: 'Value 2',
        variable3: 'Value 3',
        variable4: '',
        variable5: '',
        variable6: '',
        variable7: '',
        variable8: '',
        variable9: '',
        variable10: ''
      });

      worksheet.addRow({
        name: 'Jane Smith',
        phone: '60198765432',
        variable1: 'Sample A',
        variable2: 'Sample B',
        variable3: 'Sample C',
        variable4: '',
        variable5: '',
        variable6: '',
        variable7: '',
        variable8: '',
        variable9: '',
        variable10: ''
      });

      worksheet.addRow({
        name: 'Bob Johnson',
        phone: '60187654321',
        variable1: 'Test 1',
        variable2: 'Test 2',
        variable3: '',
        variable4: '',
        variable5: '',
        variable6: '',
        variable7: '',
        variable8: '',
        variable9: '',
        variable10: ''
      });

      // 设置表头样式
      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' }
      };

      // 生成文件
      workbook.xlsx.writeBuffer().then(buffer => {
        const blob = new Blob([buffer], { 
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
        });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'contact_sample.xlsx';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      });

    } catch (err) {
      alert(`Error creating sample file: ${err.message}`);
    }
  };

  // 插入国家代码
  const handleInsertCountryCode = () => {
    setCountryCodeDialogOpen(true);
  };

  // 创建联系人列表
  const handleCreateContactList = () => {
    if (!contactListName.trim()) {
      alert('Please enter a contact list name');
      return;
    }
    
    // TODO: 这里可以保存联系人列表到后端或本地存储
    alert(`Contact List "${contactListName}" created successfully!`);
    
    // 关闭对话框并清空输入
    setContactListName('');
    setCreateContactListOpen(false);
  };

  const handleApplyCountryCode = () => {
    const countryCode = selectedCountryCode.replace('+', '');
    
    const updatedContacts = contacts.map(contact => {
      let phone = contact.phone.replace(/\D/g, '');
      // 如果号码不是以国家代码开头，则添加
      if (phone && !phone.startsWith(countryCode)) {
        phone = countryCode + phone;
      }
      return { ...contact, phone };
    });
    
    setContacts(updatedContacts);
    setCountryCodeDialogOpen(false);
    alert(`Country code ${selectedCountryCode} added to all numbers`);
  };

  const totalPages = Math.ceil(contacts.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentContacts = contacts.slice(startIndex, endIndex);

  return (
    <>
      <div className="settings-panel-floating" style={{ 
        position: 'fixed',
        top: 0,
        left: '60px',
        right: 0,
        bottom: 0,
        width: 'auto',
        height: '100vh',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column'
      }}>
        <div className="settings-header" style={{ 
          padding: '14px 16px',
          borderBottom: '1px solid #ddd',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: '#fff',
          flexShrink: 0
        }}>
          <div className="settings-title" style={{ fontSize: '20px', fontWeight: '600', color: '#333' }}>Send Message</div>
          <button className="btn-close" onClick={onClose} style={{
            background: 'transparent',
            border: 'none',
            fontSize: '24px',
            cursor: 'pointer',
            padding: '0 8px',
            color: '#999'
          }}>✕</button>
        </div>

        <div className="settings-content" style={{ 
          padding: '16px', 
          background: '#f5f5f5',
          flex: 1,
          overflow: 'auto',
          width: '100%',
          boxSizing: 'border-box',
          maxWidth: 'none'
        }}>
          {/* 第一行：Template, Instances, Message Type */}
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: '1fr 1fr 1fr', 
            gap: '20px', 
            marginBottom: '20px'
          }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: '#333' }}>
                Template
              </label>
              <select
                value={template}
                onChange={(e) => {
                  setTemplate(e.target.value);
                  // 当选择模板时，自动填充消息内容
                  if (e.target.value) {
                    const selectedTemplate = warmerTemplates.find(t => t.id === e.target.value);
                    if (selectedTemplate) {
                      setMessageContent(selectedTemplate.message || '');
                      setMessageType(selectedTemplate.messageType || 'Text');
                    }
                  } else {
                    // 选择"New Message"时清空内容
                    setMessageContent('');
                    setMessageType('Text');
                  }
                }}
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
                <option value="">New Message</option>
                {warmerTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: '#d9534f' }}>
                * Instances
              </label>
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
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: '#d9534f' }}>
                * Message Type
              </label>
              <select
                value={messageType}
                onChange={(e) => setMessageType(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  fontSize: '14px',
                  background: '#fff',
                  cursor: 'pointer',
                  outline: 'none'
                }}
              >
                <option value="Text">Text</option>
                <option value="Text With Media">Text With Media</option>
                <option value="Buttons">Buttons</option>
                <option value="Button With Media">Button With Media</option>
                <option value="List">List</option>
                <option value="List With Media">List With Media</option>
                <option value="Poll">Poll</option>
                <option value="Poll With Media">Poll With Media</option>
              </select>
            </div>
          </div>

          {/* Phone Numbers 区域 */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center',
              marginBottom: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <label style={{ fontSize: '13px', color: '#d9534f' }}>* Phone Numbers</label>
                <button
                  onClick={() => {
                    // 添加一个空联系人
                    setContacts([...contacts, {
                      name: '',
                      phone: '',
                      variable1: '', variable2: '', variable3: '', variable4: '', variable5: '',
                      variable6: '', variable7: '', variable8: '', variable9: '', variable10: ''
                    }]);
                  }}
                  style={{
                    padding: '4px 12px',
                    background: '#17a2b8',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: '500'
                  }}
                >
                  Add
                </button>
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  onClick={handleDownloadSample}
                  style={{
                    padding: '6px 16px',
                    background: '#fff',
                    border: '1px solid #ddd',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    outline: 'none'
                  }}
                >
                  下载样本
                </button>
                <button
                  onClick={() => setManualImportOpen(true)}
                  style={{
                    padding: '6px 16px',
                    background: '#17a2b8',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '13px'
                  }}
                >
                  手动导入
                </button>
                <button
                  onClick={() => setCreateContactListOpen(true)}
                  style={{
                    padding: '6px 16px',
                    background: '#17a2b8',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    outline: 'none'
                  }}
                >
                  创建联系人列表
                </button>
                <button
                  onClick={() => {
                    setExcelImportStep(1);
                    setTimeout(() => fileInputRef.current?.click(), 100);
                  }}
                  style={{
                    padding: '6px 16px',
                    background: '#17a2b8',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '13px'
                  }}
                >
                  导入
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleExcelUpload}
                  style={{ display: 'none' }}
                />
              </div>
            </div>

            {/* 功能按钮行 */}
            <div style={{ 
              display: 'flex', 
              gap: '12px',
              alignItems: 'center',
              marginBottom: '12px',
              flexWrap: 'wrap'
            }}>
              <label style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '6px',
                fontSize: '13px',
                cursor: 'pointer'
              }}>
                <input
                  type="checkbox"
                  checked={excludeUnsubscribes}
                  onChange={(e) => setExcludeUnsubscribes(e.target.checked)}
                  style={{ width: '16px', height: '16px' }}
                />
                排除取消订阅者
              </label>
              <button 
                onClick={handleClearInvalidNumbers}
                style={{
                  padding: '6px 14px',
                  background: '#fff',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '13px'
                }}
              >
                清除无效号码
              </button>
              <button 
                onClick={handleInsertCountryCode}
                style={{
                  padding: '6px 14px',
                  background: '#fff',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '13px'
                }}
              >
                插入国家代码
              </button>
              <button 
                onClick={handleRemoveDuplicates}
                style={{
                  padding: '6px 14px',
                  background: '#fff',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '13px'
                }}
              >
                删除重复号码
              </button>
              <button 
                onClick={() => setContacts([])}
                style={{
                  padding: '6px 14px',
                  background: '#fff',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '13px'
                }}
              >
                清空全部
              </button>
            </div>

            {/* 联系人表格 */}
            <div style={{ 
              background: '#fff',
              border: '1px solid #ddd',
              borderRadius: '4px',
              overflow: 'hidden',
              display: 'flex'
            }}>
              {/* 固定左侧列：SN, Name, Number */}
              <div style={{ 
                flexShrink: 0,
                borderRight: '2px solid #e0e0e0'
              }}>
                <table style={{ 
                  borderCollapse: 'collapse', 
                  fontSize: '13px'
                }}>
                  <thead>
                    <tr style={{ background: '#fafafa', borderBottom: '2px solid #e0e0e0' }}>
                      <th style={{ padding: '12px 10px', textAlign: 'left', fontWeight: '600', color: '#333', width: '60px' }}>SN</th>
                      <th style={{ padding: '12px 10px', textAlign: 'left', fontWeight: '600', color: '#333', width: '120px' }}>Name</th>
                      <th style={{ padding: '12px 10px', textAlign: 'left', fontWeight: '600', color: '#333', width: '140px' }}>Number</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentContacts.length > 0 ? currentContacts.map((contact, idx) => {
                      const globalIndex = startIndex + idx;
                      return (
                        <tr key={globalIndex} style={{ 
                          borderBottom: '1px solid #f0f0f0',
                          background: idx % 2 === 0 ? '#fff' : '#fafafa'
                        }}>
                          <td style={{ padding: '10px', color: '#666' }}>{globalIndex + 1}</td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.name}
                              onChange={(e) => handleEditContact(globalIndex, 'name', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.phone}
                              onChange={(e) => handleEditContact(globalIndex, 'phone', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px',
                                color: '#f39c12',
                                fontWeight: '500'
                              }}
                            />
                          </td>
                        </tr>
                      );
                    }) : null}
                  </tbody>
                </table>
              </div>

              {/* 可滚动中间部分：Variable 1-10 */}
              <div 
                className="blaster-variables-scroll"
                style={{ 
                  flex: 1,
                  overflowX: 'auto',
                  borderRight: '2px solid #e0e0e0',
                  WebkitOverflowScrolling: 'touch'
                }}
              >
                <table style={{ 
                  width: 'max-content',
                  borderCollapse: 'collapse', 
                  fontSize: '13px' 
                }}>
                  <thead>
                    <tr style={{ background: '#fafafa', borderBottom: '2px solid #e0e0e0' }}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(num => (
                        <th 
                          key={num}
                          onClick={() => {
                            // 点击变量标题，插入到消息输入框
                            const variableText = `{{variable${num}}}`;
                            setMessageContent(prev => prev + variableText);
                          }}
                          style={{ 
                            padding: '12px 10px', 
                            textAlign: 'left', 
                            fontWeight: '600', 
                            color: '#333', 
                            minWidth: '120px',
                            cursor: 'pointer',
                            userSelect: 'none',
                            transition: 'background 0.2s'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = '#e8e8e8'}
                          onMouseLeave={(e) => e.currentTarget.style.background = '#fafafa'}
                          title={`Click to insert {{variable${num}}} into message`}
                        >
                          Variable {num}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {currentContacts.length > 0 ? currentContacts.map((contact, idx) => {
                      const globalIndex = startIndex + idx;
                      return (
                        <tr key={globalIndex} style={{ 
                          borderBottom: '1px solid #f0f0f0',
                          background: idx % 2 === 0 ? '#fff' : '#fafafa'
                        }}>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.variable1}
                              onChange={(e) => handleEditContact(globalIndex, 'variable1', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.variable2}
                              onChange={(e) => handleEditContact(globalIndex, 'variable2', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.variable3}
                              onChange={(e) => handleEditContact(globalIndex, 'variable3', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.variable4}
                              onChange={(e) => handleEditContact(globalIndex, 'variable4', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.variable5}
                              onChange={(e) => handleEditContact(globalIndex, 'variable5', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.variable6}
                              onChange={(e) => handleEditContact(globalIndex, 'variable6', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.variable7}
                              onChange={(e) => handleEditContact(globalIndex, 'variable7', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.variable8}
                              onChange={(e) => handleEditContact(globalIndex, 'variable8', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.variable9}
                              onChange={(e) => handleEditContact(globalIndex, 'variable9', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={contact.variable10}
                              onChange={(e) => handleEditContact(globalIndex, 'variable10', e.target.value)}
                              placeholder="在此输入"
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid #e0e0e0',
                                borderRadius: '3px',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                        </tr>
                      );
                    }) : null}
                  </tbody>
                </table>
              </div>

              {/* 固定右侧列：Action */}
              <div style={{ flexShrink: 0 }}>
                <table style={{ 
                  borderCollapse: 'collapse', 
                  fontSize: '13px'
                }}>
                  <thead>
                    <tr style={{ background: '#fafafa', borderBottom: '2px solid #e0e0e0' }}>
                      <th style={{ padding: '12px 10px', textAlign: 'left', fontWeight: '600', color: '#333', width: '100px' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentContacts.length > 0 ? currentContacts.map((contact, idx) => {
                      const globalIndex = startIndex + idx;
                      return (
                        <tr key={globalIndex} style={{ 
                          borderBottom: '1px solid #f0f0f0',
                          background: idx % 2 === 0 ? '#fff' : '#fafafa'
                        }}>
                          <td style={{ padding: '10px' }}>
                            <button
                              onClick={() => handleDeleteContact(globalIndex)}
                              style={{
                                padding: '6px 12px',
                                background: '#fff',
                                color: '#dc3545',
                                border: '1px solid #dc3545',
                                borderRadius: '3px',
                                cursor: 'pointer',
                                fontSize: '12px'
                              }}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    }) : null}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 空状态提示 */}
            {currentContacts.length === 0 && (
              <div style={{
                padding: '40px',
                textAlign: 'center',
                color: '#999',
                background: '#fff',
                border: '1px solid #ddd',
                borderTop: 'none',
                borderRadius: '0 0 4px 4px'
              }}>
                暂无联系人。点击"手动导入"或"导入"添加联系人。
              </div>
            )}

            {/* 分页 */}
            {totalPages > 1 && (
              <div style={{ 
                padding: '12px',
                background: '#fff',
                border: '1px solid #ddd',
                borderTop: 'none',
                borderRadius: '0 0 4px 4px',
                display: 'flex',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: '8px'
              }}>
                <button
                  onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                  style={{
                    padding: '6px 12px',
                    background: '#fff',
                    border: '1px solid #ddd',
                    borderRadius: '4px',
                    cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                    color: '#333'
                  }}
                >
                  &lt;
                </button>
                
                <button
                  style={{
                    padding: '6px 12px',
                    background: '#17a2b8',
                    color: '#fff',
                    border: '1px solid #17a2b8',
                    borderRadius: '4px',
                    fontWeight: '500'
                  }}
                >
                  {currentPage}
                </button>
                
                <button
                  onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                  disabled={currentPage === totalPages}
                  style={{
                    padding: '6px 12px',
                    background: '#fff',
                    border: '1px solid #ddd',
                    borderRadius: '4px',
                    cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                    color: '#333'
                  }}
                >
                  &gt;
                </button>
              </div>
            )}
          </div>

          {/* Message 区域 */}
          <div style={{ marginBottom: '20px', position: 'relative' }}>
            {/* 根据messageType显示不同的布局 */}
            {messageType === 'Text With Media' ? (
              /* Text With Media 布局 - 分栏显示 */
              <div style={{ display: 'flex', gap: '16px' }}>
                {/* 左侧 Message 区域 */}
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: '#d9534f' }}>
                    * Message
                  </label>
                  <div style={{ 
                    background: '#fff',
                    border: '1px solid #ddd',
                    borderRadius: '4px',
                    padding: '12px',
                    position: 'relative'
                  }}>
                    {/* 工具栏 */}
                    <div style={{ 
                      display: 'flex', 
                      gap: '8px',
                      marginBottom: '12px',
                      paddingBottom: '12px',
                      borderBottom: '1px solid #e0e0e0'
                    }}>
                      <label style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '6px',
                        padding: '6px 12px',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '13px'
                      }}>
                        <input
                          type="checkbox"
                          checked={useColumn}
                          onChange={(e) => setUseColumn(e.target.checked)}
                        />
                        Use Column
                      </label>
                      <button 
                        onClick={() => setEmojiPickerOpen(!emojiPickerOpen)}
                        style={{
                          padding: '6px 12px',
                          background: emojiPickerOpen ? '#e0e0e0' : '#fff',
                          border: '1px solid #ddd',
                          borderRadius: '50%',
                          cursor: 'pointer',
                          fontSize: '14px',
                          width: '32px',
                          height: '32px',
                          outline: 'none'
                        }}
                      >
                        😊
                      </button>
                      <button 
                        onClick={() => handleFormatText('bold')}
                        title="Bold"
                        style={{
                          padding: '6px 12px',
                          background: '#fff',
                          border: '1px solid #ddd',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '13px',
                          fontWeight: 'bold',
                          outline: 'none'
                        }}
                      >
                        B
                      </button>
                      <button 
                        onClick={() => handleFormatText('italic')}
                        title="Italic"
                        style={{
                          padding: '6px 12px',
                          background: '#fff',
                          border: '1px solid #ddd',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '13px',
                          fontStyle: 'italic',
                          outline: 'none'
                        }}
                      >
                        I
                      </button>
                      <button 
                        onClick={() => handleFormatText('strikethrough')}
                        title="Strikethrough"
                        style={{
                          padding: '6px 12px',
                          background: '#fff',
                          border: '1px solid #ddd',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '13px',
                          textDecoration: 'line-through',
                          outline: 'none'
                        }}
                      >
                        S
                      </button>
                      <button 
                        onClick={() => handleFormatText('monospace')}
                        title="Monospace"
                        style={{
                          padding: '6px 12px',
                          background: '#fff',
                          border: '1px solid #ddd',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '13px',
                          fontFamily: 'monospace',
                          outline: 'none'
                        }}
                      >
                        M
                      </button>
                      <button style={{
                        padding: '6px 12px',
                        background: '#fff',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '13px'
                      }}>
                        ≡
                      </button>
                      <button style={{
                        padding: '6px 12px',
                        background: '#fff',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '13px'
                      }}>
                        •
                      </button>
                      <button style={{
                        padding: '6px 12px',
                        background: '#fff',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '13px'
                      }}>
                        🖼
                      </button>
                      <button style={{
                        padding: '6px 12px',
                        background: '#fff',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '13px'
                      }}>
                        ↶
                      </button>
                    </div>

                    {/* 文本输入框 */}
                    <textarea
                      value={messageContent}
                      onChange={(e) => setMessageContent(e.target.value)}
                      placeholder="Message"
                      style={{
                        width: '100%',
                        minHeight: '200px',
                        border: 'none',
                        fontSize: '14px',
                        fontFamily: 'inherit',
                        resize: 'vertical',
                        outline: 'none',
                        color: '#999',
                        fontStyle: 'italic'
                      }}
                    />
                    <div style={{
                      fontSize: '12px',
                      color: '#d9534f',
                      marginTop: '8px'
                    }}>
                      Message is required
                    </div>
                  </div>
                </div>

                {/* 右侧 Media 区域 */}
                <div style={{ width: '665px', flexShrink: 0, position: 'relative' }}>
                  <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: '#d9534f' }}>
                    * Media
                  </label>
                  <div style={{ 
                    background: '#fff',
                    border: '1px solid #ddd',
                    borderRadius: '4px',
                    padding: '16px',
                    height: mediaTab === 'Url' ? '219px' : '100px',
                    boxSizing: 'border-box',
                    transition: 'height 0.3s ease'
                  }}>
                    {mediaTab === 'Gallery' ? (
                      /* Gallery 模式 - 紧凑布局 */
                      <div style={{ 
                        display: 'flex',
                        height: '100%',
                        alignItems: 'center'
                      }}>
                        {/* 左侧选项卡 */}
                        <div style={{ display: 'flex', marginRight: '16px' }}>
                          <button
                            onClick={() => setMediaTab('Gallery')}
                            style={{
                              padding: '6px 12px',
                              background: '#e3f2fd',
                              border: 'none',
                              borderBottom: '2px solid #2196f3',
                              cursor: 'pointer',
                              fontSize: '13px',
                              color: '#2196f3',
                              fontWeight: '500'
                            }}
                          >
                            Gallery
                          </button>
                          <button
                            onClick={() => setMediaTab('Url')}
                            style={{
                              padding: '6px 12px',
                              background: 'transparent',
                              border: 'none',
                              borderBottom: '2px solid transparent',
                              cursor: 'pointer',
                              fontSize: '13px',
                              color: '#666',
                              fontWeight: 'normal'
                            }}
                          >
                            Url
                          </button>
                        </div>

                        {/* 中间内容区域 */}
                        <div style={{ 
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#999',
                          fontSize: '13px',
                          marginRight: '16px'
                        }}>
                          Gallery content will be displayed here
                        </div>

                        {/* 右侧Upload按钮 */}
                        <button
                          style={{
                            padding: '6px 16px',
                            background: '#00bcd4',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '4px',
                            cursor: 'pointer',
                            fontSize: '13px',
                            fontWeight: '500',
                            height: '32px'
                          }}
                        >
                          Upload
                        </button>
                      </div>
                    ) : (
                      /* Url 模式 - 扩展布局 */
                      <div style={{ height: '100%' }}>
                        {/* 顶部选项卡 */}
                        <div style={{ 
                          display: 'flex',
                          marginBottom: '16px',
                          justifyContent: 'space-between',
                          alignItems: 'center'
                        }}>
                          <div style={{ display: 'flex' }}>
                            <button
                              onClick={() => setMediaTab('Gallery')}
                              style={{
                                padding: '6px 12px',
                                background: 'transparent',
                                border: 'none',
                                borderBottom: '2px solid transparent',
                                cursor: 'pointer',
                                fontSize: '13px',
                                color: '#666',
                                fontWeight: 'normal'
                              }}
                            >
                              Gallery
                            </button>
                            <button
                              onClick={() => setMediaTab('Url')}
                              style={{
                                padding: '6px 12px',
                                background: '#e3f2fd',
                                border: 'none',
                                borderBottom: '2px solid #2196f3',
                                cursor: 'pointer',
                                fontSize: '13px',
                                color: '#2196f3',
                                fontWeight: '500'
                              }}
                            >
                              Url
                            </button>
                          </div>
                          
                          <button
                            style={{
                              padding: '6px 16px',
                              background: '#00bcd4',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '13px',
                              fontWeight: '500',
                              height: '32px'
                            }}
                          >
                            Add Url
                          </button>
                        </div>

                        {/* Media 1 区域 */}
                        <div style={{ marginBottom: '16px' }}>
                          <div style={{ 
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '8px'
                          }}>
                            <span style={{ fontSize: '14px', fontWeight: '500', color: '#333' }}>
                              Media 1
                            </span>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button
                                style={{
                                  padding: '4px 12px',
                                  background: '#f8f9fa',
                                  border: '1px solid #dee2e6',
                                  borderRadius: '4px',
                                  cursor: 'pointer',
                                  fontSize: '12px',
                                  color: '#6c757d'
                                }}
                              >
                                Caption
                              </button>
                              <button
                                style={{
                                  padding: '4px 12px',
                                  background: '#fff',
                                  border: '1px solid #dc3545',
                                  borderRadius: '4px',
                                  cursor: 'pointer',
                                  fontSize: '12px',
                                  color: '#dc3545'
                                }}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Media Url 输入区域 */}
                        <div>
                          <label style={{ 
                            display: 'block', 
                            marginBottom: '8px', 
                            fontSize: '13px', 
                            color: '#333',
                            fontWeight: '500'
                          }}>
                            Media Url
                          </label>
                          <input
                            type="text"
                            placeholder="Enter Url"
                            style={{
                              width: '100%',
                              padding: '10px 12px',
                              border: '1px solid #ddd',
                              borderRadius: '4px',
                              fontSize: '14px',
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Media required 提示 - 绝对定位 */}
                    <div style={{
                      fontSize: '11px',
                      color: '#d9534f',
                      position: 'absolute',
                      bottom: '-20px',
                      left: 0
                    }}>
                      Media is required
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* 普通 Text 布局 - 单栏显示 */
              <>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: '#d9534f' }}>
                  * Message
                </label>
                <div style={{ 
                  background: '#fff',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  padding: '12px',
                  position: 'relative'
                }}>
                  {/* 工具栏 */}
                  <div style={{ 
                    display: 'flex', 
                    gap: '8px',
                    marginBottom: '12px',
                    paddingBottom: '12px',
                    borderBottom: '1px solid #e0e0e0'
                  }}>
                    <label style={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: '6px',
                      padding: '6px 12px',
                      border: '1px solid #ddd',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '13px'
                    }}>
                      <input
                        type="checkbox"
                        checked={useColumn}
                        onChange={(e) => setUseColumn(e.target.checked)}
                      />
                      Use Column
                    </label>
                    <button 
                      onClick={() => setEmojiPickerOpen(!emojiPickerOpen)}
                      style={{
                        padding: '6px 12px',
                        background: emojiPickerOpen ? '#e0e0e0' : '#fff',
                        border: '1px solid #ddd',
                        borderRadius: '50%',
                        cursor: 'pointer',
                        fontSize: '14px',
                        width: '32px',
                        height: '32px',
                        outline: 'none'
                      }}
                    >
                      😊
                    </button>
                    <button 
                      onClick={() => handleFormatText('bold')}
                      title="Bold"
                      style={{
                        padding: '6px 12px',
                        background: '#fff',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '13px',
                        fontWeight: 'bold',
                        outline: 'none'
                      }}
                    >
                      B
                    </button>
                    <button 
                      onClick={() => handleFormatText('italic')}
                      title="Italic"
                      style={{
                        padding: '6px 12px',
                        background: '#fff',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '13px',
                        fontStyle: 'italic',
                        outline: 'none'
                      }}
                    >
                      I
                    </button>
                    <button 
                      onClick={() => handleFormatText('strikethrough')}
                      title="Strikethrough"
                      style={{
                        padding: '6px 12px',
                        background: '#fff',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '13px',
                        textDecoration: 'line-through',
                        outline: 'none'
                      }}
                    >
                      S
                    </button>
                    <button 
                      onClick={() => handleFormatText('monospace')}
                      title="Monospace"
                      style={{
                        padding: '6px 12px',
                        background: '#fff',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '13px',
                        fontFamily: 'monospace',
                        outline: 'none'
                      }}
                    >
                      M
                    </button>
                    <button style={{
                      padding: '6px 12px',
                      background: '#fff',
                      border: '1px solid #ddd',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '13px'
                    }}>
                      ≡
                    </button>
                    <button style={{
                      padding: '6px 12px',
                      background: '#fff',
                      border: '1px solid #ddd',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '13px'
                    }}>
                      •
                    </button>
                    <button style={{
                      padding: '6px 12px',
                      background: '#fff',
                      border: '1px solid #ddd',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '13px'
                    }}>
                      🖼
                    </button>
                    <button style={{
                      padding: '6px 12px',
                      background: '#fff',
                      border: '1px solid #ddd',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '13px'
                    }}>
                      ↶
                    </button>
                  </div>

                  {/* 文本输入框 */}
                  <textarea
                    value={messageContent}
                    onChange={(e) => setMessageContent(e.target.value)}
                    placeholder="Message"
                    style={{
                      width: '100%',
                      minHeight: '200px',
                      border: 'none',
                      fontSize: '14px',
                      fontFamily: 'inherit',
                      resize: 'vertical',
                      outline: 'none',
                      color: '#999',
                      fontStyle: 'italic'
                    }}
                  />
                </div>
              </>
            )}
          </div>

          {/* Buttons 区域 - 只在messageType为Buttons时显示 */}
          {messageType === 'Buttons' && (
            <div style={{ 
              marginBottom: '20px',
              border: '1px solid #ddd',
              borderRadius: '4px',
              padding: '16px',
              background: '#fff',
              height: '350px',
              boxSizing: 'border-box'
            }}>
              {/* Buttons 标题和 Add Button 按钮 */}
              <div style={{ 
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '16px'
              }}>
                <h3 style={{ 
                  margin: 0,
                  fontSize: '16px',
                  fontWeight: '500',
                  color: '#333'
                }}>
                  Buttons
                </h3>
                <button
                  onClick={() => {
                    const newButton = {
                      id: Date.now(),
                      type: 'Quick Reply Button',
                      title: ''
                    };
                    setButtonItems([...buttonItems, newButton]);
                  }}
                  style={{
                    padding: '8px 16px',
                    background: '#00bcd4',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: '500'
                  }}
                >
                  Add Button
                </button>
              </div>

              {/* Footer 输入框 */}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ 
                  display: 'block',
                  marginBottom: '8px',
                  fontSize: '13px',
                  color: '#d9534f',
                  fontWeight: '500'
                }}>
                  * Footer
                </label>
                <input
                  type="text"
                  value={buttonFooter}
                  onChange={(e) => setButtonFooter(e.target.value)}
                  placeholder="Footer"
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    border: '1px solid #ddd',
                    borderRadius: '4px',
                    fontSize: '14px',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Button Items 标题 */}
              <div style={{ 
                marginBottom: '12px',
                fontSize: '14px',
                fontWeight: '500',
                color: '#333'
              }}>
                Button Items
              </div>

              {/* Button Items 列表 */}
              <div style={{ 
                maxHeight: '180px',
                overflowY: 'auto'
              }}>
                {buttonItems.map((button, index) => (
                  <div key={button.id} style={{ 
                    marginBottom: '16px',
                    padding: '12px',
                    border: '1px solid #e0e0e0',
                    borderRadius: '4px',
                    background: '#f8f9fa'
                  }}>
                    {/* Button 标题和 Remove 按钮 */}
                    <div style={{ 
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '12px'
                    }}>
                      <span style={{ 
                        fontSize: '14px',
                        fontWeight: '500',
                        color: '#333'
                      }}>
                        Button {index + 1}
                      </span>
                      <button
                        onClick={() => {
                          setButtonItems(buttonItems.filter(item => item.id !== button.id));
                        }}
                        style={{
                          padding: '4px 12px',
                          background: '#fff',
                          border: '1px solid #dc3545',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '12px',
                          color: '#dc3545'
                        }}
                      >
                        Remove
                      </button>
                    </div>

                    {/* Type 和 Title 输入框 */}
                    <div style={{ 
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '16px'
                    }}>
                      {/* Type 下拉框 */}
                      <div>
                        <label style={{ 
                          display: 'block',
                          marginBottom: '6px',
                          fontSize: '12px',
                          color: '#333',
                          fontWeight: '500'
                        }}>
                          Type
                        </label>
                        <select
                          value={button.type}
                          onChange={(e) => {
                            const updatedButtons = buttonItems.map(item =>
                              item.id === button.id ? { ...item, type: e.target.value } : item
                            );
                            setButtonItems(updatedButtons);
                          }}
                          style={{
                            width: '100%',
                            padding: '8px 12px',
                            border: '1px solid #ddd',
                            borderRadius: '4px',
                            fontSize: '13px',
                            background: '#fff',
                            outline: 'none',
                            height: '37px',
                            boxSizing: 'border-box'
                          }}
                        >
                          <option value="Quick Reply Button">Quick Reply Button</option>
                          <option value="URL Button">URL Button</option>
                          <option value="Call Button">Call Button</option>
                        </select>
                      </div>

                      {/* Title 输入框 */}
                      <div>
                        <label style={{ 
                          display: 'block',
                          marginBottom: '6px',
                          fontSize: '12px',
                          color: '#d9534f',
                          fontWeight: '500'
                        }}>
                          * Title
                        </label>
                        <input
                          type="text"
                          value={button.title}
                          onChange={(e) => {
                            const updatedButtons = buttonItems.map(item =>
                              item.id === button.id ? { ...item, title: e.target.value } : item
                            );
                            setButtonItems(updatedButtons);
                          }}
                          placeholder="Title"
                          style={{
                            width: '100%',
                            padding: '8px 12px',
                            border: '1px solid #ddd',
                            borderRadius: '4px',
                            fontSize: '13px',
                            outline: 'none',
                            height: '37px',
                            boxSizing: 'border-box'
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 底部：Campaign Name, Schedule Date 和按钮 */}
          <div style={{ 
            display: 'flex',
            gap: '16px',
            alignItems: 'flex-end',
            width: '100%'
          }}>
            <div style={{ flex: 1, minWidth: '200px' }}>
              <label style={{ 
                display: 'block', 
                marginBottom: '8px', 
                fontSize: '13px', 
                color: '#d9534f',
                height: '16px',
                lineHeight: '16px'
              }}>
                * Campaign Name
              </label>
              <input
                type="text"
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder="Campaign Name"
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  fontSize: '14px',
                  height: '35px',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Schedule Date 字段 - 只在启用Schedule时显示 */}
            {scheduleEnabled && (
              <div style={{ width: '386px', flexShrink: 0, position: 'relative' }}>
                <label style={{ 
                  display: 'block', 
                  marginBottom: '8px', 
                  fontSize: '13px', 
                  color: '#d9534f',
                  height: '16px',
                  lineHeight: '16px'
                }}>
                  * Schedule Date
                </label>
                <input
                  type="datetime-local"
                  value={scheduleDateTime}
                  onChange={(e) => setScheduleDateTime(e.target.value)}
                  placeholder="年/月/日 --:--"
                  style={{
                    width: '386px',
                    height: '35px',
                    padding: '8px 12px',
                    border: '1px solid #ddd',
                    borderRadius: '4px',
                    fontSize: '14px',
                    boxSizing: 'border-box',
                    verticalAlign: 'top'
                  }}
                />
                <div style={{
                  fontSize: '11px',
                  color: '#6c757d',
                  marginTop: '4px',
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  whiteSpace: 'nowrap',
                  zIndex: 1
                }}>
                  Choose date according to timezone: Asia/Kolkata
                </div>
              </div>
            )}

            <div style={{ width: 'auto', flexShrink: 0 }}>
              <label style={{ 
                display: 'block', 
                marginBottom: '8px', 
                fontSize: '13px', 
                color: '#333',
                height: '16px',
                lineHeight: '16px'
              }}>
                Schedule
              </label>
              <label 
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 16px',
                  background: '#e0e0e0',
                  borderRadius: '20px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  height: '35px',
                  boxSizing: 'border-box'
                }}
                onClick={() => setScheduleEnabled(!scheduleEnabled)}
              >
                <span>{scheduleEnabled ? 'Yes' : 'No'}</span>
                <div style={{
                  width: '40px',
                  height: '20px',
                  background: scheduleEnabled ? '#00bcd4' : '#ccc',
                  borderRadius: '10px',
                  position: 'relative',
                  transition: 'background 0.3s'
                }}>
                  <div style={{
                    width: '18px',
                    height: '18px',
                    background: '#fff',
                    borderRadius: '50%',
                    position: 'absolute',
                    top: '1px',
                    left: scheduleEnabled ? '21px' : '1px',
                    transition: 'left 0.3s'
                  }} />
                </div>
              </label>
            </div>

            <div style={{ flexShrink: 0 }}>
              <div style={{ 
                height: '16px', 
                marginBottom: '8px' 
              }}></div>
              <button style={{
                padding: '8px 24px',
                background: '#fff',
                border: '1px solid #ddd',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '14px',
                whiteSpace: 'nowrap',
                height: '35px',
                boxSizing: 'border-box'
              }}>
                Preview
              </button>
            </div>

            <div style={{ flexShrink: 0 }}>
              <div style={{ 
                height: '16px', 
                marginBottom: '8px' 
              }}></div>
              <button style={{
                padding: '8px 24px',
                background: '#17a2b8',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: '500',
                whiteSpace: 'nowrap',
                height: '35px',
                boxSizing: 'border-box'
              }}>
                Send Now
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Manual Import 弹窗 */}
      {manualImportOpen && (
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
          zIndex: 10001
        }}>
          <div style={{
            background: '#fff',
            borderRadius: '8px',
            width: '700px',
            height: '500px',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 4px 20px rgba(0,0,0,0.15)'
          }}>
            {/* 标题栏 */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid #e0e0e0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: '#333' }}>手动导入</h3>
              <button
                onClick={() => {
                  setManualImportOpen(false);
                  setManualImportText('');
                  setParsedContacts([]);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: '20px',
                  color: '#999',
                  cursor: 'pointer',
                  padding: '0 4px',
                  lineHeight: '1'
                }}
              >
                ✕
              </button>
            </div>
            
            {/* 内容区 */}
            <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              {/* 文本输入框 */}
              <textarea
                value={manualImportText}
                onChange={(e) => setManualImportText(e.target.value)}
                placeholder=""
                style={{
                  width: '100%',
                  height: '140px',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  padding: '12px',
                  fontSize: '13px',
                  fontFamily: 'Consolas, Monaco, monospace',
                  resize: 'none',
                  marginBottom: '8px',
                  outline: 'none'
                }}
              />
              
              {/* 提示文本 */}
              <div style={{
                fontSize: '12px',
                color: '#666',
                marginBottom: '16px'
              }}>
                Line per number, you can name by enter name comma then mobile (name,number)
              </div>

              {/* 预览表格 */}
              <div style={{ 
                flex: 1, 
                border: '1px solid #e0e0e0',
                borderRadius: '4px',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column'
              }}>
                {/* 表头 */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '60px 1fr 1fr',
                  background: '#f8f9fa',
                  borderBottom: '1px solid #e0e0e0'
                }}>
                  <div style={{ padding: '10px 12px', fontWeight: '600', fontSize: '13px', color: '#333' }}>SN</div>
                  <div style={{ padding: '10px 12px', fontWeight: '600', fontSize: '13px', color: '#333' }}>Name</div>
                  <div style={{ padding: '10px 12px', fontWeight: '600', fontSize: '13px', color: '#333' }}>Number</div>
                </div>

                {/* 表体 */}
                <div style={{ flex: 1, overflow: 'auto' }}>
                  {manualImportText.trim() ? (
                    manualImportText.split('\n').map((line, idx) => {
                      const trimmedLine = line.trim();
                      if (!trimmedLine) return null;
                      
                      const parts = trimmedLine.split(',').map(p => p.trim());
                      const name = parts.length >= 2 ? parts[0] : '';
                      const phone = parts.length >= 2 ? parts[1] : parts[0];
                      
                      return (
                        <div 
                          key={idx}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '60px 1fr 1fr',
                            borderBottom: '1px solid #f0f0f0',
                            background: idx % 2 === 0 ? '#fff' : '#fafafa'
                          }}
                        >
                          <div style={{ padding: '10px 12px', fontSize: '13px', color: '#666' }}>{idx + 1}</div>
                          <div style={{ padding: '10px 12px', fontSize: '13px', color: '#333' }}>{name || '-'}</div>
                          <div style={{ padding: '10px 12px', fontSize: '13px', color: '#333', fontWeight: '500' }}>{phone}</div>
                        </div>
                      );
                    }).filter(Boolean)
                  ) : (
                    <div style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      height: '100%',
                      color: '#999'
                    }}>
                      <div style={{ 
                        fontSize: '48px', 
                        marginBottom: '8px',
                        opacity: 0.3
                      }}>📋</div>
                      <div style={{ fontSize: '14px' }}>No data</div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            
            {/* 底部按钮 */}
            <div style={{
              padding: '12px 20px',
              borderTop: '1px solid #e0e0e0',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px'
            }}>
              <button
                onClick={() => {
                  setManualImportOpen(false);
                  setManualImportText('');
                  setParsedContacts([]);
                }}
                style={{
                  padding: '8px 20px',
                  background: '#fff',
                  color: '#333',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px'
                }}
              >
                取消
              </button>
              <button
                onClick={handleManualImport}
                disabled={!manualImportText.trim()}
                style={{
                  padding: '8px 20px',
                  background: manualImportText.trim() ? '#17a2b8' : '#ccc',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: manualImportText.trim() ? 'pointer' : 'not-allowed',
                  fontSize: '14px',
                  fontWeight: '500'
                }}
              >
                导入
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel Import 流程 - 复用 ContactPanel 的逻辑 */}
      {excelImportStep >= 2 && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.8)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10002
        }}>
          <div style={{
            background: '#fff',
            borderRadius: '8px',
            width: '90%',
            maxWidth: '1200px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column'
          }}>
            {/* 步骤指示器 */}
            <div style={{
              padding: '20px',
              borderBottom: '1px solid #ddd',
              display: 'flex',
              justifyContent: 'space-around'
            }}>
              {[
                { step: 1, label: 'Upload Excel File', icon: '✓' },
                { step: 2, label: 'Select header row', icon: excelImportStep >= 3 ? '✓' : '2' },
                { step: 3, label: 'Match Columns', icon: excelImportStep >= 4 ? '✓' : '3' },
                { step: 4, label: 'Validate data', icon: '4' }
              ].map((item, idx) => (
                <div key={idx} style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  opacity: excelImportStep >= item.step ? 1 : 0.5
                }}>
                  <div style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    background: excelImportStep > item.step ? '#28a745' : (excelImportStep === item.step ? '#17a2b8' : '#ccc'),
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 'bold',
                    fontSize: '14px'
                  }}>
                    {item.icon}
                  </div>
                  <span style={{ fontSize: '14px' }}>{item.label}</span>
                </div>
              ))}
            </div>

            {/* 步骤内容 - 与 ContactPanel 相同 */}
            {excelImportStep === 2 && (
              <div style={{ flex: 1, overflow: 'auto', padding: '20px' }}>
                <h2 style={{ marginBottom: '20px' }}>Select header row</h2>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ background: '#f8f9fa' }}>
                        <th style={{ padding: '10px', textAlign: 'left' }}>sr_no</th>
                        {excelSheetData[0] && excelSheetData[0].map((_, colIdx) => (
                          <th key={colIdx} style={{ padding: '10px', textAlign: 'left' }}>
                            Col {colIdx + 1}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {excelSheetData.slice(0, 20).map((row, rowIdx) => (
                        <tr
                          key={rowIdx}
                          onClick={() => handleSelectHeaderRow(rowIdx)}
                          style={{
                            background: rowIdx % 2 === 0 ? '#fff' : '#f8f9fa',
                            cursor: 'pointer',
                            borderLeft: excelHeaderRow === rowIdx ? '4px solid #17a2b8' : 'none'
                          }}
                        >
                          <td style={{ padding: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <input
                              type="radio"
                              checked={excelHeaderRow === rowIdx}
                              onChange={() => handleSelectHeaderRow(rowIdx)}
                            />
                            {rowIdx + 1}
                          </td>
                          {row.map((cell, cellIdx) => (
                            <td key={cellIdx} style={{ padding: '10px', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                
                <div style={{ marginTop: '20px', textAlign: 'center' }}>
                  <button
                    onClick={() => setExcelImportStep(3)}
                    style={{
                      padding: '10px 40px',
                      background: '#17a2b8',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer'
                    }}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}

            {excelImportStep === 3 && (
              <div style={{ flex: 1, overflow: 'auto', padding: '20px' }}>
                <h2 style={{ marginBottom: '20px' }}>Match Columns</h2>
                
                <div style={{ display: 'flex', gap: '20px' }}>
                  <div style={{ flex: 1 }}>
                    <h3 style={{ color: '#17a2b8', marginBottom: '12px' }}>Your table</h3>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {excelSheetData[excelHeaderRow] && excelSheetData[excelHeaderRow].map((header, idx) => (
                        <div key={idx} style={{
                          padding: '8px 12px',
                          background: '#f8f9fa',
                          border: '1px solid #ddd',
                          borderRadius: '4px',
                          fontSize: '13px'
                        }}>
                          {header || `Column ${idx + 1}`}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div style={{ flex: 1 }}>
                    <h3 style={{ color: '#17a2b8', marginBottom: '12px' }}>Will become</h3>
                    
                    {/* 提示信息 */}
                    <div style={{
                      padding: '12px 16px',
                      background: '#fff3cd',
                      border: '1px solid #ffc107',
                      borderRadius: '4px',
                      marginBottom: '16px',
                      fontSize: '13px',
                      color: '#856404',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}>
                      <span style={{ fontSize: '18px' }}>⚠️</span>
                      <span>
                        <strong>必填项：</strong>请至少选择一个列作为 <strong style={{ color: '#dc3545' }}>Phone（手机号）</strong>，
                        这是发送消息的目标联系人。其他字段（Name、Variable）可选。
                      </span>
                    </div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {['Name', 'Phone', 'Variable 1', 'Variable 2', 'Variable 3', 'Variable 4', 'Variable 5'].map((field) => {
                        const fieldKey = field.toLowerCase().replace(/ /g, '');
                        const isPhone = field === 'Phone';
                        const isSelected = excelColumnMapping[fieldKey] >= 0;
                        
                        return (
                          <div 
                            key={field} 
                            style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: '12px',
                              padding: isPhone ? '8px 12px' : '0',
                              background: isPhone ? (isSelected ? '#d4edda' : '#f8d7da') : 'transparent',
                              border: isPhone ? `2px solid ${isSelected ? '#28a745' : '#dc3545'}` : 'none',
                              borderRadius: '6px',
                              transition: 'all 0.3s'
                            }}
                          >
                            <div style={{ 
                              minWidth: '100px', 
                              fontSize: '13px',
                              fontWeight: isPhone ? 'bold' : 'normal',
                              color: isPhone ? '#dc3545' : '#333',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}>
                              {isPhone && <span style={{ color: '#dc3545' }}>*</span>}
                              {field}
                              {isPhone && !isSelected && (
                                <span style={{ fontSize: '11px', color: '#dc3545', marginLeft: '4px' }}>(必填)</span>
                              )}
                            </div>
                            <select
                              value={excelColumnMapping[fieldKey]}
                              onChange={(e) => setExcelColumnMapping({
                                ...excelColumnMapping,
                                [fieldKey]: Number(e.target.value)
                              })}
                              style={{
                                flex: 1,
                                padding: '8px',
                                border: isPhone ? `2px solid ${isSelected ? '#28a745' : '#dc3545'}` : '1px solid #ddd',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                background: isPhone ? (isSelected ? '#fff' : '#ffe6e6') : '#fff',
                                fontWeight: isPhone ? 'bold' : 'normal'
                              }}
                            >
                              <option value="-1">
                                {isPhone ? '⚠️ 请选择手机号列...' : 'Select column...'}
                              </option>
                              {excelSheetData[excelHeaderRow] && excelSheetData[excelHeaderRow].map((header, idx) => (
                                <option key={idx} value={idx}>
                                  {header || `Column ${idx + 1}`}
                                </option>
                              ))}
                            </select>
                            {isPhone && isSelected && (
                              <span style={{ 
                                fontSize: '20px', 
                                color: '#28a745',
                                animation: 'fadeIn 0.3s'
                              }}>✓</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                
                <div style={{ marginTop: '30px', textAlign: 'center' }}>
                  <button
                    onClick={handleMatchColumns}
                    disabled={excelColumnMapping.phone === -1}
                    style={{
                      padding: '10px 40px',
                      background: excelColumnMapping.phone === -1 ? '#ccc' : '#17a2b8',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: excelColumnMapping.phone === -1 ? 'not-allowed' : 'pointer'
                    }}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}

            {excelImportStep === 4 && (
              <div style={{ flex: 1, overflow: 'auto', padding: '20px' }}>
                <h2 style={{ marginBottom: '20px' }}>Validate data</h2>
                
                {/* 数据统计提示 */}
                <div style={{
                  padding: '12px 16px',
                  background: '#d4edda',
                  border: '1px solid #28a745',
                  borderRadius: '4px',
                  marginBottom: '16px',
                  fontSize: '13px',
                  color: '#155724',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  <span style={{ fontSize: '18px' }}>✓</span>
                  <span>
                    成功导入 <strong>{parsedContacts.length}</strong> 个联系人（只显示有手机号的数据）
                  </span>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ background: '#f8f9fa' }}>
                        <th style={{ padding: '10px' }}></th>
                        <th style={{ padding: '10px', textAlign: 'left' }}>NAME</th>
                        <th style={{ 
                          padding: '10px', 
                          textAlign: 'left',
                          background: '#d4edda',
                          color: '#155724',
                          fontWeight: 'bold'
                        }}>
                          📱 PHONE *
                        </th>
                        <th style={{ padding: '10px', textAlign: 'left' }}>VARIABLE 1</th>
                        <th style={{ padding: '10px', textAlign: 'left' }}>VARIABLE 2</th>
                        <th style={{ padding: '10px', textAlign: 'left' }}>VARIABLE 3</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedContacts.slice(0, 20).map((contact, idx) => (
                        <tr key={idx} style={{ background: idx % 2 === 0 ? '#fff' : '#f8f9fa' }}>
                          <td style={{ padding: '10px' }}>
                            <input type="checkbox" />
                          </td>
                          <td style={{ padding: '10px' }}>{contact.name || '-'}</td>
                          <td style={{ 
                            padding: '10px',
                            fontWeight: 'bold',
                            color: '#155724',
                            background: '#e9f7ef',
                            fontFamily: 'monospace'
                          }}>
                            {contact.phone}
                          </td>
                          <td style={{ padding: '10px' }}>{contact.variable1 || '-'}</td>
                          <td style={{ padding: '10px' }}>{contact.variable2 || '-'}</td>
                          <td style={{ padding: '10px' }}>{contact.variable3 || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                
                <div style={{ marginTop: '20px', textAlign: 'center' }}>
                  <button
                    onClick={handleConfirmImport}
                    style={{
                      padding: '10px 40px',
                      background: '#28a745',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer'
                    }}
                  >
                    Confirm ({parsedContacts.length} contacts)
                  </button>
                </div>
              </div>
            )}

            <div style={{ padding: '16px 20px', borderTop: '1px solid #ddd', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => {
                  setExcelImportStep(0);
                  setParsedContacts([]);
                }}
                style={{
                  padding: '8px 20px',
                  background: '#6c757d',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Insert Country Code 弹窗 */}
      {countryCodeDialogOpen && (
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
          zIndex: 10003
        }}>
          <div style={{
            background: '#fff',
            borderRadius: '8px',
            width: '400px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.15)'
          }}>
            {/* 标题栏 */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid #e0e0e0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: '#333' }}>插入国家代码</h3>
              <button
                onClick={() => setCountryCodeDialogOpen(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: '20px',
                  color: '#999',
                  cursor: 'pointer',
                  padding: '0 4px',
                  lineHeight: '1'
                }}
              >
                ✕
              </button>
            </div>
            
            {/* 内容区 */}
            <div style={{ padding: '20px' }}>
              <select
                value={selectedCountryCode}
                onChange={(e) => setSelectedCountryCode(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  fontSize: '14px',
                  cursor: 'pointer',
                  background: '#fff'
                }}
              >
                {countryCodes.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.name} ({country.code})
                  </option>
                ))}
              </select>
            </div>
            
            {/* 底部按钮 */}
            <div style={{
              padding: '12px 20px',
              borderTop: '1px solid #e0e0e0',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px'
            }}>
              <button
                onClick={() => setCountryCodeDialogOpen(false)}
                style={{
                  padding: '8px 20px',
                  background: '#fff',
                  color: '#333',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px'
                }}
              >
                取消
              </button>
              <button
                onClick={handleApplyCountryCode}
                style={{
                  padding: '8px 20px',
                  background: '#17a2b8',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '500'
                }}
              >
                应用
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Contact List 对话框 */}
      {createContactListOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10000
        }}>
          <div style={{
            width: '400px',
            minHeight: '160px',
            background: '#fff',
            borderRadius: '8px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
            display: 'flex',
            flexDirection: 'column'
          }}>
            {/* 标题栏 */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid #e0e0e0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <span style={{ fontSize: '16px', fontWeight: '500', color: '#333' }}>
                创建联系人列表
              </span>
              <button
                onClick={() => {
                  setCreateContactListOpen(false);
                  setContactListName('');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '20px',
                  color: '#999',
                  cursor: 'pointer',
                  padding: '0',
                  width: '24px',
                  height: '24px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  outline: 'none'
                }}
              >
                ×
              </button>
            </div>

            {/* 输入框 */}
            <div style={{ padding: '16px 20px', flex: 1 }}>
              <input
                type="text"
                placeholder="联系人列表名称"
                value={contactListName}
                onChange={(e) => setContactListName(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === 'Enter') {
                    handleCreateContactList();
                  }
                }}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  fontSize: '14px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
                autoFocus
              />
            </div>

            {/* 按钮区 */}
            <div style={{
              padding: '0 20px 20px',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px'
            }}>
              <button
                onClick={() => {
                  setCreateContactListOpen(false);
                  setContactListName('');
                }}
                style={{
                  width: '72px',
                  height: '32px',
                  background: '#fff',
                  color: '#333',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  outline: 'none',
                  padding: '0'
                }}
              >
                取消
              </button>
              <button
                onClick={handleCreateContactList}
                style={{
                  width: '72px',
                  height: '32px',
                  background: '#17a2b8',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '500',
                  outline: 'none',
                  padding: '0'
                }}
              >
                创建
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 表情选择器弹窗 */}
      {emojiPickerOpen && (
        <>
          {/* 遮罩层 */}
          <div 
            onClick={() => setEmojiPickerOpen(false)}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(0, 0, 0, 0.3)',
              zIndex: 10000
            }}
          />
          
          {/* 表情选择器 */}
          <div style={{
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '600px',
            height: '475px',
            background: '#fff',
            border: '1px solid #ddd',
            borderRadius: '8px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
            display: 'flex',
            flexDirection: 'column',
            zIndex: 10001
          }}>
          {/* 标签栏 */}
          <div style={{
            display: 'flex',
            borderBottom: '1px solid #e0e0e0',
            padding: '8px',
            gap: '4px'
          }}>
            {[
              { id: 'recent', icon: '🕐', name: '常用' },
              { id: 'smileys', icon: '😀', name: '表情' },
              { id: 'people', icon: '👨', name: '人物' },
              { id: 'nature', icon: '🐶', name: '动物' },
              { id: 'food', icon: '🍎', name: '食物' },
              { id: 'activities', icon: '⚽', name: '活动' },
              { id: 'travel', icon: '✈️', name: '旅行' },
              { id: 'objects', icon: '💡', name: '物品' },
              { id: 'symbols', icon: '❤️', name: '符号' },
              { id: 'flags', icon: '🏁', name: '旗帜' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveEmojiTab(tab.id)}
                style={{
                  padding: '8px',
                  background: activeEmojiTab === tab.id ? '#e0e0e0' : 'transparent',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '20px',
                  outline: 'none',
                  transition: 'background 0.2s'
                }}
                title={tab.name}
              >
                {tab.icon}
              </button>
            ))}
          </div>

          {/* 搜索框 */}
          <div style={{ padding: '12px 16px' }}>
            <input
              type="text"
              placeholder="搜索表情..."
              style={{
                width: '100%',
                padding: '8px 12px',
                border: '1px solid #ddd',
                borderRadius: '20px',
                fontSize: '14px',
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
          </div>

          {/* 表情列表 */}
          <div style={{
            flex: 1,
            overflowY: 'auto',
            padding: '0 16px 16px',
            display: 'grid',
            gridTemplateColumns: 'repeat(10, 1fr)',
            gap: '4px',
            alignContent: 'start'
          }}>
            {emojiData[activeEmojiTab]?.map((emoji, index) => (
              <button
                key={index}
                onClick={() => {
                  handleInsertEmoji(emoji);
                  setEmojiPickerOpen(false);
                }}
                style={{
                  padding: '8px',
                  background: 'transparent',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '24px',
                  outline: 'none',
                  transition: 'background 0.2s',
                  aspectRatio: '1'
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = '#f0f0f0'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* 底部提示 */}
          <div style={{
            padding: '12px 16px',
            borderTop: '1px solid #e0e0e0',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '14px',
            color: '#666'
          }}>
            <span style={{ fontSize: '20px' }}>👆</span>
            <span>选择一个表情...</span>
          </div>
        </div>
        </>
      )}
    </>
  );
}

window.BlasterPanel = BlasterPanel;

