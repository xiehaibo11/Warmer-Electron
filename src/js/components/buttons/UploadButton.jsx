// 独立导入按钮组件
function UploadButton({ onClick }) {
  const { ipcRenderer } = window.require('electron');

  const handleFileChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const result = await ipcRenderer.invoke('import-phone-numbers-buffer', buffer);
      if (result.success) {
        alert(`已导入 ${result.importedCount} 个手机号，并更新 ${result.accounts.length} 个账号`);
        // 触发一次刷新（如果外部 onClick 传入了刷新逻辑）
        if (typeof onClick === 'function') onClick('refresh-accounts');
      } else {
        alert(`导入失败：${result.message}`);
      }
    } catch (err) {
      alert(`读取或导入文件失败：${err.message}`);
    } finally {
      // 重置 input 以便可再次选择同一文件
      e.target.value = '';
    }
  };

  return (
    <label className="btn btn-secondary" style={{ position: 'relative' }}>
      📥 Import XLSX
      <input type="file" accept=".xlsx" onChange={handleFileChange} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }} />
    </label>
  );
}

window.UploadButton = UploadButton;