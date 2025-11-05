/**
 * NumberFilterPanel.jsx
 * 号码过滤面板组件
 */

const { useState, useRef } = React;

function NumberFilterPanel({ onClose }) {
  const [numbers, setNumbers] = useState([]);
  const [hasData, setHasData] = useState(false);
  const [showManualImport, setShowManualImport] = useState(false);
  const [manualInputText, setManualInputText] = useState('');
  const [previewData, setPreviewData] = useState([]);
  const [isImported, setIsImported] = useState(false);
  const [filterProgress, setFilterProgress] = useState(0);
  const [isFiltering, setIsFiltering] = useState(false);
  
  // Excel 导入相关状态
  const [excelImportStep, setExcelImportStep] = useState(0);
  const [excelSheetData, setExcelSheetData] = useState([]);
  const [excelHeaderRow, setExcelHeaderRow] = useState(0);
  const [excelColumnMapping, setExcelColumnMapping] = useState({
    name: -1,
    phone: -1,
    variable1: -1,
    variable2: -1,
    variable3: -1,
    variable4: -1,
    variable5: -1,
    variable6: -1,
    variable7: -1,
    variable8: -1,
    variable9: -1,
    variable10: -1
  });
  const [parsedContacts, setParsedContacts] = useState([]);
  const fileInputRef = useRef(null);

  const btnPrimary = {
    height: '35px',
    padding: '0 20px',
    background: '#00bcd4',
    border: 'none',
    borderRadius: '6px',
    color: '#fff',
    fontSize: '14px',
    fontWeight: '500',
    cursor: 'pointer',
    transition: 'background 0.2s',
    whiteSpace: 'nowrap'
  };

  const btnSecondary = {
    height: '35px',
    padding: '0 20px',
    background: 'transparent',
    border: '1px solid var(--app-border)',
    borderRadius: '6px',
    color: 'var(--app-text)',
    fontSize: '14px',
    fontWeight: '500',
    cursor: 'pointer',
    transition: 'all 0.2s',
    whiteSpace: 'nowrap'
  };

  const parseManualInput = (text) => {
    const lines = text.split('\n').filter(line => line.trim());
    return lines.map((line, idx) => {
      const parts = line.split(',').map(p => p.trim());
      const result = {
        sn: idx + 1,
        name: parts.length >= 2 ? parts[0] : '',
        number: parts.length >= 2 ? parts[1] : parts[0],
        var1: parts[2] || '',
        var2: parts[3] || '',
        var3: parts[4] || '',
        var4: parts[5] || '',
        var5: parts[6] || '',
        var6: parts[7] || '',
        var7: parts[8] || '',
        var8: parts[9] || '',
        var9: parts[10] || '',
        var10: parts[11] || ''
      };
      return result;
    });
  };

  const handleManualInputChange = (text) => {
    setManualInputText(text);
    setPreviewData(parseManualInput(text));
  };

  const handleImportManual = () => {
    setNumbers(previewData);
    setHasData(true);
    setIsImported(true);
    setShowManualImport(false);
    setManualInputText('');
    setPreviewData([]);
  };

  const handleAddRow = () => {
    const newRow = {
      sn: numbers.length + 1,
      name: '',
      number: '',
      var1: '',
      var2: '',
      var3: '',
      var4: '',
      var5: '',
      var6: '',
      var7: '',
      var8: '',
      var9: '',
      var10: ''
    };
    setNumbers([...numbers, newRow]);
    setHasData(true);
    if (numbers.length === 0) {
      setIsImported(false);
    }
  };

  const handleDeleteRow = (idx) => {
    const newNumbers = numbers.filter((_, i) => i !== idx);
    setNumbers(newNumbers);
    if (newNumbers.length === 0) {
      setHasData(false);
      setIsImported(false);
    }
  };

  // 外部API验证（如果您有第三方验证服务）
  const verifyViaExternalAPI = async (phoneNumbers) => {
    // 配置您的API接口地址
    const API_URL = 'YOUR_API_ENDPOINT_HERE';
    // 例如: const API_URL = 'https://api.example.com/verify-whatsapp';
    
    try {
      console.log(`[Number Filter] Using external API: ${API_URL}`);
      
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // 'Authorization': 'Bearer YOUR_API_KEY' // 如果需要API密钥
        },
        body: JSON.stringify({
          numbers: phoneNumbers
        })
      });

      if (!response.ok) {
        throw new Error(`API request failed: ${response.status}`);
      }

      const data = await response.json();
      
      // API应该返回格式：
      // {
      //   "success": true,
      //   "results": [
      //     { "number": "60133442626", "valid": true },
      //     { "number": "6012225533", "valid": false }
      //   ]
      // }
      
      return {
        success: true,
        results: data.results
      };

    } catch (error) {
      console.error('[Number Filter] External API error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  };

  // Excel 导入处理
  const handleExcelUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    try {
      const ExcelJS = window.require && window.require('exceljs');
      if (!ExcelJS) {
        alert('ExcelJS not loaded');
        return;
      }

      const arrayBuffer = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);

      const worksheet = workbook.getWorksheet(1);
      if (!worksheet) {
        alert('Worksheet not found');
        return;
      }

      const data = [];
      worksheet.eachRow((row, rowNumber) => {
        const rowData = [];
        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          let value = cell.value;
          if (value && typeof value === 'object') {
            if (value.text) value = value.text;
            else if (value.richText) value = value.richText.map(rt => rt.text).join('');
            else if (value.result !== undefined) value = value.result;
          }
          rowData.push(value == null ? '' : String(value));
        });
        data.push(rowData);
      });

      setExcelSheetData(data);
      setExcelHeaderRow(0);
      setExcelImportStep(2);

    } catch (err) {
      alert(`Failed to read file: ${err.message}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleMatchColumns = () => {
    if (excelColumnMapping.phone === -1) {
      alert('Please select Phone column (required)');
      return;
    }

    const dataStartRow = excelHeaderRow + 1;
    const contacts = [];

    for (let i = dataStartRow; i < excelSheetData.length; i++) {
      const row = excelSheetData[i];
      
      const phoneCol = excelColumnMapping.phone;
      const phone = row[phoneCol] ? String(row[phoneCol]).trim() : '';
      
      if (!phone) continue;

      const contact = {
        sn: contacts.length + 1,
        name: excelColumnMapping.name >= 0 ? String(row[excelColumnMapping.name] || '').trim() : '',
        number: phone,
        var1: excelColumnMapping.variable1 >= 0 ? String(row[excelColumnMapping.variable1] || '').trim() : '',
        var2: excelColumnMapping.variable2 >= 0 ? String(row[excelColumnMapping.variable2] || '').trim() : '',
        var3: excelColumnMapping.variable3 >= 0 ? String(row[excelColumnMapping.variable3] || '').trim() : '',
        var4: excelColumnMapping.variable4 >= 0 ? String(row[excelColumnMapping.variable4] || '').trim() : '',
        var5: excelColumnMapping.variable5 >= 0 ? String(row[excelColumnMapping.variable5] || '').trim() : '',
        var6: excelColumnMapping.variable6 >= 0 ? String(row[excelColumnMapping.variable6] || '').trim() : '',
        var7: excelColumnMapping.variable7 >= 0 ? String(row[excelColumnMapping.variable7] || '').trim() : '',
        var8: excelColumnMapping.variable8 >= 0 ? String(row[excelColumnMapping.variable8] || '').trim() : '',
        var9: excelColumnMapping.variable9 >= 0 ? String(row[excelColumnMapping.variable9] || '').trim() : '',
        var10: excelColumnMapping.variable10 >= 0 ? String(row[excelColumnMapping.variable10] || '').trim() : ''
      };

      contacts.push(contact);
    }

    setParsedContacts(contacts);
    setExcelImportStep(4);
  };

  const handleConfirmImport = () => {
    setNumbers(parsedContacts);
    setHasData(true);
    setIsImported(true);
    setExcelImportStep(0);
    setParsedContacts([]);
    setExcelSheetData([]);
    setExcelColumnMapping({
      name: -1,
      phone: -1,
      variable1: -1,
      variable2: -1,
      variable3: -1,
      variable4: -1,
      variable5: -1,
      variable6: -1,
      variable7: -1,
      variable8: -1,
      variable9: -1,
      variable10: -1
    });
  };

  const handleDownloadSample = () => {
    try {
      const ExcelJS = window.require && window.require('exceljs');
      if (!ExcelJS) {
        alert('ExcelJS not loaded');
        return;
      }

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Numbers');

      worksheet.columns = [
        { header: 'NAME', key: 'name', width: 20 },
        { header: 'PHONE', key: 'phone', width: 20 },
        { header: 'VARIABLE 1', key: 'variable1', width: 15 },
        { header: 'VARIABLE 2', key: 'variable2', width: 15 },
        { header: 'VARIABLE 3', key: 'variable3', width: 15 },
        { header: 'VARIABLE 4', key: 'variable4', width: 15 },
        { header: 'VARIABLE 5', key: 'variable5', width: 15 },
        { header: 'VARIABLE 6', key: 'variable6', width: 15 },
        { header: 'VARIABLE 7', key: 'variable7', width: 15 },
        { header: 'VARIABLE 8', key: 'variable8', width: 15 },
        { header: 'VARIABLE 9', key: 'variable9', width: 15 },
        { header: 'VARIABLE 10', key: 'variable10', width: 15 }
      ];

      worksheet.addRow({
        name: 'John Doe',
        phone: '60123456789',
        variable1: 'Value 1',
        variable2: 'Value 2',
        variable3: 'Value 3',
        variable4: '',
        variable5: '',
        variable6: '',
        variable7: '',
        variable8: '',
        variable9: '',
        variable10: ''
      });

      worksheet.addRow({
        name: 'Jane Smith',
        phone: '60187654321',
        variable1: 'Sample A',
        variable2: 'Sample B',
        variable3: '',
        variable4: '',
        variable5: '',
        variable6: '',
        variable7: '',
        variable8: '',
        variable9: '',
        variable10: ''
      });

      workbook.xlsx.writeBuffer().then((buffer) => {
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'number-filter-sample.xlsx';
        link.click();
      });

    } catch (err) {
      console.error('Download sample error:', err);
      alert('Failed to download sample file: ' + err.message);
    }
  };

  const handleFilter = async () => {
    if (numbers.length === 0) {
      alert('Please add numbers first');
      return;
    }

    setIsFiltering(true);
    setFilterProgress(0);

    try {
      const totalNumbers = numbers.length;
      const numbersToCheck = numbers.map(n => n.number).filter(n => n && n.trim());

      let result;

      // 方法1：尝试使用外部API（优先）
      const API_URL = 'YOUR_API_ENDPOINT_HERE';
      if (API_URL !== 'YOUR_API_ENDPOINT_HERE') {
        console.log('[Number Filter] Using external API verification...');
        alert('Starting verification using external API...\nThis may take a few moments.');
        
        result = await verifyViaExternalAPI(numbersToCheck);
        
        if (!result.success) {
          console.warn('[Number Filter] External API failed, falling back to local accounts');
        }
      }

      // 方法2：如果API未配置或失败，使用本地WhatsApp账号
      if (!result || !result.success) {
        console.log('[Number Filter] Getting available accounts...');
        const availableAccounts = await window.electronAPI.getAvailableAccounts();
        
        if (availableAccounts.length === 0) {
          alert(
            'No verification method available!\n\n' +
            'Please either:\n' +
            '1. Configure external API in code (see NumberFilterPanel.jsx)\n' +
            '2. Login at least one WhatsApp account'
          );
          setIsFiltering(false);
          return;
        }

        console.log(`[Number Filter] Using ${availableAccounts.length} account(s) for verification`);
        alert(`Starting verification using ${availableAccounts.length} WhatsApp account(s)...\nThis may take a few moments.`);

        // 使用批量检查API（更高效，使用多个账号轮流检查）
        result = await window.electronAPI.batchCheckWhatsAppNumbers(
          numbersToCheck, 
          availableAccounts
        );

        if (!result.success) {
          throw new Error(result.error || 'Batch check failed');
        }
      }

      // 更新进度
      setFilterProgress(100);

      // 过滤出有效号码
      const validNumbersSet = new Set();
      result.results.forEach(r => {
        if (r.valid) {
          validNumbersSet.add(r.number);
        }
      });

      const validNumbers = numbers.filter(n => validNumbersSet.has(n.number));

      // 更新表格数据，重新编号SN
      const updatedNumbers = validNumbers.map((n, idx) => ({
        ...n,
        sn: idx + 1
      }));

      setNumbers(updatedNumbers);
      setIsFiltering(false);

      // 显示结果
      const invalidCount = totalNumbers - validNumbers.length;
      alert(
        `Filter completed!\n\n` +
        `Valid WhatsApp numbers: ${validNumbers.length}\n` +
        `Invalid/Unregistered: ${invalidCount}\n` +
        `Total checked: ${totalNumbers}`
      );

    } catch (error) {
      console.error('[Number Filter] Filter error:', error);
      alert(`Error during filtering: ${error.message}`);
      setIsFiltering(false);
      setFilterProgress(0);
    }
  };

  return (
    <div style={{
      width: '100%',
      height: '100vh',
      background: 'var(--app-bg)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden'
    }}>
      {/* 顶部标题栏 - 高度35px */}
      <div style={{
        height: '50px',
        padding: '0 24px',
        borderBottom: '1px solid var(--app-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: 'var(--app-surface)'
      }}>
        <h2 style={{
          fontSize: '18px',
          fontWeight: '600',
          color: 'var(--app-text)',
          margin: 0,
          lineHeight: '35px'
        }}>
          Number Filter
        </h2>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            style={btnSecondary}
            onClick={handleDownloadSample}
            onMouseEnter={(e) => e.target.style.background = 'var(--app-surface-hover)'}
            onMouseLeave={(e) => e.target.style.background = 'transparent'}
          >
            Download Sample
          </button>
          <button
            style={btnPrimary}
            onClick={() => setShowManualImport(true)}
            onMouseEnter={(e) => e.target.style.background = '#00acc1'}
            onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
          >
            Manual Import
          </button>
          <button
            style={btnPrimary}
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
            onMouseEnter={(e) => e.target.style.background = '#00acc1'}
            onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
          >
            Import
          </button>
          <input 
            ref={fileInputRef}
            type="file" 
            accept=".xlsx,.xls"
            onChange={handleExcelUpload}
            style={{ display: 'none' }} 
          />
          {hasData && (
            <>
              <button
                style={btnPrimary}
                onMouseEnter={(e) => e.target.style.background = '#00acc1'}
                onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
              >
                Export
              </button>
              <button
                style={btnPrimary}
                onMouseEnter={(e) => e.target.style.background = '#00acc1'}
                onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
              >
                Add to sender list
              </button>
              <button
                style={btnPrimary}
                onMouseEnter={(e) => e.target.style.background = '#00acc1'}
                onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
              >
                Create Contact List
              </button>
            </>
          )}
        </div>
      </div>

      {/* 主体内容区 */}
      <div style={{
        flex: 1,
        padding: '20px 24px',
        overflow: 'auto'
      }}>
        {/* Add 按钮 */}
        <div style={{ marginBottom: '16px' }}>
          <button
            style={btnPrimary}
            onClick={handleAddRow}
            onMouseEnter={(e) => e.target.style.background = '#00acc1'}
            onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
          >
            Add
          </button>
        </div>

        {/* 功能按钮行 - 只有Import导入后显示 */}
        {isImported && (
          <div style={{
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap'
          }}>
            <button
              style={btnPrimary}
              onMouseEnter={(e) => e.target.style.background = '#00acc1'}
              onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
            >
              Clear Non-WhatsApp Number
            </button>
            <button
              style={btnPrimary}
              onMouseEnter={(e) => e.target.style.background = '#00acc1'}
              onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
            >
              Remove Duplicate Number
            </button>
            <button
              style={btnPrimary}
              onMouseEnter={(e) => e.target.style.background = '#00acc1'}
              onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
            >
              Clear Invalid Number
            </button>
            <button
              style={btnPrimary}
              onMouseEnter={(e) => e.target.style.background = '#00acc1'}
              onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
            >
              Insert Country Code
            </button>
            <button
              style={btnPrimary}
              onMouseEnter={(e) => e.target.style.background = '#00acc1'}
              onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
            >
              Clear All
            </button>
          </div>
        )}

        {/* 表格容器 - 全宽，带真实滚动条，Action列固定 */}
        <div style={{
          width: '100%',
          minHeight: '223px',
          maxHeight: '600px',
          background: 'var(--app-surface)',
          position: 'relative',
          marginBottom: '16px'
        }}>
          {/* 可滚动内容区 */}
          <div style={{
            maxHeight: '600px',
            overflowX: 'auto',
            overflowY: 'hidden',
            paddingRight: '88px'
          }}>
            <div style={{ minWidth: '1312px' }}>
              {/* 表头 */}
              <div style={{
                display: 'flex',
                background: 'var(--app-surface-2)',
                borderBottom: '1px solid var(--app-border)',
                fontSize: '13px',
                fontWeight: '600',
                color: 'var(--app-text)',
                height: '40px',
                alignItems: 'center'
              }}>
                <div style={{ width: '50px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>SN</div>
                <div style={{ width: '100px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Name</div>
                <div style={{ width: '120px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Number</div>
                <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Variable 1</div>
                <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Variable 2</div>
                <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Variable 3</div>
                <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Variable 4</div>
                <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Variable 5</div>
                <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Variable 6</div>
                <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Variable 7</div>
                <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Variable 8</div>
                <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Variable 9</div>
                <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border)' }}>Variable 10</div>
              </div>

              {/* 表体 */}
              <div style={{
                maxHeight: '552px',
                overflowY: 'auto',
                overflowX: 'hidden'
              }}>
                {numbers.length === 0 ? (
                  <div style={{
                    minHeight: '175px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--app-text-secondary)',
                    fontSize: '14px'
                  }}>
                    <div style={{
                      width: '48px',
                      height: '48px',
                      marginBottom: '8px',
                      opacity: 0.3
                    }}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </div>
                    No data
                  </div>
                ) : (
                  numbers.map((item, idx) => (
                    <div key={idx} style={{
                      display: 'flex',
                      height: '40px',
                      alignItems: 'center',
                      borderBottom: '1px solid var(--app-border-light)',
                      fontSize: '13px',
                      color: 'var(--app-text)',
                      background: idx % 2 === 0 ? 'var(--app-surface)' : 'var(--app-surface-2)'
                    }}>
                      <div style={{ width: '50px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)' }}>{idx + 1}</div>
                      <div style={{ width: '100px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.name ? 'var(--app-text)' : 'var(--app-text-secondary)' }}>{item.name || 'Enter Here'}</div>
                      <div style={{ width: '120px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.number ? 'var(--app-text)' : '#ffa726' }}>{item.number || 'Enter Here'}</div>
                      <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.var1 ? 'var(--app-text)' : 'var(--app-text-secondary)' }}>{item.var1 || 'Enter Here'}</div>
                      <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.var2 ? 'var(--app-text)' : 'var(--app-text-secondary)' }}>{item.var2 || 'Enter Here'}</div>
                      <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.var3 ? 'var(--app-text)' : 'var(--app-text-secondary)' }}>{item.var3 || 'Enter Here'}</div>
                      <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.var4 ? 'var(--app-text)' : 'var(--app-text-secondary)' }}>{item.var4 || 'Enter Here'}</div>
                      <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.var5 ? 'var(--app-text)' : 'var(--app-text-secondary)' }}>{item.var5 || 'Enter Here'}</div>
                      <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.var6 ? 'var(--app-text)' : 'var(--app-text-secondary)' }}>{item.var6 || 'Enter Here'}</div>
                      <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.var7 ? 'var(--app-text)' : 'var(--app-text-secondary)' }}>{item.var7 || 'Enter Here'}</div>
                      <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.var8 ? 'var(--app-text)' : 'var(--app-text-secondary)' }}>{item.var8 || 'Enter Here'}</div>
                      <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.var9 ? 'var(--app-text)' : 'var(--app-text-secondary)' }}>{item.var9 || 'Enter Here'}</div>
                      <div style={{ width: '82px', padding: '0 12px', borderRight: '1px solid var(--app-border-light)', color: item.var10 ? 'var(--app-text)' : 'var(--app-text-secondary)' }}>{item.var10 || 'Enter Here'}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Action列 - 固定在右侧 */}
          <div style={{
            position: 'absolute',
            right: 0,
            top: 0,
            width: '88px',
            maxHeight: '600px',
            zIndex: 1
          }}>
            {/* Action表头 */}
            <div style={{
              height: '40px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'var(--app-surface-2)',
              borderBottom: '1px solid var(--app-border)',
              borderLeft: '1px solid var(--app-border)',
              fontSize: '13px',
              fontWeight: '600',
              color: 'var(--app-text)'
            }}>
              Action
            </div>

            {/* Action表体 */}
            <div style={{
              maxHeight: '552px',
              overflowY: 'hidden'
            }}>
              {numbers.length === 0 ? (
                <div style={{ minHeight: '175px' }} />
              ) : (
                numbers.map((item, idx) => (
                  <div key={idx} style={{
                    height: '40px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderBottom: '1px solid var(--app-border-light)',
                    borderLeft: '1px solid var(--app-border-light)',
                    background: idx % 2 === 0 ? 'var(--app-surface)' : 'var(--app-surface-2)'
                  }}>
                    <button
                      onClick={() => handleDeleteRow(idx)}
                      style={{
                        padding: '4px 10px',
                        background: '#f44336',
                        border: 'none',
                        borderRadius: '4px',
                        color: '#fff',
                        fontSize: '12px',
                        cursor: 'pointer'
                      }}
                      onMouseEnter={(e) => e.target.style.background = '#d32f2f'}
                      onMouseLeave={(e) => e.target.style.background = '#f44336'}
                    >
                      Delete
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* 进度条 */}
        <div style={{
          width: '100%',
          height: '15px',
          background: 'transparent',
          border: '1px solid var(--app-border)',
          borderRadius: '8px',
          marginBottom: '16px',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{
            width: `${filterProgress}%`,
            height: '100%',
            background: '#00bcd4',
            transition: 'width 0.3s'
          }} />
          <div style={{
            position: 'absolute',
            top: '50%',
            right: '10px',
            transform: 'translateY(-50%)',
            fontSize: '11px',
            fontWeight: '600',
            color: 'var(--app-text)',
            lineHeight: '1'
          }}>
            {filterProgress}%
          </div>
        </div>

        {/* Filter 按钮 */}
        <button
          style={{
            ...btnPrimary,
            opacity: isFiltering ? 0.6 : 1,
            cursor: isFiltering ? 'not-allowed' : 'pointer'
          }}
          onClick={handleFilter}
          disabled={isFiltering}
          onMouseEnter={(e) => !isFiltering && (e.target.style.background = '#00acc1')}
          onMouseLeave={(e) => !isFiltering && (e.target.style.background = '#00bcd4')}
        >
          {isFiltering ? 'Filtering...' : 'Filter'}
        </button>
      </div>

      {/* Excel Import Wizard */}
      {typeof ExcelImportWizard !== 'undefined' && (
        <ExcelImportWizard
          show={excelImportStep >= 2}
          step={excelImportStep}
          sheetData={excelSheetData}
          headerRow={excelHeaderRow}
          columnMapping={excelColumnMapping}
          parsedContacts={parsedContacts}
          onSelectHeaderRow={(rowIdx) => {
            setExcelHeaderRow(rowIdx);
            setExcelImportStep(3);
          }}
          onColumnMappingChange={(fieldKey, value) => {
            setExcelColumnMapping({
              ...excelColumnMapping,
              [fieldKey]: value
            });
          }}
          onMatchColumns={handleMatchColumns}
          onConfirm={handleConfirmImport}
          onCancel={() => {
            setExcelImportStep(0);
            setParsedContacts([]);
          }}
          onNext={() => setExcelImportStep(3)}
        />
      )}

      {/* Manual Import 弹窗 */}
      {showManualImport && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10000
        }}>
          <div style={{
            width: '700px',
            height: '500px',
            background: 'var(--app-surface)',
            borderRadius: '8px',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}>
            {/* 弹窗头部 */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--app-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <h3 style={{
                fontSize: '16px',
                fontWeight: '600',
                color: 'var(--app-text)',
                margin: 0
              }}>
                Manual Import
              </h3>
              <button
                onClick={() => {
                  setShowManualImport(false);
                  setManualInputText('');
                  setPreviewData([]);
                }}
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '4px',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--app-text-secondary)',
                  cursor: 'pointer',
                  fontSize: '18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                onMouseEnter={(e) => e.target.style.background = 'var(--app-surface-hover)'}
                onMouseLeave={(e) => e.target.style.background = 'transparent'}
              >
                ✕
              </button>
            </div>

            {/* 弹窗内容 */}
            <div style={{
              flex: 1,
              padding: '20px',
              overflow: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}>
              {/* 输入框 */}
              <div>
                <textarea
                  value={manualInputText}
                  onChange={(e) => handleManualInputChange(e.target.value)}
                  placeholder="Enter numbers..."
                  style={{
                    width: '100%',
                    height: '120px',
                    padding: '10px',
                    border: '1px solid var(--app-border)',
                    borderRadius: '6px',
                    background: 'var(--app-surface)',
                    color: 'var(--app-text)',
                    fontSize: '13px',
                    fontFamily: 'inherit',
                    resize: 'none'
                  }}
                />
                <div style={{
                  marginTop: '8px',
                  fontSize: '12px',
                  color: 'var(--app-text-secondary)'
                }}>
                  Line per number, you can name by enter name comma then mobile (name,number) and optional variables (name,number,var1,var2,...)
                </div>
              </div>

              {/* 预览表格 */}
              <div style={{
                flex: 1,
                border: '1px solid var(--app-border)',
                borderRadius: '6px',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column'
              }}>
                {/* 表头 */}
                <div style={{
                  overflowX: 'auto',
                  overflowY: 'hidden'
                }}>
                  <div style={{
                    display: 'flex',
                    background: 'var(--app-surface-2)',
                    borderBottom: '1px solid var(--app-border)',
                    fontSize: '12px',
                    fontWeight: '600',
                    color: 'var(--app-text)',
                    height: '36px',
                    alignItems: 'center',
                    minWidth: '1200px'
                  }}>
                    <div style={{ width: '40px', padding: '0 8px' }}>SN</div>
                    <div style={{ width: '80px', padding: '0 8px' }}>Name</div>
                    <div style={{ width: '100px', padding: '0 8px' }}>Number</div>
                    <div style={{ width: '70px', padding: '0 8px' }}>Variable 1</div>
                    <div style={{ width: '70px', padding: '0 8px' }}>Variable 2</div>
                    <div style={{ width: '70px', padding: '0 8px' }}>Variable 3</div>
                    <div style={{ width: '70px', padding: '0 8px' }}>Variable 4</div>
                    <div style={{ width: '70px', padding: '0 8px' }}>Variable 5</div>
                    <div style={{ width: '70px', padding: '0 8px' }}>Variable 6</div>
                    <div style={{ width: '70px', padding: '0 8px' }}>Variable 7</div>
                    <div style={{ width: '70px', padding: '0 8px' }}>Variable 8</div>
                    <div style={{ width: '70px', padding: '0 8px' }}>Variable 9</div>
                    <div style={{ width: '70px', padding: '0 8px' }}>Variable 10</div>
                  </div>
                </div>

                {/* 表体 */}
                <div style={{
                  flex: 1,
                  overflowX: 'auto',
                  overflowY: 'auto'
                }}>
                  {previewData.length === 0 ? (
                    <div style={{
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--app-text-secondary)',
                      fontSize: '14px'
                    }}>
                      <div style={{
                        width: '48px',
                        height: '48px',
                        marginBottom: '8px',
                        opacity: 0.3
                      }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                      No data
                    </div>
                  ) : (
                    <div style={{ minWidth: '1200px' }}>
                      {previewData.map((item, idx) => (
                        <div key={idx} style={{
                          display: 'flex',
                          height: '36px',
                          alignItems: 'center',
                          borderBottom: idx < previewData.length - 1 ? '1px solid var(--app-border-light)' : 'none',
                          fontSize: '12px',
                          color: 'var(--app-text)',
                          background: idx % 2 === 0 ? 'var(--app-surface)' : 'var(--app-surface-2)'
                        }}>
                          <div style={{ width: '40px', padding: '0 8px' }}>{item.sn}</div>
                          <div style={{ width: '80px', padding: '0 8px' }}>{item.name}</div>
                          <div style={{ width: '100px', padding: '0 8px' }}>{item.number}</div>
                          <div style={{ width: '70px', padding: '0 8px' }}>{item.var1}</div>
                          <div style={{ width: '70px', padding: '0 8px' }}>{item.var2}</div>
                          <div style={{ width: '70px', padding: '0 8px' }}>{item.var3}</div>
                          <div style={{ width: '70px', padding: '0 8px' }}>{item.var4}</div>
                          <div style={{ width: '70px', padding: '0 8px' }}>{item.var5}</div>
                          <div style={{ width: '70px', padding: '0 8px' }}>{item.var6}</div>
                          <div style={{ width: '70px', padding: '0 8px' }}>{item.var7}</div>
                          <div style={{ width: '70px', padding: '0 8px' }}>{item.var8}</div>
                          <div style={{ width: '70px', padding: '0 8px' }}>{item.var9}</div>
                          <div style={{ width: '70px', padding: '0 8px' }}>{item.var10}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 弹窗底部按钮 */}
            <div style={{
              padding: '16px 20px',
              borderTop: '1px solid var(--app-border)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '12px'
            }}>
              <button
                onClick={() => {
                  setShowManualImport(false);
                  setManualInputText('');
                  setPreviewData([]);
                }}
                style={{
                  height: '35px',
                  padding: '0 20px',
                  border: '1px solid var(--app-border)',
                  borderRadius: '6px',
                  background: 'transparent',
                  color: 'var(--app-text)',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: 'pointer'
                }}
                onMouseEnter={(e) => e.target.style.background = 'var(--app-surface-hover)'}
                onMouseLeave={(e) => e.target.style.background = 'transparent'}
              >
                Cancel
              </button>
              <button
                onClick={handleImportManual}
                style={{
                  height: '35px',
                  padding: '0 20px',
                  border: 'none',
                  borderRadius: '6px',
                  background: '#00bcd4',
                  color: '#fff',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: 'pointer'
                }}
                onMouseEnter={(e) => e.target.style.background = '#00acc1'}
                onMouseLeave={(e) => e.target.style.background = '#00bcd4'}
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

window.NumberFilterPanel = NumberFilterPanel;

