/* Header search owns its input, results and keyboard/focus lifecycle. */
window.NetworkExplorerSearch = {
  create({
    getNetwork,
    applications,
    appLabel,
    appGlyph,
    isPan,
    noteTarget,
    noteName,
    noteSymbol,
    noteMentions,
    osIcon,
    devicePlatform,
    esc,
    selectResult,
  }) {
    const $ = (id) => document.getElementById(id);
    const searchField = document.createElement("div");
    searchField.className = "canvas-header-search";
    searchField.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg><input id="network-query" type="search" aria-label="Search network" placeholder="Search devices, notes, incidents" autocomplete="off" aria-controls="network-search-dropdown" aria-expanded="false">';
    document.querySelector(".canvas-toolbar").append(searchField);
    const toolbar = searchField.parentElement;
    const centerSearch = () => {
      const bounds = toolbar.getBoundingClientRect();
      const width = Math.min(320, Math.max(160, toolbar.clientWidth * .35));
      const left = bounds.left + bounds.width / 2 - width / 2;
      const rightToggle = $("toggle-right");
      const rightEdge = rightToggle.parentElement === toolbar ? rightToggle.getBoundingClientRect().left : bounds.right;
      const occupied = [...toolbar.children].filter(el => el !== searchField && el.id !== "toggle-right" && !(el.id === "connection-hint" && !el.textContent.trim()) && el.getClientRects().length);
      const leftEdge = Math.max(bounds.left, ...occupied.map(el => el.getBoundingClientRect().right));
      toolbar.classList.toggle("search-centered", left >= leftEdge + 12 && left + width <= rightEdge - 12);
    };
    let centerFrame = 0;
    const scheduleCenter = () => {
      cancelAnimationFrame(centerFrame);
      centerFrame = requestAnimationFrame(centerSearch);
    };
    const headerResize = new ResizeObserver(scheduleCenter);
    headerResize.observe(toolbar);
    for (const el of toolbar.children) if (el !== searchField) headerResize.observe(el);
    scheduleCenter();
    const searchPanel = document.createElement("section");
    searchPanel.id = "network-search-dropdown";
    searchPanel.className = "network-search";
    searchPanel.hidden = true;
    searchPanel.setAttribute("aria-label", "Search results");
    searchPanel.innerHTML =
      '<div class="network-search-count" role="status"></div><div class="network-search-results"></div>';
    document.body.append(searchPanel);
    const searchInput = $("network-query"),
      searchResults = searchPanel.querySelector(".network-search-results");
    const clearSearch = document.createElement("button");
    clearSearch.type = "button";
    clearSearch.className = "network-search-clear";
    clearSearch.setAttribute("aria-label", "Clear search");
    clearSearch.hidden = true;
    clearSearch.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>';
    searchField.append(clearSearch);
    clearSearch.onclick = () => {
      searchField.classList.remove('command-mode');
      searchInput.value = "";
      clearSearch.hidden = true;
      searchInput.focus();
      openSearch();
    };

    let activeFilter = 'All';
    const filterBar = document.createElement('div');
    filterBar.className = 'network-search-filters';
    filterBar.setAttribute('role','group');
    filterBar.setAttribute('aria-label','Filter search results');
    const filterButtons = new Map();
    for(const name of ['All','Devices','Applications','Notes','Tools','Incidents','Recent']) {
      const button=document.createElement('button');button.type='button';
      button.onclick=()=>{activeFilter=name;refreshSearch();searchResults.scrollTop=0;};
      filterButtons.set(name,button);filterBar.append(button);
    }
    searchPanel.prepend(filterBar);
    const recentByNetwork = new WeakMap();
    const rowKey = row => row.d.type + ':' + row.d.id;
    const categoryOf = d => d.type==='incident'?'Incidents':d.type==='note'?'Notes':d.searchCategory||'Devices';
    function previewMarkup(text, note) {
      const mentions = noteMentions(note).sort((a, b) => b.label.length - a.label.length);
      let remaining = text, html = "";
      while (remaining) {
        let match = null, index = remaining.length;
        for (const mention of mentions) {
          const i = remaining.indexOf(mention.label);
          if (i >= 0 && i < index) { match = mention; index = i; }
        }
        if (!match) return html + esc(remaining);
        html += esc(remaining.slice(0, index)) + '<span class="search-note-mention"><span class="mention-glyph">' + match.icon + '</span><span>' + esc(match.label.slice(1)) + '</span></span>';
        remaining = remaining.slice(index + match.label.length);
      }
      return html;
    }
    const groupName = d => d.searchCategory ? d.searchCategory : d.type === 'incident' ? 'Incidents' : d.type === 'note' ? 'Notes' : d.wifi || d.wireless ? 'Wireless' : ({host:'Hosts',router:'Routers',switch:'Switches',firewall:'Firewalls',ap:'Wireless'})[d.type] || 'Devices';
    function closeSearch() {
      searchPanel.hidden = true;
      searchInput.setAttribute("aria-expanded", "false");
    }
    function refreshSearch() {
      const net = getNetwork();
      if (searchPanel.hidden) return;
      const commands = window.NetworkExplorerCommands;
      if (searchInput.value.trimStart().startsWith('>') && commands) {
        searchField.classList.add('command-mode');
        searchInput.value = searchInput.value.trimStart().slice(1).trimStart();
      }
      const commandMode = searchField.classList.contains('command-mode') && commands;
      searchField.querySelector(':scope > svg').innerHTML = commandMode ? '<path d="m7 5 7 7-7 7"/>' : '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>';
      searchInput.placeholder = commandMode ? 'Type a command or setting' : 'Search devices, notes, incidents';
      clearSearch.hidden = !commandMode && !searchInput.value;
      searchPanel.classList.toggle('command-mode', !!commandMode);
      filterBar.hidden = !!commandMode;
      if (commandMode) {
        const rows = commands.rows(searchInput.value);
        searchResults.replaceChildren();
        searchPanel.querySelector('[role=status]').textContent = rows.length + ' commands';
        let previousGroup = null;
        for (const row of rows) {
          const button = document.createElement('button');
          button.type = 'button'; button.disabled = !!row.disabled;
          button.className = 'network-command-result';
          const group = row.recent ? 'recently used' : 'other commands';
          const groupLabel = group !== previousGroup ? group : '';
          if (previousGroup === 'recently used' && group === 'other commands') {
            const divider = document.createElement('hr');
            divider.className = 'command-recents-divider';
            searchResults.append(divider);
          }
          previousGroup = group;
          button.innerHTML = '<span class="command-title">' + esc(row.label) + '</span><small>' + esc([row.value, groupLabel, row.choices ? 'Choose…' : ''].filter(Boolean).join(' · ')) + '</small>';
          if (groupLabel) button.classList.add('command-group-start');
          if (row.shortcut) {
            const shortcut = document.createElement('kbd');
            shortcut.className = 'command-shortcut'; shortcut.textContent = row.shortcut;
            button.append(shortcut);
          }
          button.onclick = () => {
            if (row.choices) {
              commands.execute(row);
              searchInput.value = '> '; searchInput.focus(); refreshSearch();
            } else {
              closeSearch(); commands.execute(row);
            }
          };
          const wrapper = document.createElement('div');
          wrapper.className = 'command-result-row';
          wrapper.append(button);
          const action = (label, paths, run) => {
            const control = document.createElement('button');
            control.type = 'button'; control.className = 'command-row-action';
            control.setAttribute('aria-label', label); control.title = label;
            control.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
            control.onclick = run; wrapper.append(control);
          };
          if (row.id.startsWith('setting:')) action('Open setting: ' + row.label.replace(/^Settings: /, ''), '<path d="m9 3 .5-1h5l.5 3 2 1 3-1 2 4-2 2v2l2 2-2 4-3-1-2 1-.5 3h-5L9 19l-2-1-3 1-2-4 2-2v-2L2 9l2-4 3 1Z"/><circle cx="12" cy="12" r="3"/>', () => { closeSearch(); commands.openSetting(row); });
          if (row.recent) action('Remove from recent commands: ' + row.label, '<path d="m6 6 12 12M18 6 6 18"/>', () => { commands.forget(row.id); searchInput.focus(); refreshSearch(); });
          searchResults.append(wrapper);
        }
        if (!rows.length) searchResults.textContent = 'No matching commands or settings.';
        return;
      }
      commands?.reset();
      const terms = searchInput.value
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);
      const rows = net.devices
        .map((d) => {
          const os =
            d.type === "host"
              ? { windows: "Windows", linux: "Linux", macos: "macOS" }[
                  d.os || "windows"
                ]
              : isPan(d)
                ? "Palo Alto PAN-OS"
                : "Cisco IOS";
          const addresses = [d.ip, ...d.ports.map((p) => p.ip)].filter(Boolean);
          const apps = applications()
            .filter((a) => a.host === d.id)
            .map((a) => appLabel(a.type));
          const detail = [d.role || d.type, ...(d.firewall?.enabled ? ["firewall enabled"] : []), os, ...addresses, ...apps].join(" | ");
          return {
            d,
            detail,
            text: [
              d.name,
              detail,
              ...(d.tags || []),
              ...d.ports.map((p) => p.name + " " + p.mac),
            ]
              .join(" ")
              .toLowerCase(),
          };
        })
        .concat(
          net.notes.map((n) => {
            const target = noteTarget(n.target),
              associated = target
                ? target.name ||
                  appLabel(target.type) +
                    (target.host ? " on " + net.device(target.host).name : "")
                : "";
            return {
              d: { ...n, type: "note", name: noteName(n) },
              detail: ["Note", associated, n.tags.map((t) => "#" + t).join(" ")]
                .filter(Boolean)
                .join(" | "),
              preview: n.text.replace(/\s+/g, " ").slice(0, 130),
              text: [
                "note",
                n.title || "",
                n.text,
                n.tags.join(" "),
                associated,
              ]
                .join(" ")
                .toLowerCase(),
            };
          }),
        )
        .concat(applications().map(a=>{
          const host=net.device(a.host),name=appLabel(a.type);
          const category=['nmap','generator','spoofer','ids','arpInspection','firewall'].includes(a.type)?'Tools':'Applications';
          return {d:{...a,name,searchCategory:category},detail:host?'On '+host.name:'Not attached',
            text:[name,category,host?.name,host?.ip].filter(Boolean).join(' ').toLowerCase()};
        }))
        .concat((window.NetworkExplorerIncidents?.catalog || []).map(c => ({
          d:{id:c.id,type:'incident',name:c.title}, detail:c.group+' | '+c.level+' | Open incident dialog',
          text:('incidents practice '+c.title+' '+c.group+' '+c.level).toLowerCase()
        })))
        .filter((row) =>
          terms.every((term) =>
            term.startsWith("#") || term.startsWith("tag:")
              ? (row.d.tags || []).some((t) =>
                  t.toLowerCase().includes(term.replace(/^(#|tag:)/, "")),
                )
              : row.text.includes(term),
          ),
        );

      const focusedId = searchResults.contains(document.activeElement)
        ? document.activeElement.dataset.resultId
        : null;
      searchResults.replaceChildren();
      const recents = recentByNetwork.get(net) || [];
      const recentRows = recents.map(key=>rows.find(row=>rowKey(row)===key)).filter(Boolean);
      const matches=(row,name)=>name==='All'||categoryOf(row.d)===name;
      for(const [name,button] of filterButtons){
        const count=name==='Recent'?recentRows.length:rows.filter(row=>matches(row,name)).length;
        button.textContent=name+' ('+count+')';button.setAttribute('aria-pressed',String(activeFilter===name));
      }
      const visibleRows=activeFilter==='Recent'?recentRows:rows.filter(row=>matches(row,activeFilter));
      searchPanel.querySelector('[role=status]').textContent=visibleRows.length+' result'+(visibleRows.length===1?'':'s');
      const groups = new Map();
      if((activeFilter==='All'||activeFilter==='Recent')&&recentRows.length)groups.set('Recent',recentRows);
      for(const row of activeFilter==='Recent'?[]:visibleRows){const name=groupName(row.d);if(!groups.has(name))groups.set(name,[]);groups.get(name).push(row);}
      for(const [name,items] of groups){
        const group=document.createElement('div');group.className='network-search-group';
        const heading=document.createElement('h3');heading.textContent=name+' ('+items.length+')';group.append(heading);searchResults.append(group);
      for (const row of items) {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.resultId = rowKey(row);
        b.title = row.d.name + " | " + row.detail;
        b.innerHTML =
          "<strong>" +
          (row.d.searchCategory ? '<svg class="search-app-icon" viewBox="-30 -26 60 52" aria-hidden="true">'+appGlyph(row.d.type)+'</svg>' : row.d.type === "incident" ? '<svg class="search-incident-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 10h18c0-3-3-3-3-10M10 22h4"/></svg>' : row.d.type === "note"
            ? noteSymbol()
            : osIcon(
                row.d.type === "host"
                  ? row.d.os || "windows"
                  : devicePlatform(row.d),
              )) +
          "<span>" + esc(row.d.name) + "</span>" +
          "</strong><small>" +
          esc(row.detail) +
          "</small>" +
          (row.preview
            ? '<small class="note-search-preview">' +
              previewMarkup(row.preview, row.d) +
              "</small>"
            : "");
        b.onclick = () => {
          recentByNetwork.set(net,[rowKey(row),...recents.filter(key=>key!==rowKey(row))].slice(0,5));
          closeSearch();
          if(row.d.type==='incident'){
            document.dispatchEvent(new CustomEvent('network-incident-open',{detail:{area:row.d.id}}));return;
          }
          selectResult(row.d);
          $("canvas").dispatchEvent(
            new CustomEvent("network-locate", {
              detail: { x: row.d.x, y: row.d.y },
            }),
          );
          if (row.d.type === "note") {
            const pinned = document.querySelector(
              '[data-pinned-note="' + row.d.id + '"] .note-grab',
            );
            (
              pinned ||
              $("notes").querySelector('[data-note="' + row.d.id + '"]')
            )?.focus({ preventScroll: true });
          } else
            $("devices")
              .querySelector('[data-device="' + row.d.id + '"]')
              ?.focus({ preventScroll: true });
          $("canvas").dispatchEvent(new CustomEvent("network-highlight", { detail: { id: row.d.id } }));
        };
        group.append(b);
        if (focusedId === rowKey(row)) b.focus({ preventScroll: true });
      }
      }
      if (!visibleRows.length)
        searchResults.textContent = "No matching results in this category.";
    }
    function openSearch() {
      clearSearch.hidden = !searchInput.value;
      if (document.body.classList.contains("welcome-open")) return;
      searchPanel.hidden = false;
      searchInput.setAttribute("aria-expanded", "true");
      const r = searchField.getBoundingClientRect(),
        width = Math.min(560, innerWidth - 16);
      searchPanel.style.width = width + "px";
      searchPanel.style.left =
        Math.max(8, Math.min(r.left + (r.width - width) / 2, innerWidth - width - 8)) + "px";
      searchPanel.style.top = r.bottom + 5 + "px";
      searchPanel.style.maxHeight =
        Math.max(80, innerHeight - r.bottom - 16) + "px";
      refreshSearch();
    }
    searchInput.onfocus = openSearch;
    searchInput.oninput = openSearch;
    searchInput.onclick = () => {
      if (searchPanel.hidden) openSearch();
    };
    const searchKeys = (e) => {
      if (e.key === 'Backspace' && e.target === searchInput && searchField.classList.contains('command-mode') && searchInput.selectionStart === 0 && searchInput.selectionEnd === 0) {
        e.preventDefault(); searchField.classList.remove('command-mode'); window.NetworkExplorerCommands?.reset(); refreshSearch(); return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeSearch();
        searchInput.focus();
        closeSearch();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (searchPanel.hidden) openSearch();
        const buttons = [...searchResults.querySelectorAll("button:not(:disabled)")],
          i = buttons.indexOf(document.activeElement);
        const next =
          i < 0
            ? e.key === "ArrowDown"
              ? 0
              : buttons.length - 1
            : (i + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) %
              buttons.length;
        buttons[next]?.focus();
      } else if (e.key === "Enter" && e.target === searchInput) {
        e.preventDefault();
        searchResults.querySelector("button:not(:disabled)")?.click();
      }
    };
    searchPanel.addEventListener("keydown", searchKeys);
    searchInput.addEventListener("keydown", searchKeys);
    document.addEventListener("pointerdown", (e) => {
      if (!searchPanel.contains(e.target) && !searchField.contains(e.target))
        closeSearch();
    }, { capture: true });
    document.addEventListener("focusin", (e) => {
      if (!searchPanel.contains(e.target) && !searchField.contains(e.target))
        closeSearch();
    });
    window.addEventListener("resize", closeSearch);

    return {
      refresh: refreshSearch,
      open: () => {
        searchInput.focus();
        openSearch();
      },
      close: closeSearch,
    };
  },
};
