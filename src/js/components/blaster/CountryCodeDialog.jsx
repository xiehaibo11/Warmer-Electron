/**
 * 插入国家代码对话框组件
 */

const { useState } = React;

function CountryCodeDialog({ show, onClose, onApply }) {
  const [selectedCode, setSelectedCode] = useState('+91');

  if (!show) return null;

  const countryCodes = [
    { code: '+1', name: '[US] United States', value: '1' },
    { code: '+7', name: '[RU] Russia', value: '7' },
    { code: '+20', name: '[EG] Egypt', value: '20' },
    { code: '+27', name: '[ZA] South Africa', value: '27' },
    { code: '+30', name: '[GR] Greece', value: '30' },
    { code: '+31', name: '[NL] Netherlands', value: '31' },
    { code: '+33', name: '[FR] France', value: '33' },
    { code: '+34', name: '[ES] Spain', value: '34' },
    { code: '+39', name: '[IT] Italy', value: '39' },
    { code: '+44', name: '[GB] United Kingdom', value: '44' },
    { code: '+49', name: '[DE] Germany', value: '49' },
    { code: '+52', name: '[MX] Mexico', value: '52' },
    { code: '+55', name: '[BR] Brazil', value: '55' },
    { code: '+60', name: '[MY] Malaysia', value: '60' },
    { code: '+61', name: '[AU] Australia', value: '61' },
    { code: '+62', name: '[ID] Indonesia', value: '62' },
    { code: '+63', name: '[PH] Philippines', value: '63' },
    { code: '+65', name: '[SG] Singapore', value: '65' },
    { code: '+66', name: '[TH] Thailand', value: '66' },
    { code: '+81', name: '[JP] Japan', value: '81' },
    { code: '+82', name: '[KR] South Korea', value: '82' },
    { code: '+84', name: '[VN] Vietnam', value: '84' },
    { code: '+86', name: '[CN] China', value: '86' },
    { code: '+90', name: '[TR] Turkey', value: '90' },
    { code: '+91', name: '[IN] India', value: '91' },
    { code: '+971', name: '[AE] United Arab Emirates', value: '971' }
  ];

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center',
      justifyContent: 'center', zIndex: 10003
    }}>
      <div style={{
        background: 'var(--app-surface)', borderRadius: '8px', width: '400px',
        boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
      }}>
        {/* 标题栏 - 修复暗黑模式 */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--app-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center'
        }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: 'var(--app-text)' }}>插入国家代码</h3>
          <button onClick={onClose} style={{
            background: 'transparent', border: 'none', fontSize: '20px',
            color: 'var(--app-text-light)', cursor: 'pointer', padding: '0 4px', lineHeight: '1',
            outline: 'none'
          }}>✕</button>
        </div>
        
        {/* 选择区 - 修复暗黑模式 */}
        <div style={{ padding: '20px', background: 'var(--app-bg)' }}>
          <select value={selectedCode} onChange={(e) => setSelectedCode(e.target.value)} style={{
            width: '100%', padding: '10px 12px', border: '1px solid var(--app-border)',
            borderRadius: '4px', fontSize: '14px', cursor: 'pointer', 
            background: 'var(--app-surface)', color: 'var(--app-text)',
            outline: 'none'
          }}>
            {countryCodes.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name} ({country.code})
              </option>
            ))}
          </select>
        </div>
        
        {/* 按钮区 - 修复暗黑模式 */}
        <div style={{
          padding: '12px 20px', borderTop: '1px solid var(--app-border)',
          display: 'flex', justifyContent: 'flex-end', gap: '10px',
          background: 'var(--app-surface)'
        }}>
          <button onClick={onClose} style={{
            padding: '8px 20px', background: 'var(--app-surface-2)', color: 'var(--app-text)',
            border: '1px solid var(--app-border)', borderRadius: '4px', cursor: 'pointer', 
            fontSize: '14px', outline: 'none', transition: 'all 0.2s'
          }}>取消</button>
          <button onClick={() => onApply(selectedCode)} style={{
            padding: '8px 20px', background: 'var(--app-info)', color: '#fff',
            border: 'none', borderRadius: '4px', cursor: 'pointer', 
            fontSize: '14px', fontWeight: '500', outline: 'none', transition: 'all 0.2s'
          }}>应用</button>
        </div>
      </div>
    </div>
  );
}

window.CountryCodeDialog = CountryCodeDialog;

