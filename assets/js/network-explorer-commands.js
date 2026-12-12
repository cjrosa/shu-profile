/* Command palette delegates to existing controls so guards and preference persistence stay shared. */
(function () {
  'use strict';
  window.NetworkExplorerShortcuts = [
    ['Ctrl+`', 'Open and focus Terminal', 'From the canvas or welcome screen.'],
    ['Ctrl+F', 'Search network', 'Search devices, applications, notes, and incidents.'],
    ['Ctrl+Alt+F', 'Fit canvas', 'Frame the network outside text fields and dialogs.'],
    ['Ctrl+H', 'Open Message history', 'Review saved messages and network instructions.'],
    ['Ctrl+Shift+P', 'Command palette', 'Search commands and settings.'],
    ['Ctrl+,', 'Open Settings', 'Preferences and keyboard shortcuts.'],
    ['Ctrl+S', 'Save network', 'Download the current network.'],
    ['Ctrl+Z', 'Undo network edit', 'Outside text fields.'],
    ['Ctrl+Y / Ctrl+Shift+Z', 'Redo network edit', 'Outside text fields.'],
    ['F5', 'Continue Watch / finish exchange', 'Advance the active Watch; otherwise finish available simulation work.'],
    ['Shift+F5', 'Pause or resume simulation', 'While simulation work is available.'],
    ['F10', 'Step one simulation event', 'While simulation work is available.'],
    ['Escape', 'Dismiss or cancel', 'Close search, cancel placement, or cancel a connection.'],
    ['↑ / ↓, Enter', 'Navigate and select search results', 'While search or command results are open.']
  ];
  document.addEventListener('DOMContentLoaded', () => {
    const $ = id => document.getElementById(id);
    const storageKey = 'network-explorer.recentCommands';
    let recent = [];
    try { const saved = JSON.parse(localStorage.getItem(storageKey)); if (Array.isArray(saved)) recent = saved.filter(x => typeof x === 'string').slice(0, 12); } catch (_) {}
    const glyph = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m5 6 6 6-6 6M13 18h6"/></svg>';
    const specs = [
      ['network-home', 'Network: Show welcome'], ['save', 'Network: Save'],
      ['message-history', 'View: Message history'],
      ['zoom-reset', 'Canvas: Full canvas'], ['arrange-network', 'Canvas: Arrange network'],
      ['canvas-pan', 'Canvas: Toggle pan'], ['zoom-area', 'Canvas: Zoom to area'],
      ['toggle-left', 'View: Toggle device palette'], ['toggle-right', 'View: Toggle inspector'],
      ['dock-tab-terminal', 'View: Terminal'], ['dock-tab-operations', 'View: Operations'],
      ['dock-tab-events', 'View: Activity'], ['dock-tab-troubleshooting', 'View: Incidents'],
      ['undo-network', 'Edit: Undo'], ['redo-network', 'Edit: Redo'],
      ['fast-forward', 'Simulation: Finish exchange'], ['pause-animation', 'Simulation: Pause / resume'],
      ['ospf-step', 'Simulation: Step one event'], ['clear-state', 'Network: Clear learned state'],
      ['add-host', 'Add: Host'], ['add-switch', 'Add: Switch'], ['add-router', 'Add: Router'],
      ['add-note', 'Add: Note']
    ];
    function entries() {
      const rows = specs.flatMap(([id, label]) => {
        const control = $(id);
        if (!control) return [];
        const unavailable = control.disabled || !!control.closest('[inert]') || !control.getClientRects().length;
        return [{id, label, value: unavailable ? 'Unavailable here' : control.getAttribute('aria-pressed') === 'true' ? 'On' : '', disabled: unavailable, run: () => control.click()}];
      });
      rows.push({id:'fit-network',label:'Canvas: Fit network',disabled:document.body.classList.contains('welcome-open'),run:()=>window.NetworkExplorerViewport?.fit()});
      const speed=$('speed');
      if(speed) rows.push({id:'simulation-speed',label:'Simulation: Current speed',value:speed.selectedOptions[0]?.textContent,choices:()=>[...speed.options].map(option=>({id:'simulation-speed:'+option.value,label:option.textContent,value:speed.value===option.value?'Current':'',run:()=>{speed.value=option.value;speed.dispatchEvent(new Event('change',{bubbles:true}));}}))});
      rows.push({id:'open-settings',label:'Preferences: Open settings',run:()=>document.querySelector('.network-settings-entry')?.click()});
      rows.push({id:'search-network',label:'Search: Devices, applications, notes and incidents',disabled:document.body.classList.contains('welcome-open'),run:()=>{ $('network-query').closest('.canvas-header-search').classList.remove('command-mode'); $('network-query').value=''; $('network-query')?.focus(); $('network-query')?.dispatchEvent(new Event('input',{bubbles:true})); }});
      document.querySelectorAll('#network-settings .settings-row').forEach((row, rowIndex) => {
        const title = row.querySelector('h4')?.textContent.trim() || 'Setting';
        row.querySelectorAll('input[type="checkbox"], select').forEach((control, index) => {
          const suffix = control.closest('.settings-resource-categories') ? ': ' + control.closest('label').textContent.trim() : '';
          const label = 'Settings: ' + title + suffix;
          const id = 'setting:' + (control.id || rowIndex + ':' + index);
          const apply = value => { if (control.type === 'checkbox') control.checked = value; else control.value = value; control.dispatchEvent(new Event('change', {bubbles:true})); };
          rows.push({id,label,value:control.type === 'checkbox' ? (control.checked ? 'On' : 'Off') : control.selectedOptions[0]?.textContent,
            run:()=>apply(!control.checked),
            choices:control.tagName === 'SELECT' ? () => [...control.options].map(option=>({id:id+':'+option.value,label:option.textContent,value:control.value===option.value?'Current':'',disabled:option.disabled,run:()=>apply(option.value)})) : null});
        });
      });
      const shortcuts = {'dock-tab-terminal':'Ctrl+`', 'message-history':'Ctrl+H', 'save':'Ctrl+S', 'open-settings':'Ctrl+,', 'search-network':'Ctrl+F', 'undo-network':'Ctrl+Z', 'redo-network':'Ctrl+Y / Ctrl+Shift+Z', 'fast-forward':'F5', 'pause-animation':'Shift+F5', 'ospf-step':'F10'};
      return rows.map(row => ({...row, shortcut:shortcuts[row.id] || ''}));
    }
    let choices = null;
    window.NetworkExplorerCommands = {
      reset() { choices = null; },
      forget(id) {
        recent = recent.filter(key => key !== id);
        try { localStorage.setItem(storageKey, JSON.stringify(recent)); } catch (_) {}
      },
      openSetting(row) {
        document.querySelector('.network-settings-entry')?.click();
        const search = document.querySelector('#network-settings input[type="search"]');
        if (search) {
          search.value = row.label.replace(/^Settings: /, '').replace(/:/g, ' ');
          search.dispatchEvent(new Event('input', {bubbles:true}));
          search.focus();
        }
      },
      rows(query) {
        const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const rows=(choices || entries()).filter(row=>words.every(word=>(row.label+' '+(row.value||'')).toLowerCase().includes(word)));
        if(!choices) rows.sort((a,b)=>{const rank=id=>recent.includes(id)?recent.indexOf(id):999;return rank(a.id)-rank(b.id) || a.label.localeCompare(b.label);});
        return rows.map(row=>({...row,recent:!choices&&recent.includes(row.id)}));
      },
      execute(row) {
        if(row.disabled)return false;
        if(row.choices){choices=row.choices();return true;}
        const id=choices?row.id.slice(0,row.id.lastIndexOf(':')):row.id;
        recent=[id,...recent.filter(key=>key!==id)].slice(0,12);
        try{localStorage.setItem(storageKey,JSON.stringify(recent));}catch(_){}
        choices=null;row.run();return false;
      },
      glyph
    };
    function open() {
      if(document.querySelector('dialog[open]'))return;
      if(document.body.classList.contains('welcome-open')) $('welcome-resume')?.click();
      const input=$('network-query'); if(!input || !input.getClientRects().length)return;
      choices=null;input.value='> ';input.focus();input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.shiftKey&&!e.altKey&&!e.metaKey&&e.code==='KeyP'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)open();}},true);
    document.addEventListener('keydown', e => {
      if (!e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const code = e.code;
      if (code === 'KeyH') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.repeat) return;
        const dialog = document.querySelector('dialog[open]');
        if (dialog) {
          if (dialog.id === 'network-message-history') dialog.querySelector('input[type="search"]')?.focus();
          return;
        }
        if (document.body.classList.contains('welcome-open')) $('welcome-resume')?.click();
        $('message-history')?.click(); return;
      }
      if (document.querySelector('dialog[open]')) return;
      if (!['Backquote', 'KeyF', 'Comma', 'KeyS'].includes(code)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      if (code === 'Comma') { document.querySelector('.network-settings-entry')?.click(); return; }
      if (document.body.classList.contains('welcome-open')) $('welcome-resume')?.click();
      if (code === 'KeyS') { if (!$('save')?.disabled) $('save')?.click(); return; }
      if (code === 'Backquote') {
        $('dock-tab-terminal')?.click();
        $('command')?.focus(); return;
      }
      choices = null;
      const input = $('network-query');
      input.closest('.canvas-header-search').classList.remove('command-mode');
      input.value = ''; input.focus(); input.dispatchEvent(new Event('input', {bubbles:true}));
    }, true);
    for (const [id, shortcut] of [['command','Control+`'], ['network-query','Control+F'], ['message-history','Control+H'], ['save','Control+S']]) $(id)?.setAttribute('aria-keyshortcuts', shortcut);
    const button=document.createElement('button');button.type='button';button.className='network-manual-link header-settings-entry command-palette-entry';button.innerHTML=glyph;
    button.title='Command palette (Ctrl+Shift+P)';button.setAttribute('aria-label',button.title);button.setAttribute('aria-keyshortcuts','Control+Shift+P');button.onclick=open;
    document.querySelector('.header-settings-entry')?.after(button);
  });
})();
