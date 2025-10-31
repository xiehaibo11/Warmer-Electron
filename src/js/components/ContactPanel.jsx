/**
 * Contact 联系人管理面板组件
 */

const { useState, useEffect } = React;

function ContactPanel({ onClose }) {
  const [contacts, setContacts] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');

  return (
    <div className="settings-panel-floating" style={{
      position: 'fixed',
      top: 0,
      left: '60px',
      right: 0,
      bottom: 0,
      width: 'auto',
      height: '100vh',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column'
    }}>
      {/* 标题栏 */}
      <div className="settings-header" style={{
        padding: '14px 16px',
        borderBottom: '1px solid #e0e0e0',
        background: '#fff',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexShrink: 0
      }}>
        <h2 style={{ 
          margin: 0, 
          fontSize: '20px', 
          fontWeight: '600',
          color: '#333'
        }}>
          联系人管理
        </h2>
        <button
          onClick={onClose}
          style={{
            background: 'none',
            border: 'none',
            fontSize: '24px',
            color: '#999',
            cursor: 'pointer',
            padding: '0',
            width: '32px',
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            outline: 'none'
          }}
        >
          ×
        </button>
      </div>

      {/* 内容区 */}
      <div className="settings-content" style={{
        padding: '16px',
        background: '#f5f5f5',
        flex: 1,
        overflow: 'auto',
        width: '100%',
        boxSizing: 'border-box',
        maxWidth: 'none'
      }}>
        {/* 搜索栏 */}
        <div style={{ marginBottom: '20px' }}>
          <input
            type="text"
            placeholder="搜索联系人..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '12px 16px',
              border: '1px solid #ddd',
              borderRadius: '8px',
              fontSize: '14px',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
        </div>

        {/* 联系人列表 */}
        <div style={{
          background: '#fff',
          borderRadius: '8px',
          padding: '20px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
        }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px'
          }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>
              联系人列表
            </h3>
            <button
              style={{
                padding: '8px 16px',
                background: '#17a2b8',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '14px',
                outline: 'none'
              }}
            >
              添加联系人
            </button>
          </div>

          {/* 联系人表格 */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{
              width: '100%',
              borderCollapse: 'collapse'
            }}>
              <thead>
                <tr style={{ background: '#f8f9fa' }}>
                  <th style={{
                    padding: '12px',
                    textAlign: 'left',
                    borderBottom: '2px solid #e0e0e0',
                    fontSize: '13px',
                    fontWeight: '600',
                    color: '#666'
                  }}>姓名</th>
                  <th style={{
                    padding: '12px',
                    textAlign: 'left',
                    borderBottom: '2px solid #e0e0e0',
                    fontSize: '13px',
                    fontWeight: '600',
                    color: '#666'
                  }}>电话</th>
                  <th style={{
                    padding: '12px',
                    textAlign: 'left',
                    borderBottom: '2px solid #e0e0e0',
                    fontSize: '13px',
                    fontWeight: '600',
                    color: '#666'
                  }}>邮箱</th>
                  <th style={{
                    padding: '12px',
                    textAlign: 'center',
                    borderBottom: '2px solid #e0e0e0',
                    fontSize: '13px',
                    fontWeight: '600',
                    color: '#666'
                  }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {contacts.length === 0 ? (
                  <tr>
                    <td colSpan="4" style={{
                      padding: '40px',
                      textAlign: 'center',
                      color: '#999',
                      fontSize: '14px'
                    }}>
                      暂无联系人。点击"添加联系人"开始使用。
                    </td>
                  </tr>
                ) : (
                  contacts.map((contact, index) => (
                    <tr key={index} style={{
                      borderBottom: '1px solid #f0f0f0'
                    }}>
                      <td style={{ padding: '12px', fontSize: '14px' }}>
                        {contact.name}
                      </td>
                      <td style={{ padding: '12px', fontSize: '14px' }}>
                        {contact.phone}
                      </td>
                      <td style={{ padding: '12px', fontSize: '14px' }}>
                        {contact.email}
                      </td>
                      <td style={{ 
                        padding: '12px', 
                        textAlign: 'center' 
                      }}>
                        <button style={{
                          padding: '4px 12px',
                          background: '#dc3545',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '12px',
                          outline: 'none'
                        }}>
                          删除
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* 提示信息 */}
        <div style={{
          marginTop: '20px',
          padding: '16px',
          background: '#e7f3ff',
          border: '1px solid #b3d9ff',
          borderRadius: '8px',
          fontSize: '13px',
          color: '#004085'
        }}>
          <strong>💡 提示：</strong> 您可以在这里管理您的联系人。添加、编辑或删除用于 WhatsApp 营销活动的联系人。
        </div>
      </div>
    </div>
  );
}

window.ContactPanel = ContactPanel;
