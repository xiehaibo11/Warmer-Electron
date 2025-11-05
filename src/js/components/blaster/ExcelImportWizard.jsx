/**
 * Excel Import 向导组件
 * 包含4个步骤：上传文件、选择表头行、匹配列、验证数据
 */

function ExcelImportWizard({ 
  show, 
  step,
  sheetData, 
  headerRow, 
  columnMapping, 
  parsedContacts,
  onSelectHeaderRow,
  onColumnMappingChange,
  onMatchColumns,
  onConfirm,
  onCancel,
  onNext
}) {
  if (!show || step < 2) return null;

  const steps = [
    { step: 1, label: 'Upload Excel File', icon: '✓' },
    { step: 2, label: 'Select header row', icon: step >= 3 ? '✓' : '2' },
    { step: 3, label: 'Match Columns', icon: step >= 4 ? '✓' : '3' },
    { step: 4, label: 'Validate data', icon: '4' }
  ];

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center',
      justifyContent: 'center', zIndex: 10002
    }}>
      <div style={{
        background: 'var(--app-surface)', borderRadius: '8px', width: '90%', maxWidth: '1200px',
        maxHeight: '90vh', display: 'flex', flexDirection: 'column'
      }}>
        {/* 步骤指示器 */}
        <div style={{
          padding: '20px', borderBottom: '1px solid var(--app-border)',
          display: 'flex', justifyContent: 'space-around'
        }}>
          {steps.map((item, idx) => (
            <div key={idx} style={{
              display: 'flex', alignItems: 'center', gap: '12px',
              opacity: step >= item.step ? 1 : 0.5
            }}>
              <div style={{
                width: '32px', height: '32px', borderRadius: '50%',
                background: step > item.step ? '#28a745' : (step === item.step ? '#17a2b8' : '#ccc'),
                color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 'bold', fontSize: '14px'
              }}>{item.icon}</div>
              <span style={{ fontSize: '14px', color: 'var(--app-text)' }}>{item.label}</span>
            </div>
          ))}
        </div>

        {/* Step 2: Select header row */}
        {step === 2 && (
          <div style={{ flex: 1, overflow: 'auto', padding: '20px' }}>
            <h2 style={{ marginBottom: '20px', color: 'var(--app-text)' }}>Select header row</h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ background: 'var(--app-surface-2)' }}>
                    <th style={{ padding: '10px', textAlign: 'left', color: 'var(--app-text)' }}>sr_no</th>
                    {sheetData[0] && sheetData[0].map((_, colIdx) => (
                      <th key={colIdx} style={{ padding: '10px', textAlign: 'left', color: 'var(--app-text)' }}>Col {colIdx + 1}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sheetData.slice(0, 20).map((row, rowIdx) => (
                    <tr key={rowIdx} onClick={() => onSelectHeaderRow(rowIdx)} style={{
                      background: rowIdx % 2 === 0 ? 'var(--app-surface)' : 'var(--app-surface-2)',
                      cursor: 'pointer',
                      borderLeft: headerRow === rowIdx ? '4px solid #17a2b8' : 'none'
                    }}>
                      <td style={{ padding: '10px', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--app-text)' }}>
                        <input type="radio" checked={headerRow === rowIdx} onChange={() => onSelectHeaderRow(rowIdx)} />
                        {rowIdx + 1}
                      </td>
                      {row.map((cell, cellIdx) => (
                        <td key={cellIdx} style={{ padding: '10px', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--app-text)' }}>
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: '20px', textAlign: 'center' }}>
              <button onClick={onNext} style={{
                padding: '10px 40px', background: '#17a2b8', color: '#fff',
                border: 'none', borderRadius: '4px', cursor: 'pointer'
              }}>Next</button>
            </div>
          </div>
        )}

        {/* Step 3: Match Columns */}
        {step === 3 && (
          <div style={{ flex: 1, overflow: 'auto', padding: '20px' }}>
            <h2 style={{ marginBottom: '20px', color: 'var(--app-text)' }}>Match Columns</h2>
            <div style={{ display: 'flex', gap: '20px' }}>
              <div style={{ flex: 1 }}>
                <h3 style={{ color: '#17a2b8', marginBottom: '12px' }}>Your table</h3>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {sheetData[headerRow] && sheetData[headerRow].map((header, idx) => (
                    <div key={idx} style={{
                      padding: '8px 12px', 
                      background: 'var(--app-surface)', 
                      border: '1px solid var(--app-border)',
                      borderRadius: '4px', 
                      fontSize: '13px',
                      color: 'var(--app-text)'
                    }}>
                      {header || `Column ${idx + 1}`}
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ flex: 1 }}>
                <h3 style={{ color: '#17a2b8', marginBottom: '12px' }}>Will become</h3>
                <div style={{
                  padding: '12px 16px', background: '#fff3cd', border: '1px solid #ffc107',
                  borderRadius: '4px', marginBottom: '16px', fontSize: '13px', color: '#856404',
                  display: 'flex', alignItems: 'center', gap: '8px'
                }}>
                  <span style={{ fontSize: '18px' }}>⚠️</span>
                  <span><strong>必填项：</strong>请至少选择一个列作为 <strong style={{ color: '#dc3545' }}>Phone（手机号）</strong>，
                    这是发送消息的目标联系人。其他字段（Name、Variable）可选。</span>
                </div>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {['Name', 'Phone', 'Variable 1', 'Variable 2', 'Variable 3', 'Variable 4', 'Variable 5'].map((field) => {
                    const fieldKey = field.toLowerCase().replace(/ /g, '');
                    const isPhone = field === 'Phone';
                    const isSelected = columnMapping[fieldKey] >= 0;
                    
                    return (
                      <div key={field} style={{ 
                        display: 'flex', alignItems: 'center', gap: '12px',
                        padding: isPhone ? '8px 12px' : '0',
                        background: isPhone ? (isSelected ? '#d4edda' : '#f8d7da') : 'transparent',
                        border: isPhone ? `2px solid ${isSelected ? '#28a745' : '#dc3545'}` : 'none',
                        borderRadius: '6px', transition: 'all 0.3s'
                      }}>
                        <div style={{ 
                          minWidth: '100px', fontSize: '13px',
                          fontWeight: isPhone ? 'bold' : 'normal',
                          color: isPhone ? '#dc3545' : '#333',
                          display: 'flex', alignItems: 'center', gap: '4px'
                        }}>
                          {isPhone && <span style={{ color: '#dc3545' }}>*</span>}
                          {field}
                          {isPhone && !isSelected && (
                            <span style={{ fontSize: '11px', color: '#dc3545', marginLeft: '4px' }}>(必填)</span>
                          )}
                        </div>
                        <select value={columnMapping[fieldKey]}
                          onChange={(e) => onColumnMappingChange(fieldKey, Number(e.target.value))}
                          style={{
                            flex: 1, padding: '8px',
                            border: isPhone ? `2px solid ${isSelected ? '#28a745' : '#dc3545'}` : '1px solid #ddd',
                            borderRadius: '4px', cursor: 'pointer',
                            background: isPhone ? (isSelected ? '#fff' : '#ffe6e6') : '#fff',
                            fontWeight: isPhone ? 'bold' : 'normal'
                          }}>
                          <option value="-1">{isPhone ? '⚠️ 请选择手机号列...' : 'Select column...'}</option>
                          {sheetData[headerRow] && sheetData[headerRow].map((header, idx) => (
                            <option key={idx} value={idx}>{header || `Column ${idx + 1}`}</option>
                          ))}
                        </select>
                        {isPhone && isSelected && (
                          <span style={{ fontSize: '20px', color: '#28a745', animation: 'fadeIn 0.3s' }}>✓</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            
            <div style={{ marginTop: '30px', textAlign: 'center' }}>
              <button onClick={onMatchColumns} disabled={columnMapping.phone === -1} style={{
                padding: '10px 40px',
                background: columnMapping.phone === -1 ? '#ccc' : '#17a2b8',
                color: '#fff', border: 'none', borderRadius: '4px',
                cursor: columnMapping.phone === -1 ? 'not-allowed' : 'pointer'
              }}>Next</button>
            </div>
          </div>
        )}

        {/* Step 4: Validate data */}
        {step === 4 && (
          <div style={{ flex: 1, overflow: 'auto', padding: '20px' }}>
            <h2 style={{ marginBottom: '20px', color: 'var(--app-text)' }}>Validate data</h2>
            <div style={{
              padding: '12px 16px', background: 'rgba(76, 175, 80, 0.15)', border: '1px solid #28a745',
              borderRadius: '4px', marginBottom: '16px', fontSize: '13px', color: '#28a745',
              display: 'flex', alignItems: 'center', gap: '8px'
            }}>
              <span style={{ fontSize: '18px' }}>✓</span>
              <span>成功导入 <strong>{parsedContacts.length}</strong> 个联系人（只显示有手机号的数据）</span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ background: 'var(--app-surface-2)' }}>
                    <th style={{ padding: '10px', color: 'var(--app-text)' }}></th>
                    <th style={{ padding: '10px', textAlign: 'left', color: 'var(--app-text)' }}>NAME</th>
                    <th style={{ 
                      padding: '10px', textAlign: 'left',
                      background: 'rgba(76, 175, 80, 0.15)', color: '#28a745', fontWeight: 'bold'
                    }}>📱 PHONE *</th>
                    <th style={{ padding: '10px', textAlign: 'left', color: 'var(--app-text)' }}>VARIABLE 1</th>
                    <th style={{ padding: '10px', textAlign: 'left', color: 'var(--app-text)' }}>VARIABLE 2</th>
                    <th style={{ padding: '10px', textAlign: 'left', color: 'var(--app-text)' }}>VARIABLE 3</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedContacts.slice(0, 20).map((contact, idx) => (
                    <tr key={idx} style={{ background: idx % 2 === 0 ? 'var(--app-surface)' : 'var(--app-surface-2)' }}>
                      <td style={{ padding: '10px' }}><input type="checkbox" /></td>
                      <td style={{ padding: '10px', color: 'var(--app-text)' }}>{contact.name || '-'}</td>
                      <td style={{ 
                        padding: '10px', fontWeight: 'bold', color: '#28a745',
                        background: 'rgba(76, 175, 80, 0.1)', fontFamily: 'monospace'
                      }}>{contact.phone}</td>
                      <td style={{ padding: '10px', color: 'var(--app-text)' }}>{contact.variable1 || '-'}</td>
                      <td style={{ padding: '10px', color: 'var(--app-text)' }}>{contact.variable2 || '-'}</td>
                      <td style={{ padding: '10px', color: 'var(--app-text)' }}>{contact.variable3 || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            <div style={{ marginTop: '20px', textAlign: 'center' }}>
              <button onClick={onConfirm} style={{
                padding: '10px 40px', background: '#28a745', color: '#fff',
                border: 'none', borderRadius: '4px', cursor: 'pointer'
              }}>Confirm ({parsedContacts.length} contacts)</button>
            </div>
          </div>
        )}

        <div style={{ padding: '16px 20px', borderTop: '1px solid var(--app-border)', display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={onCancel} style={{
            padding: '8px 20px', background: '#6c757d', color: '#fff',
            border: 'none', borderRadius: '4px', cursor: 'pointer'
          }}>取消</button>
        </div>
      </div>
    </div>
  );
}

window.ExcelImportWizard = ExcelImportWizard;

