/**
 * 账号列表组件
 * 功能：
 * 1. 显示所有账号
 * 2. 选择账号
 * 3. 添加/删除/清空账号
 */

function AccountList({
  accounts,
  selectedAccount,
  onSelectAccount,
  onAddAccount,
  onDeleteAccount,
  onClearAccounts,
  onEditAccountName,
  currentModule,
  onSelectModule,
  onOpenSettings
}) {
  
  const handleModuleClick = (moduleKey) => {
    console.log('[AccountList] Module clicked:', moduleKey);
    if (typeof onSelectModule === 'function') {
      console.log('[AccountList] Calling onSelectModule');
      onSelectModule(moduleKey);
    } else {
      console.error('[AccountList] onSelectModule is not a function');
    }
  };

  /**
   * Get status color
   */
  const getStatusColor = (status) => {
    switch (status) {
      case 'online':
        return '#25D366'; // WhatsApp Green
      case 'offline':
        return '#999';
      case 'error':
        return '#E74C3C';
      default:
        return '#999';
    }
  };

  /**
   * Get status text
   */
  const getStatusText = (status) => {
    switch (status) {
      case 'online':
        return 'Online';
      case 'offline':
        return 'Offline';
      case 'error':
        return 'Error';
      default:
        return 'Unknown';
    }
  };

  return (
    <div className="account-list-container">
      {/* Header */}
      <div className="account-list-header">
        <h2>IP Management</h2>
        <span className="account-count">{accounts.length}/100</span>
      </div>

      {/* Action Buttons */}
      <div className="account-actions">
        <button className="btn-add" onClick={onAddAccount} title="Add New Account">
          <img src="../assets/icons/添加新账号.png" alt="Add" style={{width: '16px', height: '16px', display: 'block'}} />
        </button>
        <button className="btn-clear" onClick={onClearAccounts} title="Clear All Accounts">
          <img src="../assets/icons/删除.png" alt="Delete" style={{width: '16px', height: '16px', display: 'block'}} />
        </button>
      </div>

      {/* Function Module Buttons */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        padding: '12px 8px',
        borderBottom: '1px solid #e0e0e0'
      }}>
        <button
          onClick={() => handleModuleClick('smart-engagement')}
          title="Smart Engagement"
          style={{
            width: '44px',
            height: '44px',
            padding: '6px',
            background: currentModule === 'smart-engagement' ? 'var(--app-accent-light)' : 'transparent',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            outline: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.2s'
          }}
        >
          <img src="../assets/icons/自动养号.png" alt="Engagement" style={{width: '16px', height: '16px', display: 'block'}} />
        </button>
        <button
          onClick={() => handleModuleClick('template-manager')}
          title="Template Manager"
          style={{
            width: '44px',
            height: '44px',
            padding: '6px',
            background: currentModule === 'template-manager' ? 'var(--app-accent-light)' : 'transparent',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            outline: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.2s'
          }}
        >
          <img src="../assets/icons/template.png" alt="Template Manager" style={{width: '16px', height: '16px', display: 'block'}} />
        </button>
        <button
          onClick={() => handleModuleClick('blaster')}
          title="Mass Sender"
          style={{
            width: '44px',
            height: '44px',
            padding: '6px',
            background: currentModule === 'blaster' ? 'var(--app-accent-light)' : 'transparent',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            outline: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.2s'
          }}
        >
          <img src="../assets/icons/mass.png" alt="Mass Sender" style={{width: '16px', height: '16px', display: 'block'}} />
        </button>
        <button
          onClick={() => handleModuleClick('number-filter')}
          title="Number Filter"
          style={{
            width: '44px',
            height: '44px',
            padding: '6px',
            background: currentModule === 'number-filter' ? 'var(--app-accent-light)' : 'transparent',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            outline: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.2s'
          }}
        >
          <img src="../assets/icons/滤网损耗.png" alt="Number Filter" style={{width: '16px', height: '16px', display: 'block'}} />
        </button>
        <button
          onClick={() => {
            console.log('[AccountList] Message Report button clicked!');
            handleModuleClick('message-report');
          }}
          title="Message Report"
          style={{
            width: '44px',
            height: '44px',
            padding: '6px',
            background: currentModule === 'message-report' ? 'var(--app-accent-light)' : 'transparent',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            outline: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.2s'
          }}
        >
          <img src="../assets/icons/Message Report.png" alt="Message Report" style={{width: '16px', height: '16px', display: 'block'}} />
        </button>
        <button
          onClick={() => handleModuleClick('accounts')}
          title="IP Management"
          style={{
            width: '44px',
            height: '44px',
            padding: '6px',
            background: currentModule === 'accounts' ? 'var(--app-accent-light)' : 'transparent',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            outline: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.2s'
          }}
        >
          <img src="../assets/icons/IP管理.png" alt="IP Management" style={{width: '16px', height: '16px', display: 'block'}} />
        </button>
      </div>

      {/* Dark Mode Toggle */}
      <div style={{
        padding: '12px 0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 'auto'
      }}>
        {window.ThemeToggle && React.createElement(window.ThemeToggle)}
      </div>

      {/* Account List */}
      <div className="account-list">
        {accounts.length === 0 ? (
          <div className="empty-message">
            No accounts yet, please add an account
          </div>
        ) : (
          accounts.map((account, index) => {
            // Build detailed tooltip info
            const tooltipInfo = [
              `Number: ${index + 1}`,
              `Account: ${account.name}`,
              `Phone: ${account.phone || 'Not Detected'}`,
              `Status: ${getStatusText(account.status)}`,
              account.proxy?.enabled ? `Proxy: ${account.proxy.type}://${account.proxy.host}:${account.proxy.port}` : 'Proxy: Not Enabled'
            ].join('\n');

            return (
              <div
                key={account.id}
                className={`account-item ${selectedAccount?.id === account.id ? 'active' : ''}`}
                data-account-id={account.id}
                onClick={() => {
                  console.log('[AccountList] Account clicked:', account.name);
                  // 只选择账号，不切换模块
                  if (onSelectAccount) {
                    onSelectAccount(account);
                  }
                }}
                onContextMenu={(e) => { e.preventDefault(); onEditAccountName && onEditAccountName(account); }}
                title={tooltipInfo}
              >
                {/* 账号头像/图标 */}
                <div className="account-icon-wrapper">
                  {account.avatarUrl ? (
                    // 显示真实头像
                    <img 
                      src={account.avatarUrl} 
                      alt={account.name} 
                      className="account-avatar" 
                      onError={(e) => {
                        // 头像加载失败时回退到默认图标
                        e.target.style.display = 'none';
                        e.target.nextElementSibling.style.display = 'block';
                      }}
                    />
                  ) : null}
                  {/* 默认图标（无头像时显示） */}
                  <img 
                    src="../assets/icons/user-management.png" 
                    alt="用户" 
                    className="account-icon" 
                    style={{ display: account.avatarUrl ? 'none' : 'block' }}
                  />
                </div>

                {/* 删除按钮（悬停显示） */}
                <button
                  className="btn-delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteAccount(account.id);
                  }}
                  title="Delete this account"
                >
                  ✖
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

window.AccountList = AccountList;

