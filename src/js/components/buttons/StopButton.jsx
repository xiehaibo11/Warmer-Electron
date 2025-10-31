// 独立停止按钮组件
function StopButton({ disabled, onClick }) {
  return (
    <button className="btn btn-warning" disabled={disabled} onClick={onClick}>⏹️ 停止</button>
  );
}

window.StopButton = StopButton;