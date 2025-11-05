/**
 * Campaign Report Dialog - 活动报告详情弹窗
 * 点击 View Report 后显示的详细报告
 * 高度：700px
 */

const { useState, useEffect } = React;

function CampaignReportDialog({ show, reportData, onClose, onAddToSenderList }) {
  if (!show) return null;
  
  const [currentPage, setCurrentPage] = useState(1);
  const [details, setDetails] = useState([]);
  const [stats, setStats] = useState({
    totalMessages: 0,
    messageSent: 0,
    messagePending: 0,
    messagePaused: 0,
    messageCancelled: 0,
    messageFailed: 0,
    invalidNumber: 0,
    nonWhatsappNumber: 0
  });
  
  // ✅ 从真实 reportData 提取数据
  useEffect(() => {
    if (!reportData) return;
    
    console.log('[CampaignReportDialog] Processing report data:', reportData);
    
    // ✅ 计算真实统计数据
    const statusCounts = reportData.statusCounts || {};
    
    const calculatedStats = {
      totalMessages: reportData.numbers || 0,
      messageSent: statusCounts.success || reportData.totalSent || 0,
      messagePending: statusCounts.pending || 0,
      messagePaused: 0,  // 暂时不使用
      messageCancelled: statusCounts.cancelled || 0,
      messageFailed: statusCounts.failed || 0,
      invalidNumber: statusCounts.invalid_number || 0,
      nonWhatsappNumber: statusCounts.non_whatsapp_number || 0
    };
    
    console.log('[CampaignReportDialog] 状态统计:', calculatedStats);
    setStats(calculatedStats);
    
    // ✅ 从 results 数组提取详细记录
    const results = reportData.results || [];
    console.log(`[CampaignReportDialog] Processing ${results.length} results`);
    
    const processedDetails = results.map((result, index) => {
      const contact = result.contact || {};
      const sentTimestamp = result.timestamp || reportData.createdAt;
      
      return {
        sn: index + 1,
        number: contact.phone || '',
        instance: result.accountId || '',
        instanceNumber: '', // 可以从账号数据获取，但当前主进程未保存
        messageType: result.messageType || reportData.messageType || 'Text',
        message: contact.name || '',
        status: result.status === 'success' || result.status === 'sent' ? 'Sent' : 
                result.status === 'failed' ? 'Failed' : 
                result.status === 'invalid_number' ? 'Invalid Number' :
                result.status === 'non_whatsapp_number' ? 'Non WhatsApp' :
                result.status === 'pending' ? 'Pending' :
                result.status === 'cancelled' ? 'Cancelled' :
                'Unknown',
        createdAt: new Date(reportData.startTime || reportData.createdAt).toLocaleString('en-US', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        }).replace(', ', '\n'),
        sentAt: result.status === 'sent' 
          ? new Date(sentTimestamp).toLocaleString('en-US', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              hour12: true
            }).replace(', ', '\n')
          : 'No'
      };
    });
    
    setDetails(processedDetails);
    console.log('[CampaignReportDialog] Processed details:', processedDetails);
  }, [reportData]);
  
  // 导出功能
  const handleExport = async () => {
    try {
      const ipcRenderer = window.require ? window.require('electron').ipcRenderer : null;
      if (!ipcRenderer) {
        alert('IPC Renderer not available');
        return;
      }

      console.log('[CampaignReportDialog] 开始导出报告...');

      // 🔥 准备导出数据（扩展详细信息）
      const exportDetails = (reportData.results || []).map((result, index) => {
        const contact = result.contact || {};
        const config = reportData.config || {};
        
        // 提取消息内容
        let messageContent = '';
        let messageType = result.messageType || reportData.messageType || 'Text';
        let buttons = '';
        let menuTitle = '';
        let menuMiddle = '';
        let menus = '';
        let footer = '';
        let media = '';
        let pollQuestion = '';
        let pollTitle = '';
        let pollMultiSelect = '';
        let pollAnswers = '';
        
        // 根据消息类型提取内容
        if (config.messageContent) {
          messageContent = config.messageContent;
        }
        
        // Buttons 类型
        if (messageType === 'Buttons' && config.buttons) {
          try {
            const btnData = typeof config.buttons === 'string' ? JSON.parse(config.buttons) : config.buttons;
            buttons = Array.isArray(btnData) ? btnData.map(b => b.text || b).join(', ') : '';
            footer = config.footer || '';
          } catch (e) {
            buttons = config.buttons;
          }
        }
        
        // List Menu 类型
        if (messageType === 'List Menu' && config.menus) {
          menuTitle = config.menuTitle || '';
          menuMiddle = config.menuMiddle || config.buttonText || '';
          try {
            const menuData = typeof config.menus === 'string' ? JSON.parse(config.menus) : config.menus;
            menus = Array.isArray(menuData) ? menuData.map(m => m.title || m).join(', ') : '';
          } catch (e) {
            menus = config.menus;
          }
          footer = config.footer || '';
        }
        
        // Media 类型
        if (['Image', 'Video', 'Audio', 'Document'].includes(messageType)) {
          media = config.mediaPath || config.media || '';
          messageContent = config.caption || config.messageContent || '';
        }
        
        // Poll 类型
        if (messageType === 'Poll') {
          pollQuestion = config.pollQuestion || '';
          pollTitle = config.pollTitle || '';
          pollMultiSelect = config.pollMultiSelect ? 'Yes' : 'No';
          try {
            const answers = typeof config.pollOptions === 'string' ? JSON.parse(config.pollOptions) : config.pollOptions;
            pollAnswers = Array.isArray(answers) ? answers.join(', ') : '';
          } catch (e) {
            pollAnswers = config.pollOptions || '';
          }
        }
        
        return {
          sn: index + 1,
          instance: result.accountId || '',
          instanceNumber: '', // 可扩展：从账号列表获取
          number: contact.phone || '',
          type: contact.type || '',
          message: messageContent || contact.name || '',
          messageType: messageType,
          buttons: buttons,
          menuTitle: menuTitle,
          menuMiddle: menuMiddle,
          menus: menus,
          footer: footer,
          media: media,
          pollQuestion: pollQuestion,
          pollTitle: pollTitle,
          pollMultiSelect: pollMultiSelect,
          pollAnswsers: pollAnswers,
          status: result.status === 'success' || result.status === 'sent' ? 'Sent' : 
                  result.status === 'failed' ? 'Failed' : 
                  result.status === 'invalid_number' ? 'Invalid Number' :
                  result.status === 'non_whatsapp_number' ? 'Non WhatsApp' :
                  result.status === 'pending' ? 'Pending' :
                  result.status === 'cancelled' ? 'Cancelled' :
                  'Unknown',
          createdAt: new Date(reportData.startTime || reportData.createdAt).toLocaleString('en-US', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          }),
          sentAt: (result.status === 'sent' || result.status === 'success') 
            ? new Date(result.timestamp || reportData.createdAt).toLocaleString('en-US', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
              })
            : 'No'
        };
      });

      const exportData = {
        campaignName: reportData.name || 'Campaign_Report',
        details: exportDetails
      };

      console.log(`[CampaignReportDialog] 准备导出 ${exportDetails.length} 条记录`);

      // 调用主进程导出
      const result = await ipcRenderer.invoke('export-campaign-report', exportData);

      if (result.success) {
        console.log('[CampaignReportDialog] 导出成功:', result.filePath);
        
        // 询问是否打开文件夹
        const openFolder = window.confirm(
          `✅ Export successful!\n\n` +
          `File: ${result.fileName}\n` +
          `Location: ${result.filePath}\n\n` +
          `Do you want to open the reports folder?`
        );
        
        if (openFolder) {
          const openResult = await ipcRenderer.invoke('open-reports-folder');
          if (!openResult.success) {
            alert(`⚠️ Could not open folder: ${openResult.message}`);
          }
        }
      } else {
        alert(`❌ Export failed: ${result.message}`);
        console.error('[CampaignReportDialog] 导出失败:', result.message);
      }

    } catch (error) {
      console.error('[CampaignReportDialog] 导出异常:', error);
      alert(`❌ Export error: ${error.message}`);
    }
  };
  
  // ✅ 添加到发送列表
  const handleAddToSenderList = () => {
    if (!reportData || !reportData.results) {
      alert('No contact data available!');
      return;
    }
    
    // ✅ 提取成功发送的联系人（可以选择提取全部或仅成功的）
    const contactsToAdd = reportData.results
      .filter(result => {
        // 可以选择只添加成功的，或添加全部
        // return result.status === 'success' || result.status === 'sent';
        return true; // 添加全部联系人
      })
      .map(result => {
        const contact = result.contact || {};
        return {
          name: contact.name || contact.phone || 'Unknown',
          phone: contact.phone || '',
          // 保留其他可能有用的字段
          status: result.status,
          accountId: result.accountId
        };
      })
      .filter(contact => contact.phone); // 过滤掉没有号码的
    
    console.log(`[CampaignReportDialog] 添加 ${contactsToAdd.length} 个联系人到发送列表:`, contactsToAdd);
    
    if (contactsToAdd.length === 0) {
      console.warn('[CampaignReportDialog] 没有有效联系人');
      return;
    }
    
    // ✅ 调用父组件传递的回调函数
    if (onAddToSenderList) {
      onAddToSenderList(contactsToAdd);
    }
    
    // ✅ 直接关闭对话框，不显示提示
    onClose();
  };
  
  return (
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
      zIndex: 10000,
      padding: '20px'
    }}
    onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '90%',
          maxWidth: '1400px',
          height: '700px',
          background: 'var(--app-surface)',
          borderRadius: '12px',
          boxShadow: '0 10px 40px rgba(0, 0, 0, 0.3)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
      >
        {/* 头部 */}
        <div style={{
          padding: '20px 30px',
          borderBottom: '1px solid var(--app-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'var(--app-surface)'
        }}>
          <h2 style={{
            fontSize: '20px',
            fontWeight: '600',
            color: 'var(--app-text)',
            margin: 0
          }}>Campaign Report</h2>
          
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              fontSize: '24px',
              color: 'var(--app-text-light)',
              cursor: 'pointer',
              padding: '0 8px',
              lineHeight: '1'
            }}
          >✕</button>
        </div>
        
        {/* Add to sender list 按钮 */}
        <div style={{
          padding: '16px 30px',
          borderBottom: '1px solid var(--app-border)',
          background: 'var(--app-surface)'
        }}>
          <button
            onClick={handleAddToSenderList}
            style={{
              padding: '10px 24px',
              background: '#00bcd4',
              color: '#fff',
              border: 'none',
              borderRadius: '6px',
              fontSize: '14px',
              fontWeight: '500',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
            onMouseEnter={(e) => e.target.style.opacity = '0.9'}
            onMouseLeave={(e) => e.target.style.opacity = '1'}
          >
            Add to sender list
          </button>
        </div>
        
        {/* 统计卡片区域 */}
        <div style={{
          padding: '20px 30px',
          background: 'var(--app-bg)',
          borderBottom: '1px solid var(--app-border)'
        }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '16px'
          }}>
            <StatCard 
              icon="💬" 
              label="Total Messages" 
              value={stats.totalMessages} 
              color="#00bcd4"
            />
            <StatCard 
              icon="✅" 
              label="Message <1/>Sent" 
              value={stats.messageSent} 
              color="#4caf50"
            />
            <StatCard 
              icon="⏳" 
              label="Message Pending" 
              value={stats.messagePending} 
              color="#ff9800"
            />
            <StatCard 
              icon="⏸️" 
              label="Message Paused" 
              value={stats.messagePaused} 
              color="#9e9e9e"
            />
            <StatCard 
              icon="🚫" 
              label="Message Cancelled" 
              value={stats.messageCancelled} 
              color="#ff9800"
            />
            <StatCard 
              icon="❌" 
              label="Message Failed" 
              value={stats.messageFailed} 
              color="#f44336"
            />
            <StatCard 
              icon="⚠️" 
              label="Invalid Number" 
              value={stats.invalidNumber} 
              color="#f44336"
            />
            <StatCard 
              icon="📵" 
              label="Non Whatsapp Number" 
              value={stats.nonWhatsappNumber} 
              color="#f44336"
            />
          </div>
        </div>
        
        {/* 表格区域 */}
        <div style={{
          flex: 1,
          overflow: 'auto',
          background: 'var(--app-bg)',
          padding: '0 30px'
        }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            background: 'var(--app-surface)',
            marginTop: '20px'
          }}>
            <thead>
              <tr style={{
                background: 'var(--app-surface-2)',
                borderBottom: '2px solid var(--app-border)'
              }}>
                <th style={tableHeaderStyle}>SN</th>
                <th style={tableHeaderStyle}>Number</th>
                <th style={tableHeaderStyle}>Instance</th>
                <th style={tableHeaderStyle}>Instance Number</th>
                <th style={tableHeaderStyle}>Message Type</th>
                <th style={tableHeaderStyle}>Message</th>
                <th style={tableHeaderStyle}>Status</th>
                <th style={tableHeaderStyle}>Created At</th>
                <th style={tableHeaderStyle}>sentAt</th>
              </tr>
            </thead>
            <tbody>
              {details.map((detail) => (
                <tr key={detail.sn} style={{
                  borderBottom: '1px solid var(--app-border-light)'
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'var(--app-surface-hover)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <td style={tableCellStyle}>{detail.sn}</td>
                  <td style={tableCellStyle}>{detail.number || '-'}</td>
                  <td style={tableCellStyle}>
                    <span style={{
                      display: 'inline-block',
                      padding: '4px 12px',
                      background: '#4caf50',
                      color: '#fff',
                      borderRadius: '12px',
                      fontSize: '12px',
                      fontWeight: '500'
                    }}>{detail.instance}</span>
                  </td>
                  <td style={tableCellStyle}>{detail.instanceNumber || '-'}</td>
                  <td style={tableCellStyle}>
                    <span style={{
                      padding: '4px 10px',
                      background: '#00bcd4',
                      color: '#fff',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: '500'
                    }}>{detail.messageType}</span>
                  </td>
                  <td style={tableCellStyle}>{detail.message || '-'}</td>
                  <td style={tableCellStyle}>
                    <span style={{
                      display: 'inline-block',
                      padding: '6px 14px',
                      background: detail.status === 'Sent' ? '#e8f5e9' : 
                                  detail.status === 'Number invalid' ? '#ffebee' : '#f5f5f5',
                      color: detail.status === 'Sent' ? '#2e7d32' : 
                             detail.status === 'Number invalid' ? '#c62828' : '#666',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: '500',
                      border: `1px solid ${detail.status === 'Sent' ? '#c8e6c9' : 
                                           detail.status === 'Number invalid' ? '#ffcdd2' : '#e0e0e0'}`
                    }}>{detail.status}</span>
                  </td>
                  <td style={{...tableCellStyle, whiteSpace: 'pre-line', fontSize: '12px'}}>
                    {detail.createdAt}
                  </td>
                  <td style={{...tableCellStyle, whiteSpace: 'pre-line', fontSize: '12px'}}>
                    {detail.sentAt}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {/* 底部：分页和按钮 */}
        <div style={{
          padding: '16px 30px',
          background: 'var(--app-surface)',
          borderTop: '1px solid var(--app-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          {/* 分页 */}
          <div style={{
            display: 'flex',
            gap: '12px',
            alignItems: 'center'
          }}>
            <button style={{
              padding: '6px 12px',
              background: 'var(--app-surface-2)',
              border: '1px solid var(--app-border)',
              borderRadius: '4px',
              color: 'var(--app-text-light)',
              cursor: 'not-allowed',
              fontSize: '14px'
            }}>&lt;</button>
            
            <button style={{
              padding: '6px 16px',
              background: '#00bcd4',
              border: '1px solid #00bcd4',
              borderRadius: '4px',
              color: '#fff',
              fontWeight: '600',
              fontSize: '14px',
              cursor: 'pointer'
            }}>{currentPage}</button>
            
            <button style={{
              padding: '6px 12px',
              background: 'var(--app-surface-2)',
              border: '1px solid var(--app-border)',
              borderRadius: '4px',
              color: 'var(--app-text-light)',
              cursor: 'not-allowed',
              fontSize: '14px'
            }}>&gt;</button>
          </div>
          
          {/* 操作按钮 */}
          <div style={{
            display: 'flex',
            gap: '12px'
          }}>
            <button
              onClick={onClose}
              style={{
                padding: '8px 24px',
                background: 'var(--app-surface-2)',
                color: 'var(--app-text)',
                border: '1px solid var(--app-border)',
                borderRadius: '6px',
                fontSize: '14px',
                fontWeight: '500',
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => e.target.style.background = 'var(--app-surface-hover)'}
              onMouseLeave={(e) => e.target.style.background = 'var(--app-surface-2)'}
            >
              Cancel
            </button>
            
            <button
              onClick={handleExport}
              style={{
                padding: '8px 24px',
                background: '#00bcd4',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                fontSize: '14px',
                fontWeight: '500',
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => e.target.style.opacity = '0.9'}
              onMouseLeave={(e) => e.target.style.opacity = '1'}
            >
              Export
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 统计卡片组件
function StatCard({ icon, label, value, color }) {
  return (
    <div style={{
      padding: '16px',
      background: 'var(--app-surface)',
      border: '1px solid var(--app-border)',
      borderRadius: '8px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      transition: 'all 0.2s'
    }}
    onMouseEnter={(e) => {
      e.currentTarget.style.transform = 'translateY(-2px)';
      e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
    }}
    onMouseLeave={(e) => {
      e.currentTarget.style.transform = 'translateY(0)';
      e.currentTarget.style.boxShadow = 'none';
    }}
    >
      <div style={{
        fontSize: '12px',
        color: 'var(--app-text-secondary)',
        fontWeight: '500',
        display: 'flex',
        alignItems: 'center',
        gap: '6px'
      }}>
        <span style={{ fontSize: '16px' }}>{icon}</span>
        <span>{label}</span>
      </div>
      <div style={{
        fontSize: '28px',
        fontWeight: '700',
        color: color,
        display: 'flex',
        alignItems: 'center',
        gap: '8px'
      }}>
        <span style={{ fontSize: '20px' }}>{icon}</span>
        {value}
      </div>
    </div>
  );
}

// 表格样式
const tableHeaderStyle = {
  padding: '12px 10px',
  textAlign: 'left',
  fontSize: '13px',
  fontWeight: '600',
  color: 'var(--app-text)',
  position: 'sticky',
  top: 0,
  background: 'var(--app-surface-2)',
  zIndex: 1
};

const tableCellStyle = {
  padding: '12px 10px',
  fontSize: '13px',
  color: 'var(--app-text)',
  verticalAlign: 'middle'
};

// 暗黑模式支持
const darkModeStyles = `
body[data-theme='dark'] .stat-card {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.1);
}

body[data-theme='dark'] .status-badge-sent {
  background: rgba(76, 175, 80, 0.2);
  color: #4caf50;
  border-color: rgba(76, 175, 80, 0.3);
}

body[data-theme='dark'] .status-badge-invalid {
  background: rgba(244, 67, 54, 0.2);
  color: #f44336;
  border-color: rgba(244, 67, 54, 0.3);
}
`;

window.CampaignReportDialog = CampaignReportDialog;

