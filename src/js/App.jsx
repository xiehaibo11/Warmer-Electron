/**
 * 主应用组件
 * 功能：整合四个区域的布局和状态管理
 */

const { useState, useEffect, useRef, useCallback } = React;

function App() {
  const { ipcRenderer } = (() => { try { return window.require('electron'); } catch(e) { return { invoke: async () => ({ success: false }), on: () => {}, send: () => {} }; } })();
  // ========== 状态管理 ==========
  const [accounts, setAccounts] = useState([]); // 账号列表
  const [selectedAccount, setSelectedAccount] = useState(null); // 当前选中的账号
  const [settings, setSettings] = useState({
    minInterval: 120,
    maxInterval: 180,
    duration: '09:30-20:30',
    templates: [],
    selectedTemplateIndex: null
  }); // 养号设置
  const [isRunning, setIsRunning] = useState(false); // 养号运行状态
  const [stats, setStats] = useState([]); // 统计数据
  const [currentModule, setCurrentModule] = useState('smart-engagement'); // 当前功能模块
  const [isSettingsOpen, setIsSettingsOpen] = useState(false); // 设置面板打开状态（浮层模式）
  
  // 对话框状态
  const [inputDialog, setInputDialog] = useState({ isOpen: false, title: '', placeholder: '', onConfirm: null });
  const [confirmDialog, setConfirmDialog] = useState({ isOpen: false, title: '', message: '', onConfirm: null });
  // 中心专业版实时报告面板
  const [reportCenterVisible, setReportCenterVisible] = useState(false);
  const [reportCenterRows, setReportCenterRows] = useState([]);
  const reportCenterHandlerRef = useRef(null);
  const [countdownSec, setCountdownSec] = useState(0);
  const [durationCountdownSec, setDurationCountdownSec] = useState(0);
  const reportCountdownTimerRef = useRef(null);
  // 运行状态引用，供倒计时闭包读取最新状态
  const isRunningRef = useRef(false);
  // 自动启停调度定时器
  const scheduleStartTimerRef = useRef(null);
  const scheduleStopTimerRef = useRef(null);
  const scheduleCountdownTimerRef = useRef(null);
  // 调度状态防抖与去重标记
  const scheduledStartTsRef = useRef(null);
  const scheduledEndTsRef = useRef(null);
  const schedulingInFlightRef = useRef(false);
  // 账号选择弹窗状态
  const [accountSelectOpen, setAccountSelectOpen] = useState(false);
  const [accountSelectCheckedIds, setAccountSelectCheckedIds] = useState([]);
  // ✅ 从 Campaign Report 添加到 Blaster 的联系人
  const [contactsToAddToBlaster, setContactsToAddToBlaster] = useState([]);
  
  // 群发实时报告面板状态
  const [blasterReportVisible, setBlasterReportVisible] = useState(false);
  const [blasterStatus, setBlasterStatus] = useState({
    status: 'idle',
    message: '',
    totalSent: 0,
    progress: 0,
    currentAccount: '',
    currentContact: '',
    accountStats: {}
  });

  // 关闭中心报告窗：运行中则先停止养号，否则直接关闭
  const handleCloseReportCenter = async () => {
    try {
      if (isRunning) {
        await handleToggleWarming(); // 调用停止逻辑（会同步取消订阅并隐藏面板）
      } else {
        setReportCenterVisible(false);
      }
    } catch (e) {
      console.error('关闭报告窗时异常:', e);
    }
  };
  
  // 养号管理器
  const warmerRef = useRef(window.WarmerManager ? new window.WarmerManager() : null);
  
  // 绑定到设置面板的导入手机号处理函数（通过 window.App 暴露）
  const handleImportPhones = () => {
    setInputDialog({
      isOpen: true,
      title: '导入手机号（请输入 .xlsx 文件路径）',
      placeholder: '例如：C:/Users/xxx/Desktop/phones.xlsx',
      onConfirm: async (filePath) => {
        setInputDialog({ isOpen: false, title: '', placeholder: '', onConfirm: null });
        if (!filePath || !filePath.trim()) return;
        try {
          const result = await ipcRenderer.invoke('import-phone-numbers', filePath.trim());
          if (result.success) {
            alert(`已导入 ${result.importedCount} 个手机号，并更新 ${result.accounts.length} 个账号`);
            loadAccounts();
          } else {
            alert(`导入失败：${result.message}`);
          }
        } catch (e) {
          alert(`导入出错：${e.message}`);
        }
      }
    });
  };

  // ✅ 处理从 Campaign Report 添加联系人到 Blaster
  const handleAddContactsToBlaster = useCallback((contacts) => {
    console.log(`[App] 从 Campaign Report 添加 ${contacts.length} 个联系人到 Blaster:`, contacts);
    
    // ✅ 保存联系人数据
    setContactsToAddToBlaster(contacts);
    
    // ✅ 切换到 Blaster 模块
    setCurrentModule('blaster');
    setIsSettingsOpen(true);
  }, []);
  
  useEffect(() => {
    // 切换模块的方法
    const switchModule = (moduleName) => {
      console.log(`[App] 切换模块到: ${moduleName}`);
      setCurrentModule(moduleName);
      setIsSettingsOpen(true); // 打开面板
    };
    
    window.App = { loadAccounts, handleImportPhones, switchModule, handleAddContactsToBlaster };
    
    // 监听群发状态更新
    if (ipcRenderer) {
      const handleBlasterStatus = (event, data) => {
        console.log('[App] 收到群发状态更新:', data);
        setBlasterStatus(data);
        
        // 自动显示报告面板（首次发送时或运行中）
        if ((data.status === 'running' || data.status === 'resting' || data.status === 'waiting') && !blasterReportVisible) {
          console.log('[App] 自动显示群发报告面板');
          setBlasterReportVisible(true);
        }
        
        // 完成或错误时保持显示（不自动隐藏，让用户手动关闭）
        if (data.status === 'completed') {
          console.log('[App] 群发完成，保持报告面板显示');
          // 不自动隐藏，让用户查看最终结果
        }
        
        if (data.status === 'error') {
          console.log('[App] 群发错误:', data.message);
          // 错误时也保持显示，让用户查看错误信息
        }
      };
      
      ipcRenderer.on('blaster-status', handleBlasterStatus);
      
      return () => {
        ipcRenderer.removeListener('blaster-status', handleBlasterStatus);
      };
    }
  }, [blasterReportVisible]);

  // 同步运行状态到 ref，避免倒计时闭包使用过期状态
  useEffect(() => {
    isRunningRef.current = isRunning;
  }, [isRunning]);

  // 统一的倒计时：优先显示消息间隔（nextActionAt），否则在自动模式下显示到开始/结束
  const startUnifiedCountdown = () => {
    try { if (reportCountdownTimerRef.current) { clearInterval(reportCountdownTimerRef.current); reportCountdownTimerRef.current = null; } } catch(_){}
    try { if (scheduleCountdownTimerRef.current) { clearInterval(scheduleCountdownTimerRef.current); scheduleCountdownTimerRef.current = null; } } catch(_){}
    const update = () => {
      try {
        const running = !!(warmerRef.current && warmerRef.current.isRunning);
        if (running) {
          const ts = warmerRef.current?.nextActionAt || 0;
          const diff = Math.max(0, Math.ceil((ts - Date.now()) / 1000));
          setCountdownSec(Number.isFinite(diff) ? diff : 0);
          // 养号时长倒计时：仅在时长模式启用且有会话起点时显示
          try {
            const wm = warmerRef.current;
            const durationEnabled = !!(wm && wm.durationModeEnabled);
            const limitSec = Math.max(0, Math.floor(Number(wm && wm.durationSeconds)));
            if (durationEnabled && wm && wm.sessionStartEpoch && limitSec > 0) {
              const elapsed = Math.max(0, Math.floor((Date.now() - wm.sessionStartEpoch) / 1000));
              const remain = Math.max(0, limitSec - elapsed);
              setDurationCountdownSec(Number.isFinite(remain) ? remain : 0);
            } else {
              setDurationCountdownSec(0);
            }
          } catch(_) { setDurationCountdownSec(0); }
          return;
        }
        if (settings && settings.autoScheduleEnabled) {
          const { startAt, endAt } = computeNextSchedule(settings.duration, new Date());
          const now = Date.now();
          const target = now < startAt.getTime() ? startAt.getTime() : endAt.getTime();
          const diff = Math.max(0, Math.ceil((target - now) / 1000));
          setCountdownSec(Number.isFinite(diff) ? diff : 0);
          // 非运行状态下不显示时长倒计时
          setDurationCountdownSec(0);
          return;
        }
        setCountdownSec(0);
        setDurationCountdownSec(0);
      } catch(_) {
        setCountdownSec(0);
        setDurationCountdownSec(0);
      }
    };
    update();
    scheduleCountdownTimerRef.current = setInterval(update, 1000);
  };

  // 当关闭自动调度时，清理所有调度定时器
  useEffect(() => {
    if (!settings.autoScheduleEnabled) {
      clearScheduleTimers();
    }
  }, [settings.autoScheduleEnabled]);

  // 修改运行时段后，若当前已开启自动调度（或正在运行），重新安排下一次开始/停止
  useEffect(() => {
    if (settings.autoScheduleEnabled && (scheduleStartTimerRef.current || scheduleStopTimerRef.current || isRunning)) {
      const ids = settings.lastSelectedAccountIds || accountSelectCheckedIds;
      if (ids && ids.length > 0) {
        scheduleAutoStartStop(ids);
      }
    }
  }, [settings.duration]);

  // ========== 初始化加载 ==========
  useEffect(() => {
    loadAccounts();
    loadSettings();
    
    // 初始化养号管理器（若尚未实例化）
    if (!warmerRef.current && window.WarmerManager) {
      warmerRef.current = new window.WarmerManager();
      console.log(' 养号管理器已初始化（useEffect fallback）');
    } else if (warmerRef.current) {
      console.log(' 养号管理器已就绪');
    }
    
    // 优化：防抖处理，避免频繁重新加载账号列表
    let updateDebounceTimer = null;
    const debouncedLoadAccounts = () => {
      if (updateDebounceTimer) {
        clearTimeout(updateDebounceTimer);
      }
      updateDebounceTimer = setTimeout(() => {
        loadAccounts();
        updateDebounceTimer = null;
      }, 500); // 500ms 内的多次更新合并为一次
    };
    
    // 监听账号手机号自动更新
    const handlePhoneUpdate = (event, data) => {
      console.log('手机号更新:', data.accountId);
      debouncedLoadAccounts();
    };
    
    // 监听账号头像自动更新
    const handleAvatarUpdate = (event, data) => {
      console.log('头像更新:', data.accountId);
      debouncedLoadAccounts();
    };
    
    // 监听账号状态更新
    const handleStatusUpdate = (event, data) => {
      console.log('状态更新:', data.accountId, '->', data.status);
      debouncedLoadAccounts();
    };
    
    // 监听账号删除通知
    const handleAccountDeleted = (event, data) => {
      console.log('账号删除:', data.accountId);
      // 如果删除的是当前选中的账号，清除选中状态
      if (selectedAccount?.id === data.accountId) {
        setSelectedAccount(null);
      }
      // 强制立即重新加载账号列表（删除操作不防抖）
      loadAccounts();
    };
    
    ipcRenderer.on('account-phone-updated', handlePhoneUpdate);
    ipcRenderer.on('account-avatar-updated', handleAvatarUpdate);
    ipcRenderer.on('account-status-updated', handleStatusUpdate);
    ipcRenderer.on('account-deleted', handleAccountDeleted);
    
    return () => {
      ipcRenderer.removeListener('account-phone-updated', handlePhoneUpdate);
      ipcRenderer.removeListener('account-avatar-updated', handleAvatarUpdate);
      ipcRenderer.removeListener('account-status-updated', handleStatusUpdate);
      ipcRenderer.removeListener('account-deleted', handleAccountDeleted);
    };
  }, [selectedAccount]);

  /**
   * 加载账号列表
   */
  const loadAccounts = async () => {
    const result = await ipcRenderer.invoke('get-accounts');
    setAccounts(result);
  };

  /**
   * 加载设置
   * ✅ 优化 3: 使用 SettingsManager 缓存机制
   * 🔧 修复：只提取 settings.settings 部分，确保模版数据正确加载
   */
  const loadSettings = async () => {
    const result = await window.settingsManager.getSettings();
    // 🔧 修复：result 包含 {accounts: [], settings: {...}}，我们只需要 settings 部分
    setSettings(result.settings || result);
  };

  // 打开账号选择弹窗（默认全选）
  const openAccountSelectionDialog = () => {
    try {
      const allIds = (accounts || []).map(acc => String(acc.id));
      setAccountSelectCheckedIds(allIds);
      setAccountSelectOpen(true);
    } catch (e) {
      setAccountSelectCheckedIds([]);
      setAccountSelectOpen(true);
    }
  };

  // 勾选/取消勾选单个账号
  const toggleAccountChecked = (id) => {
    const sid = String(id);
    setAccountSelectCheckedIds(prev => {
      const set = new Set(prev);
      if (set.has(sid)) set.delete(sid); else set.add(sid);
      return Array.from(set);
    });
  };

  // 全选/取消全选
  const handleSelectAll = () => {
    setAccountSelectCheckedIds((accounts || []).map(acc => String(acc.id)));
  };
  const handleUnselectAll = () => {
    setAccountSelectCheckedIds([]);
  };

  // 确认选择：打开报告窗，但不启动养号
  const confirmAccountSelection = async () => {
    if (!warmerRef.current) {
      alert('养号管理器未初始化，请刷新页面重试');
      return;
    }
    if (!accountSelectCheckedIds || accountSelectCheckedIds.length === 0) {
      alert('请至少选择一个账号参与养号');
      return;
    }
    try {
      const currentWebviewMap = warmerRef.current.webviewMap || new Map();
      await warmerRef.current.init(accounts, settings, currentWebviewMap);
      warmerRef.current.setAllowedAccountIds(accountSelectCheckedIds);
      // 记住本次参与账号，用于自动养号每日复用
      try {
        const ns = { ...settings, lastSelectedAccountIds: accountSelectCheckedIds };
        const res = await ipcRenderer.invoke('save-settings', ns);
        if (res && res.success) { setSettings(ns); }
      } catch(_) {}
      // 预置报告历史并显示窗口
      try {
        const existing = (warmerRef.current.reportLogs || []).slice().reverse();
        setReportCenterRows(existing);
      } catch (_) { setReportCenterRows([]); }
      setReportCenterVisible(true);
      // 订阅报告（启动后会实时更新）
      if (!reportCenterHandlerRef.current) {
        reportCenterHandlerRef.current = (entry) => {
          setReportCenterRows(prev => [entry, ...prev].slice(0, 1000));
        };
        try { warmerRef.current.onReport(reportCenterHandlerRef.current); } catch(_) {}
      }
      // 启停模式下：统一启动倒计时，运行中显示消息间隔；未运行显示到开始/结束
      try {
        if (settings && settings.autoScheduleEnabled) {
          startUnifiedCountdown();
        }
      } catch(_) {}
    } finally {
      setAccountSelectOpen(false);
      if (window.__warmingStartGuard) window.__warmingStartGuard.inProgress = false;
    }
  };

  // 计算下一次开始/结束时间（支持跨午夜），以及当前是否处于时段内
  const computeNextSchedule = (durationStr, baseNow = new Date()) => {
    const toHalf = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFF10 + 0x30));
    const normalized = toHalf(String(durationStr || '').replace(/\s+/g, '').replace(/[\uFF1A]/g, ':').replace(/[\u2013\u2014\uFF0D]/g, '-'));
    const [startStr, endStr] = (normalized.split('-').map(s => s.trim()).length === 2)
      ? normalized.split('-').map(s => s.trim())
      : ['00:00', '23:59'];
    const parseMinutes = (t) => { const [hStr, mStr] = String(t).split(':'); const h = parseInt(hStr,10); const m = parseInt(mStr,10); return (Number.isNaN(h)||Number.isNaN(m))?0:(h*60+m); };
    const sm = parseMinutes(startStr);
    const em = parseMinutes(endStr);
    const now = baseNow;
    const cur = now.getHours()*60 + now.getMinutes();
    const makeDateAt = (date, minutes) => { const d = new Date(date); d.setHours(Math.floor(minutes/60), minutes%60, 0, 0); return d; };
    const plusDays = (date, days) => { const d = new Date(date); d.setDate(d.getDate()+days); return d; };
    if (sm <= em) {
      if (cur < sm) {
        return { startAt: makeDateAt(now, sm), endAt: makeDateAt(now, em), inWindow: false };
      } else if (cur <= em) {
        return { startAt: now, endAt: makeDateAt(now, em), inWindow: true };
      } else {
        const tmr = plusDays(now, 1);
        return { startAt: makeDateAt(tmr, sm), endAt: makeDateAt(tmr, em), inWindow: false };
      }
    } else {
      // 跨午夜：如 21:00-04:00
      const endOfDay = makeDateAt(now, 23*60+59);
      if (cur >= sm) {
        // 当天晚上，结束是明天的 em
        const tomorrow = plusDays(now, 1);
        return { startAt: now, endAt: makeDateAt(tomorrow, em), inWindow: true };
      } else if (cur <= em) {
        // 凌晨仍在窗口内，今天的 em 结束
        return { startAt: now, endAt: makeDateAt(now, em), inWindow: true };
      } else {
        // 白天，下一次是今天的 sm 开始，明天的 em 结束
        const tomorrow = plusDays(now, 1);
        return { startAt: makeDateAt(now, sm), endAt: makeDateAt(tomorrow, em), inWindow: false };
      }
    }
  };

  const clearScheduleTimers = () => {
    try { if (scheduleStartTimerRef.current) { clearTimeout(scheduleStartTimerRef.current); scheduleStartTimerRef.current = null; } } catch(_){}
    try { if (scheduleStopTimerRef.current) { clearTimeout(scheduleStopTimerRef.current); scheduleStopTimerRef.current = null; } } catch(_){}
    try { if (scheduleCountdownTimerRef.current) { clearInterval(scheduleCountdownTimerRef.current); scheduleCountdownTimerRef.current = null; } } catch(_){}
    // 同步清理已记录的调度窗口
    scheduledStartTsRef.current = null;
    scheduledEndTsRef.current = null;
  };

  const scheduleAutoStartStop = async (selectedIds, baseNow) => {
    // 防重复进入，避免短时间内多次调用导致频繁初始化与 UI 抖动
    if (schedulingInFlightRef.current) {
      console.log(' 自动调度正在处理中，忽略重复调用');
      return;
    }
    schedulingInFlightRef.current = true;
    if (!warmerRef.current) { alert('养号管理器未初始化'); return; }
    const ids = (selectedIds && selectedIds.length>0) ? selectedIds : (settings.lastSelectedAccountIds || []);
    if (!ids || ids.length === 0) { alert('未设置参与账号'); return; }
    clearScheduleTimers();
    // 避免反复 init 导致 WebView 重载与界面闪烁：仅在未初始化时进行
    try {
      const currentWebviewMap = warmerRef.current.webviewMap || new Map();
      const needInit = !warmerRef.current.accounts || warmerRef.current.accounts.length === 0;
      if (needInit) {
        await warmerRef.current.init(accounts, settings, currentWebviewMap);
      } else {
        // 更新设置引用并刷新有效账号（轻量操作，不重载 WebView）
        warmerRef.current.settings = settings;
        if (typeof warmerRef.current.updateValidAccounts === 'function') {
          try { warmerRef.current.updateValidAccounts(); } catch(_) {}
        }
      }
    } catch (e) {
      console.warn('自动调度初始化轻量更新失败：', e);
    }
    warmerRef.current.setAllowedAccountIds(ids);
    const { startAt, endAt, inWindow } = computeNextSchedule(settings.duration, baseNow || new Date());
    const nowTs = Date.now();
    const startTs = startAt.getTime();
    const endTs = endAt.getTime();

    // 若已安排相同窗口，避免重复调度，仅确保倒计时运行
    if (scheduledStartTsRef.current === startTs && scheduledEndTsRef.current === endTs) {
      if (!scheduleCountdownTimerRef.current) {
        startUnifiedCountdown();
      }
      schedulingInFlightRef.current = false;
      return;
    }

    // 显示倒计时到下一次动作
    if (reportCountdownTimerRef.current) { clearInterval(reportCountdownTimerRef.current); reportCountdownTimerRef.current = null; }
    if (scheduleCountdownTimerRef.current) { clearInterval(scheduleCountdownTimerRef.current); scheduleCountdownTimerRef.current = null; }
    startUnifiedCountdown();

    if (inWindow) {
      // 立即开始，直到 endAt 自动停止（自动模式下不清空报告面板与日志）
      try {
        await warmerRef.current.start();
        setIsRunning(true);
      } catch(e) {
        alert(`启动失败：${e.message}`);
        schedulingInFlightRef.current = false;
        return;
      }
    } else {
      // 等待开始时间自动启动
      const waitMs = Math.max(0, startTs - nowTs);
      scheduleStartTimerRef.current = setTimeout(async () => {
        try {
          // 自动模式：不清空报告面板与日志，像暂停后继续
          await warmerRef.current.start();
          setIsRunning(true);
        } catch(e) {
          alert(`启动失败：${e.message}`);
        }
      }, waitMs);
      alert(`已设置自动养号：将在 ${startAt.toLocaleTimeString('zh-CN',{hour12:false})} 自动开始，并在 ${endAt.toLocaleTimeString('zh-CN',{hour12:false})} 自动结束`);
    }

    // 安排自动停止
    const stopMs = Math.max(0, endTs - Date.now());
    scheduleStopTimerRef.current = setTimeout(async () => {
      try {
        if (warmerRef.current && warmerRef.current.isRunning) {
          const report = await warmerRef.current.stop();
          setIsRunning(false);
          // 可选择保留报告窗，当前不关闭以便查看
          const finalStats = warmerRef.current.getStats();
          setStats(finalStats);
        }
      } catch(e) {
        console.warn('自动停止失败：', e);
      }
      // 下一天继续调度
      if (settings.autoScheduleEnabled) {
        const nextBase = new Date(endAt.getTime() + 1000);
        scheduleAutoStartStop(ids, nextBase);
      }
    }, stopMs);

    // 记录当前调度窗口，避免重复安排
    scheduledStartTsRef.current = startTs;
    scheduledEndTsRef.current = endTs;
    schedulingInFlightRef.current = false;
  };

  // 在报告窗左下角的"开始养号"按钮真正启动
  const handleStartFromReportCenter = async () => {
    if (!warmerRef.current) {
      alert('养号管理器未初始化，请刷新页面重试');
      return;
    }
    if (isRunning) return;
    if ((accounts || []).length === 0) {
      alert('请先添加账号');
      return;
    }
    const registeredWebviews = warmerRef.current.webviewMap?.size || 0;
    if (registeredWebviews === 0) {
      alert('没有可用的 WebView，确保至少一个账号已登录并加载完成');
      return;
    }
    if (!accountSelectCheckedIds || accountSelectCheckedIds.length === 0) {
      alert('未选择参与账号');
      return;
    }
    try {
      // 自动模式：不清空报告面板与历史日志；手动模式下清空
      warmerRef.current.setAllowedAccountIds(accountSelectCheckedIds);
      if (settings && settings.autoScheduleEnabled) {
        // 自动按时段启停：不一定立即启动，按照时段调度
        await scheduleAutoStartStop(accountSelectCheckedIds);
      } else {
        try { warmerRef.current.clearReportLogs(); } catch(_) {}
        setReportCenterRows([]);
        await warmerRef.current.start();
        setIsRunning(true);
      }
      // 倒计时：统一维护（运行中显示消息间隔）
      startUnifiedCountdown();
      // 定期统计
      const statsInterval = setInterval(() => {
        if (warmerRef.current && warmerRef.current.isRunning) {
          const currentStats = warmerRef.current.getStats();
          setStats(currentStats);
        } else {
          clearInterval(statsInterval);
        }
      }, 5000);
      console.log(' 养号已启动或已安排（报告面板）');
    } catch (e) {
      alert(`启动失败：${e.message}`);
    }
  };

  /**
   * 添加账号
   */
  const handleAddAccount = () => {
    setInputDialog({
      isOpen: true,
      title: '添加账号',
      placeholder: '请输入账号名称',
      onConfirm: async (accountName) => {
        setInputDialog({ ...inputDialog, isOpen: false });
        
        if (!accountName || accountName.trim() === '') {
          return;
        }

        const result = await ipcRenderer.invoke('add-account', accountName.trim());
        if (result.success) {
          loadAccounts();
        } else {
          alert(result.message);
        }
      }
    });
  };

  /**
   * 删除账号
   */
  const handleDeleteAccount = (accountId) => {
    const accountToDelete = accounts.find(acc => acc.id === accountId);
    console.log(` 准备删除账号: ${accountToDelete?.name} (ID: ${accountId})`);
    
    setConfirmDialog({
      isOpen: true,
      title: '删除账号',
      message: '确定要删除该账号吗？',
      onConfirm: async () => {
        setConfirmDialog({ ...confirmDialog, isOpen: false });
        
        console.log(` 开始删除账号: ${accountId}`);
        const result = await ipcRenderer.invoke('delete-account', accountId);
        console.log(` 删除结果:`, result);
        
        if (result.success) {
          console.log(` 账号删除成功，开始清理UI状态`);
          
          // 立即清除选中状态
          if (selectedAccount?.id === accountId) {
            console.log(` 清除选中账号: ${accountId}`);
            setSelectedAccount(null);
          }
          
          // 立即从本地状态中移除该账号（不等待重新加载）
          setAccounts(prev => {
            const filtered = prev.filter(acc => acc.id !== accountId);
            console.log(` 账号列表已更新: ${prev.length} -> ${filtered.length}`);
            return filtered;
          });
          
          // 再次重新加载以确保同步
          setTimeout(() => {
            console.log(` 延迟重新加载账号列表`);
            loadAccounts();
          }, 100);
          
          console.log(` 账号 ${accountId} 删除完成`);
        } else {
          alert(result.message);
        }
      }
    });
  };

  /**
   * 清空所有账号
   */
  const handleClearAccounts = () => {
    setConfirmDialog({
      isOpen: true,
      title: '清空账号',
      message: '确定要清空所有账号吗？此操作不可恢复！',
      onConfirm: async () => {
        setConfirmDialog({ ...confirmDialog, isOpen: false });
        
        const result = await ipcRenderer.invoke('clear-accounts');
        if (result.success) {
          setAccounts([]);
          setSelectedAccount(null);
        } else {
          alert(result.message);
        }
      }
    });
  };

  /**
   * 选择账号
   */
  const handleSelectAccount = (account) => {
    console.log('[App] 选择账号:', account.name);
    
    // 🔥 防止在群发过程中误切换账号（会关闭报告面板）
    if (blasterStatus && blasterStatus.status === 'running') {
      console.log('[App] ⚠️ 群发正在进行中，不建议切换账号（会关闭报告面板）');
      // 仍然允许切换，但给出警告
      const confirmSwitch = confirm('群发正在进行中，切换账号会关闭报告面板。是否继续？');
      if (!confirmSwitch) {
        return;  // 取消切换
      }
    }
    
    setSelectedAccount(account);
    // 点击账号时，关闭当前打开的面板（如果有）
    // 这样用户可以看到 ChatArea 中的 WhatsApp Web
    if (isSettingsOpen) {
      console.log('[App] 关闭已打开的面板，以显示 ChatArea');
      setIsSettingsOpen(false);
    }
  };

  /**
   * 保存设置
   */
  const handleSaveSettings = async (newSettings) => {
    const result = await ipcRenderer.invoke('save-settings', newSettings);
    if (result.success) {
      setSettings(newSettings);
    } else {
      alert(result.message);
    }
  };

  /**
   * 开始/停止养号
   */
  const handleToggleWarming = async () => {
    if (!warmerRef.current) {
      alert('养号管理器未初始化，请刷新页面重试');
      return;
    }
    
    if (!isRunning) {
      console.log('\n ========== 启动养号检查 ==========');
      // 防重复启动保护：避免二次启动或组件重渲染造成的重复触发
      if (!window.__warmingStartGuard) {
        window.__warmingStartGuard = { inProgress: false, shownSuccess: false };
      }
      if (window.__warmingStartGuard.inProgress) {
        console.warn(' 启动正在进行中，忽略重复触发');
        return;
      }
      window.__warmingStartGuard.inProgress = true;
      
      // 检查是否有账号
      if (accounts.length === 0) {
        alert('请先添加账号\n\n点击左侧的 "添加账号" 按钮');
        return;
      }
      console.log(` 账号总数: ${accounts.length}`);
      
      // 检查是否有在线账号
      const onlineAccounts = accounts.filter(acc => acc.status === 'online');
      if (onlineAccounts.length === 0) {
        alert('请先登录至少一个账号\n\n1. 点击左侧账号列表中的账号\n2. 扫描二维码登录 WhatsApp Web\n3. 确保账号状态显示为 "在线"');
        return;
      }
      console.log(` 在线账号: ${onlineAccounts.length} 个`);
      
      // 检查 WebView 注册状态
      const registeredWebviews = warmerRef.current.webviewMap?.size || 0;
      console.log(` 已注册 WebView: ${registeredWebviews} 个`);
      
      if (registeredWebviews === 0) {
        alert('没有可用的 WebView\n\n请确保：\n1. 至少有一个账号已登录\n2. WebView 已完全加载\n3. 稍等片刻让系统完成初始化');
        return;
      }
      
      // 移除手机号自动检测要求：用户可通过 Accounts 页导入
      // ========================================================
      
      // 改为弹出账号选择弹窗，不立即启动
      openAccountSelectionDialog();
      window.__warmingStartGuard.inProgress = false;
    } else {
      // 停止养号
      console.log('\n ========== 停止养号 ==========');
      
      try {
        const report = await warmerRef.current.stop();
        setIsRunning(false);
        // 关闭自动调度定时器（若开启）
        clearScheduleTimers();
        // 停止时重置启动防护标志
        if (window.__warmingStartGuard) {
          window.__warmingStartGuard.inProgress = false;
          window.__warmingStartGuard.shownSuccess = false;
        }
        // 取消订阅并隐藏中心报告面板
        try {
          if (reportCenterHandlerRef.current && warmerRef.current) {
            warmerRef.current.offReport(reportCenterHandlerRef.current);
            reportCenterHandlerRef.current = null;
          }
        } catch(_) {}
        setReportCenterVisible(false);
        // 清理倒计时
        try {
          if (reportCountdownTimerRef.current) {
            clearInterval(reportCountdownTimerRef.current);
            reportCountdownTimerRef.current = null;
          }
          setCountdownSec(0);
        } catch(_) {}
        
        // 更新最终统计
        const finalStats = warmerRef.current.getStats();
        setStats(finalStats);
        
        // 计算运行统计
        const totalSent = finalStats.reduce((sum, stat) => sum + stat.sent, 0);
        const totalReceived = finalStats.reduce((sum, stat) => sum + stat.received, 0);
        const runDuration = report?.duration ? Math.round(report.duration) : 0;
        
        console.log(' 养号已停止');
        console.log('========================================\n');
        
        // 显示停止成功提示
        alert(`养号已成功停止！\n\n本次运行统计：\n运行时长：${runDuration} 分钟\n发送消息：${totalSent} 条\n接收消息：${totalReceived} 条\n参与账号：${finalStats.length} 个\n\n进度已自动保存，下次启动将继续`);
        
      } catch (error) {
        console.error('停止养号时出错:', error);
        setIsRunning(false);
        alert(`停止养号时出现错误：\n${error.message}\n\n养号已强制停止`);
      }
    }
  };

  /**
   * 导出报告
   */
  const handleExportReport = async () => {
    const reportData = stats.map(stat => ({
      time: stat.time,
      accountName: stat.accountName,
      sent: stat.sent,
      received: stat.received,
      duration: Math.round(stat.duration / 60) // 转换为分钟
    }));

    const result = await ipcRenderer.invoke('export-report', reportData);
    if (result.success) {
      alert(`报告已导出到：${result.filePath}`);
    } else {
      alert(`导出失败：${result.message}`);
    }
  };

  // 手机号输入流程已废弃，改用设置面板导入 XLSX

  // ========== 渲染界面 ==========
  
  // 处理模块选择
  const handleModuleSelect = (moduleKey) => {
    console.log('[App] handleModuleSelect called with:', moduleKey);
    console.log('[App] Current module:', currentModule, 'isSettingsOpen:', isSettingsOpen);
    
    // message-report 和其他独立面板始终打开，不切换
    const alwaysOpenModules = ['message-report', 'blaster', 'number-filter', 'accounts', 'template-manager'];
    
    if (alwaysOpenModules.includes(moduleKey)) {
      // 独立面板模块：始终打开
      console.log('[App] Opening independent panel:', moduleKey);
      setCurrentModule(moduleKey);
      setIsSettingsOpen(true);
    } else if (currentModule === moduleKey && isSettingsOpen) {
      // 其他模块：如果点击的是当前已打开的模块，则关闭面板
      console.log('[App] Same module clicked, closing panel');
      setIsSettingsOpen(false);
    } else {
      // 否则切换模块并打开面板
      console.log('[App] Switching to module:', moduleKey);
      setCurrentModule(moduleKey);
      setIsSettingsOpen(true);
    }
  };
  
  return (
    <div className="app-container">
      {/* 左侧：账号管理区 */}
      <AccountList
        currentModule={currentModule}
        onSelectModule={handleModuleSelect}
        onOpenSettings={() => setIsSettingsOpen(true)}
        accounts={accounts}
        selectedAccount={selectedAccount}
        onSelectAccount={handleSelectAccount}
        onAddAccount={handleAddAccount}
        onDeleteAccount={handleDeleteAccount}
      onClearAccounts={handleClearAccounts}
      onEditAccountName={(account) => {
        setInputDialog({
          isOpen: true,
          title: '编辑账号名称',
          placeholder: '请输入新名称',
          initialValue: account.name,
          onConfirm: async (newName) => {
            setInputDialog(prev => ({ ...prev, isOpen: false }));
            const name = (newName || '').trim();
            if (!name) return;
            try {
              const res = await ipcRenderer.invoke('rename-account', account.id, name);
              if (res && res.success) {
                loadAccounts();
              } else {
                alert(res && res.message ? res.message : '重命名失败');
              }
            } catch (e) {
              alert('重命名异常: ' + (e && e.message));
            }
          }
        });
      }}
      />

      {/* 聊天区 */}
        <ChatArea 
          selectedAccount={selectedAccount}
          accounts={accounts}
          warmerManager={warmerRef.current}
          isExpanded={false}
      />

      {/* 设置面板浮层 */}
      {/* Accounts 独立面板 */}
      {isSettingsOpen && currentModule === 'accounts' && (
        <>
          {/* 遮罩层 - 不覆盖左侧图标按钮区域 */}
          <div 
            style={{
              position: 'fixed',
              top: 0,
              left: '60px',
              right: 0,
              bottom: 0,
              background: 'rgba(0, 0, 0, 0.5)',
              zIndex: 9998,
              pointerEvents: 'auto'
            }}
            onClick={() => setIsSettingsOpen(false)}
          />
          
          {/* Accounts 面板 */}
          <div 
            className="settings-panel-floating" 
            style={{zIndex: 9999}}
            onClick={(e) => e.stopPropagation()}
          >
            <AccountsPanel
              accounts={accounts}
              onRefresh={loadAccounts}
            />
          </div>
        </>
      )}

      {/* Blaster 独立面板 */}
      {isSettingsOpen && currentModule === 'blaster' && (
        <BlasterPanel
          onClose={() => setIsSettingsOpen(false)}
          contactsToAdd={contactsToAddToBlaster}
          onContactsAdded={() => setContactsToAddToBlaster([])}
        />
      )}

      {/* Number Filter 独立面板 */}
      {isSettingsOpen && currentModule === 'number-filter' && (
        <>
          {/* 遮罩层 - 不覆盖左侧图标按钮区域 */}
          <div 
            style={{
              position: 'fixed',
              top: 0,
              left: '60px',
              right: 0,
              bottom: 0,
              background: 'rgba(0, 0, 0, 0.5)',
              zIndex: 9998,
              pointerEvents: 'auto'
            }}
            onClick={() => setIsSettingsOpen(false)}
          />
          
          {/* Number Filter 面板 */}
          <div 
            className="settings-panel-floating" 
            style={{zIndex: 9999}}
            onClick={(e) => e.stopPropagation()}
          >
            <NumberFilterPanel
              onClose={() => setIsSettingsOpen(false)}
            />
          </div>
        </>
      )}

      {/* Message Report 独立面板 */}
      {isSettingsOpen && currentModule === 'message-report' && window.MessageReportPanel && 
        React.createElement(window.MessageReportPanel, {
          onClose: () => setIsSettingsOpen(false)
        })
      }

      {/* Template Manager 独立面板 */}
      {isSettingsOpen && currentModule === 'template-manager' && (
        <>
          {/* 遮罩层 - 不覆盖左侧图标按钮区域 */}
          <div 
            style={{
              position: 'fixed',
              top: 0,
              left: '60px',
              right: 0,
              bottom: 0,
              background: 'rgba(0, 0, 0, 0.5)',
              zIndex: 9998,
              pointerEvents: 'auto'
            }}
            onClick={() => setIsSettingsOpen(false)}
          />
          
          {/* Template Manager 面板 - 显示 Template 标签页 */}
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
              background: 'var(--app-bg)',
              zIndex: 9999
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <SettingsPanel
              accounts={accounts}
              selectedAccount={selectedAccount}
              onSelectAccount={handleSelectAccount}
              settings={settings}
              onSaveSettings={handleSaveSettings}
              isRunning={isRunning}
              onToggleWarming={handleToggleWarming}
              stats={stats}
              onExportReport={handleExportReport}
              isCollapsed={false}
              onToggleCollapse={() => setIsSettingsOpen(false)}
              currentModule="template-manager"
            />
          </div>
        </>
      )}

      {/* 设置面板浮层（养号和模板管理） */}
      {isSettingsOpen && currentModule !== 'accounts' && currentModule !== 'contact' && currentModule !== 'blaster' && currentModule !== 'number-filter' && currentModule !== 'message-report' && currentModule !== 'template-manager' && (
        <>
          {/* 遮罩层 - 不覆盖左侧图标按钮区域 */}
          <div 
            style={{
              position: 'fixed',
              top: 0,
              left: '60px',
              right: 0,
              bottom: 0,
              background: 'rgba(0, 0, 0, 0.5)',
              zIndex: 9998,
              pointerEvents: 'auto'
            }}
            onClick={() => setIsSettingsOpen(false)}
          />
          
          {/* 设置面板 */}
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
              background: 'var(--app-bg)',
              zIndex: 9999
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <SettingsPanel
              accounts={accounts}
              selectedAccount={selectedAccount}
              onSelectAccount={handleSelectAccount}
              settings={settings}
              onSaveSettings={handleSaveSettings}
              isRunning={isRunning}
              onToggleWarming={handleToggleWarming}
              stats={stats}
              onExportReport={handleExportReport}
              isCollapsed={false}
              onToggleCollapse={() => setIsSettingsOpen(false)}
              currentModule={currentModule}
            />
          </div>
        </>
      )}

      {/* 输入对话框 */}
      <InputDialog
        isOpen={inputDialog.isOpen}
        title={inputDialog.title}
        placeholder={inputDialog.placeholder}
        initialValue={inputDialog.initialValue}
        onConfirm={inputDialog.onConfirm}
        onCancel={() => setInputDialog({ ...inputDialog, isOpen: false })}
      />

      {/* 确认对话框 */}
      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog({ ...confirmDialog, isOpen: false })}
      />

      {/* 账号选择弹窗 */}
      {accountSelectOpen && (
        <div style={{position:'fixed', left:0, top:0, width:'100vw', height:'100vh', background:'rgba(0,0,0,0.5)', zIndex:10000, display:'flex', alignItems:'center', justifyContent:'center'}}>
          <div style={{background:'var(--app-surface)', width:'60%', maxWidth:900, borderRadius:12, boxShadow:'0 10px 30px rgba(0,0,0,0.25)', overflow:'hidden'}}>
            <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', padding:'12px 16px', borderBottom:'1px solid var(--app-border-light)'}}>
              <div style={{fontWeight:700, fontSize:16, color:'var(--app-text)'}}>选择参与账号</div>
              <div style={{display:'flex', gap:8}}>
                <button onClick={handleSelectAll} style={{padding:'6px 10px', border:'1px solid var(--app-border)', borderRadius:6, background:'var(--app-surface-2)', color:'var(--app-text)'}}>全选</button>
                <button onClick={handleUnselectAll} style={{padding:'6px 10px', border:'1px solid var(--app-border)', borderRadius:6, background:'var(--app-surface-2)', color:'var(--app-text)'}}>取消全选</button>
              </div>
            </div>
            <div style={{maxHeight:'50vh', overflow:'auto'}}>
              <table style={{width:'100%', borderCollapse:'collapse'}}>
                <thead>
                  <tr style={{background:'var(--app-surface-2)'}}>
                    <th style={{textAlign:'left', padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>选择</th>
                    <th style={{textAlign:'left', padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>账号名称</th>
                  </tr>
                </thead>
                <tbody>
                  {(accounts || []).map((acc) => {
                    const sid = String(acc.id);
                    const checked = accountSelectCheckedIds.includes(sid);
                    return (
                      <tr key={acc.id}>
                        <td style={{padding:'8px', borderBottom:'1px solid var(--app-border-light)'}}>
                          <input type="checkbox" checked={checked} onChange={() => toggleAccountChecked(acc.id)} />
                        </td>
                        <td style={{padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>{acc.name}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{display:'flex', justifyContent:'flex-end', gap:8, padding:'12px 16px', borderTop:'1px solid var(--app-border-light)'}}>
              <button onClick={() => { setAccountSelectOpen(false); if (window.__warmingStartGuard) window.__warmingStartGuard.inProgress = false; }} style={{padding:'6px 10px', border:'1px solid var(--app-border)', borderRadius:6, background:'var(--app-surface-2)', color:'var(--app-text)'}}>取消</button>
              <button onClick={confirmAccountSelection} style={{padding:'6px 12px', border:'1px solid #2b7', color:'#fff', background:'#2b7', borderRadius:6}}>确定</button>
            </div>
          </div>
        </div>
      )}

      {/* 中心专业版：实时互聊报告窗 */}
      {reportCenterVisible && (
        <div style={{position:'fixed', left:'50%', top:'50%', transform:'translate(-50%,-50%)', width:'68%', maxWidth: '1100px', height:'62%', background:'var(--app-surface)', boxShadow:'0 10px 30px rgba(0,0,0,0.25)', borderRadius:12, zIndex:10000, display:'flex', flexDirection:'column', overflow:'hidden'}}>
          <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', padding:'16px 20px', borderBottom:'2px solid var(--app-accent)', background:'linear-gradient(135deg, var(--app-surface) 0%, var(--app-surface-2) 100%)'}}>
            <div style={{display:'flex', alignItems:'center', gap:'12px'}}>
              <span style={{fontSize:'24px'}}>📊</span>
              <div style={{fontWeight:700, fontSize:18, color:'var(--app-text)', letterSpacing:'0.5px'}}>实时互聊报告</div>
            </div>
            <div style={{display:'flex', gap:10}}>
              <button onClick={async () => { if (isRunning) await handleToggleWarming(); }} style={{padding:'8px 16px', border:'none', color:'#fff', background:'#d33', borderRadius:8, fontWeight:600, cursor:'pointer', boxShadow:'0 2px 6px rgba(221,51,51,0.3)', transition:'all 0.2s'}}>停止养号</button>
              <button onClick={handleCloseReportCenter} title="关闭" style={{padding:'8px 14px', border:'1px solid var(--app-border)', borderRadius:8, background:'var(--app-surface-2)', color:'var(--app-text)', cursor:'pointer', fontWeight:600, transition:'all 0.2s'}}>✕</button>
            </div>
          </div>
          <div style={{flex:'1 1 auto', overflow:'auto'}}>
            <table style={{width:'100%', borderCollapse:'collapse'}}>
              <thead>
                <tr style={{background:'var(--app-surface-2)'}}>
                  <th style={{textAlign:'left', padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>WebView</th>
                  <th style={{textAlign:'left', padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>发送方</th>
                  <th style={{textAlign:'left', padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>接收方</th>
                  <th style={{textAlign:'left', padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>时间</th>
                  <th style={{textAlign:'left', padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>文案</th>
                </tr>
              </thead>
              <tbody>
                {reportCenterRows.map((row, idx) => (
                  <tr key={idx}>
                    <td style={{padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>{row.webviewName || row.senderName}</td>
                    <td style={{padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>{row.senderName}</td>
                    <td style={{padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>{row.receiverName}</td>
                    <td style={{padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text)'}}>{row.time}</td>
                    <td style={{padding:'8px', borderBottom:'1px solid var(--app-border-light)', color:'var(--app-text-secondary)'}}>{row.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{flex:'0 0 auto', padding:'14px 20px', borderTop:'2px solid var(--app-border)', background:'var(--app-surface)', display:'flex', alignItems:'center', justifyContent:'space-between', gap:'16px', flexWrap:'wrap'}}>
            {(() => {
              // 以报告面板可见的行作为数据源，计算"主动发送总数"和"人均"
              // 只统计被选取账号作为发送方的行：即 senderId ∈ 选取集合
              const selectedSet = new Set((accountSelectCheckedIds || []).map(String));
              const rows = Array.isArray(reportCenterRows) ? reportCenterRows : [];
              const totalSentByRows = rows.reduce((sum, r) => {
                const sid = r && (r.senderId != null ? String(r.senderId) : null);
                if (sid && selectedSet.has(sid)) return sum + 1;
                // 兼容旧日志（没有 senderId）：按名称匹配
                if (!sid && r && r.senderName) {
                  const matchId = (accounts || []).find(acc => selectedSet.has(String(acc.id)) && acc.name === r.senderName)?.id;
                  if (matchId) return sum + 1;
                }
                return sum;
              }, 0);
              const accCount = (accountSelectCheckedIds && accountSelectCheckedIds.length) ? accountSelectCheckedIds.length : 1;
              const avgPerAccount = Number.isFinite(totalSentByRows / accCount) ? (totalSentByRows / accCount).toFixed(1) : '0.0';
              return (
                <>
                  {!isRunning && (
                    <button onClick={handleStartFromReportCenter} style={{padding:'8px 16px', border:'none', color:'#fff', background:'#2b7', borderRadius:8, fontWeight:600, cursor:'pointer', boxShadow:'0 2px 6px rgba(34,187,119,0.3)', transition:'all 0.2s'}}>开始养号</button>
                  )}
                  <div style={{display:'flex', alignItems:'center', gap:'6px', padding:'6px 12px', background:'var(--app-surface-2)', borderRadius:'6px', border:'1px solid var(--app-border-light)'}}>
                    <span style={{fontSize:'14px', color:'var(--app-text-secondary)'}}>总信息数（发送）：</span>
                    <span style={{fontWeight:700, fontSize:'16px', color:'var(--app-accent)'}}>{totalSentByRows}</span>
                  </div>
                  <div style={{display:'flex', alignItems:'center', gap:'6px', padding:'6px 12px', background:'var(--app-surface-2)', borderRadius:'6px', border:'1px solid var(--app-border-light)'}}>
                    <span style={{fontSize:'14px', color:'var(--app-text-secondary)'}}>人均信息数（发送）：</span>
                    <span style={{fontWeight:700, fontSize:'16px', color:'var(--app-accent)'}}>{avgPerAccount}</span>
                  </div>
                  <div style={{display:'flex', alignItems:'center', gap:'6px', padding:'6px 12px', background:'var(--app-surface-2)', borderRadius:'6px', border:'1px solid var(--app-border-light)'}}>
                    <span style={{fontSize:'14px', color:'var(--app-text-secondary)'}}>间隔倒数：</span>
                    <span style={{fontWeight:700, fontSize:'16px', color:countdownSec > 0 ? '#ff9800' : 'var(--app-text-light)'}}>{countdownSec || 0}</span>
                    <span style={{fontSize:'14px', color:'var(--app-text-secondary)'}}>秒</span>
                  </div>
                  <div style={{display:'flex', alignItems:'center', gap:'6px', padding:'6px 12px', background:'var(--app-surface-2)', borderRadius:'6px', border:'1px solid var(--app-border-light)'}}>
                    <span style={{fontSize:'14px', color:'var(--app-text-secondary)'}}>时长倒数：</span>
                    <span style={{fontWeight:700, fontSize:'16px', color:durationCountdownSec > 0 ? '#ff9800' : 'var(--app-text-light)'}}>{durationCountdownSec || 0}</span>
                    <span style={{fontSize:'14px', color:'var(--app-text-secondary)'}}>秒</span>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* 群发实时报告面板 */}
      {blasterReportVisible && (
        <div style={{position:'fixed', left:'50%', top:'50%', transform:'translate(-50%,-50%)', width:'55%', maxWidth:'900px', background:'var(--app-surface)', boxShadow:'0 10px 30px rgba(0,0,0,0.3)', borderRadius:12, zIndex:10001, display:'flex', flexDirection:'column', overflow:'hidden'}}>
          {/* 标题栏 */}
          <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', padding:'16px 20px', borderBottom:'2px solid #ff6b6b', background:'linear-gradient(135deg, var(--app-surface) 0%, var(--app-surface-2) 100%)'}}>
            <div style={{display:'flex', alignItems:'center', gap:'12px'}}>
              <span style={{fontSize:'24px'}}>📤</span>
              <div style={{fontWeight:700, fontSize:18, color:'var(--app-text)', letterSpacing:'0.5px'}}>群发实时报告</div>
            </div>
            <div style={{display:'flex', gap:10}}>
              {blasterStatus.status === 'running' && (
                <button onClick={async () => {
                  if (ipcRenderer) {
                    await ipcRenderer.invoke('blaster-stop');
                  }
                }} style={{padding:'8px 16px', border:'none', color:'#fff', background:'#d33', borderRadius:8, fontWeight:600, cursor:'pointer', boxShadow:'0 2px 6px rgba(221,51,51,0.3)', transition:'all 0.2s'}}>停止群发</button>
              )}
              <button onClick={() => setBlasterReportVisible(false)} title="关闭" style={{padding:'8px 14px', border:'1px solid var(--app-border)', borderRadius:8, background:'var(--app-surface-2)', color:'var(--app-text)', cursor:'pointer', fontWeight:600, transition:'all 0.2s'}}>✕</button>
            </div>
          </div>

          {/* 主要内容区 */}
          <div style={{flex:1, padding:'24px', display:'flex', flexDirection:'column', gap:'20px'}}>
            {/* 状态信息 */}
            <div style={{display:'grid', gridTemplateColumns:'repeat(2, 1fr)', gap:'16px'}}>
              <div style={{padding:'16px', background:'var(--app-surface-2)', borderRadius:'10px', border:'1px solid var(--app-border-light)'}}>
                <div style={{fontSize:'13px', color:'var(--app-text-secondary)', marginBottom:'8px'}}>状态</div>
                <div style={{fontSize:'18px', fontWeight:700, color:
                  blasterStatus.status === 'running' ? '#00bcd4' :
                  blasterStatus.status === 'completed' ? '#2b7' :
                  blasterStatus.status === 'stopped' ? '#ff9800' :
                  blasterStatus.status === 'error' ? '#d33' : 'var(--app-text)'
                }}>
                  {blasterStatus.status === 'running' ? '⏳ 发送中' :
                   blasterStatus.status === 'completed' ? '✅ 已完成' :
                   blasterStatus.status === 'stopped' ? '⏹️ 已停止' :
                   blasterStatus.status === 'error' ? '❌ 错误' :
                   blasterStatus.status === 'waiting' ? '⏸️ 等待中' :
                   blasterStatus.status === 'resting' ? '😴 休息中' :
                   '待机中'}
                </div>
                {blasterStatus.message && (
                  <div style={{fontSize:'12px', color:'var(--app-text-light)', marginTop:'4px'}}>{blasterStatus.message}</div>
                )}
              </div>

              <div style={{padding:'16px', background:'var(--app-surface-2)', borderRadius:'10px', border:'1px solid var(--app-border-light)'}}>
                <div style={{fontSize:'13px', color:'var(--app-text-secondary)', marginBottom:'8px'}}>发送进度</div>
                <div style={{display:'flex', alignItems:'baseline', gap:'8px'}}>
                  <div style={{fontSize:'28px', fontWeight:700, color:'#ff6b6b'}}>{blasterStatus.progress || 0}</div>
                  <div style={{fontSize:'16px', color:'var(--app-text-secondary)'}}>%</div>
                </div>
                <div style={{marginTop:'8px', height:'6px', background:'var(--app-border-light)', borderRadius:'3px', overflow:'hidden'}}>
                  <div style={{height:'100%', width:`${blasterStatus.progress || 0}%`, background:'linear-gradient(90deg, #ff6b6b 0%, #ff9800 100%)', transition:'width 0.3s'}} />
                </div>
              </div>

              <div style={{padding:'16px', background:'var(--app-surface-2)', borderRadius:'10px', border:'1px solid var(--app-border-light)'}}>
                <div style={{fontSize:'13px', color:'var(--app-text-secondary)', marginBottom:'8px'}}>已发送</div>
                <div style={{display:'flex', alignItems:'baseline', gap:'8px'}}>
                  <div style={{fontSize:'28px', fontWeight:700, color:'#00bcd4'}}>{blasterStatus.totalSent || 0}</div>
                  <div style={{fontSize:'16px', color:'var(--app-text-secondary)'}}>条</div>
                </div>
              </div>

              <div style={{padding:'16px', background:'var(--app-surface-2)', borderRadius:'10px', border:'1px solid var(--app-border-light)'}}>
                <div style={{fontSize:'13px', color:'var(--app-text-secondary)', marginBottom:'8px'}}>当前状态</div>
                <div style={{fontSize:'14px', color:'var(--app-text)', lineHeight:'1.6'}}>
                  <div>📱 账号: {blasterStatus.currentAccount || '-'}</div>
                  <div>👤 联系人: {blasterStatus.currentContact || '-'}</div>
                </div>
              </div>
            </div>

            {/* 账号统计 */}
            {blasterStatus.accountStats && Object.keys(blasterStatus.accountStats).length > 0 && (
              <div style={{padding:'16px', background:'var(--app-surface-2)', borderRadius:'10px', border:'1px solid var(--app-border-light)'}}>
                <div style={{fontSize:'14px', fontWeight:600, color:'var(--app-text)', marginBottom:'12px'}}>各账号发送统计</div>
                <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:'12px'}}>
                  {Object.entries(blasterStatus.accountStats).map(([accountId, count]) => (
                    <div key={accountId} style={{padding:'8px 12px', background:'var(--app-surface)', borderRadius:'6px', border:'1px solid var(--app-border-light)', display:'flex', justifyContent:'space-between', alignItems:'center'}}>
                      <span style={{fontSize:'13px', color:'var(--app-text-secondary)'}}>{accountId}</span>
                      <span style={{fontSize:'15px', fontWeight:700, color:'var(--app-accent)'}}>{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// 暴露组件到全局，避免覆盖 window.App 实用方法
window.AppComponent = App;

