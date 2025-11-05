/**
 * 手动导入联系人对话框组件
 */

const { useState, useEffect, useRef } = React;

function ManualImportDialog({ show, onClose, onImport }) {
  const [importText, setImportText] = useState('');
  const textareaRef = useRef(null);

  // 自动聚焦到文本框
  useEffect(() => {
    if (show && textareaRef.current) {
      // 使用 setTimeout 确保 DOM 完全渲染后再聚焦
      setTimeout(() => {
        textareaRef.current.focus();
      }, 100);
    }
  }, [show]);

  if (!show) return null;

  const handleImport = () => {
    if (!importText.trim()) return;
    
    const lines = importText.split('\n').map(l => l.trim()).filter(Boolean);
    const newContacts = lines.map(line => {
      const parts = line.split(',').map(p => p.trim());
      let name = '';
      let phone = '';
      
      if (parts.length >= 2) {
        name = parts[0];
        phone = parts[1];
      } else {
        name = '';
        phone = parts[0];
      }
      
      // ✅ 修复：如果 name 和 phone 相同（用户错误输入），清空 name
      if (name && phone && name === phone) {
        name = '';
      }
      
      return {
        name: name,
        phone: phone,
        variable1: '', variable2: '', variable3: '', variable4: '', variable5: '',
        variable6: '', variable7: '', variable8: '', variable9: '', variable10: ''
      };
    });
    
    onImport(newContacts);
    setImportText('');
  };

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center',
      justifyContent: 'center', zIndex: 10001
    }}>
      <div style={{
        background: 'var(--app-surface)', borderRadius: '8px', width: '700px', height: '500px',
        display: 'flex', flexDirection: 'column', boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
      }}>
        {/* 标题栏 - 修复暗黑模式 */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--app-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          background: 'var(--app-surface)'
        }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: 'var(--app-text)' }}>手动导入</h3>
          <button onClick={() => { onClose(); setImportText(''); }} style={{
            background: 'transparent', border: 'none', fontSize: '20px',
            color: 'var(--app-text-light)', cursor: 'pointer', padding: '0 4px', lineHeight: '1',
            outline: 'none'
          }}>✕</button>
        </div>
        
        {/* 内容区 - 修复暗黑模式 */}
        <div style={{ 
          padding: '20px', flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden',
          background: 'var(--app-bg)'
        }}>
          <textarea 
            ref={textareaRef}
            value={importText} 
            onChange={(e) => setImportText(e.target.value)} 
            placeholder="" 
            style={{
              width: '100%', height: '140px', border: '1px solid var(--app-border)', borderRadius: '4px',
              padding: '12px', fontSize: '13px', fontFamily: 'Consolas, Monaco, monospace',
              resize: 'none', marginBottom: '8px', outline: 'none',
              background: 'var(--app-surface)', color: 'var(--app-text)',
              boxSizing: 'border-box'
            }} 
          />
          
          <div style={{ fontSize: '12px', color: 'var(--app-text-secondary)', marginBottom: '16px' }}>
            Line per number, you can name by enter name comma then mobile (name,number)
          </div>

          {/* 表格容器 - 修复暗黑模式 */}
          <div style={{ 
            flex: 1, border: '1px solid var(--app-border)', borderRadius: '4px',
            overflow: 'hidden', display: 'flex', flexDirection: 'column',
            background: 'var(--app-surface)'
          }}>
            {/* 表头 - 修复暗黑模式字体颜色和背景 */}
            <div style={{
              display: 'grid', gridTemplateColumns: '60px 1fr 1fr',
              background: 'var(--app-surface-2)', borderBottom: '1px solid var(--app-border)'
            }}>
              <div style={{ padding: '10px 12px', fontWeight: '600', fontSize: '13px', color: 'var(--app-text)' }}>SN</div>
              <div style={{ padding: '10px 12px', fontWeight: '600', fontSize: '13px', color: 'var(--app-text)' }}>Name</div>
              <div style={{ padding: '10px 12px', fontWeight: '600', fontSize: '13px', color: 'var(--app-text)' }}>Number</div>
            </div>

            {/* 内容区 - 修复暗黑模式 */}
            <div style={{ flex: 1, overflow: 'auto', background: 'var(--app-surface)' }}>
              {importText.trim() ? (
                importText.split('\n').map((line, idx) => {
                  const trimmedLine = line.trim();
                  if (!trimmedLine) return null;
                  
                  const parts = trimmedLine.split(',').map(p => p.trim());
                  const name = parts.length >= 2 ? parts[0] : '';
                  const phone = parts.length >= 2 ? parts[1] : parts[0];
                  
                  return (
                    <div key={idx} style={{
                      display: 'grid', gridTemplateColumns: '60px 1fr 1fr',
                      borderBottom: '1px solid var(--app-border-light)',
                      background: idx % 2 === 0 ? 'var(--app-surface)' : 'var(--app-surface-2)'
                    }}>
                      <div style={{ padding: '10px 12px', fontSize: '13px', color: 'var(--app-text-secondary)' }}>{idx + 1}</div>
                      <div style={{ padding: '10px 12px', fontSize: '13px', color: 'var(--app-text)' }}>{name || '-'}</div>
                      <div style={{ padding: '10px 12px', fontSize: '13px', color: 'var(--app-text)', fontWeight: '500' }}>{phone}</div>
                    </div>
                  );
                }).filter(Boolean)
              ) : (
                <div style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  justifyContent: 'center', height: '100%', color: 'var(--app-text-light)'
                }}>
                  <div style={{ fontSize: '48px', marginBottom: '8px', opacity: 0.3 }}>📋</div>
                  <div style={{ fontSize: '14px' }}>No data</div>
                </div>
              )}
            </div>
          </div>
        </div>
        
        {/* 底部按钮区 - 修复取消按钮字体颜色 */}
        <div style={{
          padding: '12px 20px', borderTop: '1px solid var(--app-border)',
          display: 'flex', justifyContent: 'flex-end', gap: '10px',
          background: 'var(--app-surface)'
        }}>
          <button onClick={() => { onClose(); setImportText(''); }} style={{
            padding: '8px 20px', background: 'var(--app-surface-2)', color: 'var(--app-text)',
            border: '1px solid var(--app-border)', borderRadius: '4px', cursor: 'pointer', 
            fontSize: '14px', outline: 'none', transition: 'all 0.2s'
          }}>取消</button>
          <button onClick={handleImport} disabled={!importText.trim()} style={{
            padding: '8px 20px', 
            background: importText.trim() ? 'var(--app-info)' : 'var(--app-border)',
            color: '#fff', border: 'none', borderRadius: '4px',
            cursor: importText.trim() ? 'pointer' : 'not-allowed', fontSize: '14px', fontWeight: '500',
            outline: 'none', transition: 'all 0.2s',
            opacity: importText.trim() ? 1 : 0.5
          }}>导入</button>
        </div>
      </div>
    </div>
  );
}

window.ManualImportDialog = ManualImportDialog;

