/**
 * 创建联系人列表对话框组件
 */

const { useState } = React;

function ContactListDialog({ show, onClose, onCreate }) {
  const [listName, setListName] = useState('');

  if (!show) return null;

  const handleCreate = () => {
    if (!listName.trim()) {
      alert('Please enter a contact list name');
      return;
    }
    onCreate(listName);
    setListName('');
  };

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center',
      justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{
        width: '400px', minHeight: '160px', background: 'var(--app-surface)',
        borderRadius: '8px', boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
        display: 'flex', flexDirection: 'column'
      }}>
        {/* 标题栏 - 修复暗黑模式 */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--app-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center'
        }}>
          <span style={{ fontSize: '16px', fontWeight: '500', color: 'var(--app-text)' }}>创建联系人列表</span>
          <button onClick={() => { onClose(); setListName(''); }} style={{
            background: 'none', border: 'none', fontSize: '20px', color: 'var(--app-text-light)',
            cursor: 'pointer', padding: '0', width: '24px', height: '24px',
            display: 'flex', alignItems: 'center', justifyContent: 'center', outline: 'none'
          }}>×</button>
        </div>

        {/* 输入区 - 修复暗黑模式 */}
        <div style={{ padding: '16px 20px', flex: 1, background: 'var(--app-bg)' }}>
          <input type="text" placeholder="联系人列表名称" value={listName}
            onChange={(e) => setListName(e.target.value)}
            onKeyPress={(e) => { if (e.key === 'Enter') handleCreate(); }}
            style={{
              width: '100%', padding: '10px 12px', border: '1px solid var(--app-border)',
              borderRadius: '4px', fontSize: '14px', outline: 'none', boxSizing: 'border-box',
              background: 'var(--app-surface)', color: 'var(--app-text)'
            }}
            autoFocus
          />
        </div>

        {/* 按钮区 - 修复暗黑模式 */}
        <div style={{
          padding: '0 20px 20px', display: 'flex', justifyContent: 'flex-end', gap: '10px',
          background: 'var(--app-surface)'
        }}>
          <button onClick={() => { onClose(); setListName(''); }} style={{
            width: '72px', height: '32px', background: 'var(--app-surface-2)', color: 'var(--app-text)',
            border: '1px solid var(--app-border)', borderRadius: '4px', cursor: 'pointer',
            fontSize: '14px', outline: 'none', padding: '0', transition: 'all 0.2s'
          }}>取消</button>
          <button onClick={handleCreate} style={{
            width: '72px', height: '32px', background: 'var(--app-info)', color: '#fff',
            border: 'none', borderRadius: '4px', cursor: 'pointer',
            fontSize: '14px', fontWeight: '500', outline: 'none', padding: '0', transition: 'all 0.2s'
          }}>创建</button>
        </div>
      </div>
    </div>
  );
}

window.ContactListDialog = ContactListDialog;

