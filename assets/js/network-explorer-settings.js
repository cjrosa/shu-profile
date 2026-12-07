/* Browser preferences apply to every network without changing saved topologies. */
(function () {
  'use strict';
  const key = 'network-explorer.settings.onlyUsedResources';
  let onlyUsedResources = false;
  let terminalAutoFit = false;
  let terminalAutoHide = false;
  try { terminalAutoHide = localStorage.getItem('network-explorer.terminalAutoHide') === 'true'; } catch (_) {}
  function setTerminalAutoHide(enabled) {
    terminalAutoHide = !!enabled;
    let saved = true;
    try { localStorage.setItem('network-explorer.terminalAutoHide', String(terminalAutoHide)); } catch (_) { saved = false; }
    document.dispatchEvent(new CustomEvent('network-settings-change', {detail:{name:'terminalAutoHide',saved}}));
  }
  try { terminalAutoFit = localStorage.getItem('network-explorer.terminalAutoFit') === 'true'; } catch (_) {}
  function setTerminalAutoFit(enabled) {
    terminalAutoFit = !!enabled;
    let saved = true;
    try { localStorage.setItem('network-explorer.terminalAutoFit', String(terminalAutoFit)); } catch (_) { saved = false; }
    document.dispatchEvent(new CustomEvent('network-settings-change', {detail:{name:'terminalAutoFit',saved}}));
  }
  let showPeer = false;
  try { showPeer = localStorage.getItem('network-explorer.settings.showPeer') === 'true'; } catch (_) {}
  let snapToGrid = false;
  try { snapToGrid = localStorage.getItem('network-explorer.settings.snapToGrid') === 'true'; } catch (_) {}
  function setSnapToGrid(enabled) {
    snapToGrid = !!enabled;
    let saved = true;
    try { localStorage.setItem('network-explorer.settings.snapToGrid', String(snapToGrid)); } catch (_) { saved = false; }
    document.dispatchEvent(new CustomEvent('network-settings-change', {detail:{name:'snapToGrid',saved}}));
  }
  const statusBarCategories = { devices: true, applications: true, security: true, notes: true };
  try {
    const saved = JSON.parse(localStorage.getItem('network-explorer.settings.statusBarCategories'));
    for (const name of Object.keys(statusBarCategories)) {
      if (typeof saved?.[name] === 'boolean') statusBarCategories[name] = saved[name];
    }
  } catch (_) {}
  try { onlyUsedResources = localStorage.getItem(key) === 'true'; } catch (_) {}
  const preferences = { viewportState: 'collapsed', viewportLocation: 'bottom-right', animationSpeed: '200', terminalFontSize:'13' };
  const choices = { terminalFontSize:['10','11','12','13','14','15','16','18','20'], animationSpeed: ['1100', '600', '200', '100', '0'], viewportState: ['collapsed', 'expanded'], viewportLocation: ['bottom-right', 'bottom-left', 'top-right', 'top-left'] };
  for (const name of Object.keys(preferences)) {
    try {
      const saved = localStorage.getItem('network-explorer.settings.' + name);
      if (choices[name].includes(saved)) preferences[name] = saved;
    } catch (_) {}
  }
  window.NetworkExplorerSettings = { get onlyUsedResources() { return onlyUsedResources; },
    get terminalAutoFit() { return terminalAutoFit; }, setTerminalAutoFit,
    get terminalAutoHide() { return terminalAutoHide; }, setTerminalAutoHide,
    get showPeer() { return showPeer; },
    get snapToGrid() { return snapToGrid; }, setSnapToGrid,
    snapCoordinate(value) {
      if (!snapToGrid) return value;
      const grid = document.getElementById('grid');
      const spacing = Number(grid?.getAttribute('width')) || 25;
      const origin = Number(grid?.querySelector('circle')?.getAttribute('cx')) || 0;
      return origin + Math.round((value - origin) / spacing) * spacing;
    },
    get statusBarCategories() { return { ...statusBarCategories }; },
    get animationSpeed() { return preferences.animationSpeed; },
    get terminalFontSize() { return preferences.terminalFontSize; },
    get viewportState() { return preferences.viewportState; }, get viewportLocation() { return preferences.viewportLocation; } };
  const gear = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m9 3 .6-1h4.8l.6 3 2 .9 2.7-1 2.4 4.2-2.1 2v2l2.1 2-2.4 4.2-2.7-1-2 .9-.6 3H9.6L9 19l-2-.9-2.7 1L1.9 15l2.1-2v-2L1.9 9l2.4-4.2 2.7 1 2-.9Z"/><circle cx="12" cy="12" r="3.5"/></svg>';
  document.addEventListener('DOMContentLoaded', () => {
    const dialog = document.createElement('dialog');
    dialog.id = 'network-settings';
    dialog.setAttribute('aria-labelledby', 'network-settings-title');
    dialog.innerHTML = '<div class="settings-titlebar"><h2 id="network-settings-title">' + gear + 'Settings</h2><button type="button" class="settings-close" aria-label="Close settings">×</button></div>' +
      '<div class="settings-search"><input type="search" aria-label="Search settings" placeholder="Search settings" autofocus><p>User settings · Saved automatically in this browser</p></div>' +
      '<div class="settings-layout"><nav aria-label="Settings categories"><button type="button" aria-current="page">Status Bar</button></nav><main class="settings-content"><h3>Status Bar</h3><section class="settings-row"><h4 id="used-resources-title">Resources: Show Only Used</h4><label><input id="settings-only-used" type="checkbox" aria-labelledby="used-resources-title" aria-describedby="used-resources-description"><span id="used-resources-description">Show only resource types used in the current network. Hide devices, applications, and notes with a count of zero.</span></label></section><p class="settings-empty" role="status" hidden>No settings match your search.</p><p class="settings-save-status" role="status"></p></main></div>';
    dialog.querySelector('.settings-content > h3').textContent = 'Settings';
    dialog.querySelector('nav').insertAdjacentHTML('beforeend', '<button type="button">Viewport</button><button type="button">Animation</button>');
    dialog.querySelector('.settings-row').dataset.category = 'Status Bar';
    dialog.querySelector('nav').insertAdjacentHTML('beforeend', '<button type="button">Canvas</button>');
    dialog.querySelector('.settings-empty').insertAdjacentHTML('beforebegin', '<section class="settings-row" data-category="Canvas"><h4><label for="settings-snap-to-grid">Canvas: Snap to grid</label></h4><label><input id="settings-snap-to-grid" type="checkbox"><span>Align devices, application icons, and notes to the canvas dots when placing or dragging them. Existing items stay where they are until moved.</span></label></section>');
    const snapInput = dialog.querySelector('#settings-snap-to-grid');
    dialog.querySelector('.settings-empty').insertAdjacentHTML('beforebegin', '<section class="settings-row" data-category="Canvas"><h4 id="settings-show-peer-title">Port details: Show peer</h4><label class="certificate-toggle"><input id="settings-show-peer" type="checkbox" role="switch" aria-labelledby="settings-show-peer-title"><span class="certificate-switch" aria-hidden="true"></span><span>Include the connected peer’s port details in hover overlays.</span></label></section>');
    const peerInput = dialog.querySelector('#settings-show-peer');
    peerInput.checked = showPeer;
    peerInput.onchange = () => {
      showPeer = peerInput.checked;
      try {
        localStorage.setItem('network-explorer.settings.showPeer', String(showPeer));
        dialog.querySelector('.settings-save-status').textContent = '';
      } catch (_) {
        dialog.querySelector('.settings-save-status').textContent = 'Applied for this session. Browser storage is unavailable.';
      }
      document.dispatchEvent(new CustomEvent('network-settings-change', {detail:{name:'showPeer'}}));
    };
    const syncSnap = () => { snapInput.checked = snapToGrid; };
    snapInput.onchange = () => setSnapToGrid(snapInput.checked);
    document.addEventListener('network-settings-change', event => {
      if (event.detail?.name !== 'snapToGrid') return;
      syncSnap();
      dialog.querySelector('.settings-save-status').textContent = event.detail.saved ? '' : 'Applied for this session. Browser storage is unavailable.';
    });
    syncSnap();
    const categoryRow = document.createElement('section');
    categoryRow.className = 'settings-row'; categoryRow.dataset.category = 'Status Bar';
    categoryRow.innerHTML = '<h4 id="status-categories-title">Resources: Include Types</h4><p>Choose which resource groups appear in the status bar. Show Only Used also applies to these groups.</p><div class="settings-resource-categories" role="group" aria-labelledby="status-categories-title"></div>';
    const categoryLabels = { devices: 'Devices', applications: 'Applications', security: 'Security', notes: 'Notes' };
    const categoryHints = { devices: 'Hosts, switches, routers, and firewall devices', applications: 'DHCP, DNS, Web Server, Browser, Echo, and Traffic Generator', security: 'Nmap, ARP Spoofer, firewall applications, IDS/IPS, and ARP Inspection', notes: 'Canvas notes' };
    for (const [name, label] of Object.entries(categoryLabels)) {
      const field = document.createElement('label');
      field.innerHTML = '<input type="checkbox"><span>' + label + '</span>';
      field.title = categoryHints[name];
      const input = field.querySelector('input');
      input.checked = statusBarCategories[name];
      input.addEventListener('change', () => {
        statusBarCategories[name] = input.checked;
        try {
          localStorage.setItem('network-explorer.settings.statusBarCategories', JSON.stringify(statusBarCategories));
          dialog.querySelector('.settings-save-status').textContent = '';
        } catch (_) {
          dialog.querySelector('.settings-save-status').textContent = 'Applied for this session. Browser storage is unavailable.';
        }
        document.dispatchEvent(new CustomEvent('network-settings-change', { detail: { name: 'statusBarCategories' } }));
      });
      categoryRow.querySelector('div').append(field);
    }
    dialog.querySelector('.settings-row').after(categoryRow);
    dialog.querySelector('.settings-empty').insertAdjacentHTML('beforebegin',
      '<section class="settings-row" data-category="Viewport"><h4><label for="settings-viewportState">Viewport: Default State</label></h4><p>Choose how the viewport starts. You can still expand or collapse it on the canvas.</p><select id="settings-viewportState"><option value="collapsed">Collapsed</option><option value="expanded">Expanded</option></select></section>' +
      '<section class="settings-row" data-category="Viewport"><h4><label for="settings-viewportLocation">Viewport: Location</label></h4><p>Choose the starting corner. Drag the viewport to move it, whether collapsed or expanded.</p><select id="settings-viewportLocation"><option value="bottom-right">Bottom right</option><option value="bottom-left">Bottom left</option><option value="top-right">Top right</option><option value="top-left">Top left</option></select></section>');
    dialog.querySelector('.settings-empty').insertAdjacentHTML('beforebegin',
      '<section class="settings-row" data-category="Animation"><h4><label for="settings-animationSpeed">Animation: Default Speed</label></h4><p>Choose the animation speed used when Network Explorer opens. The canvas Speed control can change it temporarily.</p><select id="settings-animationSpeed">' +
      [...document.getElementById('speed').options].map(option => '<option value="' + option.value + '">' + option.textContent + '</option>').join('') + '</select></section>');
    const applyAnimationSpeed = () => {
      const speed = document.getElementById('speed');
      speed.value = preferences.animationSpeed;
      speed.dispatchEvent(new Event('change', { bubbles: true }));
    };
    applyAnimationSpeed();
    document.addEventListener('network-settings-change', event => {
      if (event.detail?.name === 'animationSpeed') applyAnimationSpeed();
    });
    dialog.querySelector('nav').insertAdjacentHTML('beforeend', '<button type="button">Terminal</button>');
    dialog.querySelector('.settings-empty').insertAdjacentHTML('beforebegin', '<section class="settings-row" data-category="Terminal"><h4><label for="settings-terminalFontSize">Terminal: Font size</label></h4><p>Size of CLI output and command input only. Default: 13px.</p><select id="settings-terminalFontSize">' + choices.terminalFontSize.map(size => '<option value="'+size+'">'+size+'px'+(size==='13'?' (default)':'')+'</option>').join('') + '</select><pre class="terminal-font-preview" aria-label="Terminal font preview">Host 1 &gt; ping 192.168.1.20\nReply from 192.168.1.20: bytes=32 time=1ms TTL=64\nHost 1 &gt; <span class="terminal-preview-cursor">▌</span></pre></section>');
    const applyTerminalFont = () => document.documentElement.style.setProperty('--terminal-font-size', preferences.terminalFontSize + 'px');
    dialog.querySelector('.settings-empty').insertAdjacentHTML('beforebegin', '<section class="settings-row" data-category="Terminal"><h4 id="settings-terminal-auto-fit-title">Terminal: Auto-fit on execute</h4><label class="certificate-toggle"><input id="settings-terminal-auto-fit" type="checkbox" role="switch" aria-labelledby="settings-terminal-auto-fit-title"><span class="certificate-switch" aria-hidden="true"></span><span>Fit the whole network into the canvas before executing a CLI command.</span></label></section>');
    const autoFitInput = dialog.querySelector('#settings-terminal-auto-fit');
    dialog.querySelector('.settings-empty').insertAdjacentHTML('beforebegin', '<section class="settings-row" data-category="Terminal"><h4 id="settings-terminal-auto-hide-title">Terminal: Auto-hide on execute</h4><label class="certificate-toggle"><input id="settings-terminal-auto-hide" type="checkbox" role="switch" aria-labelledby="settings-terminal-auto-hide-title"><span class="certificate-switch" aria-hidden="true"></span><span>Hide the terminal after submitting a command to view packet activity. Output remains available when you reopen it.</span></label></section>');
    const autoHideInput = dialog.querySelector('#settings-terminal-auto-hide');
    autoHideInput.checked = terminalAutoHide;
    autoHideInput.onchange = () => setTerminalAutoHide(autoHideInput.checked);
    document.addEventListener('network-settings-change', event => {
      if(event.detail?.name === 'terminalAutoHide') autoHideInput.checked = terminalAutoHide;
    });
    autoFitInput.checked = terminalAutoFit;
    autoFitInput.onchange = () => setTerminalAutoFit(autoFitInput.checked);
    document.addEventListener('network-settings-change', event => {
      if (event.detail?.name !== 'terminalAutoFit') return;
      autoFitInput.checked = terminalAutoFit;
      dialog.querySelector('.settings-save-status').textContent = event.detail.saved ? '' : 'Applied for this session. Browser storage is unavailable.';
    });
    applyTerminalFont();
    document.addEventListener('network-settings-change', event => { if (event.detail?.name === 'terminalFontSize') applyTerminalFont(); });
    document.body.append(dialog);
    for (const name of Object.keys(preferences)) {
      const input = dialog.querySelector('#settings-' + name);
      input.value = preferences[name];
      input.addEventListener('change', () => {
        preferences[name] = input.value;
        try {
          localStorage.setItem('network-explorer.settings.' + name, input.value);
          dialog.querySelector('.settings-save-status').textContent = '';
        } catch (_) {
          dialog.querySelector('.settings-save-status').textContent = 'Applied for this session. Browser storage is unavailable.';
        }
        document.dispatchEvent(new CustomEvent('network-settings-change', { detail: { name } }));
      });
      styleSelect(input);
    }
    function styleSelect(select) {
      const label = dialog.querySelector('label[for="' + select.id + '"]');
      const button = document.createElement('button');
      button.type = 'button';
      button.id = select.id + '-toggle';
      button.className = 'settings-select-toggle';
      button.setAttribute('aria-haspopup', 'listbox');
      button.setAttribute('aria-expanded', 'false');
      label.htmlFor = button.id;
      label.id = select.id + '-label';
      button.setAttribute('aria-labelledby', label.id + ' ' + button.id + '-value');
      button.innerHTML = '<span id="' + button.id + '-value"></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
      const menu = document.createElement('div');
      menu.id = select.id + '-options';
      menu.className = 'settings-select-menu';
      menu.setAttribute('popover', 'auto');
      menu.setAttribute('role', 'listbox');
      menu.setAttribute('aria-labelledby', label.id);
      button.setAttribute('aria-controls', menu.id);
      const options = [...select.options].map(option => {
        const item = document.createElement('button');
        item.type = 'button'; item.tabIndex = -1;
        item.setAttribute('role', 'option'); item.dataset.value = option.value;
        item.innerHTML = '<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
        item.querySelector('span').textContent = option.textContent;
        item.onclick = () => {
          select.value = option.value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
          menu.hidePopover(); button.focus();
        };
        menu.append(item); return item;
      });
      const sync = () => {
        button.querySelector('span').textContent = select.selectedOptions[0].textContent;
        options.forEach(item => item.setAttribute('aria-selected', String(item.dataset.value === select.value)));
      };
      const open = () => {
        menu.showPopover();
        const bounds = button.getBoundingClientRect();
        menu.style.width = bounds.width + 'px';
        menu.style.left = Math.max(8, Math.min(bounds.left, innerWidth - bounds.width - 8)) + 'px';
        menu.style.top = Math.max(8, bounds.bottom + menu.offsetHeight + 4 < innerHeight ? bounds.bottom + 4 : bounds.top - menu.offsetHeight - 4) + 'px';
        options.find(item => item.dataset.value === select.value)?.focus();
      };
      button.onclick = () => menu.matches(':popover-open') ? menu.hidePopover() : open();
      button.onkeydown = event => {
        if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); open(); }
      };
      menu.addEventListener('keydown', event => {
        event.stopPropagation();
        const index = options.indexOf(document.activeElement);
        let next;
        if (event.key === 'ArrowDown') next = (index + 1) % options.length;
        if (event.key === 'ArrowUp') next = (index + options.length - 1) % options.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = options.length - 1;
        if (next !== undefined) { event.preventDefault(); options[next].focus(); }
        if (event.key === 'Escape') { event.preventDefault(); menu.hidePopover(); button.focus(); }
        if (event.key === 'Tab') { menu.hidePopover(); button.focus(); }
      });
      menu.addEventListener('toggle', () => button.setAttribute('aria-expanded', String(menu.matches(':popover-open'))));
      dialog.addEventListener('close', () => { if (menu.matches(':popover-open')) menu.hidePopover(); });
      select.hidden = true;
      select.after(button, menu);
      select.addEventListener('change', sync);
      sync();
    }
    const checkbox = dialog.querySelector('#settings-only-used');
    const search = dialog.querySelector('input[type="search"]');
    checkbox.checked = onlyUsedResources;
    checkbox.addEventListener('change', () => {
      onlyUsedResources = checkbox.checked;
      try {
        localStorage.setItem(key, String(onlyUsedResources));
        dialog.querySelector('.settings-save-status').textContent = '';
      } catch (_) {
        dialog.querySelector('.settings-save-status').textContent = 'Applied for this session. Browser storage is unavailable.';
      }
      document.dispatchEvent(new CustomEvent('network-settings-change'));
    });
    dialog.querySelector('nav').insertAdjacentHTML('beforeend', '<button type="button">Keyboard Shortcuts</button>');
    for (const [keys, title, description] of window.NetworkExplorerShortcuts || []) {
      const row = document.createElement('section');
      row.className = 'settings-row shortcut-setting-row'; row.dataset.category = 'Keyboard Shortcuts';
      const heading = document.createElement('h4'); heading.textContent = title;
      const binding = document.createElement('kbd'); binding.textContent = keys;
      const hint = document.createElement('p'); hint.textContent = description;
      row.append(heading, binding, hint);
      dialog.querySelector('.settings-empty').before(row);
    }
    let category = 'Status Bar';
    const filter = () => {
      const words = search.value.toLowerCase().trim().split(/\s+/);
      let matches = 0;
      for (const row of dialog.querySelectorAll('.settings-row')) {
        const text = (row.dataset.category + ' ' + row.textContent).toLowerCase();
        row.hidden = search.value.trim() ? !words.every(word => text.includes(word)) : row.dataset.category !== category;
        if (!row.hidden) matches++;
      }
      dialog.querySelector('.settings-content > h3').textContent = search.value.trim() ? 'Search results' : category;
      dialog.querySelector('.settings-empty').hidden = matches > 0;
      for (const button of dialog.querySelectorAll('nav button')) {
        if (!search.value.trim() && button.textContent === category) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
    };
    search.addEventListener('input', filter);
    for (const button of dialog.querySelectorAll('nav button')) button.addEventListener('click', () => { category = button.textContent; search.value = ''; filter(); });
    dialog.querySelector('.settings-close').addEventListener('click', () => dialog.close());
    // Keep canvas keyboard shortcuts from handling keys typed inside Settings.
    dialog.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); dialog.close(); }
    });
    for (const manual of document.querySelectorAll('a.network-manual-link')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'network-manual-link network-settings-entry' + (manual.classList.contains('header-manual-link') ? ' header-settings-entry' : '');
      button.innerHTML = gear + (manual.classList.contains('header-manual-link') ? '' : '<span>Settings</span>');
      button.setAttribute('aria-label', 'Settings');
      button.title = 'Settings';
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-controls', dialog.id);
      button.addEventListener('click', () => { search.value = ''; filter(); dialog.showModal(); search.focus(); });
      manual.after(button);
    }
  });
})();
