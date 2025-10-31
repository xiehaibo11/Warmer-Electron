/**
 * 账号管理面板（独立）
 * 功能：
 * 1. 显示所有账号及详细信息
 * 2. IP地址、登录状态、创建时间
 * 3. 代理配置和管理
 * 4. 手机号自动检测
 */

const { useState, useEffect } = React;

function AccountsPanel({ accounts, onRefresh }) {
  const { ipcRenderer } = window.require('electron');
  
  const [proxyEditDialog, setProxyEditDialog] = useState({ 
    open: false, 
    accountId: null, 
    config: { enabled: false, type: 'http', host: '', port: '', username: '', password: '' }
  });
  const [proxyImportDialog, setProxyImportDialog] = useState({ open: false, text: '' });

  /**
   * 格式化时间
   */
  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    const date = new Date(timestamp);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  /**
   * 获取状态文本
   */
  const getStatusText = (status) => {
    switch (status) {
      case 'online': return '在线';
      case 'offline': return '离线';
      case 'banned': return '封禁';
      case 'loading': return '加载中';
      default: return '未知';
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
   * 🎨 手机号格式化函数 - 美化显示
   */
  const formatPhoneNumber = (phone) => {
    if (!phone) return '未检测';
    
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
        <h2>👥 账号管理</h2>
        <div className="panel-actions">
          <button 
            className="btn btn-secondary" 
            onClick={async () => {
              try {
                const result = await ipcRenderer.invoke('fix-all-phone-numbers');
                if (result && result.success) {
                  if (result.fixedCount > 0) {
                    alert(`✅ 成功修复 ${result.fixedCount} 个账号的手机号格式`);
                  } else {
                    alert('✓ 所有手机号格式正确，无需修复');
                  }
                  if (typeof onRefresh === 'function') {
                    onRefresh();
                  }
                } else {
                  alert(`❌ 修复失败：${result && result.message || '未知错误'}`);
                }
              } catch (err) {
                alert(`❌ 修复异常：${err.message}`);
              }
            }}
            title="修复所有账号的手机号格式（清除多余空格）"
          >
            🔧 修复手机号
          </button>
          <button 
            className="btn btn-secondary" 
            onClick={() => setProxyImportDialog({ open: true, text: '' })}
            title="批量导入代理配置"
          >
            📥 导入代理
          </button>
        </div>
      </div>

      <div className="panel-desc">
        ✨ 手机号自动检测；右击代理单元格可配置代理；支持批量导入代理配置
      </div>

      <div className="stats-table-container">
        <table className="stats-table accounts-table">
          <thead>
            <tr>
              <th className="col-index">#</th>
              <th className="col-name">账号名称</th>
              <th className="col-status">状态</th>
              <th className="col-phone">手机号</th>
              <th className="col-ip">IP地址</th>
              <th className="col-proxy">代理</th>
              <th className="col-proxy-switch">代理开关</th>
              <th className="col-created">创建时间</th>
              <th className="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            {accounts.length === 0 ? (
              <tr>
                <td colSpan="9" className="empty-stats">暂无账号</td>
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
                    <td className="col-name" style={{ fontWeight: 600 }}>{acc.name || `账号${idx + 1}`}</td>
                    <td 
                      className={`col-status status-${acc.status || 'offline'}`}
                      title={getStatusText(acc.status)}
                      style={{ color: getStatusColor(acc.status), fontWeight: 600 }}
                    >
                      {getStatusText(acc.status)}
                    </td>
                    <td
                      className="col-phone"
                      title={acc.phone ? `手机号（自动检测）: ${formatPhoneNumber(acc.phone)}` : '等待自动检测...'}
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
                        `IP: ${acc.ipAddress}\n国家: ${acc.ipLocation.country}\n城市: ${acc.ipLocation.city}\nISP: ${acc.ipLocation.isp || 'N/A'}` : 
                        acc.ipAddress || '未检测到IP地址'}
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
                                backgroundColor: '#f0f9ff',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                color: '#0369a1'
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
                    <td className="col-created" style={{ fontSize: '12px', color: '#6b7280' }}>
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

      {/* 代理编辑对话框 */}
      {proxyEditDialog.open && (
        <div className="dialog-overlay" onClick={() => setProxyEditDialog({ ...proxyEditDialog, open: false })}>
          <div className="dialog-content" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-header">
              <h3>🔧 配置代理</h3>
              <button className="dialog-close" onClick={() => setProxyEditDialog({ ...proxyEditDialog, open: false })}>✕</button>
            </div>
            <div className="dialog-body">
              <div className="form-group">
                <label>代理类型：</label>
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
                <label>主机地址：</label>
                <input 
                  type="text" 
                  placeholder="例如: proxy.example.com 或 192.168.1.100"
                  value={proxyEditDialog.config.host || ''}
                  onChange={(e) => setProxyEditDialog({ ...proxyEditDialog, config: { ...proxyEditDialog.config, host: e.target.value } })}
                />
              </div>
              <div className="form-group">
                <label>端口：</label>
                <input 
                  type="number" 
                  placeholder="例如: 8080"
                  value={proxyEditDialog.config.port || ''}
                  onChange={(e) => setProxyEditDialog({ ...proxyEditDialog, config: { ...proxyEditDialog.config, port: e.target.value } })}
                />
              </div>
              <div className="form-group">
                <label>用户名（可选）：</label>
                <input 
                  type="text" 
                  placeholder="如需认证，请输入用户名"
                  value={proxyEditDialog.config.username || ''}
                  onChange={(e) => setProxyEditDialog({ ...proxyEditDialog, config: { ...proxyEditDialog.config, username: e.target.value } })}
                />
              </div>
              <div className="form-group">
                <label>密码（可选）：</label>
                <input 
                  type="password" 
                  placeholder="如需认证，请输入密码"
                  value={proxyEditDialog.config.password || ''}
                  onChange={(e) => setProxyEditDialog({ ...proxyEditDialog, config: { ...proxyEditDialog.config, password: e.target.value } })}
                />
              </div>
            </div>
            <div className="dialog-footer">
              <button className="btn btn-secondary" onClick={() => setProxyEditDialog({ ...proxyEditDialog, open: false })}>取消</button>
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

      {/* 批量导入代理对话框 */}
      {proxyImportDialog.open && (
        <div className="dialog-overlay" onClick={() => setProxyImportDialog({ open: false, text: '' })}>
          <div className="dialog-content" style={{ width: '600px' }} onClick={(e) => e.stopPropagation()}>
            <div className="dialog-header">
              <h3>📥 批量导入代理</h3>
              <button className="dialog-close" onClick={() => setProxyImportDialog({ open: false, text: '' })}>✕</button>
            </div>
            <div className="dialog-body">
              <p style={{ marginBottom: '12px', fontSize: '13px', color: '#6b7280' }}>
                每行一个代理，格式：<code style={{ background: '#f3f4f6', padding: '2px 6px', borderRadius: '3px' }}>type://host:port:username:password</code>
              </p>
              <p style={{ marginBottom: '12px', fontSize: '12px', color: '#9ca3af' }}>
                示例：<br/>
                <code style={{ display: 'block', background: '#f3f4f6', padding: '8px', borderRadius: '3px', marginTop: '4px' }}>
                  http://proxy1.com:8080:user1:pass1<br/>
                  socks5://proxy2.com:1080:user2:pass2<br/>
                  http://proxy3.com:3128
                </code>
              </p>
              <textarea
                value={proxyImportDialog.text}
                onChange={(e) => setProxyImportDialog({ ...proxyImportDialog, text: e.target.value })}
                placeholder="粘贴代理列表..."
                rows={10}
                style={{ width: '100%', fontFamily: 'monospace', fontSize: '12px' }}
              />
            </div>
            <div className="dialog-footer">
              <button className="btn btn-secondary" onClick={() => setProxyImportDialog({ open: false, text: '' })}>取消</button>
              <button 
                className="btn btn-primary"
                onClick={async () => {
                  try {
                    const lines = proxyImportDialog.text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
                    if (lines.length === 0) {
                      alert('请输入代理列表');
                      return;
                    }
                    if (lines.length > accounts.length) {
                      alert(`代理数量（${lines.length}）超过账号数量（${accounts.length}），将只导入前${accounts.length}个`);
                    }
                    
                    let successCount = 0;
                    for (let i = 0; i < Math.min(lines.length, accounts.length); i++) {
                      const line = lines[i];
                      const match = line.match(/^(\w+):\/\/([^:]+):(\d+)(?::([^:]+)(?::(.+))?)?$/);
                      if (!match) {
                        console.warn(`跳过无效代理格式：${line}`);
                        continue;
                      }
                      const [, type, host, port, username, password] = match;
                      const result = await ipcRenderer.invoke('update-account-proxy', accounts[i].id, {
                        type,
                        host,
                        port,
                        username: username || '',
                        password: password || '',
                        enabled: true
                      });
                      if (result && result.success) {
                        successCount++;
                      }
                    }
                    
                    setProxyImportDialog({ open: false, text: '' });
                    if (typeof onRefresh === 'function') {
                      onRefresh();
                    }
                    alert(`✓ 成功导入 ${successCount} 个代理配置`);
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
    </div>
  );
}

window.AccountsPanel = AccountsPanel;













