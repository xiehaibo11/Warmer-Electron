// Rest policy control: rest after N messages for M minutes
(function(){
  function init(){
    const toggle = document.getElementById('rest-enabled');
    const thresholdInput = document.getElementById('rest-threshold');
    const minutesInput = document.getElementById('rest-minutes');
    if (!toggle || !thresholdInput || !minutesInput || !window.BlasterState) return;

    const state = window.BlasterState.get();
    toggle.checked = !!state.restEnabled;
    thresholdInput.value = Number(state.restThreshold || 5);
    minutesInput.value = Number(state.restMinutes || 5);
    thresholdInput.disabled = !toggle.checked;
    minutesInput.disabled = !toggle.checked;

    toggle.addEventListener('change', ()=>{
      const on = !!toggle.checked;
      thresholdInput.disabled = !on;
      minutesInput.disabled = !on;
      window.BlasterState.set({ restEnabled: on });
    });

    thresholdInput.addEventListener('input', ()=>{
      const val = Math.max(1, Math.floor(Number(thresholdInput.value || 1)));
      thresholdInput.value = val;
      window.BlasterState.set({ restThreshold: val });
    });

    minutesInput.addEventListener('input', ()=>{
      const val = Math.max(1, Math.floor(Number(minutesInput.value || 1)));
      minutesInput.value = val;
      window.BlasterState.set({ restMinutes: val });
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();