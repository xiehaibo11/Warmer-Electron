// Interval seconds control
(function(){
  function init(){
    const toggle = document.getElementById('interval-enabled');
    const input = document.getElementById('interval-seconds');
    if (!toggle || !input || !window.BlasterState) return;

    const state = window.BlasterState.get();
    toggle.checked = !!state.intervalEnabled;
    input.value = Number(state.intervalSeconds || 3);
    input.disabled = !toggle.checked;

    toggle.addEventListener('change', ()=>{
      const on = !!toggle.checked;
      input.disabled = !on;
      window.BlasterState.set({ intervalEnabled: on });
    });

    input.addEventListener('input', ()=>{
      const sec = Math.max(1, Math.floor(Number(input.value || 1)));
      input.value = sec;
      window.BlasterState.set({ intervalSeconds: sec });
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();