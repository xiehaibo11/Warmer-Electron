// Template management and selection bridging between pages
(function(){
  function syncSelectOptions(){
    const { get } = window.BlasterState;
    const state = get();
    const selects = [
      document.getElementById('tpl-select'),
      document.getElementById('blaster-template-select')
    ].filter(Boolean);
    selects.forEach(sel => {
      // Preserve current value when possible
      const current = sel.value;
      sel.innerHTML = '';
      const noneOpt = document.createElement('option');
      noneOpt.value = '';
      noneOpt.textContent = '-- 不使用模板（使用默认示例） --';
      sel.appendChild(noneOpt);
      state.templates.forEach((tpl, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = tpl.name || `Template ${idx+1}`;
        sel.appendChild(opt);
      });
      // Restore value if exists
      sel.value = current !== undefined ? current : state.selectedTemplateIndex;
    });
  }

  function setSelected(index){
    window.BlasterState.set({ selectedTemplateIndex: index });
    const selects = [document.getElementById('tpl-select'), document.getElementById('blaster-template-select')].filter(Boolean);
    selects.forEach(sel => { sel.value = index; });
  }

  function getSelectedLines(){
    const tpl = window.BlasterState.getSelectedTemplate();
    if (!tpl) return null;
    return Array.isArray(tpl.lines) ? tpl.lines : null;
  }

  function init(){
    if (!window.BlasterState) return;
    syncSelectOptions();
    // Bind add/clear in Template page
    const addBtn = document.getElementById('tpl-add');
    const clearBtn = document.getElementById('tpl-clear');
    const newText = document.getElementById('tpl-new');
    if (addBtn && newText){
      addBtn.addEventListener('click', ()=>{
        const name = `User Template ${window.BlasterState.get().templates.length+1}`;
        const id = window.BlasterState.addTemplate(name, newText.value || '');
        if (!id){ alert('请输入模板内容（每行一条）'); return; }
        newText.value = '';
        syncSelectOptions();
      });
    }
    if (clearBtn && newText){ clearBtn.addEventListener('click', ()=>{ newText.value = ''; }); }

    const selects = [document.getElementById('tpl-select'), document.getElementById('blaster-template-select')].filter(Boolean);
    selects.forEach(sel => sel.addEventListener('change', ()=>{ setSelected(sel.value); }));

    window.BlasterState.onChange(syncSelectOptions);
    // expose API
    window.BlasterTemplates = { getSelectedLines };
  }

  document.addEventListener('DOMContentLoaded', init);
})();