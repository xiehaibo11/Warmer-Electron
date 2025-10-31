// Main glue for blaster page: tabs and warm overlay
(function(){
  function initTabs(){
    const tabs = Array.from(document.querySelectorAll('.blaster-tab'));
    const pages = Array.from(document.querySelectorAll('.blaster-page'));
    tabs.forEach(btn => {
      btn.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        btn.classList.add('active');
        const target = btn.getAttribute('data-target');
        pages.forEach(p => p.classList.toggle('active', '#' + p.id === target));
        if (target) { history.replaceState(null, '', target); }
      });
    });
    const setActiveByHash = () => {
      const hash = location.hash;
      if (!hash) return;
      const targetBtn = tabs.find(b => b.getAttribute('data-target') === hash);
      const targetPage = pages.find(p => ('#' + p.id) === hash);
      if (targetBtn && targetPage) {
        tabs.forEach(t => t.classList.remove('active'));
        targetBtn.classList.add('active');
        pages.forEach(p => p.classList.toggle('active', '#' + p.id === hash));
      }
    };
    window.addEventListener('hashchange', setActiveByHash);
    setActiveByHash();
  }

  function initWarmControls(){
    const warmEnabled = document.getElementById('blaster-warm-enabled');
    const warmSeconds = document.getElementById('blaster-warm-seconds');
    const warmOverlay = document.getElementById('warm-overlay');
    if (!warmEnabled || !warmSeconds || !warmOverlay) return;
    const apply = () => {
      const on = warmEnabled.checked;
      warmSeconds.disabled = !on;
      warmSeconds.parentElement.style.opacity = on ? '1' : '0.75';
      warmOverlay.style.display = on ? 'none' : 'block';
    };
    warmEnabled.addEventListener('change', apply);
    apply();
  }

  document.addEventListener('DOMContentLoaded', function(){
    initTabs();
    initWarmControls();
  });
})();