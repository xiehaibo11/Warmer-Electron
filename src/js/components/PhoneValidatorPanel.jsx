/**
 * PhoneValidatorPanel.jsx
 * 手机号验证面板组件
 * 
 * 功能：
 * 1. 批量上传手机号
 * 2. 实时验证显示进度
 * 3. 导出验证结果
 * 4. 统计信息展示
 */

const PhoneValidatorPanel = () => {
  const [phones, setPhones] = React.useState([]);
  const [validating, setValidating] = React.useState(false);
  const [validationResult, setValidationResult] = React.useState(null);
  const [progress, setProgress] = React.useState({ processed: 0, total: 0, progress: 0 });
  
  // 从文本区域导入
  const handleTextImport = (text) => {
    if (!text) return;
    const lines = text.split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0);
    setPhones(lines);
  };
  
  // 从 Excel 导入
  const handleExcelImport = async (file) => {
    if (!file) return;
    
    try {
      const buffer = await file.arrayBuffer();
      const { ipcRenderer } = window.require('electron');
      
      // 打开 Excel 预览窗口
      await ipcRenderer.invoke('blaster-contact-open-excel', Buffer.from(buffer));
      
      // 监听选择结果
      const listener = (event, data) => {
        if (data && data.contacts) {
          setPhones(data.contacts);
          ipcRenderer.removeListener('blaster-contact-data', listener);
        }
      };
      ipcRenderer.on('blaster-contact-data', listener);
      
    } catch (error) {
      console.error('导入 Excel 失败:', error);
      alert('导入 Excel 失败: ' + error.message);
    }
  };
  
  // 开始验证
  const handleValidate = async () => {
    if (!phones || phones.length === 0) {
      alert('请先导入手机号列表！');
      return;
    }
    
    if (!window.PhoneValidator) {
      alert('手机号验证器未初始化！');
      return;
    }
    
    setValidating(true);
    setProgress({ processed: 0, total: phones.length, progress: 0 });
    
    try {
      const result = await window.PhoneValidator.validateBatch(phones, {
        onProgress: (prog) => {
          setProgress(prog);
        },
        batchSize: 100,
        concurrency: 4
      });
      
      setValidationResult(result);
      setValidating(false);
      
      console.log('验证完成:', result);
      
    } catch (error) {
      console.error('验证失败:', error);
      alert('验证失败: ' + error.message);
      setValidating(false);
    }
  };
  
  // 导出结果
  const handleExport = () => {
    if (!validationResult || !window.PhoneValidator) return;
    
    const filename = `phone-validation-${new Date().toISOString().slice(0, 10)}.csv`;
    window.PhoneValidator.downloadResults(validationResult, filename);
  };
  
  // 仅保留有效号码
  const handleKeepValid = () => {
    if (!validationResult) return;
    const validPhones = validationResult.results
      .filter(r => r.valid)
      .map(r => r.phone);
    setPhones(validPhones);
    setValidationResult(null);
  };
  
  // 获取统计信息
  const stats = validationResult && window.PhoneValidator 
    ? window.PhoneValidator.getStats(validationResult)
    : null;
  
  return (
    <div style={{ padding: '20px' }}>
      <h2 style={{ marginBottom: '20px', color: '#333' }}>📱 手机号验证</h2>
      
      {/* 导入区域 */}
      <div style={{ 
        background: 'var(--app-surface)', 
        padding: '20px', 
        borderRadius: '8px', 
        marginBottom: '20px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
      }}>
        <h3 style={{ marginBottom: '15px', color: '#555' }}>导入手机号</h3>
        
        <div style={{ display: 'flex', gap: '10px', marginBottom: '15px' }}>
          <label 
            style={{ 
              padding: '10px 20px', 
              background: '#4CAF50', 
              color: 'white', 
              borderRadius: '5px', 
              cursor: 'pointer',
              display: 'inline-block'
            }}
          >
            📂 从 Excel 导入
            <input 
              type="file" 
              accept=".xlsx,.xls" 
              style={{ display: 'none' }}
              onChange={(e) => handleExcelImport(e.target.files[0])}
            />
          </label>
          
          <button
            onClick={() => {
              const text = prompt('请粘贴手机号列表（每行一个）:');
              if (text) handleTextImport(text);
            }}
            style={{ 
              padding: '10px 20px', 
              background: '#2196F3', 
              color: 'white', 
              border: 'none',
              borderRadius: '5px', 
              cursor: 'pointer'
            }}
          >
            📝 从文本导入
          </button>
        </div>
        
        <div style={{ 
          background: '#f5f5f5', 
          padding: '10px', 
          borderRadius: '5px',
          minHeight: '40px'
        }}>
          <strong>已导入:</strong> {phones.length} 个手机号
        </div>
      </div>
      
      {/* 验证按钮 */}
      <div style={{ marginBottom: '20px', textAlign: 'center' }}>
        <button
          onClick={handleValidate}
          disabled={validating || phones.length === 0}
          style={{ 
            padding: '15px 40px', 
            background: validating ? '#ccc' : '#FF9800', 
            color: 'white', 
            border: 'none',
            borderRadius: '8px', 
            fontSize: '16px',
            fontWeight: 'bold',
            cursor: validating ? 'not-allowed' : 'pointer',
            boxShadow: '0 4px 12px rgba(255,152,0,0.3)'
          }}
        >
          {validating ? '⏳ 验证中...' : '🚀 开始验证'}
        </button>
      </div>
      
      {/* 进度条 */}
      {validating && (
        <div style={{ 
          background: 'var(--app-surface)', 
          padding: '20px', 
          borderRadius: '8px', 
          marginBottom: '20px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
          <div style={{ marginBottom: '10px' }}>
            进度: {progress.processed} / {progress.total} ({progress.progress}%)
          </div>
          <div style={{ 
            width: '100%', 
            height: '30px', 
            background: '#e0e0e0', 
            borderRadius: '15px',
            overflow: 'hidden'
          }}>
            <div style={{ 
              width: progress.progress + '%', 
              height: '100%', 
              background: 'linear-gradient(90deg, #4CAF50, #8BC34A)',
              transition: 'width 0.3s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              fontWeight: 'bold'
            }}>
              {progress.progress}%
            </div>
          </div>
        </div>
      )}
      
      {/* 验证结果 */}
      {stats && (
        <div style={{ 
          background: 'var(--app-surface)', 
          padding: '20px', 
          borderRadius: '8px', 
          marginBottom: '20px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
          <h3 style={{ marginBottom: '15px', color: '#555' }}>验证结果</h3>
          
          {/* 统计摘要 */}
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(4, 1fr)', 
            gap: '15px',
            marginBottom: '20px'
          }}>
            <div style={{ 
              background: '#E3F2FD', 
              padding: '15px', 
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#1976D2' }}>
                {stats.total}
              </div>
              <div style={{ color: '#666', marginTop: '5px' }}>总计</div>
            </div>
            
            <div style={{ 
              background: '#E8F5E9', 
              padding: '15px', 
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#388E3C' }}>
                {stats.valid}
              </div>
              <div style={{ color: '#666', marginTop: '5px' }}>有效</div>
            </div>
            
            <div style={{ 
              background: '#FFEBEE', 
              padding: '15px', 
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#D32F2F' }}>
                {stats.invalid}
              </div>
              <div style={{ color: '#666', marginTop: '5px' }}>无效</div>
            </div>
            
            <div style={{ 
              background: '#F3E5F5', 
              padding: '15px', 
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#7B1FA2' }}>
                {stats.validRate}%
              </div>
              <div style={{ color: '#666', marginTop: '5px' }}>有效率</div>
            </div>
          </div>
          
          {/* 国家分布 */}
          {Object.keys(stats.countryStats).length > 0 && (
            <div style={{ marginBottom: '15px' }}>
              <strong>国家分布:</strong>
              <div style={{ marginTop: '10px', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                {Object.entries(stats.countryStats).map(([country, count]) => (
                  <div 
                    key={country}
                    style={{ 
                      background: '#f5f5f5', 
                      padding: '8px 12px', 
                      borderRadius: '5px',
                      fontSize: '14px'
                    }}
                  >
                    {country}: {count}
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {/* 操作按钮 */}
          <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
            <button
              onClick={handleExport}
              style={{ 
                padding: '10px 20px', 
                background: '#4CAF50', 
                color: 'white', 
                border: 'none',
                borderRadius: '5px', 
                cursor: 'pointer'
              }}
            >
              📥 导出结果
            </button>
            
            <button
              onClick={handleKeepValid}
              style={{ 
                padding: '10px 20px', 
                background: '#2196F3', 
                color: 'white', 
                border: 'none',
                borderRadius: '5px', 
                cursor: 'pointer'
              }}
            >
              ✓ 仅保留有效号码
            </button>
            
            <button
              onClick={() => {
                setValidationResult(null);
                setPhones([]);
              }}
              style={{ 
                padding: '10px 20px', 
                background: '#f44336', 
                color: 'white', 
                border: 'none',
                borderRadius: '5px', 
                cursor: 'pointer'
              }}
            >
              🗑️ 清除所有
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// 导出组件
window.PhoneValidatorPanel = PhoneValidatorPanel;

