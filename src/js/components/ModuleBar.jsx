/**
 * 功能模块栏组件
 * 功能：
 * 1. 显示所有功能模块入口
 * 2. 切换不同模块
 * 3. 支持折叠/展开
 */

const { useState } = React;

function ModuleBar({ currentModule, onSelectModule, onOpenSettings }) {
  const [isExpanded, setIsExpanded] = useState(false);
  
  const handleModuleClick = (moduleKey) => {
    // 切换模块
    if (typeof onSelectModule === 'function') {
      onSelectModule(moduleKey);
    }
    // 打开设置面板
    if (typeof onOpenSettings === 'function') {
      onOpenSettings();
    }
  };
  
  return (
    <div 
      className={`module-bar-container ${isExpanded ? 'expanded' : ''}`}
      style={{
        width: isExpanded ? '160px' : '60px',
        transition: 'width 0.3s ease'
      }}
    >
      {/* 展开/折叠按钮 */}
      <div style={{ 
        padding: '12px', 
        borderBottom: '1px solid #e0e0e0',
        display: 'flex',
        justifyContent: isExpanded ? 'space-between' : 'center',
        alignItems: 'center'
      }}>
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          style={{
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            fontSize: '20px',
            padding: '4px',
            outline: 'none',
            color: '#666'
          }}
        >
          {isExpanded ? '◀' : '▶'}
        </button>
        {isExpanded && (
          <span style={{ fontSize: '14px', fontWeight: '600', color: '#333' }}>菜单</span>
        )}
      </div>

      <div className="module-list">
        <div
          className={`module-item ${currentModule === 'smart-engagement' ? 'active' : ''}`}
          title="自动养号"
          onClick={() => handleModuleClick('smart-engagement')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isExpanded ? '12px' : '0',
            justifyContent: isExpanded ? 'flex-start' : 'center',
            padding: isExpanded ? '12px 16px' : '12px 0'
          }}
        >
          <div className="module-icon">
            <img src="../assets/icons/自动养号.png" alt="养号" style={{width: '32px', height: '32px', display: 'block'}} />
          </div>
          {isExpanded && <div className="module-label" style={{ whiteSpace: 'nowrap' }}>养号</div>}
        </div>
        <div
          className={`module-item ${currentModule === 'blaster' ? 'active' : ''}`}
          title="批量群发"
          onClick={() => handleModuleClick('blaster')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isExpanded ? '12px' : '0',
            justifyContent: isExpanded ? 'flex-start' : 'center',
            padding: isExpanded ? '12px 16px' : '12px 0'
          }}
        >
          <div className="module-icon">
            <img src="../assets/icons/mass.png" alt="群发" style={{width: '32px', height: '32px', display: 'block'}} />
          </div>
          {isExpanded && <div className="module-label" style={{ whiteSpace: 'nowrap' }}>群发</div>}
        </div>
        <div
          className={`module-item ${currentModule === 'contact' ? 'active' : ''}`}
          title="联系人管理"
          onClick={() => handleModuleClick('contact')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isExpanded ? '12px' : '0',
            justifyContent: isExpanded ? 'flex-start' : 'center',
            padding: isExpanded ? '12px 16px' : '12px 0'
          }}
        >
          <div className="module-icon">
            <img src="../assets/icons/contact.png" alt="联系人" style={{width: '32px', height: '32px', display: 'block'}} />
          </div>
          {isExpanded && <div className="module-label" style={{ whiteSpace: 'nowrap' }}>联系人</div>}
        </div>
        <div
          className={`module-item ${currentModule === 'accounts' ? 'active' : ''}`}
          title="账号管理"
          onClick={() => handleModuleClick('accounts')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isExpanded ? '12px' : '0',
            justifyContent: isExpanded ? 'flex-start' : 'center',
            padding: isExpanded ? '12px 16px' : '12px 0'
          }}
        >
          <div className="module-icon">
            <img src="../assets/icons/IP管理.png" alt="账号" style={{width: '32px', height: '32px', display: 'block'}} />
          </div>
          {isExpanded && <div className="module-label" style={{ whiteSpace: 'nowrap' }}>账号</div>}
        </div>
      </div>
      <div className="module-bar-footer" style={{
        display: 'flex',
        flexDirection: isExpanded ? 'row' : 'column',
        alignItems: 'center',
        justifyContent: isExpanded ? 'space-between' : 'center',
        padding: isExpanded ? '12px 16px' : '12px 0',
        gap: isExpanded ? '0' : '8px'
      }}>
        <img src="../assets/icons/后台管理.png" alt="后台管理" style={{width: '32px', height: '32px', display: 'block'}} />
        <div className="version-info" style={{ fontSize: isExpanded ? '12px' : '10px' }}>v1.0.0</div>
      </div>
    </div>
  );
}

window.ModuleBar = ModuleBar;

