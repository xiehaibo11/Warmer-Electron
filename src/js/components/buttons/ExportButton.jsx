// 独立导出按钮组件
function ExportButton({ onClick }) {
  return (
    <button className="btn btn-success" onClick={onClick}>📤 导出报告</button>
  );
}

window.ExportButton = ExportButton;