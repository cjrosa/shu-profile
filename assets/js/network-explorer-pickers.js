/* Canvas inventory pickers. Call refresh after topology or selection changes. */
window.NetworkExplorerPickers = {
  create({
    container,
    before,
    getNetwork,
    applications,
    appLabel,
    noteSymbol,
    icon,
    appGlyph,
    noteTargetIcon,
    noteName,
    esc,
    selectNote,
    select,
    selectApplication,
  }) {
    const $ = (id) => document.getElementById(id);
    const devicePickers = document.createElement("div");
    devicePickers.className = "canvas-device-pickers";
    devicePickers.setAttribute("aria-label", "Find a device");
    container.insertBefore(devicePickers, before);
    let highlightedRow = null;
    let attentionRing = null;
    let attentionTimer = null;
    let openTimer = null;
    let previewTimer = null;
    const cancelHover = () => {
      clearTimeout(openTimer);
      clearTimeout(previewTimer);
    };
    $("canvas").addEventListener("network-highlight", event => {
      clearTimeout(attentionTimer);
      const { id, port } = event.detail;
      if (!id) { highlightItem(null); return; }
      if (port) {
        highlightItem(null);
        const node = [...$("canvas").querySelectorAll('[data-port-details]')].find(node => node.dataset.portDetails === id + ':' + port);
        if (!node) return;
        const bounds = node.getBBox(), matrix = $("canvas").getCTM().inverse().multiply(node.getCTM());
        const ns = 'http://www.w3.org/2000/svg';
        attentionRing = document.createElementNS(ns, 'g');
        attentionRing.setAttribute('class', 'inventory-attention-ring interface-attention-ring');
        attentionRing.setAttribute('pointer-events', 'none');
        attentionRing.setAttribute('aria-hidden', 'true');
        attentionRing.style.setProperty('--attention-color', '#4388cd');
        attentionRing.setAttribute('transform', `matrix(${matrix.a} ${matrix.b} ${matrix.c} ${matrix.d} ${matrix.e} ${matrix.f})`);
        const circle = document.createElementNS(ns, 'circle');
        circle.setAttribute('cx', bounds.x + bounds.width / 2);
        circle.setAttribute('cy', bounds.y + bounds.height / 2);
        circle.setAttribute('r', Math.hypot(bounds.width, bounds.height) / 2 + 4);
        attentionRing.append(circle); $("canvas").append(attentionRing);
        return;
      }
      const attribute = ["data-device", "data-note", "data-application", "data-link"].find(attribute =>
        [...$("canvas").querySelectorAll('[' + attribute + ']')].some(node => node.getAttribute(attribute) === id));
      if (!attribute) return;
      const row = { dataset: { pickerAttribute: attribute, pickerId: id } };
      highlightItem(row);
      attentionTimer = setTimeout(() => { if (highlightedRow === row) highlightItem(null); }, 2400);
    });
    function highlightItem(row) {
      if (row === highlightedRow && (row ? attentionRing?.isConnected : !attentionRing)) return;
      highlightedRow = row;
      attentionRing?.remove();
      attentionRing = null;
      $("canvas").querySelectorAll(".inventory-highlight").forEach(node => node.classList.remove("inventory-highlight"));
      if (!row) return;
      const attribute = row.dataset.pickerAttribute;
      $("canvas").querySelectorAll('[' + attribute + ']').forEach(node => {
        if (node.getAttribute(attribute) !== row.dataset.pickerId) return;
        // A cable also has a separate label group. Pulse only its midpoint marker.
        const anchor = attribute === "data-link"
          ? node.querySelector(".connection-watch-eye, .cable-select-handle")
          : node;
        if (!anchor) return;
        node.classList.add("inventory-highlight");
        const ns = "http://www.w3.org/2000/svg";
        const bounds = anchor.getBBox();
        const matrix = $("canvas").getCTM().inverse().multiply(anchor.getCTM());
        attentionRing = document.createElementNS(ns, "g");
        attentionRing.setAttribute("class", "inventory-attention-ring");
        attentionRing.style.setProperty('--attention-color', node.classList.contains('selected') ? '#c99832' : '#508bd1');
        attentionRing.setAttribute("pointer-events", "none");
        attentionRing.setAttribute("aria-hidden", "true");
        attentionRing.setAttribute("transform", `matrix(${matrix.a} ${matrix.b} ${matrix.c} ${matrix.d} ${matrix.e} ${matrix.f})`);
        const circle = document.createElementNS(ns, "circle");
        circle.setAttribute("cx", bounds.x + bounds.width / 2);
        circle.setAttribute("cy", bounds.y + bounds.height / 2);
        circle.setAttribute("r", Math.hypot(bounds.width, bounds.height) / 2 + 8);
        attentionRing.append(circle);
        $("canvas").append(attentionRing);
      });
    }
    for (const type of ["focusin"]) devicePickers.addEventListener(type, event => {
      highlightItem(event.target.closest("[data-picker-id]"));
    });
    for (const type of ["pointerout", "focusout"]) devicePickers.addEventListener(type, event => {
      const row = event.relatedTarget?.closest?.("[data-picker-id]");
      if (!row || !devicePickers.contains(row)) highlightItem(null);
    });
    function refreshDevicePickers() {
      cancelHover();
      highlightItem(null);
      const net = getNetwork();
      const focused = document.activeElement,
        focusedType = focused
          .closest(".canvas-device-picker")
          ?.querySelector(".device-picker-toggle")?.dataset.type,
        focusedId = focused.dataset.pickerId;
      const openType = devicePickers.querySelector('[aria-expanded="true"]')
        ?.dataset.type;
      devicePickers.replaceChildren();
      let previousCategory = null;
      for (const type of [
        "host",
        "switch",
        "router",
        "firewall",
        "dhcp",
        "dns",
        "web",
        "browser",
        "mailserver",
        "mailclient",
        "echo",
        "generator",
        "nmap",
        "spoofer",
        "firewallApp",
        "ids",
        "arpInspection",
        "note",
      ]) {
        const applicationType = type === "firewallApp" ? "firewall" : type;
        const isDevice = ["host", "switch", "router", "firewall"].includes(type),
          isNote = type === "note",
          label = isNote
            ? "Notes"
            : isDevice
              ? type + " devices"
              : appLabel(applicationType),
          items = isNote
            ? net.notes
            : isDevice
              ? net.devices.filter((d) => (d.role === "firewall" ? "firewall" : d.type) === type)
              : applications().filter((a) => a.type === applicationType),
          glyph = isNote
            ? noteSymbol()
            : isDevice
              ? '<svg viewBox="-42 -35 84 72" aria-hidden="true">' +
                icon({ type }) +
                "</svg>"
              : '<svg viewBox="-30 -26 60 52" aria-hidden="true">' +
                appGlyph(applicationType) +
                "</svg>",
          group = document.createElement("div"),
          button = document.createElement("button"),
          list = document.createElement("div");
        if (window.NetworkExplorerSettings?.onlyUsedResources && !items.length) continue;
        const category = isNote ? "notes" : isDevice ? "devices" :
          ["nmap", "spoofer", "firewallApp", "ids", "arpInspection"].includes(type) ? "security" : "applications";
        if (window.NetworkExplorerSettings?.statusBarCategories?.[category] === false) continue;
        group.className = "canvas-device-picker" +
          (previousCategory && previousCategory !== category ? " picker-divider" : "");
        previousCategory = category;
        button.type = "button";
        button.dataset.type = type;
        button.className = "device-picker-toggle";
        button.setAttribute("aria-label", label + ": " + items.length);
        button.setAttribute("aria-expanded", "false");
        button.setAttribute("aria-controls", "device-picker-" + type);
        button.innerHTML = glyph + "<span>" + items.length + "</span>";
        button.classList.toggle("is-empty", !items.length);
        list.id = "device-picker-" + type;
        list.className = "device-picker-list";
        list.hidden = true;
        list.setAttribute("aria-label", label);
        const show = () => {
          cancelHover();
          for (const other of devicePickers.children) {
            other.querySelector(".device-picker-list").hidden = true;
            other
              .querySelector("button")
              .setAttribute("aria-expanded", "false");
          }
          list.hidden = false;
          button.setAttribute("aria-expanded", "true");
        };
        const hide = () => {
          cancelHover();
          highlightItem(null);
          list.hidden = true;
          button.setAttribute("aria-expanded", "false");
        };
        button.onclick = () => (list.hidden ? show() : hide());
        group.onmouseenter = () => {
          clearTimeout(openTimer);
          openTimer = setTimeout(() => { if (group.isConnected) show(); }, 400);
        };
        group.onmouseleave = () => {
          cancelHover();
          if (!group.contains(document.activeElement)) hide();
        };
        group.onfocusout = (e) => {
          if (!group.contains(e.relatedTarget)) hide();
        };
        group.onkeydown = (e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            hide();
            button.focus();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            show();
            const rows = [...list.querySelectorAll("button")],
              i = rows.indexOf(document.activeElement);
            rows[(i + 1) % rows.length]?.focus();
          }
        };
        for (const d of items) {
          const row = document.createElement("button");
          row.type = "button";
          row.dataset.pickerId = d.id;
          row.dataset.pickerAttribute = isNote ? "data-note" : isDevice ? "data-device" : "data-application";
          const locate = () => $("canvas").dispatchEvent(
            new CustomEvent("network-locate", { detail: d }),
          );
          const preview = () => {
            clearTimeout(previewTimer);
            previewTimer = setTimeout(() => {
              if (row.isConnected && !list.hidden) { highlightItem(row); locate(); }
            }, 450);
          };
          row.onpointerenter = preview;
          row.onpointermove = preview;
          row.onpointerleave = () => { clearTimeout(previewTimer); highlightItem(null); };
          row.onfocus = () => { clearTimeout(previewTimer); locate(); };
          row.innerHTML =
            (isNote ? noteSymbol() : noteTargetIcon(d.id)) +
            "<span>" +
            esc(
              isNote
                ? noteName(d)
                : isDevice
                  ? d.name
                  : appLabel(d.type) +
                    (d.host
                      ? " on "
                      : " (unattached)"),
            ) +
            "</span>";
          row.onclick = () => {
            hide();
            if (isNote) {
              selectNote(d.id);
            } else if (isDevice) select(d.id);
            else selectApplication(d.id);
            $("canvas").dispatchEvent(
              new CustomEvent("network-locate", { detail: d }),
            );
            $("canvas")
              .querySelector(
                "[" +
                  (isNote
                    ? "data-note"
                    : isDevice
                      ? "data-device"
                      : "data-application") +
                  '="' +
                  d.id +
                  '"]',
              )
              ?.focus({ preventScroll: true });
          };
          const host = !isDevice && !isNote && net.device(d.host);
          if (host) {
            const entry = document.createElement('div');
            entry.className = 'device-picker-entry';
            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'note-mention-link';
            pill.dataset.pickerId = host.id;
            pill.dataset.pickerAttribute = 'data-device';
            pill.setAttribute('aria-label', 'Select ' + host.name);
            pill.innerHTML = '<span class="mention-glyph">' + noteTargetIcon(host.id) + '</span><span>' + esc(host.name) + '</span>';
            pill.onclick = () => {
              hide();
              document.dispatchEvent(new CustomEvent('note-device-navigate', {detail: host.id}));
            };
            pill.onpointerenter = () => { clearTimeout(previewTimer); highlightItem(pill); };
            pill.onpointerleave = () => highlightItem(null);
            entry.append(row, pill);
            list.append(entry);
          } else list.append(row);
        }
        if (!items.length) {
          const empty = document.createElement("span");
          empty.className = "device-picker-empty";
          empty.textContent = "No " + label.toLowerCase();
          list.append(empty);
        }
        group.append(button, list);
        devicePickers.append(group);
        if (openType === type) show();
        if (focusedType === type) {
          const target = focusedId
            ? [...list.querySelectorAll("button")].find(
                (b) => b.dataset.pickerId === focusedId,
              )
            : button;
          target?.focus({ preventScroll: true });
        }
      }
    }
    document.addEventListener("pointerdown", (e) => {
      cancelHover();
      if (!devicePickers.contains(e.target)) highlightItem(null);
      if (!devicePickers.contains(e.target))
        for (const group of devicePickers.children) {
          group.querySelector(".device-picker-list").hidden = true;
          group.querySelector("button").setAttribute("aria-expanded", "false");
        }
    });

    document.addEventListener("network-settings-change", refreshDevicePickers);
    return { refresh: refreshDevicePickers };
  },
};
