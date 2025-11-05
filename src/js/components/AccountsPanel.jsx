/**
 * IP Management Panel (Standalone)
 * Features:
 * 1. Display all accounts and details
 * 2. IP address, login status, creation time
 * 3. Proxy configuration and management
 * 4. Automatic phone number detection
 */

const { useState, useEffect } = React;

function AccountsPanel({ accounts, onRefresh }) {
  const { ipcRenderer } = window.require('electron');
  
  const [proxyEditDialog, setProxyEditDialog] = useState({ 
    open: false, 
    accountId: null, 
    config: { enabled: false, type: 'http', host: '', port: '', username: '', password: '' }
  });
  const [proxyImportDialog, setProxyImportDialog] = useState({ 
    open: false, 
    text: '',
    selectedAccounts: [] // 选中的账号ID列表
  });

  /**
   * Format timestamp
   */
  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  /**
   * Get status text
   */
  const getStatusText = (status) => {
    switch (status) {
      case 'online': return 'Online';
      case 'offline': return 'Offline';
      case 'banned': return 'Banned';
      case 'loading': return 'Loading';
      default: return 'Unknown';
    }
  };

  /**
   * 获取状态颜色
   */
  const getStatusColor = (status) => {
    switch (status) {
      case 'online': return '#16a34a';
      case 'offline': return '#dc2626';
      case 'banned': return '#ef4444';
      case 'loading': return '#f59e0b';
      default: return '#6b7280';
    }
  };

  /**
   * 🎨 Phone number formatting function - beautify display
   */
  const formatPhoneNumber = (phone) => {
    if (!phone) return 'Not Detected';
    
    // 如果是纯数字，进行格式化
    const cleaned = String(phone).replace(/[^\d]/g, '');
    
    // 马来西亚号码格式 (60 开头): +60 11-7210 0343
    if (cleaned.startsWith('60') && cleaned.length >= 11) {
      const countryCode = cleaned.substring(0, 2);  // 60
      const prefix = cleaned.substring(2, 4);        // 11
      const part1 = cleaned.substring(4, 8);         // 7210
      const part2 = cleaned.substring(8);            // 0343
      return `+${countryCode} ${prefix}-${part1} ${part2}`;
    }
    
    // 中国号码格式 (86 开头): +86 138-0013-8000
    if (cleaned.startsWith('86') && cleaned.length === 13) {
      const countryCode = cleaned.substring(0, 2);   // 86
      const part1 = cleaned.substring(2, 5);         // 138
      const part2 = cleaned.substring(5, 9);         // 0013
      const part3 = cleaned.substring(9);            // 8000
      return `+${countryCode} ${part1}-${part2}-${part3}`;
    }
    
    // 美国号码格式 (1 开头): +1 (415) 555-0123
    if (cleaned.startsWith('1') && cleaned.length === 11) {
      const countryCode = cleaned.substring(0, 1);   // 1
      const area = cleaned.substring(1, 4);          // 415
      const prefix = cleaned.substring(4, 7);        // 555
      const line = cleaned.substring(7);             // 0123
      return `+${countryCode} (${area}) ${prefix}-${line}`;
    }
    
    // 通用格式：添加 + 号和分组
    if (cleaned.length > 10) {
      return '+' + cleaned.substring(0, 2) + ' ' + 
             cleaned.substring(2, cleaned.length - 4) + ' ' + 
             cleaned.substring(cleaned.length - 4);
    }
    
    // 未能识别，返回原始格式
    return phone;
  };

  return (
    <div className="accounts-panel">
      <div className="panel-header">
        <h2>👥 IP Management</h2>
        <div className="panel-actions">
          <button 
            className="btn btn-secondary" 
            onClick={async () => {
              try {
                const result = await ipcRenderer.invoke('fix-all-phone-numbers');
                if (result && result.success) {
                  if (result.fixedCount > 0) {
                    alert(`✓ Successfully fixed ${result.fixedCount} phone number format(s)`);
                  } else {
                    alert('✓ All phone numbers are correct, no fix needed');
                  }
                  if (typeof onRefresh === 'function') {
                    onRefresh();
                  }
                } else {
                  alert(`✗ Fix failed: ${result && result.message || 'Unknown error'}`);
                }
              } catch (err) {
                alert(`✗ Fix error: ${err.message}`);
              }
            }}
            title="Fix phone number formats for all accounts (remove extra spaces)"
          >
            🔧 Fix Phone Numbers
          </button>
          <button 
            className="btn btn-secondary" 
            onClick={() => setProxyImportDialog({ open: true, text: '', selectedAccounts: [] })}
            title="Batch import proxy configurations"
          >
            📥 Import Proxies
          </button>
        </div>
      </div>

      <div className="panel-desc">
        ✨ Auto phone number detection; Right-click proxy cell to configure; Batch proxy import supported
      </div>

      <div className="stats-table-container">
        <table className="stats-table accounts-table">
          <thead>
            <tr>
              <th className="col-index">#</th>
              <th className="col-name">Account Name</th>
              <th className="col-status">Status</th>
              <th className="col-phone">Phone</th>
              <th className="col-ip">IP Address</th>
              <th className="col-proxy">Proxy</th>
              <th className="col-proxy-switch">Proxy Switch</th>
              <th className="col-created">Created At</th>
              <th className="col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {accounts.length === 0 ? (
              <tr>
                <td colSpan="9" className="empty-stats">No accounts</td>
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
                    <td className="col-name" style={{ fontWeight: 600 }}>{acc.name || `Account ${idx + 1}`}</td>
                    <td 
                      className={`col-status status-${acc.status || 'offline'}`}
                      title={getStatusText(acc.status)}
                      style={{ color: getStatusColor(acc.status), fontWeight: 600 }}
                    >
                      {getStatusText(acc.status)}
                    </td>
                    <td
                      className="col-phone"
                      title={acc.phone ? `Phone (Auto-detected): ${formatPhoneNumber(acc.phone)}` : 'Waiting for auto-detection...'}
                      style={{ 
                        fontFamily: 'ui-monospace, "SF Mono", Consolas, monospace',
                        fontSize: '13px',
                        color: acc.phone ? '#16a34a' : '#94a3b8'
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'center' }}>
                        {formatPhoneNumber(acc.phone)}
                        {acc.phone && <span style={{ fontSize: '12px', opacity: 0.6 }}>✓</span>}
                      </span>
                    </td>
                    <td 
                      className="col-ip"
                      title={acc.ipLocation ? 
                        `IP: ${acc.ipAddress}\nCountry: ${acc.ipLocation.country}\nCity: ${acc.ipLocation.city}\nISP: ${acc.ipLocation.isp || 'N/A'}` : 
                        acc.ipAddress || 'No IP address detected'}
                      style={{ 
                        fontFamily: 'ui-monospace, "SF Mono", Consolas, monospace',
                        fontSize: '12px',
                        cursor: acc.ipLocation ? 'help' : 'default'
                      }}
                    >
                      {acc.ipAddress ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                          <span>{acc.ipAddress}</span>
                          {acc.ipLocation && (
                            <span 
                              style={{ 
                                fontSize: '11px', 
                                opacity: 0.7,
                                backgroundColor: 'var(--app-accent-light)',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                color: 'var(--app-primary)'
                              }}
                              title={`${acc.ipLocation.country} - ${acc.ipLocation.city}`}
                            >
                              {acc.ipLocation.countryCode || '🌍'}
                            </span>
                          )}
                        </div>
                      ) : '-'}
                    </td>
                    <td
                      className="col-proxy editable"
                      title={proxy.enabled && proxy.host ? `Proxy enabled\n${proxyText}\nClick or right-click to edit\n\nSupported paste formats:\n1. type://host:port:user:pass\n2. host:port:user:pass\n3. user:pass:host:port` : 'Click or right-click to configure proxy\n\nSupported paste formats:\n1. type://host:port:user:pass\n2. host:port:user:pass\n3. user:pass:host:port'}
                      style={{ cursor: 'pointer', outline: 'none' }}
                      tabIndex="0"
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
                      onPaste={async (e) => {
                        e.preventDefault();
                        const pastedText = e.clipboardData.getData('text').trim();
                        
                        console.log(`[PASTE] 接收到粘贴内容: ${pastedText}`);
                        
                        let proxyConfig = null;
                        
                        // 格式1: type://host:port:username:password (如: ssh://47.254.254.139:43001:user:pass)
                        let match = pastedText.match(/^(\w+):\/\/([^:]+):(\d+)(?::([^:]+)(?::(.+))?)?$/);
                        if (match) {
                          const [, rawType, host, port, username, password] = match;
                          const type = rawType.toLowerCase() === 'ssh' ? 'socks5' : rawType.toLowerCase();
                          proxyConfig = { type, host, port, username: username || '', password: password || '' };
                          console.log(` [PASTE] 解析格式1 (type://host:port:user:pass):`, proxyConfig);
                        }
                        
                        // 格式2: host:port:username:password (如: us.novproxy.io:1000:user:pass)
                        if (!proxyConfig) {
                          match = pastedText.match(/^([a-zA-Z0-9\.\-]+):(\d+):([^:]+):(.+)$/);
                          if (match) {
                            const [, host, port, username, password] = match;
                            proxyConfig = { type: 'socks5', host, port, username, password };
                            console.log(` [PASTE] 解析格式2 (host:port:user:pass):`, proxyConfig);
                          }
                        }
                        
                        // 格式3: username:password:host:port (如: user:pass:ep.ipflygates.com:6616)
                        if (!proxyConfig) {
                          match = pastedText.match(/^([^:]+):([^:]+):([a-zA-Z0-9\.\-]+):(\d+)$/);
                          if (match) {
                            const [, username, password, host, port] = match;
                            proxyConfig = { type: 'socks5', host, port, username, password };
                            console.log(` [PASTE] 解析格式3 (user:pass:host:port):`, proxyConfig);
                          }
                        }
                        
                        if (proxyConfig) {
                          // 添加 enabled 标志
                          proxyConfig.enabled = true;
                          
                          console.log(`[PASTE] 准备保存到账号 ID: ${acc.id}`, proxyConfig);
                          
                          // 直接保存，不打开对话框
                          try {
                            const result = await ipcRenderer.invoke('update-account-proxy', acc.id, proxyConfig);
                            console.log(`[PASTE] IPC 调用结果:`, result);
                            
                            if (result && result.success) {
                              if (typeof onRefresh === 'function') {
                                onRefresh();
                              }
                              console.log(` [PASTE] 代理已自动配置并启用: ${proxyConfig.type}://${proxyConfig.host}:${proxyConfig.port}`);
                              // 用户友好的提示
                              alert(`✓ Proxy configured successfully!\n\nType: ${proxyConfig.type}\nAddress: ${proxyConfig.host}:${proxyConfig.port}\nUser: ${proxyConfig.username}`);
                            } else {
                              console.error(`[PASTE] Save failed:`, result);
                              alert(`Save failed: ${(result && result.message) || 'Unknown error'}`);
                            }
                          } catch (err) {
                            console.error(`[PASTE] Exception:`, err);
                            alert(`Proxy save error: ${err.message}`);
                          }
                        } else {
                          // 格式不匹配，打开对话框让用户手动输入
                          console.log(` [PASTE] 无法识别代理格式: ${pastedText}`);
                          setProxyEditDialog({ 
                            open: true, 
                            accountId: acc.id, 
                            config: proxy.host ? { ...proxy } : { enabled: false, type: 'http', host: '', port: '', username: '', password: '' }
                          });
                        }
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
                              const result = await ipcRenderer.invoke('update-account-proxy', acc.id, { 
                                ...proxy,
                                enabled: e.target.checked 
                              });
                              if (result && result.success) {
                                if (typeof onRefresh === 'function') {
                                  onRefresh();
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
                    <td className="col-created" style={{ fontSize: '12px', color: 'var(--app-text-secondary)' }}>
                      {formatDate(acc.createdAt)}
                    </td>
                    <td className="col-actions">
                        <button
                        className="btn btn-secondary btn-small"
                        disabled={!proxy.enabled || !proxy.host || !proxy.port}
                        onClick={async () => {
                          try {
                            const testBtn = document.activeElement;
                            const originalText = testBtn.textContent;
                            testBtn.textContent = 'Testing...';
                            testBtn.disabled = true;
                            
                            const result = await ipcRenderer.invoke('test-proxy', acc.id);
                            
                            testBtn.textContent = originalText;
                            testBtn.disabled = false;
                            
                            if (result && result.success) {
                              alert(`✓ Proxy connected\n\nIP: ${result.ip}\nLocation: ${result.location || 'Unknown'}\nLatency: ${result.latency}ms`);
                            } else {
                              alert(`✗ Proxy connection failed\n\n${(result && result.message) || 'Unknown error'}`);
                            }
                          } catch (err) {
                            alert(`Proxy test error: ${err.message}`);
                          }
                        }}
                        title={!proxy.enabled || !proxy.host || !proxy.port ? 'Please configure and enable proxy first' : 'Test proxy connection'}
                      >
                        Test
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Proxy Edit Dialog */}
      {proxyEditDialog.open && (
        <div className="dialog-overlay" onClick={() => setProxyEditDialog({ ...proxyEditDialog, open: false })}>
          <div className="dialog-content" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-header">
              <h3>🔧 Configure Proxy</h3>
              <button className="dialog-close" onClick={() => setProxyEditDialog({ ...proxyEditDialog, open: false })}>✕</button>
            </div>
            <div className="dialog-body">
              <div className="form-group">
                <label>Proxy Type:</label>
                <select 
                  value={proxyEditDialog.config.type || 'http'}
                  onChange={(e) => setProxyEditDialog({ ...proxyEditDialog, config: { ...proxyEditDialog.config, type: e.target.value } })}
                >
                  <option value="http">HTTP</option>
                  <option value="https">HTTPS</option>
                  <option value="socks5">SOCKS5</option>
                  <option value="socks4">SOCKS4</option>
                </select>
              </div>
              <div className="form-group">
                <label>Host Address:</label>
                <input 
                  type="text" 
                  placeholder="e.g.: proxy.example.com or 192.168.1.100"
                  value={proxyEditDialog.config.host || ''}
                  onChange={(e) => setProxyEditDialog({ ...proxyEditDialog, config: { ...proxyEditDialog.config, host: e.target.value } })}
                />
              </div>
              <div className="form-group">
                <label>Port:</label>
                <input 
                  type="number" 
                  placeholder="e.g.: 8080"
                  value={proxyEditDialog.config.port || ''}
                  onChange={(e) => setProxyEditDialog({ ...proxyEditDialog, config: { ...proxyEditDialog.config, port: e.target.value } })}
                />
              </div>
              <div className="form-group">
                <label>Username (Optional):</label>
                <input 
                  type="text" 
                  placeholder="Enter username if authentication required"
                  value={proxyEditDialog.config.username || ''}
                  onChange={(e) => setProxyEditDialog({ ...proxyEditDialog, config: { ...proxyEditDialog.config, username: e.target.value } })}
                />
              </div>
              <div className="form-group">
                <label>Password (Optional):</label>
                <input 
                  type="password" 
                  placeholder="Enter password if authentication required"
                  value={proxyEditDialog.config.password || ''}
                  onChange={(e) => setProxyEditDialog({ ...proxyEditDialog, config: { ...proxyEditDialog.config, password: e.target.value } })}
                />
              </div>
            </div>
            <div className="dialog-footer">
              <button className="btn btn-secondary" onClick={() => setProxyEditDialog({ ...proxyEditDialog, open: false })}>Cancel</button>
              <button 
                className="btn btn-primary"
                onClick={async () => {
                  try {
                    const result = await ipcRenderer.invoke('update-account-proxy', proxyEditDialog.accountId, {
                      ...proxyEditDialog.config,
                      enabled: Boolean(proxyEditDialog.config.host && proxyEditDialog.config.port)
                    });
                    if (result && result.success) {
                      setProxyEditDialog({ ...proxyEditDialog, open: false });
                      if (typeof onRefresh === 'function') {
                        onRefresh();
                      }
                    } else {
                      alert(`Save failed: ${(result && result.message) || 'Unknown error'}`);
                    }
                  } catch (err) {
                    alert(`Proxy save error: ${err.message}`);
                  }
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Import Proxies Dialog */}
      {proxyImportDialog.open && (
        <div className="dialog-overlay" onClick={() => setProxyImportDialog({ open: false, text: '', selectedAccounts: [] })}>
          <div className="dialog-content" style={{ width: '700px', maxHeight: '85vh' }} onClick={(e) => e.stopPropagation()}>
            <div className="dialog-header">
              <h3>📥 Batch Import Proxies</h3>
              <button className="dialog-close" onClick={() => setProxyImportDialog({ open: false, text: '', selectedAccounts: [] })}>✕</button>
            </div>
            <div className="dialog-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
              {/* Account Selection Area */}
              <div style={{ marginBottom: '16px', padding: '12px', background: 'var(--app-surface-2)', borderRadius: '6px', border: '1px solid var(--app-border-light)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <label style={{ fontSize: '14px', fontWeight: '600', color: 'var(--app-text)' }}>
                    Select Accounts ({proxyImportDialog.selectedAccounts.length}/{accounts.length})
                  </label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button 
                      className="btn btn-secondary btn-small"
                      onClick={() => setProxyImportDialog({ 
                        ...proxyImportDialog, 
                        selectedAccounts: accounts.map(acc => acc.id) 
                      })}
                      style={{ padding: '4px 12px', fontSize: '12px' }}
                    >
                      Select All
                    </button>
                    <button 
                      className="btn btn-secondary btn-small"
                      onClick={() => setProxyImportDialog({ 
                        ...proxyImportDialog, 
                        selectedAccounts: [] 
                      })}
                      style={{ padding: '4px 12px', fontSize: '12px' }}
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div style={{ 
                  display: 'grid', 
                  gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', 
                  gap: '8px',
                  maxHeight: '180px',
                  overflowY: 'auto',
                  padding: '8px',
                  background: 'var(--app-surface)',
                  borderRadius: '4px',
                  border: '1px solid var(--app-border-light)'
                }}>
                  {accounts.map((acc, idx) => (
                    <label key={acc.id} style={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: '8px',
                      padding: '6px 10px',
                      background: proxyImportDialog.selectedAccounts.includes(acc.id) ? 'var(--app-accent-light)' : 'var(--app-surface)',
                      border: `1px solid ${proxyImportDialog.selectedAccounts.includes(acc.id) ? 'var(--app-accent)' : 'var(--app-border-light)'}`,
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '13px',
                      transition: 'all 0.2s'
                    }}>
                      <input 
                        type="checkbox"
                        checked={proxyImportDialog.selectedAccounts.includes(acc.id)}
                        onChange={(e) => {
                          const newSelected = e.target.checked
                            ? [...proxyImportDialog.selectedAccounts, acc.id]
                            : proxyImportDialog.selectedAccounts.filter(id => id !== acc.id);
                          setProxyImportDialog({ ...proxyImportDialog, selectedAccounts: newSelected });
                        }}
                        style={{ cursor: 'pointer' }}
                      />
                      <span style={{ 
                        color: 'var(--app-text-secondary)', 
                        fontWeight: '500',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        #{idx + 1} {acc.name}
                      </span>
                    </label>
                  ))}
                </div>
                <p style={{ marginTop: '8px', fontSize: '12px', color: 'var(--app-text-secondary)' }}>
                  💡 Proxies will be assigned to selected accounts in order
                </p>
              </div>

              {/* Proxy List Input */}
              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '600', color: 'var(--app-text)' }}>
                  Proxy List
                </label>
                <p style={{ marginBottom: '8px', fontSize: '13px', color: 'var(--app-text-secondary)' }}>
                  One proxy per line, format: <code style={{ background: 'var(--app-surface-2)', padding: '2px 6px', borderRadius: '3px' }}>type://host:port:username:password</code>
                </p>
                <p style={{ marginBottom: '12px', fontSize: '12px', color: 'var(--app-text-light)' }}>
                  Example:<br/>
                  <code style={{ display: 'block', background: 'var(--app-surface-2)', padding: '8px', borderRadius: '3px', marginTop: '4px' }}>
                    http://proxy1.com:8080:user1:pass1<br/>
                    socks5://proxy2.com:1080:user2:pass2<br/>
                    http://proxy3.com:3128
                  </code>
                </p>
                <textarea
                  value={proxyImportDialog.text}
                  onChange={(e) => setProxyImportDialog({ ...proxyImportDialog, text: e.target.value })}
                  placeholder="Paste proxy list..."
                  rows={8}
                  style={{ 
                    width: '100%', 
                    fontFamily: 'monospace', 
                    fontSize: '12px',
                    padding: '8px',
                    border: '1px solid #d1d5db',
                    borderRadius: '4px',
                    resize: 'vertical'
                  }}
                />
              </div>
            </div>
            <div className="dialog-footer">
              <button className="btn btn-secondary" onClick={() => setProxyImportDialog({ open: false, text: '', selectedAccounts: [] })}>Cancel</button>
              <button 
                className="btn btn-primary"
                disabled={proxyImportDialog.selectedAccounts.length === 0}
                onClick={async () => {
                  try {
                    const lines = proxyImportDialog.text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
                    if (lines.length === 0) {
                      alert('Please enter proxy list');
                      return;
                    }
                    
                    if (proxyImportDialog.selectedAccounts.length === 0) {
                      alert('Please select at least one account');
                      return;
                    }
                    
                    // Get selected accounts (in original order)
                    const selectedAccountsList = accounts.filter(acc => 
                      proxyImportDialog.selectedAccounts.includes(acc.id)
                    );
                    
                    if (lines.length > selectedAccountsList.length) {
                      alert(`Proxy count (${lines.length}) exceeds selected accounts (${selectedAccountsList.length}), only first ${selectedAccountsList.length} will be imported`);
                    } else if (lines.length < selectedAccountsList.length) {
                      alert(`Proxy count (${lines.length}) is less than selected accounts (${selectedAccountsList.length}), some accounts won't get proxies`);
                    }
                    
                    let successCount = 0;
                    let failedCount = 0;
                    for (let i = 0; i < Math.min(lines.length, selectedAccountsList.length); i++) {
                      const line = lines[i];
                      
                      // 解析代理（支持三种格式）
                      let proxyConfig = null;
                      
                      // 格式1: type://host:port:username:password
                      let match = line.match(/^(\w+):\/\/([^:]+):(\d+)(?::([^:]+)(?::(.+))?)?$/);
                      if (match) {
                        const [, rawType, host, port, username, password] = match;
                        const type = rawType.toLowerCase() === 'ssh' ? 'socks5' : rawType.toLowerCase();
                        proxyConfig = { type, host, port, username: username || '', password: password || '' };
                      }
                      
                      // 格式2: host:port:username:password
                      if (!proxyConfig) {
                        match = line.match(/^([a-zA-Z0-9\.\-]+):(\d+):([^:]+):(.+)$/);
                        if (match) {
                          const [, host, port, username, password] = match;
                          proxyConfig = { type: 'socks5', host, port, username, password };
                        }
                      }
                      
                      // 格式3: username:password:host:port
                      if (!proxyConfig) {
                        match = line.match(/^([^:]+):([^:]+):([a-zA-Z0-9\.\-]+):(\d+)$/);
                        if (match) {
                          const [, username, password, host, port] = match;
                          proxyConfig = { type: 'socks5', host, port, username, password };
                        }
                      }
                      
                      if (!proxyConfig) {
                        console.warn(`[批量导入] 跳过无效代理格式：${line}`);
                        failedCount++;
                        continue;
                      }
                      
                      proxyConfig.enabled = true;
                      console.log(`[批量导入] 第${i + 1}个代理 → 账号 ${selectedAccountsList[i].name}:`, proxyConfig);
                      
                      const result = await ipcRenderer.invoke('update-account-proxy', selectedAccountsList[i].id, proxyConfig);
                      if (result && result.success) {
                        successCount++;
                      } else {
                        failedCount++;
                      }
                    }
                    
                    setProxyImportDialog({ open: false, text: '', selectedAccounts: [] });
                    if (typeof onRefresh === 'function') {
                      onRefresh();
                    }
                    
                    let message = `✓ Successfully imported ${successCount} proxy config(s)`;
                    if (failedCount > 0) {
                      message += `\n✗ Failed: ${failedCount}`;
                    }
                    alert(message);
                  } catch (err) {
                    alert(`Import error: ${err.message}`);
                  }
                }}
              >
                Import to Selected Accounts
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

window.AccountsPanel = AccountsPanel;













