/**
 * List/Menu 区域组件
 */

function ListMenuSection({ 
  messageType, 
  menuTitle, onMenuTitleChange,
  footer, onFooterChange,
  buttonText, onButtonTextChange,
  sectionTitle, onSectionTitleChange,
  items, onAddItem, onRemoveItem, onUpdateItem
}) {
  if (messageType !== 'List' && messageType !== 'List With Media') {
    return null;
  }

  return (
    <div style={{ 
      marginBottom: '20px', border: '1px solid var(--app-border)', borderRadius: '4px',
      padding: '16px', background: 'var(--app-surface)',
      boxSizing: 'border-box'
    }}>
      <div style={{ 
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px'
      }}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '500', color: 'var(--app-text)' }}>List/Menu</h3>
        <button onClick={onAddItem} style={{
          padding: '8px 16px', background: 'var(--app-info)', color: '#fff',
          border: 'none', borderRadius: '4px', cursor: 'pointer',
          fontSize: '14px', fontWeight: '500'
        }}>Add Menu</button>
      </div>

      <div style={{ 
        display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '16px'
      }}>
        <div>
          <label style={{ 
            display: 'block', marginBottom: '6px', fontSize: '12px',
            color: 'var(--app-danger)', fontWeight: '500'
          }}>* Menu Title</label>
          <input type="text" value={menuTitle} onChange={(e) => onMenuTitleChange(e.target.value)}
            placeholder="Menu Title" style={{
              width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)',
              borderRadius: '4px', fontSize: '13px', outline: 'none',
              height: '37px', boxSizing: 'border-box',
              background: 'var(--app-surface)', color: 'var(--app-text)'
            }}
          />
        </div>

        <div>
          <label style={{ 
            display: 'block', marginBottom: '6px', fontSize: '12px',
            color: 'var(--app-danger)', fontWeight: '500'
          }}>* Footer</label>
          <input type="text" value={footer} onChange={(e) => onFooterChange(e.target.value)}
            placeholder="Footer" style={{
              width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)',
              borderRadius: '4px', fontSize: '13px', outline: 'none',
              height: '37px', boxSizing: 'border-box',
              background: 'var(--app-surface)', color: 'var(--app-text)'
            }}
          />
        </div>

        <div>
          <label style={{ 
            display: 'block', marginBottom: '6px', fontSize: '12px',
            color: 'var(--app-danger)', fontWeight: '500'
          }}>* Button Text</label>
          <input type="text" value={buttonText} onChange={(e) => onButtonTextChange(e.target.value)}
            placeholder="Button Text" style={{
              width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)',
              borderRadius: '4px', fontSize: '13px', outline: 'none',
              height: '37px', boxSizing: 'border-box',
              background: 'var(--app-surface)', color: 'var(--app-text)'
            }}
          />
        </div>

        <div>
          <label style={{ 
            display: 'block', marginBottom: '6px', fontSize: '12px',
            color: 'var(--app-danger)', fontWeight: '500'
          }}>* Menu Sesction Title</label>
          <input type="text" value={sectionTitle} onChange={(e) => onSectionTitleChange(e.target.value)}
            placeholder="Menu Sesction Title" style={{
              width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)',
              borderRadius: '4px', fontSize: '13px', outline: 'none',
              height: '37px', boxSizing: 'border-box',
              background: 'var(--app-surface)', color: 'var(--app-text)'
            }}
          />
        </div>
      </div>

      <div style={{ marginBottom: '12px', fontSize: '14px', fontWeight: '500', color: 'var(--app-text)' }}>
        Menu Items
      </div>

      <div style={{ maxHeight: '120px', overflowY: 'auto' }}>
        {items.map((item, index) => (
          <div key={item.id} style={{ 
            marginBottom: '12px', padding: '12px', background: 'var(--app-surface-2)',
            borderRadius: '4px', border: '1px solid var(--app-border-light)'
          }}>
            <div style={{ 
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'
            }}>
              <div style={{ fontSize: '13px', fontWeight: '500', color: 'var(--app-text)' }}>Menu {index + 1}</div>
              <button onClick={() => onRemoveItem(item.id)} style={{
                padding: '4px 12px', background: 'transparent', color: 'var(--app-danger)',
                border: '1px solid var(--app-danger)', borderRadius: '4px', cursor: 'pointer', fontSize: '12px'
              }}>Remove</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ 
                  display: 'block', marginBottom: '6px', fontSize: '12px',
                  color: 'var(--app-danger)', fontWeight: '500'
                }}>* Title</label>
                <input type="text" value={item.title}
                  onChange={(e) => onUpdateItem(item.id, 'title', e.target.value)}
                  placeholder="Title" style={{
                    width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)',
                    borderRadius: '4px', fontSize: '13px', outline: 'none',
                    height: '37px', boxSizing: 'border-box',
                    background: 'var(--app-surface)', color: 'var(--app-text)'
                  }}
                />
              </div>

              <div>
                <label style={{ 
                  display: 'block', marginBottom: '6px', fontSize: '12px',
                  color: 'var(--app-text)', fontWeight: '500'
                }}>Description (Optional)</label>
                <input type="text" value={item.description}
                  onChange={(e) => onUpdateItem(item.id, 'description', e.target.value)}
                  placeholder="Description" style={{
                    width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)',
                    borderRadius: '4px', fontSize: '13px', outline: 'none',
                    height: '37px', boxSizing: 'border-box',
                    background: 'var(--app-surface)', color: 'var(--app-text)'
                  }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

window.ListMenuSection = ListMenuSection;

