/**
 * Blaster 群发面板组件 - 重构版
 * 功能拆分为独立组件，主文件只负责状态管理和业务逻辑
 */

const { useState, useEffect, useRef } = React;

function BlasterPanel({ onClose, contactsToAdd, onContactsAdded }) {
  const ipcRenderer = window.require ? window.require('electron').ipcRenderer : null;
  
  // ===== 核心状态 =====
  const [activeAccounts, setActiveAccounts] = useState([]);
  const [warmerTemplates, setWarmerTemplates] = useState([]);
  const [template, setTemplate] = useState('');
  const [selectedInstance, setSelectedInstance] = useState('');
  const [messageType, setMessageType] = useState('Text');
  const [isSending, setIsSending] = useState(false);
  
  // ===== 联系人状态 =====
  const [contacts, setContacts] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(10);
  const [excludeUnsubscribes, setExcludeUnsubscribes] = useState(true);
  
  // ===== 消息内容状态 =====
  const [messageContent, setMessageContent] = useState('');
  const [useColumn, setUseColumn] = useState(false);
  const messageTextareaRef = useRef(null);
  
  // ===== Media 状态 =====
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaFileName, setMediaFileName] = useState('');
  const [mediaCaption, setMediaCaption] = useState('');
  const [showCaptionDialog, setShowCaptionDialog] = useState(false);
  const [captionUseColumn, setCaptionUseColumn] = useState(false);
  const [captionWithButton, setCaptionWithButton] = useState(false);
  const [captionButtonFooter, setCaptionButtonFooter] = useState('');
  const [captionButtonItems, setCaptionButtonItems] = useState([]);
  
  // ===== Buttons 状态 =====
  const [buttonFooter, setButtonFooter] = useState('');
  const [buttonItems, setButtonItems] = useState([]);
  
  // ===== List/Menu 状态 =====
  const [listMenuTitle, setListMenuTitle] = useState('');
  const [listFooter, setListFooter] = useState('');
  const [listButtonText, setListButtonText] = useState('');
  const [listSectionTitle, setListSectionTitle] = useState('');
  const [listMenuItems, setListMenuItems] = useState([]);
  
  // ===== 活动状态 =====
  const [campaignName, setCampaignName] = useState('');
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  
  // ===== 发送策略状态 =====
  const [intervalEnabled, setIntervalEnabled] = useState(false);
  const [intervalSeconds, setIntervalSeconds] = useState(3);
  const [restEnabled, setRestEnabled] = useState(false);
  const [restThreshold, setRestThreshold] = useState(50);
  const [restMinutes, setRestMinutes] = useState(5);
  const [avgEnabled, setAvgEnabled] = useState(false);
  const [avgPerAccount, setAvgPerAccount] = useState(30);
  
  // ===== 对话框状态 =====
  const [manualImportOpen, setManualImportOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [spintaxDialogOpen, setSpintaxDialogOpen] = useState(false);
  const [spintaxInput, setSpintaxInput] = useState('');
  const [countryCodeDialogOpen, setCountryCodeDialogOpen] = useState(false);
  const [createContactListOpen, setCreateContactListOpen] = useState(false);
  const [contactListName, setContactListName] = useState('');
  const [savedContactLists, setSavedContactLists] = useState([]);
  const [showLoadListDialog, setShowLoadListDialog] = useState(false);
  
  // ===== Excel Import 状态 =====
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

  // ===== 初始化 =====
  useEffect(() => {
    const styleId = 'blaster-scrollbar-style';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        .blaster-variables-scroll {
          scrollbar-width: thin;
          scrollbar-color: var(--app-text-light) var(--app-bg-secondary);
          overflow-x: scroll !important;
        }
        .blaster-variables-scroll::-webkit-scrollbar {
          height: 10px;
          background: var(--app-bg-secondary);
        }
        .blaster-variables-scroll::-webkit-scrollbar-track {
          background: var(--app-bg-secondary);
          border-radius: 0;
        }
        .blaster-variables-scroll::-webkit-scrollbar-thumb {
          background: var(--app-text-light);
          border-radius: 0;
          border: 2px solid var(--app-border-light);
        }
        .blaster-variables-scroll::-webkit-scrollbar-thumb:hover {
          background: var(--app-text-secondary);
        }
        * { outline: none !important; }
        *:focus { outline: none !important; box-shadow: none !important; }
        input, select, textarea, button { outline: none !important; }
        input:focus, select:focus, textarea:focus, button:focus { outline: none !important; box-shadow: none !important; border-color: var(--app-border) !important; }
        input:active, select:active, textarea:active, button:active { outline: none !important; box-shadow: none !important; }
        input[type="checkbox"]:focus { outline: none !important; box-shadow: none !important; }
      `;
      document.head.appendChild(style);
    }
    return () => {
      const style = document.getElementById(styleId);
      if (style) style.remove();
    };
  }, []);

  // 加载活跃账号和联系人列表
  useEffect(() => {
    const loadAccounts = async () => {
      if (!ipcRenderer) return;
      try {
        const settings = await ipcRenderer.invoke('load-settings');
        if (settings && settings.accounts) {
          const active = settings.accounts.filter(acc => acc.status === 'online' && acc.phone);
          setActiveAccounts(active);
          // 多选模式，不自动选择第一个
          // if (active.length > 0 && !selectedInstance) {
          //   setSelectedInstance(active[0].id);
          // }
        }
      } catch (error) {
        console.error('加载账号失败:', error);
      }
    };
    
    const loadContactLists = async () => {
      if (!ipcRenderer) return;
      try {
        const lists = await ipcRenderer.invoke('load-contact-lists');
        setSavedContactLists(lists || []);
        console.log(`✅ 已加载 ${lists.length} 个联系人列表`);
      } catch (error) {
        console.error('加载联系人列表失败:', error);
      }
    };
    
    loadAccounts();
    loadContactLists();
    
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
  
  // 加载 BLASTER 模板（只显示 type='blaster' 的模板）
  useEffect(() => {
    const loadBlasterTemplates = async () => {
      if (!ipcRenderer) return;
      try {
        const settings = await ipcRenderer.invoke('load-settings');
        if (settings && settings.settings && settings.settings.templates && Array.isArray(settings.settings.templates)) {
          // ✅ 显示所有类型的模板（warmer 和 blaster）
          const allTemplates = settings.settings.templates;
          setWarmerTemplates(allTemplates);
          console.log(` 加载所有模板: ${allTemplates.length} 个 (Warmer: ${allTemplates.filter(t => t.type === 'warmer').length}, Blaster: ${allTemplates.filter(t => t.type === 'blaster').length})`);
        }
      } catch (error) {
        console.error('加载模板失败:', error);
      }
    };
    
    loadBlasterTemplates();
  }, []);
  
  // 点击外部关闭 Instances 下拉菜单
  useEffect(() => {
    const handleClickOutside = (event) => {
      const dropdown = document.getElementById('instances-dropdown');
      const trigger = event.target.closest('[data-instances-trigger]');
      
      if (dropdown && dropdown.style.display === 'block' && !trigger && !dropdown.contains(event.target)) {
        dropdown.style.display = 'none';
      }
    };
    
    document.addEventListener('click', handleClickOutside);
    return () => {
      document.removeEventListener('click', handleClickOutside);
    };
  }, []);
  
  // ✅ 处理从 Campaign Report 添加的联系人
  useEffect(() => {
    if (contactsToAdd && contactsToAdd.length > 0) {
      console.log(`[BlasterPanel] 接收到 ${contactsToAdd.length} 个联系人:`, contactsToAdd);
      
      // ✅ 添加到现有联系人列表（去重）
      setContacts(prevContacts => {
        // 创建现有号码的 Set 用于去重
        const existingPhones = new Set(prevContacts.map(c => c.phone));
        
        // 过滤掉已存在的联系人
        const newContacts = contactsToAdd.filter(c => !existingPhones.has(c.phone));
        
        if (newContacts.length === 0) {
          console.log('[BlasterPanel] 所有联系人已存在，跳过添加');
          return prevContacts;
        }
        
        console.log(`[BlasterPanel] 添加了 ${newContacts.length} 个新联系人（去重后）`);
        
        // 合并新旧联系人
        return [...prevContacts, ...newContacts];
      });
      
      // ✅ 通知父组件已处理完成，清空待添加列表
      if (onContactsAdded) {
        onContactsAdded();
      }
    }
  }, [contactsToAdd, onContactsAdded]);
  
  // ===== 业务逻辑函数 =====
  
  // Message 富文本格式化函数
  const insertMessageFormat = (type) => {
    const textarea = messageTextareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = messageContent.substring(start, end);
    
    let newText = '';
    let cursorOffset = 0;

    switch (type) {
      case 'bold':
        newText = `*${selectedText}*`;
        cursorOffset = selectedText ? newText.length : 1;
        break;
      case 'italic':
        newText = `_${selectedText}_`;
        cursorOffset = selectedText ? newText.length : 1;
        break;
      case 'strikethrough':
        newText = `~${selectedText}~`;
        cursorOffset = selectedText ? newText.length : 1;
        break;
      case 'monospace':
        newText = `\`\`\`${selectedText}\`\`\``;
        cursorOffset = selectedText ? newText.length : 3;
        break;
      case 'bullets':
        newText = `- ${selectedText}`;
        cursorOffset = newText.length;
        break;
      case 'quote':
        newText = `> ${selectedText}`;
        cursorOffset = newText.length;
        break;
      case 'codeblock':
        newText = `\`${selectedText}\``;
        cursorOffset = selectedText ? newText.length : 1;
        break;
      default:
        return;
    }

    const before = messageContent.substring(0, start);
    const after = messageContent.substring(end);
    const updated = before + newText + after;
    
    setMessageContent(updated);
    
    setTimeout(() => {
      textarea.focus();
      const newPos = start + cursorOffset;
      textarea.setSelectionRange(newPos, newPos);
    }, 0);
  };
  
  // Spintax 插入函数
  const handleInsertSpintax = () => {
    const textarea = messageTextareaRef.current;
    if (!textarea || !spintaxInput.trim()) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    
    // 格式化为 {option1|option2|option3}
    const formattedSpintax = `{${spintaxInput.trim()}}`;
    
    const before = messageContent.substring(0, start);
    const after = messageContent.substring(end);
    const updated = before + formattedSpintax + after;
    
    setMessageContent(updated);
    setSpintaxInput('');
    setSpintaxDialogOpen(false);
    
    setTimeout(() => {
      textarea.focus();
      const newPos = start + formattedSpintax.length;
      textarea.setSelectionRange(newPos, newPos);
    }, 0);
  };
  
  // 联系人管理
  const handleEditContact = (index, field, value) => {
    const newContacts = [...contacts];
    newContacts[index][field] = value;
    setContacts(newContacts);
  };

  const handleDeleteContact = (index) => {
    const newContacts = contacts.filter((_, i) => i !== index);
    setContacts(newContacts);
  };

  const handleClearInvalidNumbers = () => {
    const validContacts = contacts.filter(contact => {
      const phone = contact.phone.replace(/\D/g, '');
      return phone.length >= 8;
    });
    const removedCount = contacts.length - validContacts.length;
    if (removedCount > 0) {
      setContacts(validContacts);
      console.log(`[BlasterPanel] 移除了 ${removedCount} 个无效号码`);
    } else {
      console.log('[BlasterPanel] 未发现无效号码');
    }
  };
  
  // ✅ 新增：清理 Name 和 Number 重复的数据
  const handleCleanDuplicateNames = () => {
    const cleanedContacts = contacts.map(contact => {
      // 如果 name 和 phone 相同，清空 name
      if (contact.name && contact.phone && contact.name === contact.phone) {
        return { ...contact, name: '' };
      }
      return contact;
    });
    
    const changedCount = contacts.filter((c, i) => c.name === c.phone && c.name).length;
    
    if (changedCount > 0) {
      setContacts(cleanedContacts);
      console.log(`[BlasterPanel] 清理了 ${changedCount} 个重复的 Name`);
    } else {
      console.log('[BlasterPanel] 未发现 Name 和 Number 重复');
    }
  };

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
      console.log(`[BlasterPanel] 移除了 ${removedCount} 个重复号码`);
    } else {
      console.log('[BlasterPanel] 未发现重复号码');
    }
  };

  // 发送群发消息
  const handleSendNow = async () => {
    // ✅ 验证（移除提示框，仅控制台日志）
    if (!selectedInstance) {
      console.warn('[BlasterPanel] 未选择账号实例');
      return;
    }
    
    if (contacts.length === 0) {
      console.warn('[BlasterPanel] 没有联系人，请先添加联系人');
      return;
    }
    
    if (!messageContent.trim() && messageType === 'Text') {
      console.warn('[BlasterPanel] 消息内容为空');
      return;
    }
    
    if (scheduleEnabled && !scheduleDateTime) {
      console.warn('[BlasterPanel] 未选择定时发送时间');
      return;
    }
    
    if (!ipcRenderer) {
      console.error('[BlasterPanel] IPC 不可用');
      return;
    }
    
    try {
      setIsSending(true);
      
      // 构建发送配置
      const payload = {
        accountId: selectedInstance,
        messageType: messageType,
        messageContent: messageContent,
        useColumn: useColumn,
        contacts: contacts.map(c => ({
          name: c.name,
          phone: c.phone,
          ...c.variables
        })),
        campaignName: campaignName || `Campaign ${new Date().toISOString()}`,
        scheduleEnabled: scheduleEnabled,
        scheduleDateTime: scheduleDateTime,
        excludeUnsubscribes: excludeUnsubscribes,
        
        // ✅ 间隔设置
        intervalEnabled: intervalEnabled,
        intervalSeconds: intervalSeconds,
        
        // ✅ 休息策略
        restEnabled: restEnabled,
        restThreshold: restThreshold,
        restMinutes: restMinutes,
        
        // ✅ 平均每账号限制
        avgEnabled: avgEnabled,
        avgPerAccount: avgPerAccount,
        
        // Media 相关（Text With Media, Button With Media, List With Media）
        mediaUrl: mediaUrl,
        mediaFileName: mediaFileName,
        mediaCaption: mediaCaption,
        captionUseColumn: captionUseColumn,
        captionWithButton: captionWithButton,
        captionButtonFooter: captionButtonFooter,
        captionButtonItems: captionButtonItems,
        
        // Buttons 相关（Buttons, Button With Media）
        buttonFooter: buttonFooter,
        buttonItems: buttonItems,
        
        // List/Menu 相关（List, List With Media）
        listMenuTitle: listMenuTitle,
        listFooter: listFooter,
        listButtonText: listButtonText,
        listSectionTitle: listSectionTitle,
        listMenuItems: listMenuItems
      };
      
      console.log(' Sending blast configuration:', payload);
      
      const result = await ipcRenderer.invoke('blaster-start', payload);
      
      if (result && result.success) {
        // ✅ 切换到 Message Report 面板，不显示提示
        if (window.App && window.App.switchModule) {
          window.App.switchModule('message-report');
        }
        
        console.log(`[BlasterPanel] ✅ Campaign "${campaignName}" started successfully! Switched to Message Report.`);
      } else {
        console.error('[BlasterPanel] ❌ Failed to start blast:', result?.message || 'Unknown error');
      }
    } catch (error) {
      console.error('[BlasterPanel] ❌ Error starting blast:', error);
    } finally {
      setIsSending(false);
    }
  };

  // Excel 导入
  const handleExcelUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    
    try {
      const ExcelJS = window.require && window.require('exceljs');
      if (!ExcelJS) {
        console.error('[BlasterPanel] ExcelJS 未加载');
        return;
      }
      
      const arrayBuffer = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);
      
      const worksheet = workbook.getWorksheet(1);
      if (!worksheet) {
        console.error('[BlasterPanel] 未找到工作表');
        return;
      }
      
      const rows = [];
      worksheet.eachRow((row) => {
        const cells = [];
        row.eachCell({ includeEmpty: true }, (cell) => {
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
      console.error('[BlasterPanel] 读取文件失败:', err.message);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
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
    // ✅ 修复：如果 name 和 phone 相同，清空 name
    const cleanedContacts = parsedContacts.map(contact => {
      if (contact.name && contact.phone && contact.name === contact.phone) {
        return { ...contact, name: '' };
      }
      return contact;
    });
    
    setContacts([...contacts, ...cleanedContacts]);
    setParsedContacts([]);
    setExcelImportStep(0);
    setExcelSheetData([]);
  };

  // 下载样本文件
  const handleDownloadSample = () => {
    try {
      const ExcelJS = window.require && window.require('exceljs');
      if (!ExcelJS) {
        console.error('[BlasterPanel] ExcelJS 不可用');
        return;
      }

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Sample');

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

      worksheet.addRow({
        name: 'John Doe', phone: '60123456789',
        variable1: 'Value 1', variable2: 'Value 2', variable3: 'Value 3'
      });

      worksheet.addRow({
        name: 'Jane Smith', phone: '60198765432',
        variable1: 'Sample A', variable2: 'Sample B', variable3: 'Sample C'
      });

      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' }
      };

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
      console.error('[BlasterPanel] 创建样本文件失败:', err.message);
    }
  };

  // 国家代码
  const handleApplyCountryCode = (selectedCode) => {
    const countryCode = selectedCode.replace('+', '');
    const updatedContacts = contacts.map(contact => {
      let phone = contact.phone.replace(/\D/g, '');
      if (phone && !phone.startsWith(countryCode)) {
        phone = countryCode + phone;
      }
      return { ...contact, phone };
    });
    setContacts(updatedContacts);
    setCountryCodeDialogOpen(false);
    console.log(`[BlasterPanel] 已为所有号码添加国家代码 ${selectedCode}`);
  };

  // 联系人列表
  const handleCreateContactList = async (listName) => {
    if (!ipcRenderer) {
      console.error('[BlasterPanel] IPC renderer 不可用');
      return;
    }
    
    if (contacts.length === 0) {
      console.warn('[BlasterPanel] 请先添加联系人');
      return;
    }
    
    try {
      const result = await ipcRenderer.invoke('save-contact-list', {
        name: listName,
        contacts: contacts
      });
      
      if (result.success) {
        console.log(`[BlasterPanel] 联系人列表 "${listName}" 创建成功，共 ${contacts.length} 个联系人`);
        setContactListName('');
        setCreateContactListOpen(false);
        // Reload lists
        const lists = await ipcRenderer.invoke('load-contact-lists');
        setSavedContactLists(lists || []);
      } else {
        console.error('[BlasterPanel] 创建失败:', result.message);
      }
    } catch (error) {
      console.error('[BlasterPanel] 创建联系人列表失败:', error);
    }
  };

  const totalPages = Math.ceil(contacts.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentContacts = contacts.slice(startIndex, endIndex);

  return (
    <>
      {/* 遮罩层 */}
      <div 
        style={{
          position: 'fixed',
          top: 0,
          left: '60px',
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          zIndex: 9998
        }}
        onClick={onClose}
      />
      
      {/* 面板容器 */}
      <div 
        className="settings-panel-floating" 
        style={{ 
          position: 'fixed', 
          top: 0, 
          left: '60px', 
          right: 0, 
          bottom: 0,
          width: 'auto', 
          height: '100vh', 
          overflow: 'hidden',
          display: 'flex', 
          flexDirection: 'column',
          zIndex: 9999
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-header" style={{ 
          padding: '14px 16px', borderBottom: '1px solid var(--app-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          background: 'var(--app-surface)', flexShrink: 0
        }}>
          <div className="settings-title" style={{ fontSize: '20px', fontWeight: '600', color: 'var(--app-text)' }}>Send Message</div>
          <button className="btn-close" onClick={onClose} style={{
            background: 'transparent', border: 'none', fontSize: '24px',
            cursor: 'pointer', padding: '0 8px', color: 'var(--app-text-light)'
          }}>✕</button>
        </div>

        <div className="settings-content" style={{ 
          padding: '16px', background: 'var(--app-bg)', flex: 1, overflow: 'auto',
          width: '100%', boxSizing: 'border-box', maxWidth: 'none'
        }}>
          {/* 第一行：Template, Instances, Message Type */}
          <div style={{ 
            display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '20px', marginBottom: '20px'
          }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: 'var(--app-text)' }}>Template</label>
              <select value={template} onChange={(e) => {
                  setTemplate(e.target.value);
                  if (e.target.value) {
                    const selectedTemplate = warmerTemplates.find(t => t.id === e.target.value);
                    if (selectedTemplate) {
                      // 加载基础字段
                      setMessageContent(selectedTemplate.message || '');
                      setMessageType(selectedTemplate.messageType || 'Text');
                      
                      // 加载 Media 相关字段
                      setMediaUrl(selectedTemplate.mediaUrl || '');
                      setMediaFileName(selectedTemplate.mediaFileName || '');
                      setMediaCaption(selectedTemplate.mediaCaption || '');
                      setCaptionWithButton(selectedTemplate.captionWithButton || false);
                      setCaptionButtonFooter(selectedTemplate.captionButtonFooter || '');
                      setCaptionButtonItems(selectedTemplate.captionButtonItems || []);
                      
                      // 加载 Buttons 相关字段
                      setButtonFooter(selectedTemplate.buttonFooter || '');
                      setButtonItems(selectedTemplate.buttonItems || []);
                      
                      // 加载 List/Menu 相关字段
                      setListMenuTitle(selectedTemplate.listMenuTitle || '');
                      setListFooter(selectedTemplate.listFooter || '');
                      setListButtonText(selectedTemplate.listButtonText || '');
                      setListSectionTitle(selectedTemplate.listSectionTitle || '');
                      setListMenuItems(selectedTemplate.listMenuItems || []);
                      
                      console.log('✅ 已加载模版:', selectedTemplate.name, '类型:', selectedTemplate.messageType);
                    }
                  } else {
                    // 清空所有字段
                    setMessageContent('');
                    setMessageType('Text');
                    setMediaUrl('');
                    setMediaFileName('');
                    setMediaCaption('');
                    setCaptionWithButton(false);
                    setCaptionButtonFooter('');
                    setCaptionButtonItems([]);
                    setButtonFooter('');
                    setButtonItems([]);
                    setListMenuTitle('');
                    setListFooter('');
                    setListButtonText('');
                    setListSectionTitle('');
                    setListMenuItems([]);
                  }
              }} style={{
                width: '100%', padding: '10px 12px', border: '1px solid var(--app-border)',
                borderRadius: '4px', fontSize: '14px', background: 'var(--app-surface)', color: 'var(--app-text)', outline: 'none'
              }}>
                <option value="">New Message</option>
                {warmerTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {`${tpl.name}${tpl.type ? ` [${tpl.type === 'blaster' ? 'Blaster' : 'Warmer'}]` : ''}`}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ position: 'relative' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <label style={{ fontSize: '13px', color: 'var(--app-danger)' }}>
                  * Instances ({selectedInstance ? selectedInstance.split(',').filter(id => id).length : 0}/{activeAccounts.length})
              </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button 
                    onClick={() => setSelectedInstance(activeAccounts.map(acc => acc.id).join(','))}
                    style={{
                      padding: '4px 12px', background: 'var(--app-info)', color: '#fff',
                      border: 'none', borderRadius: '4px', cursor: 'pointer',
                      fontSize: '12px', fontWeight: '500'
                    }}
                  >
                    Select All
                  </button>
                  <button 
                    onClick={() => setSelectedInstance('')}
                    style={{
                      padding: '4px 12px', background: 'var(--app-text-secondary)', color: '#fff',
                      border: 'none', borderRadius: '4px', cursor: 'pointer',
                      fontSize: '12px', fontWeight: '500'
                    }}
                  >
                    Deselect All
                  </button>
                </div>
              </div>
              <div
                data-instances-trigger="true"
                onClick={() => {
                  const dropdown = document.getElementById('instances-dropdown');
                  dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
                }}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid var(--app-border)',
                  borderRadius: '4px',
                  fontSize: '14px',
                  background: 'var(--app-surface)',
                  color: 'var(--app-text)',
                  cursor: 'pointer',
                  position: 'relative',
                  minHeight: '38px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <span style={{ color: selectedInstance ? 'var(--app-text)' : 'var(--app-text-light)' }}>
                  {selectedInstance ? 
                    (() => {
                      const ids = selectedInstance.split(',').filter(id => id);
                      const names = ids.map(id => {
                        const acc = activeAccounts.find(a => a.id === id);
                        return acc ? acc.name : '';
                      }).filter(n => n);
                      return names.length > 0 ? names.join(', ') : 'Select Instance';
                    })()
                    : 'Select Instance'
                  }
                </span>
                <span style={{ marginLeft: '8px' }}>▼</span>
            </div>
              <div
                id="instances-dropdown"
                style={{
                  display: 'none',
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  marginTop: '4px',
                  background: 'var(--app-surface)',
                  border: '1px solid var(--app-border)',
                  borderRadius: '4px',
                  maxHeight: '200px',
                  overflowY: 'auto',
                  zIndex: 1000,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                }}
              >
                {activeAccounts.map(acc => {
                  const isSelected = selectedInstance && selectedInstance.split(',').includes(acc.id);
                  return (
                    <div
                      key={acc.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        const ids = selectedInstance ? selectedInstance.split(',').filter(id => id) : [];
                        if (isSelected) {
                          const newIds = ids.filter(id => id !== acc.id);
                          setSelectedInstance(newIds.join(','));
                        } else {
                          ids.push(acc.id);
                          setSelectedInstance(ids.join(','));
                        }
                      }}
                      style={{
                        padding: '10px 12px',
                  cursor: 'pointer',
                        background: isSelected ? 'var(--app-accent-light)' : 'var(--app-surface)',
                        borderBottom: '1px solid #f0f0f0',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                      onMouseEnter={(e) => {
                        if (!isSelected) e.currentTarget.style.background = 'var(--app-surface-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isSelected) e.currentTarget.style.background = 'var(--app-surface)';
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        readOnly
                        style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                      />
                      <span>{acc.name}</span>
                    </div>
                  );
                })}
                {/* 完成按钮 */}
                <div style={{
                  padding: '8px 12px',
                  borderTop: '1px solid var(--app-border)',
                  background: 'var(--app-surface)',
                  position: 'sticky',
                  bottom: 0
                }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const dropdown = document.getElementById('instances-dropdown');
                      if (dropdown) dropdown.style.display = 'none';
                    }}
                    style={{
                      width: '100%',
                      padding: '8px',
                      background: 'var(--app-info)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '13px',
                      fontWeight: '500'
                    }}
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: 'var(--app-danger)' }}>* Message Type</label>
              <select value={messageType} onChange={(e) => setMessageType(e.target.value)} style={{
                width: '100%', padding: '10px 12px', border: '1px solid var(--app-border)',
                borderRadius: '4px', fontSize: '14px', background: 'var(--app-surface)', color: 'var(--app-text)', cursor: 'pointer', outline: 'none'
              }}>
                <option value="Text">Text</option>
                <option value="Image">Image</option>
                <option value="Video">Video</option>
                <option value="Document">Document</option>
                <option value="Audio">Audio</option>
                <option value="Sticker">Sticker (贴纸)</option>
                <option value="Text With Media">Text With Media</option>
                <option value="Buttons">Buttons</option>
                <option value="Button With Media">Button With Media</option>
                <option value="List">List</option>
                <option value="List With Media">List With Media</option>
                <option value="Poll">Poll</option>
                <option value="Contact">Contact</option>
                <option value="Location">Location</option>
              </select>
            </div>
          </div>

          {/* ✅ 发送策略 Sending Strategy */}
          <div style={{ marginBottom: '20px', padding: '16px', background: 'var(--app-surface-2)', borderRadius: '8px', border: '1px solid var(--app-border)' }}>
            <h4 style={{ marginTop: 0, marginBottom: '16px', fontSize: '14px', color: 'var(--app-text)', fontWeight: '600' }}>⚙️ Sending Strategy</h4>
            
            {/* 间隔秒数 Interval Seconds */}
            <div style={{ marginBottom: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px' }}>
                <input 
                  type="checkbox" 
                  checked={intervalEnabled} 
                  onChange={(e) => setIntervalEnabled(e.target.checked)}
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                <span style={{ color: 'var(--app-text)' }}>Enable Interval Between Messages</span>
              </label>
              {intervalEnabled && (
                <div style={{ marginTop: '8px', marginLeft: '24px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input 
                    type="number" 
                    value={intervalSeconds} 
                    onChange={(e) => setIntervalSeconds(Math.max(1, parseInt(e.target.value) || 1))}
                    min="1"
                    max="60"
                    style={{
                      width: '80px', padding: '6px 8px', border: '1px solid var(--app-border)',
                      borderRadius: '4px', fontSize: '13px', background: 'var(--app-surface)', color: 'var(--app-text)'
                    }}
                  />
                  <span style={{ fontSize: '13px', color: 'var(--app-text-secondary)' }}>seconds between each message</span>
                </div>
              )}
            </div>

            {/* 休息策略 Rest Strategy */}
            <div style={{ marginBottom: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px' }}>
                <input 
                  type="checkbox" 
                  checked={restEnabled} 
                  onChange={(e) => setRestEnabled(e.target.checked)}
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                <span style={{ color: 'var(--app-text)' }}>Enable Rest After N Messages</span>
              </label>
              {restEnabled && (
                <div style={{ marginTop: '8px', marginLeft: '24px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '13px', color: 'var(--app-text-secondary)', minWidth: '120px' }}>Rest after every:</span>
                    <input 
                      type="number" 
                      value={restThreshold} 
                      onChange={(e) => setRestThreshold(Math.max(1, parseInt(e.target.value) || 1))}
                      min="1"
                      style={{
                        width: '80px', padding: '6px 8px', border: '1px solid var(--app-border)',
                        borderRadius: '4px', fontSize: '13px', background: 'var(--app-surface)', color: 'var(--app-text)'
                      }}
                    />
                    <span style={{ fontSize: '13px', color: 'var(--app-text-secondary)' }}>messages</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '13px', color: 'var(--app-text-secondary)', minWidth: '120px' }}>Rest for:</span>
                    <input 
                      type="number" 
                      value={restMinutes} 
                      onChange={(e) => setRestMinutes(Math.max(1, parseInt(e.target.value) || 1))}
                      min="1"
                      style={{
                        width: '80px', padding: '6px 8px', border: '1px solid var(--app-border)',
                        borderRadius: '4px', fontSize: '13px', background: 'var(--app-surface)', color: 'var(--app-text)'
                      }}
                    />
                    <span style={{ fontSize: '13px', color: 'var(--app-text-secondary)' }}>minutes</span>
                  </div>
                </div>
              )}
            </div>

            {/* 平均每账号限制 Average Per Account Limit */}
            <div style={{ marginBottom: 0 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px' }}>
                <input 
                  type="checkbox" 
                  checked={avgEnabled} 
                  onChange={(e) => setAvgEnabled(e.target.checked)}
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                <span style={{ color: 'var(--app-text)' }}>Limit Messages Per Account</span>
              </label>
              {avgEnabled && (
                <div style={{ marginTop: '8px', marginLeft: '24px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input 
                    type="number" 
                    value={avgPerAccount} 
                    onChange={(e) => setAvgPerAccount(Math.max(1, parseInt(e.target.value) || 1))}
                    min="1"
                    style={{
                      width: '80px', padding: '6px 8px', border: '1px solid var(--app-border)',
                      borderRadius: '4px', fontSize: '13px', background: 'var(--app-surface)', color: 'var(--app-text)'
                    }}
                  />
                  <span style={{ fontSize: '13px', color: 'var(--app-text-secondary)' }}>messages per account maximum</span>
                </div>
              )}
            </div>
          </div>

          {/* Phone Numbers 区域 */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ 
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <label style={{ fontSize: '13px', color: 'var(--app-danger)' }}>* Phone Numbers</label>
                <span style={{ 
                  fontSize: '13px', 
                  color: contacts.length > 0 ? 'var(--app-success)' : 'var(--app-text-secondary)',
                  fontWeight: '500',
                  padding: '4px 8px',
                  background: contacts.length > 0 ? 'rgba(52, 211, 153, 0.1)' : 'var(--app-surface-2)',
                  borderRadius: '4px'
                }}>
                  {contacts.length} Contacts
                </span>
                <button onClick={() => {
                    setContacts([...contacts, {
                    name: '', phone: '',
                      variable1: '', variable2: '', variable3: '', variable4: '', variable5: '',
                      variable6: '', variable7: '', variable8: '', variable9: '', variable10: ''
                    }]);
                }} style={{
                  padding: '4px 12px', background: 'var(--app-info)', color: '#fff',
                  border: 'none', borderRadius: '4px', cursor: 'pointer',
                  fontSize: '13px', fontWeight: '500'
                }}>Add</button>
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={handleDownloadSample} style={{
                  padding: '6px 16px', background: 'var(--app-surface)', border: '1px solid #ddd',
                  borderRadius: '4px', cursor: 'pointer', fontSize: '13px', outline: 'none'
                }}>Download Sample</button>
                <button onClick={() => setManualImportOpen(true)} style={{
                  padding: '6px 16px', background: 'var(--app-info)', color: '#fff',
                  border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '13px'
                }}>Manual Import</button>
                <button onClick={() => setCreateContactListOpen(true)} style={{
                  padding: '6px 16px', background: 'var(--app-success)', color: '#fff',
                  border: 'none', borderRadius: '4px', cursor: 'pointer',
                  fontSize: '13px', outline: 'none'
                }}>Save List</button>
                <button onClick={() => setShowLoadListDialog(true)} style={{
                  padding: '6px 16px', background: 'var(--app-warning)', color: '#fff',
                  border: 'none', borderRadius: '4px', cursor: 'pointer',
                  fontSize: '13px', outline: 'none'
                }}>Load List</button>
                <button onClick={() => {
                    setExcelImportStep(1);
                    setTimeout(() => fileInputRef.current?.click(), 100);
                }} style={{
                  padding: '6px 16px', background: 'var(--app-info)', color: '#fff',
                  border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '13px'
                }}>Import</button>
                <input ref={fileInputRef} type="file" accept=".xlsx,.xls"
                  onChange={handleExcelUpload} style={{ display: 'none' }} />
              </div>
            </div>

            {/* 功能按钮行 */}
            <div style={{ 
              display: 'flex', gap: '12px', alignItems: 'center',
              marginBottom: '12px', flexWrap: 'wrap'
            }}>
              <label style={{ 
                display: 'flex', alignItems: 'center', gap: '6px',
                fontSize: '13px', cursor: 'pointer'
              }}>
                <input type="checkbox" checked={excludeUnsubscribes}
                  onChange={(e) => setExcludeUnsubscribes(e.target.checked)}
                  style={{ width: '16px', height: '16px' }} />
                Exclude Unsubscribes
              </label>
              <button onClick={handleClearInvalidNumbers} style={{
                padding: '6px 14px', background: 'var(--app-surface)', border: '1px solid #ddd',
                borderRadius: '4px', cursor: 'pointer', fontSize: '13px'
              }}>Clear Invalid</button>
              <button onClick={() => setCountryCodeDialogOpen(true)} style={{
                padding: '6px 14px', background: 'var(--app-surface)', border: '1px solid #ddd',
                borderRadius: '4px', cursor: 'pointer', fontSize: '13px'
              }}>Country Code</button>
              <button onClick={handleRemoveDuplicates} style={{
                padding: '6px 14px', background: 'var(--app-surface)', border: '1px solid #ddd',
                borderRadius: '4px', cursor: 'pointer', fontSize: '13px'
              }}>Remove Duplicates</button>
              <button onClick={handleCleanDuplicateNames} style={{
                padding: '6px 14px', background: 'var(--app-warning)', border: '1px solid #ddd',
                borderRadius: '4px', cursor: 'pointer', fontSize: '13px', color: '#fff'
              }} title="清理 Name 和 Number 相同的数据">Clean Names</button>
              <button onClick={() => setContacts([])} style={{
                padding: '6px 14px', background: 'var(--app-surface)', border: '1px solid #ddd',
                borderRadius: '4px', cursor: 'pointer', fontSize: '13px'
              }}>Clear All</button>
            </div>

            {/* 联系人表格容器 */}
            <div style={{ 
              background: 'var(--app-surface)', border: '1px solid var(--app-border)', borderRadius: '4px',
              display: 'flex', flexDirection: 'column'
            }}>
              {/* 表头区域 - 固定不动 */}
              <div style={{ display: 'flex', borderBottom: '2px solid var(--app-border)', background: 'var(--app-surface-2)' }}>
                {/* 左侧固定列表头 */}
                <div style={{ flexShrink: 0, borderRight: '2px solid var(--app-border)' }}>
                  <table style={{ borderCollapse: 'collapse', fontSize: '13px', width: '320px' }}>
                  <thead>
                      <tr style={{ background: 'var(--app-surface-2)' }}>
                      <th style={{ padding: '12px 10px', textAlign: 'left', fontWeight: '600', color: 'var(--app-text)', width: '60px' }}>SN</th>
                      <th style={{ padding: '12px 10px', textAlign: 'left', fontWeight: '600', color: 'var(--app-text)', width: '120px' }}>Name</th>
                      <th style={{ padding: '12px 10px', textAlign: 'left', fontWeight: '600', color: 'var(--app-text)', width: '140px' }}>Number</th>
                    </tr>
                  </thead>
                  </table>
                </div>
                
                {/* Variable 列表头 - 固定不动 */}
                <div style={{ flex: 1, borderRight: '2px solid var(--app-border)', overflow: 'hidden' }}>
                  <div style={{ display: 'flex' }}>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(num => (
                      <div key={num} onClick={() => {
                        const variableText = `{{variable${num}}}`;
                        setMessageContent(prev => prev + variableText);
                      }} style={{ 
                        padding: '12px 10px', fontWeight: '600', color: 'var(--app-text)', 
                        minWidth: '120px', fontSize: '13px', cursor: 'pointer',
                        userSelect: 'none', transition: 'background 0.2s',
                        boxSizing: 'border-box'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'var(--app-surface-hover)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'var(--app-surface-2)'}
                      title={`Click to insert {{variable${num}}} into message`}>
                        Variable {num}
                      </div>
                    ))}
                  </div>
                </div>
                
                {/* Action 列表头 */}
                <div style={{ flexShrink: 0, width: '100px' }}>
                  <table style={{ borderCollapse: 'collapse', fontSize: '13px', width: '100px' }}>
                    <thead>
                      <tr style={{ background: 'var(--app-surface-2)' }}>
                        <th style={{ padding: '12px 10px', textAlign: 'left', fontWeight: '600', color: 'var(--app-text)', width: '100px' }}>Action</th>
                      </tr>
                    </thead>
                  </table>
                </div>
              </div>

              {/* 表格内容区域 */}
              <div style={{ display: 'flex' }}>
                {/* 左侧固定列：SN, Name, Number */}
                <div style={{ flexShrink: 0, borderRight: '2px solid var(--app-border)', background: 'var(--app-surface)' }}>
                  <table style={{ borderCollapse: 'collapse', fontSize: '13px', width: '320px' }}>
                  <tbody>
                    {currentContacts.length > 0 ? currentContacts.map((contact, idx) => {
                      const globalIndex = startIndex + idx;
                      return (
                        <tr key={globalIndex} style={{ 
                          borderBottom: '1px solid var(--app-border-light)',
                          background: idx % 2 === 0 ? 'var(--app-surface)' : 'var(--app-surface-2)'
                        }}>
                            <td style={{ padding: '10px', color: 'var(--app-text-secondary)', width: '60px' }}>{globalIndex + 1}</td>
                            <td style={{ padding: '10px', width: '120px' }}>
                              <input type="text" value={contact.name || ''}
                              onChange={(e) => handleEditContact(globalIndex, 'name', e.target.value)}
                                placeholder="-" style={{
                                  width: '100%', padding: '6px 8px', border: '1px solid var(--app-border)',
                                  borderRadius: '3px', fontSize: '13px',
                                  background: 'var(--app-surface)', color: 'var(--app-text)'
                                }} />
                          </td>
                            <td style={{ padding: '10px', width: '140px' }}>
                              <input type="text" value={contact.phone}
                              onChange={(e) => handleEditContact(globalIndex, 'phone', e.target.value)}
                                placeholder="Enter here" style={{
                                  width: '100%', padding: '6px 8px', border: '1px solid var(--app-border)',
                                  borderRadius: '3px', fontSize: '13px',
                                  color: 'var(--app-warning)', fontWeight: '500',
                                  background: 'var(--app-surface)'
                                }} />
                          </td>
                        </tr>
                      );
                    }) : null}
                  </tbody>
                </table>
              </div>

                {/* 中间可滚动区域：Variable 1-10 - 带滚动条 */}
                <div className="blaster-variables-scroll" style={{ 
                  flex: 1, overflowX: 'scroll', overflowY: 'hidden', borderRight: '2px solid var(--app-border)'
                }}>
                  <table style={{ borderCollapse: 'collapse', fontSize: '13px', width: '1200px' }}>
                  <tbody>
                    {currentContacts.length > 0 ? currentContacts.map((contact, idx) => {
                      const globalIndex = startIndex + idx;
                      return (
                        <tr key={globalIndex} style={{ 
                          borderBottom: '1px solid var(--app-border-light)',
                          background: idx % 2 === 0 ? 'var(--app-surface)' : 'var(--app-surface-2)'
                        }}>
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(num => (
                              <td key={num} style={{ padding: '10px', minWidth: '120px' }}>
                                <input type="text" value={contact[`variable${num}`]}
                                  onChange={(e) => handleEditContact(globalIndex, `variable${num}`, e.target.value)}
                                  placeholder="Enter here" style={{
                                    width: '100%', padding: '6px 8px', border: '1px solid var(--app-border)',
                                    borderRadius: '3px', fontSize: '13px',
                                    background: 'var(--app-surface)', color: 'var(--app-text)'
                                  }} />
                          </td>
                            ))}
                        </tr>
                      );
                    }) : null}
                  </tbody>
                </table>
              </div>

                {/* 右侧固定列：Action */}
                <div style={{ flexShrink: 0, background: 'var(--app-surface)' }}>
                  <table style={{ borderCollapse: 'collapse', fontSize: '13px', width: '100px' }}>
                  <tbody>
                    {currentContacts.length > 0 ? currentContacts.map((contact, idx) => {
                      const globalIndex = startIndex + idx;
                      return (
                        <tr key={globalIndex} style={{ 
                          borderBottom: '1px solid var(--app-border-light)',
                          background: idx % 2 === 0 ? 'var(--app-surface)' : 'var(--app-surface-2)'
                        }}>
                            <td style={{ padding: '10px', width: '100px' }}>
                              <button onClick={() => handleDeleteContact(globalIndex)} style={{
                                padding: '6px 12px', background: 'var(--app-surface)', color: 'var(--app-danger)',
                                border: '1px solid var(--app-danger)', borderRadius: '3px',
                                cursor: 'pointer', fontSize: '12px'
                              }}>Delete</button>
                          </td>
                        </tr>
                      );
                    }) : null}
                  </tbody>
                </table>
                </div>
              </div>
            </div>

            {/* 空状态提示 */}
            {currentContacts.length === 0 && (
              <div style={{
                padding: '40px', textAlign: 'center', color: 'var(--app-text-light)',
                background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                borderTop: 'none', borderRadius: '0 0 4px 4px'
              }}>
                No contacts yet. Click "Manual Import" or "Import" to add contacts.
              </div>
            )}

            {/* 分页 */}
            {totalPages > 1 && (
              <div style={{ 
                padding: '12px', background: 'var(--app-surface)', border: '1px solid #ddd',
                borderTop: 'none', borderRadius: '0 0 4px 4px',
                display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px'
              }}>
                <button onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1} style={{
                    padding: '6px 12px', background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                    borderRadius: '4px',
                    cursor: currentPage === 1 ? 'not-allowed' : 'pointer', color: 'var(--app-text)'
                  }}>&lt;</button>
                
                <button style={{
                  padding: '6px 12px', background: 'var(--app-info)', color: '#fff',
                  border: '1px solid var(--app-info)', borderRadius: '4px', fontWeight: '500'
                }}>{currentPage}</button>
                
                <button onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                  disabled={currentPage === totalPages} style={{
                    padding: '6px 12px', background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                    borderRadius: '4px',
                    cursor: currentPage === totalPages ? 'not-allowed' : 'pointer', color: 'var(--app-text)'
                  }}>&gt;</button>
              </div>
            )}
          </div>

          {/* Message 区域 - 根据messageType显示不同的布局 */}
          <div style={{ marginBottom: '20px', position: 'relative' }}>
            {(messageType === 'Text With Media' || messageType === 'Button With Media') ? (
              <div style={{ display: 'flex', gap: '16px' }}>
                {(messageType === 'Text With Media' || messageType === 'Button With Media') && (
                <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: 'var(--app-danger)' }}>* Message</label>
                  <div style={{ 
                    background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                    borderRadius: '4px', padding: '12px', position: 'relative'
                  }}>
                    {/* 工具栏 */}
                    <div style={{ 
                      display: 'flex', gap: '4px', marginBottom: '12px',
                      paddingBottom: '12px', borderBottom: '1px solid var(--app-border)',
                      flexWrap: 'wrap', alignItems: 'center'
                    }}>
                      <button type="button" onClick={() => setUseColumn(!useColumn)} style={{
                        padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                        borderRadius: '4px', cursor: 'pointer', fontSize: '12px', color: 'var(--app-text-secondary)',
                        display: 'flex', alignItems: 'center', gap: '4px', minWidth: '36px', height: '36px'
                      }}>
                        <span>☰</span> Use Column
                      </button>

                      <button type="button" onClick={() => setEmojiPickerOpen(!emojiPickerOpen)} title="Insert Emoji" style={{
                        padding: '6px 10px', background: emojiPickerOpen ? 'var(--app-surface-hover)' : 'var(--app-surface)',
                        border: '1px solid var(--app-border)', borderRadius: '4px', cursor: 'pointer',
                        fontSize: '16px', color: 'var(--app-text-secondary)', minWidth: '36px', height: '36px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}>😊</button>

                      <button type="button" onClick={() => insertMessageFormat('bold')} title="Bold" style={{
                        padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                        borderRadius: '4px', cursor: 'pointer', fontSize: '14px', fontWeight: 'bold',
                        color: 'var(--app-text)', minWidth: '36px', height: '36px', fontFamily: 'Arial, sans-serif'
                      }}>B</button>

                      <button type="button" onClick={() => insertMessageFormat('italic')} title="Italic" style={{
                        padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                        borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}>
                        <img src="../assets/icons/字体斜体.png" alt="Italic" style={{
                          width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7
                        }} onError={(e) => {
                          e.target.style.display = 'none';
                          const span = document.createElement('span');
                          span.textContent = 'I';
                          span.style.fontSize = '14px';
                          span.style.fontStyle = 'italic';
                          span.style.fontFamily = 'Georgia, serif';
                          e.target.parentElement.appendChild(span);
                        }} />
                      </button>

                      <button type="button" onClick={() => insertMessageFormat('strikethrough')} title="Strikethrough" style={{
                        padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                        borderRadius: '4px', cursor: 'pointer', fontSize: '14px', textDecoration: 'line-through',
                        color: 'var(--app-text)', minWidth: '36px', height: '36px', fontFamily: 'Arial, sans-serif'
                      }}>S</button>

                      <button type="button" onClick={() => insertMessageFormat('monospace')} title="Monospace" style={{
                        padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                        borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}>
                        <img src="../assets/icons/medium-B.png" alt="Monospace" style={{
                          width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7
                        }} onError={(e) => {
                          e.target.style.display = 'none';
                          const span = document.createElement('span');
                          span.textContent = 'M';
                          span.style.fontSize = '14px';
                          span.style.fontFamily = 'Courier New, monospace';
                          e.target.parentElement.appendChild(span);
                        }} />
                          </button>

                      <button type="button" onClick={() => insertMessageFormat('bullets')} title="Bulleted list" style={{
                        padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                        borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}>
                        <img src="../assets/icons/项目符号.png" alt="List" style={{
                          width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7
                        }} onError={(e) => {
                          e.target.style.display = 'none';
                          const span = document.createElement('span');
                          span.textContent = '☰';
                          span.style.fontSize = '16px';
                          e.target.parentElement.appendChild(span);
                        }} />
                        </button>

                      <button type="button" onClick={() => insertMessageFormat('quote')} title="Quote" style={{
                        padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                        borderRadius: '4px', cursor: 'pointer', fontSize: '16px', color: 'var(--app-text)',
                        minWidth: '36px', height: '36px'
                      }}>"</button>

                      <button type="button" onClick={() => insertMessageFormat('codeblock')} title="Inline code" style={{
                        padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                        borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}>
                        <img src="../assets/icons/terminal-box-line.png" alt="Code Block" style={{
                          width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7
                        }} onError={(e) => {
                          e.target.style.display = 'none';
                          const span = document.createElement('span');
                          span.textContent = '{}';
                          span.style.fontSize = '14px';
                          span.style.fontFamily = 'monospace';
                          e.target.parentElement.appendChild(span);
                        }} />
                            </button>

                      <button type="button" onClick={() => setSpintaxDialogOpen(true)} title="Add Spintax" style={{
                        padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                        borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}>
                        <img src="../assets/icons/刷新图标.png" alt="Add Spintax" style={{
                          width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7,
                          filter: 'var(--icon-filter, none)'
                        }} onError={(e) => {
                          e.target.style.display = 'none';
                          const span = document.createElement('span');
                          span.textContent = '{}';
                          span.style.fontSize = '16px';
                          e.target.parentElement.appendChild(span);
                        }} />
                              </button>
                        </div>

                    <textarea ref={messageTextareaRef} value={messageContent}
                      onChange={(e) => setMessageContent(e.target.value)}
                      placeholder="Message" style={{
                        width: '100%', minHeight: '200px', border: 'none',
                        fontSize: '14px', fontFamily: 'inherit', resize: 'vertical',
                        outline: 'none', color: 'var(--app-text)', background: 'var(--app-surface)'
                      }} />
                        </div>
                      </div>
                    )}

                <MediaSection 
                  messageType={messageType}
                  onShowCaptionDialog={() => setShowCaptionDialog(true)}
                  mediaUrl={mediaUrl}
                  onMediaUrlChange={setMediaUrl}
                  mediaFileName={mediaFileName}
                  onMediaFileNameChange={setMediaFileName}
                />
              </div>
            ) : (
              <>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: 'var(--app-danger)' }}>* Message</label>
                <div style={{ 
                  background: 'var(--app-surface)', border: '1px solid var(--app-border)',
                  borderRadius: '4px', padding: '12px', position: 'relative'
                }}>
                  {/* 工具栏 */}
                  <div style={{ 
                    display: 'flex', gap: '4px', marginBottom: '12px',
                    paddingBottom: '12px', borderBottom: '1px solid var(--app-border)',
                    flexWrap: 'wrap', alignItems: 'center'
                  }}>
                    <button type="button" onClick={() => setUseColumn(!useColumn)} style={{
                      padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
                      borderRadius: '4px', cursor: 'pointer', fontSize: '12px', color: 'var(--app-text-secondary)',
                      display: 'flex', alignItems: 'center', gap: '4px', minWidth: '36px', height: '36px'
                    }}>
                      <span>☰</span> Use Column
                    </button>

                    <button type="button" onClick={() => setEmojiPickerOpen(!emojiPickerOpen)} title="Insert Emoji" style={{
                      padding: '6px 10px', background: emojiPickerOpen ? 'var(--app-surface-hover)' : 'var(--app-surface)',
                      border: '1px solid var(--app-border-light)', borderRadius: '4px', cursor: 'pointer',
                      fontSize: '16px', color: 'var(--app-text-secondary)', minWidth: '36px', height: '36px',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>😊</button>

                    <button type="button" onClick={() => insertMessageFormat('bold')} title="Bold" style={{
                      padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
                      borderRadius: '4px', cursor: 'pointer', fontSize: '14px', fontWeight: 'bold',
                      color: 'var(--app-text)', minWidth: '36px', height: '36px', fontFamily: 'Arial, sans-serif'
                    }}>B</button>

                    <button type="button" onClick={() => insertMessageFormat('italic')} title="Italic" style={{
                      padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
                      borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      <img src="../assets/icons/字体斜体.png" alt="Italic" style={{
                        width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7
                      }} onError={(e) => {
                        e.target.style.display = 'none';
                        const span = document.createElement('span');
                        span.textContent = 'I';
                        span.style.fontSize = '14px';
                        span.style.fontStyle = 'italic';
                        span.style.fontFamily = 'Georgia, serif';
                        e.target.parentElement.appendChild(span);
                      }} />
                    </button>

                    <button type="button" onClick={() => insertMessageFormat('strikethrough')} title="Strikethrough" style={{
                      padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
                      borderRadius: '4px', cursor: 'pointer', fontSize: '14px', textDecoration: 'line-through',
                      color: 'var(--app-text)', minWidth: '36px', height: '36px', fontFamily: 'Arial, sans-serif'
                    }}>S</button>

                    <button type="button" onClick={() => insertMessageFormat('monospace')} title="Monospace" style={{
                      padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
                      borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      <img src="../assets/icons/medium-B.png" alt="Monospace" style={{
                        width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7
                      }} onError={(e) => {
                        e.target.style.display = 'none';
                        const span = document.createElement('span');
                        span.textContent = 'M';
                        span.style.fontSize = '14px';
                        span.style.fontFamily = 'Courier New, monospace';
                        e.target.parentElement.appendChild(span);
                      }} />
                    </button>

                    <button type="button" onClick={() => insertMessageFormat('bullets')} title="Bulleted list" style={{
                      padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
                      borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      <img src="../assets/icons/项目符号.png" alt="List" style={{
                        width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7
                      }} onError={(e) => {
                        e.target.style.display = 'none';
                        const span = document.createElement('span');
                        span.textContent = '☰';
                        span.style.fontSize = '16px';
                        e.target.parentElement.appendChild(span);
                      }} />
                    </button>

                    <button type="button" onClick={() => insertMessageFormat('quote')} title="Quote" style={{
                      padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
                      borderRadius: '4px', cursor: 'pointer', fontSize: '16px', color: 'var(--app-text)',
                      minWidth: '36px', height: '36px'
                    }}>"</button>

                    <button type="button" onClick={() => insertMessageFormat('codeblock')} title="Inline code" style={{
                      padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
                      borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      <img src="../assets/icons/terminal-box-line.png" alt="Code Block" style={{
                        width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7
                      }} onError={(e) => {
                        e.target.style.display = 'none';
                        const span = document.createElement('span');
                        span.textContent = '{}';
                        span.style.fontSize = '14px';
                        span.style.fontFamily = 'monospace';
                        e.target.parentElement.appendChild(span);
                      }} />
                    </button>

                    <button type="button" onClick={() => setSpintaxDialogOpen(true)} title="Add Spintax" style={{
                      padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
                      borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      <img src="../assets/icons/刷新图标.png" alt="Add Spintax" style={{
                        width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7,
                        filter: 'var(--icon-filter, none)'
                      }} onError={(e) => {
                        e.target.style.display = 'none';
                        const span = document.createElement('span');
                        span.textContent = '{}';
                        span.style.fontSize = '16px';
                        e.target.parentElement.appendChild(span);
                      }} />
                    </button>
                  </div>

                  <textarea ref={messageTextareaRef} value={messageContent}
                    onChange={(e) => setMessageContent(e.target.value)}
                    placeholder="Message" style={{
                      width: '100%', minHeight: '200px', border: 'none',
                      fontSize: '14px', fontFamily: 'inherit', resize: 'vertical',
                      outline: 'none', color: 'var(--app-text-light)', fontStyle: 'italic',
                      background: 'var(--app-surface)'
                    }} />
                </div>
              </>
            )}
          </div>

          {/* Buttons 区域 */}
          <ButtonsSection 
            messageType={messageType}
            footer={buttonFooter}
            onFooterChange={setButtonFooter}
            items={buttonItems}
            onAddItem={() => {
                    const newButton = {
                      id: Date.now(),
                      type: 'Quick Reply Button',
                      title: '',
                      phoneNumber: '',
                      url: ''
                    };
                    setButtonItems([...buttonItems, newButton]);
                  }}
            onRemoveItem={(id) => {
              setButtonItems(buttonItems.filter(item => item.id !== id));
            }}
            onUpdateItem={(id, field, value) => {
                            const updatedButtons = buttonItems.map(item =>
                item.id === id ? { ...item, [field]: value } : item
                            );
                            setButtonItems(updatedButtons);
                          }}
          />

          {/* List/Menu 区域 */}
          <ListMenuSection 
            messageType={messageType}
            menuTitle={listMenuTitle}
            onMenuTitleChange={setListMenuTitle}
            footer={listFooter}
            onFooterChange={setListFooter}
            buttonText={listButtonText}
            onButtonTextChange={setListButtonText}
            sectionTitle={listSectionTitle}
            onSectionTitleChange={setListSectionTitle}
            items={listMenuItems}
            onAddItem={() => {
              const newMenuItem = {
                id: Date.now(),
                title: '',
                description: ''
              };
              setListMenuItems([...listMenuItems, newMenuItem]);
            }}
            onRemoveItem={(id) => {
              const updatedItems = listMenuItems.filter(i => i.id !== id);
              setListMenuItems(updatedItems);
            }}
            onUpdateItem={(id, field, value) => {
              const updatedItems = listMenuItems.map(i =>
                i.id === id ? { ...i, [field]: value } : i
              );
              setListMenuItems(updatedItems);
            }}
          />

          {/* 底部：Campaign Name, Schedule Date 和按钮 */}
          <div style={{ 
            display: 'flex', gap: '16px', alignItems: 'flex-end', width: '100%'
          }}>
            <div style={{ flex: 1, minWidth: '200px' }}>
              <label style={{ 
                display: 'block', marginBottom: '8px', fontSize: '13px', 
                color: 'var(--app-danger)', height: '16px', lineHeight: '16px'
              }}>* Campaign Name</label>
              <input type="text" value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder="Campaign Name" style={{
                  width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)',
                  borderRadius: '4px', fontSize: '14px', height: '35px', boxSizing: 'border-box',
                  background: 'var(--app-surface)', color: 'var(--app-text)'
                }} />
            </div>

            {scheduleEnabled && (
              <div style={{ width: '386px', flexShrink: 0, position: 'relative' }}>
                <label style={{ 
                  display: 'block', marginBottom: '8px', fontSize: '13px', 
                  color: '#d9534f', height: '16px', lineHeight: '16px'
                }}>* Schedule Date</label>
                <input type="datetime-local" value={scheduleDateTime}
                  onChange={(e) => setScheduleDateTime(e.target.value)}
                  placeholder="年/月/日 --:--" style={{
                    width: '386px', height: '35px', padding: '8px 12px',
                    border: '1px solid var(--app-border)', borderRadius: '4px', fontSize: '14px',
                    boxSizing: 'border-box', verticalAlign: 'top',
                    background: 'var(--app-surface)', color: 'var(--app-text)'
                  }} />
                <div style={{
                  fontSize: '11px', color: '#6c757d', marginTop: '4px',
                  position: 'absolute', top: '100%', left: 0,
                  whiteSpace: 'nowrap', zIndex: 1
                }}>Choose date according to timezone: Asia/Kolkata</div>
              </div>
            )}

            <div style={{ width: 'auto', flexShrink: 0 }}>
              <label style={{ 
                display: 'block', marginBottom: '8px', fontSize: '13px', 
                color: 'var(--app-text)', height: '16px', lineHeight: '16px'
              }}>Schedule</label>
              <label style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                padding: '8px 16px', background: 'var(--app-surface-hover)', borderRadius: '20px',
                cursor: 'pointer', fontSize: '13px', height: '35px', boxSizing: 'border-box'
              }} onClick={() => setScheduleEnabled(!scheduleEnabled)}>
                <span>{scheduleEnabled ? 'Yes' : 'No'}</span>
                <div style={{
                  width: '40px', height: '20px',
                  background: scheduleEnabled ? '#00bcd4' : '#ccc',
                  borderRadius: '10px', position: 'relative', transition: 'background 0.3s'
                }}>
                  <div style={{
                    width: '18px', height: '18px', background: 'var(--app-surface)', borderRadius: '50%',
                    position: 'absolute', top: '1px',
                    left: scheduleEnabled ? '21px' : '1px', transition: 'left 0.3s'
                  }} />
                </div>
              </label>
            </div>

            <div style={{ flexShrink: 0 }}>
              <div style={{ height: '16px', marginBottom: '8px' }}></div>
              <button style={{
                padding: '8px 24px', background: 'var(--app-surface)', border: '1px solid #ddd',
                borderRadius: '4px', cursor: 'pointer', fontSize: '14px',
                whiteSpace: 'nowrap', height: '35px', boxSizing: 'border-box'
              }}>Preview</button>
            </div>

            <div style={{ flexShrink: 0 }}>
              <div style={{ height: '16px', marginBottom: '8px' }}></div>
              <button 
                onClick={handleSendNow}
                disabled={isSending}
                style={{
                  padding: '8px 24px', 
                  background: isSending ? '#ccc' : 'var(--app-info)', 
                  color: '#fff',
                  border: 'none', 
                  borderRadius: '4px', 
                  cursor: isSending ? 'not-allowed' : 'pointer',
                  fontSize: '14px', 
                  fontWeight: '500', 
                  whiteSpace: 'nowrap',
                  height: '35px', 
                  boxSizing: 'border-box'
                }}
              >
                {isSending ? '⏳ Sending...' : 'Send Now'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 所有对话框组件 */}
      <ManualImportDialog 
        show={manualImportOpen}
        onClose={() => setManualImportOpen(false)}
        onImport={(newContacts) => {
          setContacts([...contacts, ...newContacts]);
                  setManualImportOpen(false);
        }}
      />

      <ExcelImportWizard 
        show={excelImportStep >= 2}
        step={excelImportStep}
        sheetData={excelSheetData}
        headerRow={excelHeaderRow}
        columnMapping={excelColumnMapping}
        parsedContacts={parsedContacts}
        onSelectHeaderRow={(rowIdx) => {
          setExcelHeaderRow(rowIdx);
          setExcelImportStep(3);
        }}
        onColumnMappingChange={(fieldKey, value) => {
          setExcelColumnMapping({
                                ...excelColumnMapping,
            [fieldKey]: value
          });
        }}
        onMatchColumns={handleMatchColumns}
        onConfirm={handleConfirmImport}
        onCancel={() => {
                  setExcelImportStep(0);
                  setParsedContacts([]);
                }}
        onNext={() => setExcelImportStep(3)}
      />

      <CountryCodeDialog 
        show={countryCodeDialogOpen}
        onClose={() => setCountryCodeDialogOpen(false)}
        onApply={handleApplyCountryCode}
      />

      <ContactListDialog 
        show={createContactListOpen}
        onClose={() => setCreateContactListOpen(false)}
        onCreate={handleCreateContactList}
      />

      <EmojiPicker 
        show={emojiPickerOpen}
        onClose={() => setEmojiPickerOpen(false)}
        onSelectEmoji={(emoji) => {
          // 如果 Caption 对话框打开，插入到 Caption
          if (showCaptionDialog) {
            setMediaCaption(prev => prev + emoji);
          } else {
            // 否则插入到 Message
            setMessageContent(prev => prev + emoji);
          }
        }}
      />

      <CaptionDialog 
        show={showCaptionDialog}
        onClose={() => setShowCaptionDialog(false)}
        caption={mediaCaption}
        onCaptionChange={setMediaCaption}
        useColumn={captionUseColumn}
        onUseColumnChange={setCaptionUseColumn}
        withButton={captionWithButton}
        onWithButtonChange={setCaptionWithButton}
        footer={captionButtonFooter}
        onFooterChange={setCaptionButtonFooter}
        buttonItems={captionButtonItems}
        onAddButton={() => {
          const newId = Math.max(...captionButtonItems.map(b => b.id), 0) + 1;
          setCaptionButtonItems([...captionButtonItems, { id: newId, type: 'Quick Reply Button', title: '', phoneNumber: '', url: '' }]);
        }}
        onRemoveButton={(id) => {
          setCaptionButtonItems(captionButtonItems.filter(b => b.id !== id));
        }}
        onUpdateButton={(id, field, value) => {
          setCaptionButtonItems(captionButtonItems.map(b => 
            b.id === id ? { ...b, [field]: value } : b
          ));
        }}
        onOpenEmojiPicker={() => setEmojiPickerOpen(true)}
      />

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

      {/* 加载联系人列表对话框 */}
      {showLoadListDialog && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', zIndex: 10003
        }}>
          <div style={{
            background: 'var(--app-surface)', borderRadius: '8px', width: '600px',
            maxHeight: '70vh', display: 'flex', flexDirection: 'column',
            boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
          }}>
            {/* 标题栏 */}
            <div style={{
              padding: '16px 20px', borderBottom: '1px solid var(--app-border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: 'var(--app-text)' }}>
                Load Contact List
              </h3>
              <button onClick={() => setShowLoadListDialog(false)} style={{
                background: 'transparent', border: 'none', fontSize: '20px',
                color: 'var(--app-text-light)', cursor: 'pointer', padding: '0 4px', lineHeight: '1'
              }}>✕</button>
            </div>

            {/* 列表内容 */}
            <div style={{ flex: 1, overflow: 'auto', padding: '20px' }}>
              {savedContactLists.length === 0 ? (
                <div style={{ 
                  textAlign: 'center', padding: '40px 20px',
                  color: 'var(--app-text-secondary)'
                }}>
                  <div style={{ fontSize: '48px', marginBottom: '16px' }}>📋</div>
                  <div style={{ fontSize: '14px' }}>No saved contact lists</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {savedContactLists.map((list) => (
                    <div key={list.id} style={{
                      padding: '16px', border: '1px solid var(--app-border)',
                      borderRadius: '8px', background: 'var(--app-surface-2)',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                    }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ 
                          fontSize: '14px', fontWeight: '600', color: 'var(--app-text)',
                          marginBottom: '4px'
                        }}>
                          {list.name}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--app-text-secondary)' }}>
                          {list.contacts.length} contacts · {new Date(list.createdAt).toLocaleString('en-US')}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={async () => {
                          setContacts(list.contacts);
                          setShowLoadListDialog(false);
                          console.log(`[BlasterPanel] 已加载联系人列表 "${list.name}"，共 ${list.contacts.length} 个联系人`);
                        }} style={{
                          padding: '6px 16px', background: 'var(--app-info)', color: '#fff',
                          border: 'none', borderRadius: '4px', cursor: 'pointer',
                          fontSize: '13px', fontWeight: '500'
                        }}>Load</button>
                        <button onClick={async () => {
                          if (!confirm(`Are you sure you want to delete contact list "${list.name}"?`)) return;
                          try {
                            const result = await ipcRenderer.invoke('delete-contact-list', list.id);
                            if (result.success) {
                              const lists = await ipcRenderer.invoke('load-contact-lists');
                              setSavedContactLists(lists || []);
                              console.log(`[BlasterPanel] 联系人列表 "${list.name}" 已删除`);
                            } else {
                              console.error('[BlasterPanel] 删除失败:', result.message);
                            }
                          } catch (error) {
                            console.error('[BlasterPanel] 删除联系人列表失败:', error);
                          }
                        }} style={{
                          padding: '6px 16px', background: 'transparent',
                          color: 'var(--app-danger)', border: '1px solid var(--app-danger)',
                          borderRadius: '4px', cursor: 'pointer', fontSize: '13px'
                        }}>Delete</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

window.BlasterPanel = BlasterPanel;
