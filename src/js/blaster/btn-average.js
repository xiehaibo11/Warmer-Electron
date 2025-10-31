// Average messages per account control
(function(){
  function init(){
    const toggle = document.getElementById('avg-enabled');
    const input = document.getElementById('avg-per-account');
    if (!toggle || !input || !window.BlasterState) return;

    const state = window.BlasterState.get();
    toggle.checked = !!state.avgEnabled;
    input.value = Number(state.avgPerAccount || 5);
    input.disabled = !toggle.checked;

    toggle.addEventListener('change', ()=>{
      const on = !!toggle.checked;
      input.disabled = !on;
      window.BlasterState.set({ avgEnabled: on });
    });

    input.addEventListener('input', ()=>{
      const val = Math.max(1, Math.floor(Number(input.value || 1)));
      input.value = val;
      window.BlasterState.set({ avgPerAccount: val });
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();