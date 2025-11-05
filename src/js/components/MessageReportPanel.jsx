/**
 * Message Report Panel - 消息报告面板
 * 包含左侧导航栏和右侧报告列表
 */

const { useState, useEffect } = React;

function MessageReportPanel({ onClose }) {
  const ipcRenderer = window.require ? window.require('electron').ipcRenderer : null;
  
  const [selectedReport, setSelectedReport] = useState(null);
  const [showCampaignReport, setShowCampaignReport] = useState(false);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    console.log('[MessageReportPanel] Component mounted');
    return () => console.log('[MessageReportPanel] Component unmounted');
  }, []);
  
  useEffect(() => {
    loadReports();
    const interval = setInterval(loadReports, 5000);
    return () => clearInterval(interval);
  }, []);
  
  const loadReports = async () => {
    try {
      if (!ipcRenderer) return;
      const result = await ipcRenderer.invoke('load-campaign-reports');
      if (result && result.success) {
        const formattedReports = (result.reports || []).map(r => ({
          id: r.id,
          name: r.name || 'Untitled Campaign',
          instance: r.instance || 0,
          numbers: r.numbers || 0,
          messageType: r.messageType || 'Text',
          message: r.config?.messageContent?.substring(0, 50) || '-',
          totalSent: r.totalSent || 0,
          totalFailed: r.totalFailed || 0,
          status: r.status || 'Completed',
          schedule: r.schedule || 'No',
          createdAt: new Date(r.createdAt).toLocaleString('en-US', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          })
        }));
        setReports(formattedReports);
        setLoading(false);
      }
    } catch (error) {
      console.error('[MessageReportPanel] 加载报告失败:', error);
      setLoading(false);
    }
  };
  
  const [currentPage, setCurrentPage] = useState(1);
  
  const handleClearAll = async () => {
    if (!window.confirm('Are you sure you want to clear all reports?')) return;
    try {
      if (!ipcRenderer) return;
      const result = await ipcRenderer.invoke('clear-all-campaign-reports');
      if (result && result.success) {
        setReports([]);
        alert('All reports cleared successfully');
      } else {
        alert('Clear failed: ' + (result?.message || 'Unknown error'));
      }
    } catch (error) {
      console.error('[MessageReportPanel] Clear reports failed:', error);
      alert('Clear failed: ' + error.message);
    }
  };
  
  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this report?')) return;
    try {
      if (!ipcRenderer) return;
      const result = await ipcRenderer.invoke('delete-campaign-report', id);
      if (result && result.success) {
        setReports(reports.filter(r => r.id !== id));
        alert('Report deleted successfully');
      } else {
        alert('Delete failed: ' + (result?.message || 'Unknown error'));
      }
    } catch (error) {
      console.error('[MessageReportPanel] Delete report failed:', error);
      alert('Delete failed: ' + error.message);
    }
  };
  
  const handleViewReport = async (id) => {
    try {
      if (!ipcRenderer) return;
      const result = await ipcRenderer.invoke('load-campaign-report-detail', id);
      if (result && result.success && result.report) {
        setSelectedReport(result.report);
        setShowCampaignReport(true);
      } else {
        alert('Load report failed: ' + (result?.message || 'Report not found'));
      }
    } catch (error) {
      console.error('[MessageReportPanel] Load report details failed:', error);
      alert('Load failed: ' + error.message);
    }
  };
  
  // ✅ 处理添加联系人到发送列表
  const handleAddToSenderList = (contacts) => {
    console.log('[MessageReportPanel] 添加联系人到发送列表:', contacts);
    
    // ✅ 调用 App.jsx 的处理函数
    if (window.App && window.App.handleAddContactsToBlaster) {
      window.App.handleAddContactsToBlaster(contacts);
    } else {
      console.error('[MessageReportPanel] window.App.handleAddContactsToBlaster 未找到');
      alert('Failed to add contacts: App handler not found');
    }
  };
  
  // 使用 window.CampaignReportDialog
  const CampaignReportDialog = window.CampaignReportDialog;
  
  return (
    <>
      {/* Campaign Report Dialog */}
      {CampaignReportDialog && (
        <CampaignReportDialog 
          show={showCampaignReport}
          reportData={selectedReport}
          onClose={() => setShowCampaignReport(false)}
          onAddToSenderList={handleAddToSenderList}
        />
      )}
      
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
        onClick={onClose}
      />
      
      {/* 面板容器 */}
      <div 
        className="message-report-container" 
        style={{
          position: 'fixed',
          top: 0,
          left: '60px',
          right: 0,
          bottom: 0,
          background: 'var(--app-bg)',
          display: 'flex',
          overflow: 'hidden',
          zIndex: 9999
        }}
        onClick={(e) => e.stopPropagation()}
      >
      {/* 报告列表 */}
      <div className="report-content" style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* 头部 */}
        <div className="report-header" style={{
          padding: '20px 30px',
          background: 'var(--app-surface)',
          borderBottom: '1px solid var(--app-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <h2 style={{
            fontSize: '24px',
            fontWeight: '600',
            color: 'var(--app-text)',
            margin: 0
          }}>Message Report</h2>
          
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <button
              onClick={handleClearAll}
              style={{
                padding: '8px 20px',
                background: 'transparent',
                color: 'var(--app-danger)',
                border: '1px solid var(--app-danger)',
                borderRadius: '6px',
                fontSize: '14px',
                fontWeight: '500',
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                e.target.style.background = 'var(--app-danger)';
                e.target.style.color = '#fff';
              }}
              onMouseLeave={(e) => {
                e.target.style.background = 'transparent';
                e.target.style.color = 'var(--app-danger)';
              }}
            >
              Clear All
            </button>
            
            <button
              onClick={onClose}
              style={{
                padding: '8px 16px',
                background: 'transparent',
                border: 'none',
                fontSize: '24px',
                color: 'var(--app-text-light)',
                cursor: 'pointer',
                lineHeight: '1'
              }}
            >✕</button>
          </div>
        </div>
        
        {/* 表格区域 */}
        <div style={{
          flex: 1,
          overflow: 'auto',
          background: 'var(--app-bg)'
        }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            background: 'var(--app-surface)'
          }}>
            <thead>
              <tr style={{
                background: 'var(--app-surface-2)',
                borderBottom: '2px solid var(--app-border)'
              }}>
                <th style={tableHeaderStyle}>SN</th>
                <th style={tableHeaderStyle}>Name</th>
                <th style={tableHeaderStyle}>Instance</th>
                <th style={tableHeaderStyle}>Numbers</th>
                <th style={tableHeaderStyle}>Message Type</th>
                <th style={tableHeaderStyle}>Message</th>
                <th style={tableHeaderStyle}>Preview</th>
                <th style={tableHeaderStyle}>Status</th>
                <th style={tableHeaderStyle}>Schedule</th>
                <th style={tableHeaderStyle}>Created At</th>
                <th style={tableHeaderStyle}>Action</th>
              </tr>
            </thead>
            <tbody>
              {reports.length > 0 ? reports.map((report, index) => (
                <tr key={report.id} style={{
                  borderBottom: '1px solid var(--app-border-light)',
                  transition: 'background 0.2s'
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'var(--app-surface-hover)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <td style={tableCellStyle}>{index + 1}</td>
                  <td style={tableCellStyle}>{report.name || '-'}</td>
                  <td style={tableCellStyle}>
                    <span style={{
                      display: 'inline-block',
                      padding: '4px 12px',
                      background: '#4caf50',
                      color: '#fff',
                      borderRadius: '12px',
                      fontSize: '12px',
                      fontWeight: '500'
                    }}>{report.instance}</span>
                  </td>
                  <td style={tableCellStyle}>{report.numbers}</td>
                  <td style={tableCellStyle}>
                    <span style={{
                      padding: '4px 10px',
                      background: 'var(--app-surface-2)',
                      borderRadius: '4px',
                      fontSize: '12px',
                      border: '1px solid var(--app-border)'
                    }}>{report.messageType}</span>
                  </td>
                  <td style={tableCellStyle}>{report.message}</td>
                  <td style={tableCellStyle}>
                    <button style={{
                      padding: '4px 12px',
                      background: 'var(--app-info)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      fontSize: '12px',
                      cursor: 'pointer'
                    }}>Preview</button>
                  </td>
                  <td style={tableCellStyle}>
                    <span style={{
                      display: 'inline-block',
                      padding: '4px 12px',
                      background: report.status === 'Completed' ? '#4caf50' : 
                                  report.status === 'Running' ? '#ff9800' : '#f44336',
                      color: '#fff',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: '500'
                    }}>{report.status}</span>
                  </td>
                  <td style={tableCellStyle}>
                    <span style={{
                      display: 'inline-block',
                      padding: '4px 12px',
                      background: report.schedule === 'Yes' ? '#ff9800' : '#ccc',
                      color: '#fff',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: '500'
                    }}>{report.schedule}</span>
                  </td>
                  <td style={tableCellStyle}>{report.createdAt}</td>
                  <td style={tableCellStyle}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <button
                        onClick={() => handleViewReport(report.id)}
                        style={{
                          padding: '6px 12px',
                          background: 'transparent',
                          color: 'var(--app-info)',
                          border: '1px solid var(--app-info)',
                          borderRadius: '4px',
                          fontSize: '12px',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          transition: 'all 0.2s'
                        }}
                        onMouseEnter={(e) => {
                          e.target.style.background = 'var(--app-info)';
                          e.target.style.color = '#fff';
                        }}
                        onMouseLeave={(e) => {
                          e.target.style.background = 'transparent';
                          e.target.style.color = 'var(--app-info)';
                        }}
                      >👁 View Report</button>
                      <button
                        onClick={() => handleDelete(report.id)}
                        style={{
                          padding: '6px 12px',
                          background: 'transparent',
                          color: 'var(--app-danger)',
                          border: '1px solid var(--app-danger)',
                          borderRadius: '4px',
                          fontSize: '12px',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          transition: 'all 0.2s'
                        }}
                        onMouseEnter={(e) => {
                          e.target.style.background = 'var(--app-danger)';
                          e.target.style.color = '#fff';
                        }}
                        onMouseLeave={(e) => {
                          e.target.style.background = 'transparent';
                          e.target.style.color = 'var(--app-danger)';
                        }}
                      >🗑 Delete</button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan="11" style={{
                    padding: '40px',
                    textAlign: 'center',
                    color: 'var(--app-text-light)',
                    fontSize: '14px'
                  }}>
                    No reports available
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        
        {/* 分页 */}
        {reports.length > 0 && (
          <div style={{
            padding: '16px 30px',
            background: 'var(--app-surface)',
            borderTop: '1px solid var(--app-border)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '12px'
          }}>
            <button
              style={{
                padding: '6px 12px',
                background: 'var(--app-surface-2)',
                border: '1px solid var(--app-border)',
                borderRadius: '4px',
                color: 'var(--app-text)',
                cursor: 'pointer',
                fontSize: '14px'
              }}
            >&lt;</button>
            
            <button
              style={{
                padding: '6px 16px',
                background: 'var(--app-info)',
                border: 'none',
                borderRadius: '4px',
                color: '#fff',
                fontWeight: '600',
                fontSize: '14px'
              }}
            >{currentPage}</button>
            
            <button
              style={{
                padding: '6px 12px',
                background: 'var(--app-surface-2)',
                border: '1px solid var(--app-border)',
                borderRadius: '4px',
                color: 'var(--app-text)',
                cursor: 'pointer',
                fontSize: '14px'
              }}
            >&gt;</button>
          </div>
        )}
      </div>
    </div>
    </>
  );
}

// 表格样式
const tableHeaderStyle = {
  padding: '14px 12px',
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
  padding: '14px 12px',
  fontSize: '13px',
  color: 'var(--app-text)',
  verticalAlign: 'middle'
};

window.MessageReportPanel = MessageReportPanel;

