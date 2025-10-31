// 独立开始按钮组件
const { useMemo } = React;

function StartButton({ disabled, onClick }) {
  const label = useMemo(() => '▶️ 开始', []);
  return (
    <button className="btn btn-primary" disabled={disabled} onClick={onClick}>{label}</button>
  );
}

window.StartButton = StartButton;