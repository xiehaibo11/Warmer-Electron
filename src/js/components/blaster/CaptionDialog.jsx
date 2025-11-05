/**
 * Media Caption 编辑对话框组件
 */

const { useRef, useState } = React;

function CaptionDialog({ 
  show, 
  onClose, 
  caption, 
  onCaptionChange,
  useColumn,
  onUseColumnChange,
  withButton,
  onWithButtonChange,
  footer,
  onFooterChange,
  buttonItems,
  onAddButton,
  onRemoveButton,
  onUpdateButton,
  onOpenEmojiPicker  // 新增：打开表情选择器
}) {
  const textareaRef = useRef(null);
  const [spintaxDialogOpen, setSpintaxDialogOpen] = useState(false);
  const [spintaxInput, setSpintaxInput] = useState('');

  if (!show) return null;

  // 富文本格式化函数
  const insertFormat = (type) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = caption.substring(start, end);
    
    let newText = '';
    let cursorOffset = 0;

    switch (type) {
      case 'bold':
        newText = `*${selectedText}*`;
        cursorOffset = selectedText ? newText.length : 1;
        break;
      case 'italic':
        newText = `_${selectedText}_`;
        cursorOffset = selectedText ? newText.length : 1;
        break;
      case 'strikethrough':
        newText = `~${selectedText}~`;
        cursorOffset = selectedText ? newText.length : 1;
        break;
      case 'monospace':
        newText = `\`\`\`${selectedText}\`\`\``;
        cursorOffset = selectedText ? newText.length : 3;
        break;
      case 'bullets':
        newText = `- ${selectedText}`;
        cursorOffset = newText.length;
        break;
      case 'quote':
        newText = `> ${selectedText}`;
        cursorOffset = newText.length;
        break;
      case 'codeblock':
        newText = `\`${selectedText}\``;
        cursorOffset = selectedText ? newText.length : 1;
        break;
      case 'emoji':
        newText = '😊';
        cursorOffset = newText.length;
        break;
      default:
        return;
    }

    const before = caption.substring(0, start);
    const after = caption.substring(end);
    const updated = before + newText + after;
    
    onCaptionChange(updated);
    
    setTimeout(() => {
      textarea.focus();
      const newPos = start + cursorOffset;
      textarea.setSelectionRange(newPos, newPos);
    }, 0);
  };

  // Spintax 插入函数
  const handleInsertSpintax = () => {
    const textarea = textareaRef.current;
    if (!textarea || !spintaxInput.trim()) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    
    // 格式化为 {option1|option2|option3}
    const formattedSpintax = `{${spintaxInput.trim()}}`;
    
    const before = caption.substring(0, start);
    const after = caption.substring(end);
    const updated = before + formattedSpintax + after;
    
    onCaptionChange(updated);
    setSpintaxInput('');
    setSpintaxDialogOpen(false);
    
    setTimeout(() => {
      textarea.focus();
      const newPos = start + formattedSpintax.length;
      textarea.setSelectionRange(newPos, newPos);
    }, 0);
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0,0,0,0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10001
    }}>
      <div style={{
        background: 'var(--app-surface)',
        borderRadius: '8px',
        width: '800px',
        height: withButton ? '750px' : '500px',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
        transition: 'height 0.3s ease'
      }}>
        {/* 标题栏 */}
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--app-border-light)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: 'var(--app-text)' }}>Media Caption</h3>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              fontSize: '20px',
              color: 'var(--app-text-light)',
              cursor: 'pointer',
              padding: '0 4px',
              lineHeight: '1'
            }}
          >
            ✕
          </button>
        </div>
        
        {/* 内容区 */}
        <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'flex', alignItems: 'center', fontSize: '13px', color: 'var(--app-danger)' }}>
              <span style={{ marginRight: '4px' }}>*</span>
              Caption Message
            </label>
          </div>

          {/* 工具栏 */}
          <div style={{
            display: 'flex',
            gap: '4px',
            marginBottom: '12px',
            padding: '8px',
            background: 'var(--app-surface-2)',
            borderRadius: '4px',
            flexWrap: 'wrap',
            alignItems: 'center'
          }}>
            <button type="button" onClick={() => onUseColumnChange(!useColumn)} style={{
              padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
              borderRadius: '4px', cursor: 'pointer', fontSize: '12px', color: 'var(--app-text-secondary)',
              display: 'flex', alignItems: 'center', gap: '4px', minWidth: '36px', height: '36px'
            }}>
              <span>☰</span> Use Column
            </button>

            <button type="button" onClick={onOpenEmojiPicker} title="Insert Emoji" style={{
              padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
              borderRadius: '4px', cursor: 'pointer', fontSize: '16px', color: 'var(--app-text-secondary)',
              minWidth: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>😊</button>

            <button type="button" onClick={() => insertFormat('bold')} title="Bold" style={{
              padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
              borderRadius: '4px', cursor: 'pointer', fontSize: '14px', fontWeight: 'bold',
              color: 'var(--app-text)', minWidth: '36px', height: '36px', fontFamily: 'Arial, sans-serif'
            }}>B</button>

            <button type="button" onClick={() => insertFormat('italic')} title="Italic" style={{
              padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
              borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <img src="../assets/icons/字体斜体.png" alt="Italic" style={{
                width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7,
                filter: 'var(--icon-filter, none)'
              }} onError={(e) => {
                e.target.style.display = 'none';
                const span = document.createElement('span');
                span.textContent = 'I';
                span.style.fontSize = '14px';
                span.style.fontStyle = 'italic';
                span.style.fontFamily = 'Georgia, serif';
                e.target.parentElement.appendChild(span);
              }} />
            </button>

            <button type="button" onClick={() => insertFormat('strikethrough')} title="Strikethrough" style={{
              padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
              borderRadius: '4px', cursor: 'pointer', fontSize: '14px', textDecoration: 'line-through',
              color: 'var(--app-text)', minWidth: '36px', height: '36px', fontFamily: 'Arial, sans-serif'
            }}>S</button>

            <button type="button" onClick={() => insertFormat('monospace')} title="Monospace" style={{
              padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
              borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <img src="../assets/icons/medium-B.png" alt="Monospace" style={{
                width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7,
                filter: 'var(--icon-filter, none)'
              }} onError={(e) => {
                e.target.style.display = 'none';
                const span = document.createElement('span');
                span.textContent = 'M';
                span.style.fontSize = '14px';
                span.style.fontFamily = 'Courier New, monospace';
                e.target.parentElement.appendChild(span);
              }} />
            </button>

            <button type="button" onClick={() => insertFormat('bullets')} title="Bulleted list" style={{
              padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
              borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <img src="../assets/icons/项目符号.png" alt="List" style={{
                width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7,
                filter: 'var(--icon-filter, none)'
              }} onError={(e) => {
                e.target.style.display = 'none';
                const span = document.createElement('span');
                span.textContent = '☰';
                span.style.fontSize = '16px';
                e.target.parentElement.appendChild(span);
              }} />
            </button>

            <button type="button" onClick={() => insertFormat('quote')} title="Quote" style={{
              padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
              borderRadius: '4px', cursor: 'pointer', fontSize: '16px', color: 'var(--app-text)',
              minWidth: '36px', height: '36px'
            }}>"</button>

            <button type="button" onClick={() => insertFormat('codeblock')} title="Inline code" style={{
              padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
              borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <img src="../assets/icons/terminal-box-line.png" alt="Code Block" style={{
                width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7,
                filter: 'var(--icon-filter, none)'
              }} onError={(e) => {
                e.target.style.display = 'none';
                const span = document.createElement('span');
                span.textContent = '{}';
                span.style.fontSize = '14px';
                span.style.fontFamily = 'monospace';
                e.target.parentElement.appendChild(span);
              }} />
            </button>

            <button type="button" onClick={() => setSpintaxDialogOpen(true)} title="Add Spintax" style={{
              padding: '6px 10px', background: 'var(--app-surface)', border: '1px solid var(--app-border-light)',
              borderRadius: '4px', cursor: 'pointer', minWidth: '36px', height: '36px',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <img src="../assets/icons/刷新图标.png" alt="Add Spintax" style={{
                width: '20px', height: '20px', objectFit: 'contain', opacity: 0.7,
                filter: 'var(--icon-filter, none)'
              }} onError={(e) => {
                e.target.style.display = 'none';
                const span = document.createElement('span');
                span.textContent = '{}';
                span.style.fontSize = '16px';
                e.target.parentElement.appendChild(span);
              }} />
            </button>
          </div>

          <textarea
            ref={textareaRef}
            value={caption}
            onChange={(e) => onCaptionChange(e.target.value)}
            placeholder="Message"
            style={{
              flex: 1, width: '100%', border: '1px solid var(--app-border)', borderRadius: '4px',
              padding: '12px', fontSize: '14px', fontFamily: 'system-ui, -apple-system, sans-serif',
              resize: 'none', outline: 'none', lineHeight: '1.5',
              background: 'var(--app-surface)', color: 'var(--app-text)'
            }}
          />

          <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', color: 'var(--app-text)' }}>
              <input type="checkbox" checked={withButton} onChange={(e) => onWithButtonChange(e.target.checked)} style={{ cursor: 'pointer' }} />
              <span>Send Caption with Button?</span>
            </label>
            {withButton && (
              <button onClick={onAddButton} style={{
                padding: '6px 16px', background: 'var(--app-info)', color: '#fff', border: 'none',
                borderRadius: '4px', cursor: 'pointer', fontSize: '13px', fontWeight: '500'
              }}>Add Button</button>
            )}
          </div>

          {withButton && (
            <div style={{ marginTop: '16px', border: '1px solid var(--app-border-light)', borderRadius: '4px', padding: '16px', background: 'var(--app-surface-2)' }}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--app-danger)' }}>* Footer</label>
                <input type="text" value={footer} onChange={(e) => onFooterChange(e.target.value)} placeholder="Footer" style={{
                  width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)', borderRadius: '4px',
                  fontSize: '13px', outline: 'none', boxSizing: 'border-box',
                  background: 'var(--app-surface)', color: 'var(--app-text)'
                }} />
              </div>

              <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--app-text)', marginBottom: '12px' }}>Button Items</div>

              {(buttonItems || []).map((btn, index) => (
                <div key={btn.id} style={{
                  background: 'var(--app-surface)', border: '1px solid var(--app-border-light)', borderRadius: '4px',
                  padding: '12px', marginBottom: index < buttonItems.length - 1 ? '12px' : '0'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--app-text)' }}>Button {index + 1}</span>
                    <button onClick={() => onRemoveButton(btn.id)} style={{
                      padding: '4px 12px', background: 'var(--app-surface)', color: 'var(--app-danger)', border: '1px solid var(--app-danger)',
                      borderRadius: '3px', cursor: 'pointer', fontSize: '12px'
                    }}>Remove</button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--app-text)' }}>Type</label>
                      <select value={btn.type} onChange={(e) => onUpdateButton(btn.id, 'type', e.target.value)} style={{
                        width: '100%', padding: '8px 40px 8px 12px', border: '1px solid var(--app-border)', borderRadius: '4px',
                        fontSize: '13px', outline: 'none', cursor: 'pointer', appearance: 'none', WebkitAppearance: 'none',
                        MozAppearance: 'none', backgroundImage: 'url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'currentColor\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3e%3cpolyline points=\'6 9 12 15 18 9\'%3e%3c/polyline%3e%3c/svg%3e")',
                        backgroundRepeat: 'no-repeat', backgroundPosition: 'right 12px center', backgroundSize: '16px',
                        verticalAlign: 'middle', height: 'auto', minHeight: '40px', lineHeight: 'normal',
                        display: 'block', boxSizing: 'border-box',
                        background: 'var(--app-surface)', color: 'var(--app-text)'
                      }}>
                        <option value="Quick Reply Button">Quick Reply Button</option>
                        <option value="Call Button">Call Button</option>
                        <option value="URL Button">URL Button</option>
                        <option value="Unsubscribe Button">Unsubscribe Button</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--app-danger)' }}>* Title</label>
                      <input type="text" value={btn.title} onChange={(e) => onUpdateButton(btn.id, 'title', e.target.value)} placeholder="Title" style={{
                        width: '100%', padding: '8px 12px', border: '1px solid var(--app-border)', borderRadius: '4px',
                        fontSize: '13px', outline: 'none', boxSizing: 'border-box',
                        minHeight: '40px', height: 'auto', lineHeight: 'normal',
                        background: 'var(--app-surface)', color: 'var(--app-text)'
                      }} />
                    </div>
                  </div>

                  {/* 根据按钮类型显示额外字段 */}
                  {btn.type === 'Call Button' && (
                    <div style={{ marginTop: '12px' }}>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--app-danger)' }}>* Phone Number</label>
                      <input 
                        type="text" 
                        value={btn.phoneNumber || ''} 
                        onChange={(e) => onUpdateButton(btn.id, 'phoneNumber', e.target.value)} 
                        placeholder="Payload" 
                        style={{
                          width: '100%', 
                          padding: '8px 12px', 
                          border: '1px solid var(--app-border)', 
                          borderRadius: '4px',
                          fontSize: '13px', 
                          outline: 'none', 
                          boxSizing: 'border-box',
                          minHeight: '40px', 
                          height: 'auto', 
                          lineHeight: 'normal',
                          background: 'var(--app-surface)', 
                          color: 'var(--app-text)'
                        }} 
                      />
                    </div>
                  )}

                  {btn.type === 'URL Button' && (
                    <div style={{ marginTop: '12px' }}>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--app-danger)' }}>* Website Url</label>
                      <input 
                        type="text" 
                        value={btn.url || ''} 
                        onChange={(e) => onUpdateButton(btn.id, 'url', e.target.value)} 
                        placeholder="Payload" 
                        style={{
                          width: '100%', 
                          padding: '8px 12px', 
                          border: '1px solid var(--app-border)', 
                          borderRadius: '4px',
                          fontSize: '13px', 
                          outline: 'none', 
                          boxSizing: 'border-box',
                          minHeight: '40px', 
                          height: 'auto', 
                          lineHeight: 'normal',
                          background: 'var(--app-surface)', 
                          color: 'var(--app-text)'
                        }} 
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        
        {/* 底部按钮 */}
        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--app-border-light)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button onClick={onClose} style={{
            padding: '8px 20px', background: 'var(--app-surface)', color: 'var(--app-text)', border: '1px solid var(--app-border)',
            borderRadius: '4px', cursor: 'pointer', fontSize: '14px'
          }}>Cancel</button>
          <button onClick={onClose} style={{
            padding: '8px 20px', background: 'var(--app-info)', color: '#fff', border: 'none',
            borderRadius: '4px', cursor: 'pointer', fontSize: '14px', fontWeight: '500'
          }}>Save</button>
        </div>
      </div>

      {/* Spintax 对话框 */}
      {spintaxDialogOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', zIndex: 10003
        }}>
          <div style={{
            background: 'var(--app-surface)', borderRadius: '8px', width: '520px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.15)', padding: '20px'
          }}>
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              marginBottom: '16px'
            }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: 'var(--app-text)' }}>addSpintax</h3>
              <button onClick={() => {
                setSpintaxDialogOpen(false);
                setSpintaxInput('');
              }} style={{
                background: 'transparent', border: 'none', fontSize: '20px',
                color: 'var(--app-text-light)', cursor: 'pointer', padding: '0 4px', lineHeight: '1'
              }}>✕</button>
            </div>

            <input type="text" value={spintaxInput}
              onChange={(e) => setSpintaxInput(e.target.value)}
              onKeyPress={(e) => { if (e.key === 'Enter') handleInsertSpintax(); }}
              placeholder="enterSpintax" style={{
                width: '100%', padding: '10px 12px', border: '1px solid var(--app-border)',
                borderRadius: '4px', fontSize: '14px', outline: 'none', boxSizing: 'border-box',
                marginBottom: '16px', background: 'var(--app-surface)', color: 'var(--app-text)'
              }}
              autoFocus
            />

            <div style={{
              display: 'flex', justifyContent: 'flex-end', gap: '10px'
            }}>
              <button onClick={() => {
                setSpintaxDialogOpen(false);
                setSpintaxInput('');
              }} style={{
                padding: '8px 20px', background: 'var(--app-surface)', color: 'var(--app-text)',
                border: '1px solid var(--app-border)', borderRadius: '4px', cursor: 'pointer', fontSize: '14px'
              }}>Cancel</button>
              <button onClick={handleInsertSpintax} style={{
                padding: '8px 20px', background: 'var(--app-info)', color: '#fff',
                border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '14px', fontWeight: '500'
              }}>Insert</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

window.CaptionDialog = CaptionDialog;

