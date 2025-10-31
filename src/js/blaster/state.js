// Blaster State Store
(function(){
  const defaultState = {
    intervalEnabled: true,
    intervalSeconds: 3,
    avgEnabled: false,
    avgPerAccount: 5,
    restEnabled: false,
    restThreshold: 5,
    restMinutes: 5,
    selectedTemplateIndex: '', // '' means none
    templates: [
      { id: 'builtin-0', name: 'Template 1 (示例)', type: 'text', lines: ['Hello there!', 'How are you?'], image: null },
      { id: 'builtin-1', name: 'Template 2 (示例)', type: 'text', lines: ['Hi 👋', 'Nice to meet you!'], image: null }
    ]
  };

  const state = loadState();
  const listeners = new Set();

  function loadState(){
    try {
      const raw = localStorage.getItem('blaster_state');
      if (!raw) return { ...defaultState };
      const parsed = JSON.parse(raw);
      return { ...defaultState, ...parsed };
    } catch(e){
      return { ...defaultState };
    }
  }

  function saveState(){
    try { localStorage.setItem('blaster_state', JSON.stringify(state)); } catch(e){}
  }

  function set(partial){ Object.assign(state, partial); saveState(); listeners.forEach(fn=>fn(get())); }
  function get(){ return JSON.parse(JSON.stringify(state)); }
  function onChange(fn){ if (typeof fn==='function'){ listeners.add(fn); return ()=>listeners.delete(fn); } return ()=>{}; }

  // Helpers for templates
  function setTemplates(list){ if (Array.isArray(list)) { state.templates = list; saveState(); listeners.forEach(fn=>fn(get())); } }
  function addTemplate(name, text, type, image){
    // type: 'text' | 'text-image' | 'image'
    const msgType = type || 'text';
    const lines = String(text||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    
    // 验证：纯图片必须有图片，纯文字必须有文字
    if (msgType === 'image' && !image) return false;
    if (msgType === 'text' && !lines.length) return false;
    if (msgType === 'text-image' && (!lines.length || !image)) return false;
    
    const id = `user-${Date.now()}`;
    state.templates.push({ 
      id, 
      name: name || `User Template ${state.templates.length+1}`, 
      type: msgType,
      lines: lines,
      image: image || null
    });
    saveState(); listeners.forEach(fn=>fn(get()));
    return id;
  }

  function getSelectedTemplate(){
    const idx = state.selectedTemplateIndex;
    if (idx==='' || idx==null) return null;
    const i = Number(idx);
    const tpl = state.templates[i];
    return tpl || null;
  }

  window.BlasterState = { set, get, onChange, setTemplates, addTemplate, getSelectedTemplate };
})();