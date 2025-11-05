/**
 * Buttons 区域组件
 */

function ButtonsSection({ messageType, footer, onFooterChange, items, onAddItem, onRemoveItem, onUpdateItem }) {
  if (messageType !== 'Buttons' && messageType !== 'Button With Media') {
    return null;
  }

  return (
    <div style={{ 
      marginBottom: '20px', border: '1px solid var(--app-border)', borderRadius: '4px',
      padding: '16px', background: 'var(--app-surface)', boxSizing: 'border-box'
    }}>
      <div style={{ 
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px'
      }}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '500', color: 'var(--app-text)' }}>Buttons</h3>
        <button onClick={onAddItem} style={{
          padding: '8px 16px', background: 'var(--app-info)', color: '#fff',
          border: 'none', borderRadius: '4px', cursor: 'pointer',
          fontSize: '14px', fontWeight: '500'
        }}>Add Button</button>
      </div>

      <div style={{ marginBottom: '16px' }}>
        <label style={{ 
          display: 'block', marginBottom: '8px', fontSize: '13px',
          color: 'var(--app-danger)', fontWeight: '500'
        }}>* Footer</label>
        <input type="text" value={footer} onChange={(e) => onFooterChange(e.target.value)}
          placeholder="Footer" style={{
            width: '100%', padding: '10px 12px', border: '1px solid var(--app-border)',
            borderRadius: '4px', fontSize: '14px', outline: 'none', boxSizing: 'border-box',
            background: 'var(--app-surface)', color: 'var(--app-text)'
          }}
        />
      </div>

      <div style={{ marginBottom: '12px', fontSize: '14px', fontWeight: '500', color: 'var(--app-text)' }}>
        Button Items
      </div>

      <div>
        {(items || []).map((button, index) => (
          <div key={button.id} style={{ 
            marginBottom: '16px', padding: '12px', border: '1px solid var(--app-border-light)',
            borderRadius: '4px', background: 'var(--app-surface-2)'
          }}>
            <div style={{ 
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'
            }}>
              <span style={{ fontSize: '14px', fontWeight: '500', color: 'var(--app-text)' }}>Button {index + 1}</span>
              <button onClick={() => onRemoveItem(button.id)} style={{
                padding: '4px 12px', background: 'var(--app-surface)', border: '1px solid var(--app-danger)',
                borderRadius: '4px', cursor: 'pointer', fontSize: '12px', color: 'var(--app-danger)'
              }}>Remove</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <label style={{ 
                  display: 'block', marginBottom: '6px', fontSize: '12px',
                  color: 'var(--app-text)', fontWeight: '500'
                }}>Type</label>
                <select value={button.type} onChange={(e) => onUpdateItem(button.id, 'type', e.target.value)} style={{
                  width: '100%', padding: '10px 40px 10px 12px', border: '1px solid var(--app-border)',
                  borderRadius: '4px', fontSize: '13px', background: 'var(--app-surface)', color: 'var(--app-text)', outline: 'none',
                  height: 'auto', minHeight: '40px', lineHeight: 'normal', boxSizing: 'border-box',
                  appearance: 'none', WebkitAppearance: 'none', MozAppearance: 'none',
                  backgroundImage: 'url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'currentColor\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3e%3cpolyline points=\'6 9 12 15 18 9\'%3e%3c/polyline%3e%3c/svg%3e")',
                  backgroundRepeat: 'no-repeat', backgroundPosition: 'right 12px center',
                  backgroundSize: '16px', verticalAlign: 'middle', display: 'block'
                }}>
                  <option value="Quick Reply Button">Quick Reply Button</option>
                  <option value="Call Button">Call Button</option>
                  <option value="URL Button">URL Button</option>
                  <option value="Unsubscribe Button">Unsubscribe Button</option>
                </select>
              </div>

              <div>
                <label style={{ 
                  display: 'block', marginBottom: '6px', fontSize: '12px',
                  color: 'var(--app-danger)', fontWeight: '500'
                }}>* Title</label>
                <input type="text" value={button.title}
                  onChange={(e) => onUpdateItem(button.id, 'title', e.target.value)}
                  placeholder="Title" style={{
                    width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)',
                    borderRadius: '4px', fontSize: '13px', outline: 'none',
                    minHeight: '40px', height: 'auto', lineHeight: 'normal', boxSizing: 'border-box',
                    background: 'var(--app-surface)', color: 'var(--app-text)'
                  }}
                />
              </div>
            </div>

            {/* 根据按钮类型显示额外字段 */}
            {button.type === 'Call Button' && (
              <div style={{ marginTop: '12px' }}>
                <label style={{ 
                  display: 'block', marginBottom: '6px', fontSize: '12px',
                  color: 'var(--app-danger)', fontWeight: '500'
                }}>* Phone Number</label>
                <input type="text" value={button.phoneNumber || ''}
                  onChange={(e) => onUpdateItem(button.id, 'phoneNumber', e.target.value)}
                  placeholder="Payload" style={{
                    width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)',
                    borderRadius: '4px', fontSize: '13px', outline: 'none',
                    minHeight: '40px', height: 'auto', lineHeight: 'normal', boxSizing: 'border-box',
                    background: 'var(--app-surface)', color: 'var(--app-text)'
                  }}
                />
              </div>
            )}

            {button.type === 'URL Button' && (
              <div style={{ marginTop: '12px' }}>
                <label style={{ 
                  display: 'block', marginBottom: '6px', fontSize: '12px',
                  color: 'var(--app-danger)', fontWeight: '500'
                }}>* Website Url</label>
                <input type="text" value={button.url || ''}
                  onChange={(e) => onUpdateItem(button.id, 'url', e.target.value)}
                  placeholder="Payload" style={{
                    width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)',
                    borderRadius: '4px', fontSize: '13px', outline: 'none',
                    minHeight: '40px', height: 'auto', lineHeight: 'normal', boxSizing: 'border-box',
                    background: 'var(--app-surface)', color: 'var(--app-text)'
                  }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

window.ButtonsSection = ButtonsSection;

