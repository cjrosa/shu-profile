/* Keep transient notifications available after their toast disappears. */
(function () {
  'use strict';
  const key = 'network-explorer.messageHistory';
  let messages = [], render = () => {};
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved)) messages = saved.filter(m => typeof m.text === 'string' && typeof m.network === 'string' && Number.isFinite(m.time)).slice(-200);
  } catch (_) {}
  const save = () => { try { localStorage.setItem(key, JSON.stringify(messages)); } catch (_) {} };
  // Upgrade saved DHCP instructions as well as newly generated messages.
  for (const message of messages) {
    if (!/acquire a lease, then ping /i.test(message.text)) continue;
    const device = message.commands?.find(command => /^ping /i.test(command.text))?.device
      || message.devices?.find(device => device.name === 'DHCP Client')?.id;
    message.text = message.text.replace(/acquire a lease(?=, then ping )/i, '$& with ipconfig /renew');
    if (device && !message.commands?.some(command => command.text === 'ipconfig /renew')) {
      (message.commands ||= []).push({device, text:'ipconfig /renew'});
    }
  }
  for (const message of messages) {
    if (!/(^|[.!?]\s+)Acquire a lease\b/.test(message.text)) continue;
    const clientId = message.commands?.find(command => command.text === 'ipconfig /renew')?.device;
    const client = message.devices?.find(device => device.id === clientId)
      || message.devices?.find(device => device.name === 'DHCP Client');
    if (client) message.text = message.text.replace(/(^|[.!?]\s+)Acquire a lease\b/, (_, prefix) => prefix + 'On ' + client.name + ', acquire a lease');
  }
  for (const message of messages) {
    if (message.text !== 'Run nslookup server.example or ping server.example from the client CLI.') continue;
    const client = message.devices?.find(device => device.name === 'DNS Client');
    if (!client) continue;
    message.text = 'On DNS Client, run nslookup server.example or ping server.example.';
    for (const text of ['nslookup server.example', 'ping server.example']) {
      if (!message.commands?.some(command => command.text === text)) (message.commands ||= []).push({device:client.id, text});
    }
  }
  save();
  document.addEventListener('network-message', event => {
    if (!event.detail?.text) return;
    messages.push({text:String(event.detail.text), network:String(event.detail.network || 'Network canvas'), context:event.detail.context, devices:event.detail.devices || [], commands:event.detail.commands || [], time:Date.now(), read:false});
    messages = messages.slice(-200); save(); render();
  });
  document.addEventListener('DOMContentLoaded', () => {
    const dialog = document.createElement('dialog');
    dialog.id = 'network-message-history'; dialog.setAttribute('aria-labelledby', 'message-history-title');
    dialog.innerHTML = '<header><h2 id="message-history-title">Message history</h2><button type="button" aria-label="Close message history">×</button></header><input type="search" aria-label="Search message history" placeholder="Search messages or network names"><p class="message-history-hint">Latest 200 messages, saved in this browser. Network instructions remain here after notifications disappear.</p><div class="message-history-list"></div><footer><span role="status"></span><button type="button">Clear history</button></footer>';
    document.body.append(dialog);
    const icon = paths => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
    dialog.querySelector('h2').insertAdjacentHTML('afterbegin', icon('<path d="M4 4h16v13H9l-5 4ZM8 8h8M8 12h6"/>'));
    dialog.querySelector('header button').innerHTML = icon('<path d="m6 6 12 12M18 6 6 18"/>');
    dialog.querySelector('.message-history-hint').textContent = 'Latest 200 messages · Saved in this browser';
    const input = dialog.querySelector('input'), list = dialog.querySelector('.message-history-list');
    const toolbar = document.createElement('div'); toolbar.className = 'message-history-toolbar';
    input.before(toolbar);
    const search = document.createElement('div'); search.className = 'message-history-search';
    search.innerHTML = icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>');
    search.append(input); toolbar.append(search);
    const scope = document.createElement('div');
    scope.className = 'message-history-scope'; scope.title = 'Filter messages to the topology loaded on the canvas, or show messages from all networks.'; scope.setAttribute('aria-label','Message network scope');
    scope.setAttribute('role', 'radiogroup');
    scope.innerHTML = '<label><input type="radio" name="message-network-scope" value="current" checked><span>Loaded network only</span></label><label><input type="radio" name="message-network-scope" value="all"><span>All networks</span></label>';
    toolbar.append(scope); scope.onchange = () => render();
    render = () => {
      const context = window.NetworkExplorerMessageContext;
      const currentKey = context?.key();
      for (const message of messages) {
        if (message.context !== currentKey || message.text !== 'Open either Browser and visit www.internet.example. Inspect NAT Gateway for translations.') continue;
        const browsers = context.browsers();
        if (!browsers.length) continue;
        message.text = 'Open ' + browsers.map(a => a.name).join(' or ') + ' and visit www.internet.example. DNS resolves the website name to its IP address. Inspect NAT Gateway for translations.';
        message.devices = [...(message.devices || []), ...browsers];
        save();
      }
      const terms = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const matches = messages.filter(m => (scope.querySelector(':checked').value === 'all' || m.context === currentKey) && terms.every(t => (m.text+' '+m.network).toLowerCase().includes(t))).reverse();
      if (dialog.open && matches.some(m => m.read === false)) {
        matches.forEach(m => { m.read = true; }); save();
      }
      const unread = messages.filter(m => m.read === false).length;
      badge.hidden = !unread;
      badge.textContent = String(unread);
      button.title = unread ? 'Message history (' + unread + ' unread)' : 'Message history';
      button.setAttribute('aria-label', button.title);
      list.replaceChildren();
      for (const message of matches) {
        const row = document.createElement('article'), meta = document.createElement('div'), name = document.createElement('strong'), time = document.createElement('time'), text = document.createElement('p');
        const current = !!message.context && message.context === currentKey;
        name.textContent = message.network + (current ? '' : message.context ? ' · Other network' : ' · Older message — network unknown'); time.dateTime = new Date(message.time).toISOString(); time.textContent = new Date(message.time).toLocaleString(); text.textContent = message.text;
        const clear = document.createElement('button');
        clear.type = 'button'; clear.className = 'clear-message';
        clear.setAttribute('aria-label', 'Clear message: ' + message.text);
        clear.title = 'Clear this message';
        clear.innerHTML = icon('<path d="m6 6 12 12M18 6 6 18"/>');
        clear.onclick = () => {
          const index = matches.indexOf(message), scroll = list.scrollTop;
          messages = messages.filter(item => item !== message); save(); render();
          list.scrollTop = scroll;
          const remaining = list.querySelectorAll('.clear-message');
          (remaining[Math.min(index, remaining.length - 1)] || input).focus({preventScroll:true});
        };
        meta.append(name,time,clear);row.append(meta,text);list.append(row);
        const mentions = [];
        text.replaceChildren();
        for (const device of message.devices || []) {
          const pill = document.createElement('button'); pill.type='button'; pill.className='message-device-pill';
          pill.disabled = !current || !context.target(device.id);
          if (!pill.disabled) pill.innerHTML = context.icon(device.id);
          const label = document.createElement('span'); label.textContent=device.name; pill.append(label);
          pill.title = pill.disabled ? 'Device belongs to another or unavailable network' : 'Locate '+device.name;
          pill.onpointerenter = () => { if(!pill.disabled)context.locate(device.id); };
          pill.onfocus = pill.onpointerenter;
          pill.onclick = () => { dialog.close(); context.activate(device.id); };
          mentions.push({label:device.name, pill});
        }
        for (const command of message.commands || []) {
          const commandText = command.text.toLowerCase();
          const pill=document.createElement('button'); pill.type='button';pill.className='message-command-pill';
          pill.disabled = !current || !context.device(command.device);
          pill.innerHTML=icon('<path d="m4 6 6 6-6 6M13 18h7"/>');
          const code=document.createElement('code');code.textContent=commandText;pill.append(code);
          pill.title=pill.disabled?'Command belongs to another or unavailable network':'Fill Terminal on '+context.device(command.device).name+' (does not run)';
          pill.onclick=()=>{dialog.close();context.activate(command.device,commandText);};mentions.push({label:command.text,pill});
        }
        let remaining = message.text;
        while (remaining) {
          let chosen = null, at = remaining.length;
          for (const mention of mentions) {
            const index = remaining.toLowerCase().indexOf(mention.label.toLowerCase());
            if (index < 0) continue;
            const before = remaining[index - 1] || '', after = remaining[index + mention.label.length] || '';
            if (/[\w]/.test(before) || /[\w]/.test(after)) continue;
            if (index < at || (index === at && mention.label.length > (chosen?.label.length || 0))) { chosen=mention; at=index; }
          }
          if (!chosen) { text.append(document.createTextNode(remaining)); break; }
          text.append(document.createTextNode(remaining.slice(0,at)), chosen.pill);
          remaining=remaining.slice(at+chosen.label.length);
          mentions.splice(mentions.indexOf(chosen),1);
        }
      }
      if (!matches.length) list.textContent = messages.length ? 'No matching messages. Choose All networks to see older messages.' : 'No messages yet. New notifications will appear here.';
      dialog.querySelector('[role="status"]').textContent = matches.length + (matches.length === 1 ? ' message' : ' messages');
      dialog.querySelector('footer button').disabled = !messages.length;
    };
    const open = () => { if(document.querySelector('dialog[open]'))return;input.value='';scope.querySelector('[value="current"]').checked=true;dialog.showModal();render();input.focus(); };
    input.oninput = render;
    dialog.querySelector('header button').onclick = () => dialog.close();
    dialog.querySelector('footer button').onclick = () => { messages=[];save();render(); };
    dialog.addEventListener('keydown', e => { e.stopPropagation(); if(e.key==='Escape'){e.preventDefault();dialog.close();} });
    const button = document.createElement('button');button.id='message-history';button.type='button';button.className='network-manual-link header-settings-entry';
    button.title='Message history';button.setAttribute('aria-label','Message history');button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls',dialog.id);
    button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v13H9l-5 4ZM8 8h8M8 12h6"/></svg>';
    const badge = document.createElement('span'); badge.className='message-unread-badge'; badge.setAttribute('aria-hidden','true');button.append(badge);
    button.onclick=open;document.querySelector('body > header')?.append(button);
    render();
  });
})();
