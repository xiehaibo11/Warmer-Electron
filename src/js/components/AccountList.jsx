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
    if (typeof onSelectModule === 'function') {
      onSelectModule(moduleKey);
    }
  };

  /**
   * 获取状态颜色
   */
  const getStatusColor = (status) => {
    switch (status) {
      case 'online':
        return '#25D366'; // WhatsApp 绿色
      case 'offline':
        return '#999';
      case 'error':
        return '#E74C3C';
      default:
        return '#999';
    }
  };

  /**
   * 获取状态文本
   */
  const getStatusText = (status) => {
    switch (status) {
      case 'online':
        return '在线';
      case 'offline':
        return '离线';
      case 'error':
        return '错误';
      default:
        return '未知';
    }
  };

  return (
    <div className="account-list-container">
      {/* 头部标题 */}
      <div className="account-list-header">
        <h2>账号管理</h2>
        <span className="account-count">{accounts.length}/100</span>
      </div>

      {/* 操作按钮 */}
      <div className="account-actions">
        <button className="btn-add" onClick={onAddAccount} title="添加新账号">
          <img src="../assets/icons/添加新账号.png" alt="添加" style={{width: '32px', height: '32px', display: 'block'}} />
        </button>
        <button className="btn-clear" onClick={onClearAccounts} title="清空所有账号">
          <img src="../assets/icons/删除.png" alt="删除" style={{width: '28px', height: '28px', display: 'block'}} />
        </button>
      </div>

      {/* 功能模块按钮 */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        padding: '12px 8px',
        borderBottom: '1px solid #e0e0e0'
      }}>
        <button
          onClick={() => handleModuleClick('smart-engagement')}
          title="自动养号"
          style={{
            width: '44px',
            height: '44px',
            padding: '6px',
            background: currentModule === 'smart-engagement' ? '#e3f2fd' : 'transparent',
            border: currentModule === 'smart-engagement' ? '2px solid #2196F3' : 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            outline: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <img src="../assets/icons/自动养号.png" alt="养号" style={{width: '32px', height: '32px', display: 'block'}} />
        </button>
        <button
          onClick={() => handleModuleClick('blaster')}
          title="批量群发"
          style={{
            width: '44px',
            height: '44px',
            padding: '6px',
            background: currentModule === 'blaster' ? '#e3f2fd' : 'transparent',
            border: currentModule === 'blaster' ? '2px solid #2196F3' : 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            outline: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <img src="../assets/icons/mass.png" alt="群发" style={{width: '32px', height: '32px', display: 'block'}} />
        </button>
        <button
          onClick={() => handleModuleClick('contact')}
          title="联系人管理"
          style={{
            width: '44px',
            height: '44px',
            padding: '6px',
            background: currentModule === 'contact' ? '#e3f2fd' : 'transparent',
            border: currentModule === 'contact' ? '2px solid #2196F3' : 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            outline: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <img src="../assets/icons/contact.png" alt="联系人" style={{width: '32px', height: '32px', display: 'block'}} />
        </button>
        <button
          onClick={() => handleModuleClick('accounts')}
          title="账号管理"
          style={{
            width: '44px',
            height: '44px',
            padding: '6px',
            background: currentModule === 'accounts' ? '#e3f2fd' : 'transparent',
            border: currentModule === 'accounts' ? '2px solid #2196F3' : 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            outline: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <img src="../assets/icons/IP管理.png" alt="账号" style={{width: '32px', height: '32px', display: 'block'}} />
        </button>
      </div>

      {/* 账号列表 */}
      <div className="account-list">
        {accounts.length === 0 ? (
          <div className="empty-message">
            暂无账号，请添加账号
          </div>
        ) : (
          accounts.map((account, index) => {
            // 构建详细的悬浮提示信息
            const tooltipInfo = [
              `序号: ${index + 1}`,
              `账号: ${account.name}`,
              `手机: ${account.phone || '未检测'}`,
              `状态: ${getStatusText(account.status)}`,
              account.proxy?.enabled ? `代理: ${account.proxy.type}://${account.proxy.host}:${account.proxy.port}` : '代理: 未启用'
            ].join('\n');

            return (
              <div
                key={account.id}
                className={`account-item ${selectedAccount?.id === account.id ? 'active' : ''}`}
                data-account-id={account.id}
                onClick={() => onSelectAccount(account)}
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
                  {/* 状态徽章：根据账号状态切换颜色（online/banned/offline） */}
                  <div className={`status-badge ${account.status === 'banned' ? 'banned' : account.status === 'online' ? 'online' : 'offline'}`}></div>
                </div>

                {/* 删除按钮（悬停显示） */}
                <button
                  className="btn-delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteAccount(account.id);
                  }}
                  title="删除此账号"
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

