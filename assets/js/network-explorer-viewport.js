/* Camera state is independent of topology and simulation state. */
(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const canvas = get('canvas');
  const overview = get('viewport-map');
  const panel = get('viewport-panel');
  const stage = get('canvas-stage');
  const handle = get('viewport-handle');
  const minimize=document.createElement('button');minimize.id='viewport-minimize';minimize.type='button';minimize.setAttribute('aria-controls','viewport-map');
  const panelHeader=document.createElement('div');panelHeader.className='viewport-panel-header';handle.before(panelHeader);panelHeader.append(handle,minimize);
  let anchored = true;
  function setCollapsed(collapsed) {
    moving = null;
    overview.hidden = collapsed;
    overview.style.display = collapsed ? 'none' : '';
    minimize.setAttribute('aria-expanded', String(!collapsed));
    minimize.title = collapsed ? 'Restore viewport' : 'Minimize viewport';
    minimize.setAttribute('aria-label', minimize.title);
    minimize.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (collapsed ? '<path d="m6 14 6-6 6 6"/>' : '<path d="M5 17h14"/>') + '</svg>';
  }
  minimize.onclick = () => {
    const position = anchored ? null : {x: panel.offsetLeft, y: panel.offsetTop};
    setCollapsed(!overview.hidden);
    if (!position) anchorCollapsedPanel();
    else placePanel(position.x, position.y);
  };
  let moving = null;
  const camera = { x: 0, y: 0, zoom: 1 };
  let pan = null;
  let itemDrag = null, itemDragFrame = null;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function anchorCollapsedPanel() {
    const location = window.NetworkExplorerSettings?.viewportLocation || 'bottom-right';
    anchored = true;
    panel.style.left = location.endsWith('left') ? '10px' : 'auto';
    panel.style.right = location.endsWith('right') ? '10px' : 'auto';
    panel.style.top = location.startsWith('top') ? '10px' : 'auto';
    panel.style.bottom = location.startsWith('bottom') ? '10px' : 'auto';
  }
  function placePanel(x, y) {
    anchored = false;
    panel.style.left = `${clamp(x, 0, stage.clientWidth - panel.offsetWidth)}px`;
    panel.style.top = `${clamp(y, 0, stage.clientHeight - panel.offsetHeight)}px`;
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
  }
  setCollapsed((window.NetworkExplorerSettings?.viewportState || 'collapsed') === 'collapsed');
  anchorCollapsedPanel();
  document.addEventListener('network-settings-change', event => {
    if (event.detail?.name === 'viewportState') {
      setCollapsed(window.NetworkExplorerSettings.viewportState === 'collapsed');
      anchorCollapsedPanel();
    } else if (event.detail?.name === 'viewportLocation') {
      moving = null;
      anchorCollapsedPanel();
    }
  });
  handle.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    handle.focus();
    const bounds = stage.getBoundingClientRect();
    moving = {dx: event.clientX - bounds.left - panel.offsetLeft,
      dy: event.clientY - bounds.top - panel.offsetTop};
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', event => {
    if (!moving) return;
    const bounds = stage.getBoundingClientRect();
    placePanel(event.clientX - bounds.left - moving.dx, event.clientY - bounds.top - moving.dy);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    handle.addEventListener(type, () => { moving = null; });
  }
  handle.addEventListener('keydown', event => {
    const direction = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    if (!direction) return;
    event.preventDefault();
    placePanel(panel.offsetLeft + direction[0] * 12, panel.offsetTop + direction[1] * 12);
  });
  new ResizeObserver(() => {
    if (!anchored) placePanel(panel.offsetLeft, panel.offsetTop);
  }).observe(stage);

  // Keep a small margin around all rendered nodes, labels and connections.
  // When zoomed out farther than the network, center that axis instead of panning into empty space.
  function navigationBounds() {
    const b = contentBounds(), buffer = 60;
    const width = Math.max(b.width + buffer * 2, 900 / camera.zoom);
    const height = Math.max(b.height + buffer * 2, 560 / camera.zoom);
    return {x: b.x + b.width / 2 - width / 2, y: b.y + b.height / 2 - height / 2, width, height};
  }
  function update() {
    const width = 900 / camera.zoom;
    const height = 560 / camera.zoom;

    if (!itemDrag) {
      const bounds = navigationBounds();
      camera.x = clamp(camera.x, bounds.x, bounds.x + bounds.width - width);
      camera.y = clamp(camera.y, bounds.y, bounds.y + bounds.height - height);
    }
    // Extend the dot field through the full visible SVG, including aspect-ratio gutters.
    const grid=canvas.querySelector('rect[fill="url(#grid)"]');
    if(grid){const aspect=canvas.clientWidth&&canvas.clientHeight?canvas.clientWidth/canvas.clientHeight:width/height,visibleWidth=Math.max(width,height*aspect),visibleHeight=Math.max(height,width/aspect);for(const [key,value] of Object.entries({x:camera.x-(visibleWidth-width)/2,y:camera.y-(visibleHeight-height)/2,width:visibleWidth,height:visibleHeight}))grid.setAttribute(key,value);}
    canvas.setAttribute('viewBox', `${camera.x} ${camera.y} ${width} ${height}`);
    const window = get('viewport-window');
    for (const [key, value] of Object.entries({x: camera.x, y: camera.y, width, height})) {
      window.setAttribute(key, value);
    }
    get('zoom-level').textContent = `${Math.round(camera.zoom * 100)}%`;
    get('zoom-slider').value = Math.round(camera.zoom * 100);
    get('zoom-slider').setAttribute('aria-valuetext', `${Math.round(camera.zoom * 100)} percent`);
  }

  let locateFrame = null;
  function cancelLocate() {
    cancelAnimationFrame(locateFrame);
    locateFrame = null;
  }
  stage.addEventListener('pointerdown', cancelLocate, true);
  stage.addEventListener('wheel', cancelLocate, {capture: true, passive: true});
  canvas.addEventListener('network-locate', event => {
    cancelLocate();
    const from = {...camera};
    const targetZoom = Math.max(camera.zoom, 1);
    const target = {x: event.detail.x - 450 / targetZoom,
      y: event.detail.y - 280 / targetZoom, zoom: targetZoom};
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 550;
    const started = performance.now();
    function frame(now) {
      const progress = duration ? Math.min(1, (now - started) / duration) : 1;
      const eased = progress * progress;
      for (const key of ['x', 'y', 'zoom']) camera[key] = from[key] + (target[key] - from[key]) * eased;
      update();
      if (progress < 1) locateFrame = requestAnimationFrame(frame);
      else { locateFrame = null; refreshOverview(); }
    }
    locateFrame = requestAnimationFrame(frame);
  });
  function zoom(delta) {
    cancelLocate();
    const cx = camera.x + 450 / camera.zoom;
    const cy = camera.y + 280 / camera.zoom;
    camera.zoom = clamp(camera.zoom + delta, .1, 4);
    camera.x = cx - 450 / camera.zoom;
    camera.y = cy - 280 / camera.zoom;
    update();refreshOverview();
  }

  function point(event) {
    const p = overview.createSVGPoint();
    p.x = event.clientX;
    p.y = event.clientY;
    return p.matrixTransform(overview.getScreenCTM().inverse());
  }

  function refreshOverview() {
    const bounds = navigationBounds();
    overview.setAttribute('viewBox', [bounds.x, bounds.y, bounds.width, bounds.height].join(' '));
    // Copy only graphical elements; the overview is one keyboard-accessible control.
    for (const [source, target] of [['links', 'viewport-links'], ['devices', 'viewport-nodes']]) {
      const clones = [...get(source).children,...(source==='devices'?[...(get('applications')?.children||[]),...(get('notes')?.children||[])]:[])].map(node => {
        const clone = node.cloneNode(true);
        for (const element of [clone, ...clone.querySelectorAll('*')]) {
          for (const attribute of [...element.attributes]) {
            if (['id', 'tabindex', 'role'].includes(attribute.name) || attribute.name.startsWith('aria-') || attribute.name.startsWith('data-')) {
              element.removeAttribute(attribute.name);
            }
          }
        }
        return clone;
      });
      get(target).replaceChildren(...clones);
    }
  }

  let canvasPan=null,spaceHeld=false,suppressClick=false,emptyCanvasClick=false;
  let areaMode=false,areaDrag=null,shiftHeld=false,panMode=false;
  const panButton=document.createElement('button');
  panButton.id='canvas-pan';panButton.type='button';panButton.className='canvas-icon-button';panButton.setAttribute('aria-label','Pan');panButton.setAttribute('aria-pressed','false');
  panButton.title='Pan: drag anywhere on the canvas. Click again or press Escape to exit.';
  panButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12V9a2 2 0 0 1 4 0v2-3a2 2 0 0 1 4 0v3-2a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v3c0 3-2 4-3 6v1H8v-1l-5-6a2 2 0 0 1 3-3l3 3"/></svg>';
  get('zoom-reset').before(panButton);
  function setPanMode(enabled){panMode=enabled;panButton.setAttribute('aria-pressed',String(enabled));canvas.classList.toggle('pan-mode',enabled);}
  panButton.onclick=()=>{const next=!panMode;endArea();endPan();setPanMode(next);};
  const areaButton=document.createElement('button');
  areaButton.id='zoom-area';areaButton.type='button';areaButton.className='canvas-icon-button';areaButton.setAttribute('aria-label','Zoom area');
  areaButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/><rect x="7" y="7" width="10" height="10" rx="1" stroke-dasharray="2 2"/></svg>';
  areaButton.title='Zoom to an area (Shift + drag). Escape cancels.';
  areaButton.setAttribute('aria-pressed','false');get('zoom-reset').after(areaButton);
  const areaBox=document.createElement('div');areaBox.hidden=true;areaBox.setAttribute('aria-hidden','true');
  areaBox.style.cssText='position:absolute;pointer-events:none;border:2px dashed #2675a5;background:rgba(38,117,165,.15);box-sizing:border-box;z-index:20';
  stage.append(areaBox);
  const areaCursor=()=>{canvas.classList.toggle('zoom-area-ready',areaMode||shiftHeld||!!areaDrag);};
  const areaStyle=document.createElement('style');areaStyle.textContent='#canvas.pan-mode,#canvas.pan-mode *{cursor:grab!important} #canvas.pan-mode.panning,#canvas.pan-mode.panning *{cursor:grabbing!important} #canvas.zoom-area-ready,#canvas.zoom-area-ready *{cursor:crosshair!important} #zoom-area[aria-pressed="true"],#canvas-pan[aria-pressed="true"]{background:#dceefa;color:#174c70;border-color:#2675a5}';document.head.append(areaStyle);
  function endArea(commit=false){
    const drag=areaDrag;areaDrag=null;areaBox.hidden=true;areaMode=false;areaButton.setAttribute('aria-pressed','false');areaCursor();
    if(!drag)return;
    suppressClick=true;
    if(canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id);
    const width=Math.abs(drag.end.x-drag.start.x),height=Math.abs(drag.end.y-drag.start.y);
    if(!commit||width*drag.scale<8||height*drag.scale<8)return;
    camera.zoom=clamp(Math.min(900/(width*1.1),560/(height*1.1)),.1,4);
    camera.x=(drag.start.x+drag.end.x)/2-450/camera.zoom;
    camera.y=(drag.start.y+drag.end.y)/2-280/camera.zoom;
    update();refreshOverview();
  }
  areaButton.onclick=()=>{const next=!areaMode;endArea();endPan();setPanMode(false);areaMode=next;areaButton.setAttribute('aria-pressed',String(next));areaCursor();};
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&panMode){event.preventDefault();endPan();setPanMode(false);}});
  document.addEventListener('keydown',event=>{if(event.key==='Shift'&&!editing(event.target)){shiftHeld=true;areaCursor();}if(event.key==='Escape'&&(areaDrag||areaMode)){event.preventDefault();endArea();}});
  document.addEventListener('keyup',event=>{if(event.key==='Shift'){shiftHeld=false;areaCursor();}});
  window.addEventListener('blur',()=>{shiftHeld=false;endArea();});
  const editing=target=>target.closest('input,textarea,select,[contenteditable=true]');
  document.addEventListener('keydown',event=>{if(event.code==='Space'&&!editing(event.target)&&!document.querySelector('dialog[open]')){spaceHeld=true;canvas.classList.add('pan-ready');if(event.target===canvas||stage.contains(event.target))event.preventDefault();}});
  document.addEventListener('keyup',event=>{if(event.code==='Space'){spaceHeld=false;canvas.classList.remove('pan-ready');}});
  const endPan=()=>{if(canvasPan){suppressClick=canvasPan.moved;if(canvas.hasPointerCapture(canvasPan.id))canvas.releasePointerCapture(canvasPan.id);}canvasPan=null;canvas.classList.remove('panning');};
  window.addEventListener('blur',()=>{spaceHeld=false;canvas.classList.remove('pan-ready');endPan();});
  function zoomAt(value, x, y) {
    const p=canvas.createSVGPoint();p.x=x;p.y=y;
    const before=p.matrixTransform(canvas.getScreenCTM().inverse());
    const previous=camera.zoom;camera.zoom=clamp(value,.1,4);
    camera.x=before.x-(before.x-camera.x)*previous/camera.zoom;
    camera.y=before.y-(before.y-camera.y)*previous/camera.zoom;
    update();refreshOverview();
  }
  canvas.addEventListener('wheel',event=>{
    event.preventDefault();
    if(areaDrag)return;
    const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1);
    zoomAt(camera.zoom*Math.exp(-clamp(delta,-300,300)*.002),event.clientX,event.clientY);
  },{passive:false});
  const touches=new Map();let pinching=false,pinchDistance=0;
  const distance=()=>{const [a,b]=[...touches.values()];return Math.hypot(a.x-b.x,a.y-b.y);};
  stage.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch'||!canvas.contains(event.target))return;
    touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(touches.size<2)return;
    event.preventDefault();event.stopImmediatePropagation();endArea();endPan();pinching=true;suppressClick=true;pinchDistance=distance();
    canvas.dispatchEvent(new Event('viewport-gesture-start'));
    for(const id of touches.keys())canvas.setPointerCapture(id);
  },true);
  stage.addEventListener('pointermove',event=>{
    if(!touches.has(event.pointerId))return;
    touches.set(event.pointerId,{x:event.clientX,y:event.clientY});if(!pinching)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(touches.size<2)return;
    const [a,b]=[...touches.values()],next=distance();
    if(pinchDistance>0&&next>0)zoomAt(camera.zoom*next/pinchDistance,(a.x+b.x)/2,(a.y+b.y)/2);
    pinchDistance=next;
  },true);
  for(const type of ['pointerup','pointercancel'])stage.addEventListener(type,event=>{
    if(!touches.delete(event.pointerId)||!pinching)return;
    event.preventDefault();event.stopImmediatePropagation();suppressClick=true;
    if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    if(!touches.size)pinching=false;
  },true);
  window.addEventListener('blur',()=>{touches.clear();pinching=false;});
  stage.addEventListener('pointerdown',event=>{
    if(!canvas.contains(event.target)||event.button!==0||!(event.shiftKey||areaMode)||pinching)return;
    if(canvas.classList.contains('placing')||!get('cancel-connect').hidden)return;
    event.preventDefault();event.stopImmediatePropagation();endPan();emptyCanvasClick=false;suppressClick=false;
    const matrix=canvas.getScreenCTM(),p=canvas.createSVGPoint();p.x=event.clientX;p.y=event.clientY;
    const start=p.matrixTransform(matrix.inverse()),bounds=stage.getBoundingClientRect();
    areaDrag={id:event.pointerId,start,end:start,scale:matrix.a,inverse:matrix.inverse(),x:event.clientX-bounds.left,y:event.clientY-bounds.top};
    areaBox.hidden=false;Object.assign(areaBox.style,{left:areaDrag.x+'px',top:areaDrag.y+'px',width:'0px',height:'0px'});
    canvas.dispatchEvent(new Event('viewport-gesture-start'));canvas.setPointerCapture(event.pointerId);areaCursor();
  },true);
  stage.addEventListener('pointermove',event=>{
    if(!areaDrag||event.pointerId!==areaDrag.id)return;
    event.preventDefault();event.stopImmediatePropagation();
    const bounds=canvas.getBoundingClientRect(),stageBounds=stage.getBoundingClientRect(),p=canvas.createSVGPoint();
    p.x=clamp(event.clientX,bounds.left,bounds.right);p.y=clamp(event.clientY,bounds.top,bounds.bottom);areaDrag.end=p.matrixTransform(areaDrag.inverse);
    const x=p.x-stageBounds.left,y=p.y-stageBounds.top;
    Object.assign(areaBox.style,{left:Math.min(x,areaDrag.x)+'px',top:Math.min(y,areaDrag.y)+'px',width:Math.abs(x-areaDrag.x)+'px',height:Math.abs(y-areaDrag.y)+'px'});
  },true);
  for(const type of ['pointerup','pointercancel'])stage.addEventListener(type,event=>{
    if(!areaDrag||event.pointerId!==areaDrag.id)return;
    event.preventDefault();event.stopImmediatePropagation();endArea(type==='pointerup');
  },true);
  canvas.addEventListener('lostpointercapture',event=>{if(areaDrag?.id===event.pointerId)endArea();});
  stage.addEventListener('pointerdown',event=>{
    emptyCanvasClick=false;
    if(!canvas.contains(event.target)||![0,1].includes(event.button))return;
    if(canvas.classList.contains('placing')||!get('cancel-connect').hidden)return;
    const object=event.target.closest('[data-device],[data-application],[data-note],[data-capacity-monitor],[data-link],[data-anchor-device],.in-flight-frame');
    if(event.button!==1&&!spaceHeld&&!panMode&&object)return;
    emptyCanvasClick=!object&&event.button===0&&!spaceHeld&&!panMode;
    event.preventDefault();event.stopImmediatePropagation();
    const matrix=canvas.getScreenCTM();canvasPan={id:event.pointerId,x:event.clientX,y:event.clientY,cx:camera.x,cy:camera.y,scale:matrix.a,moved:panMode};
    canvas.setPointerCapture(event.pointerId);canvas.classList.add('panning');
  },true);
  stage.addEventListener('pointermove',event=>{if(!canvasPan)return;event.preventDefault();event.stopImmediatePropagation();const dx=event.clientX-canvasPan.x,dy=event.clientY-canvasPan.y;canvasPan.moved ||= Math.hypot(dx,dy)>3;camera.x=canvasPan.cx-dx/canvasPan.scale;camera.y=canvasPan.cy-dy/canvasPan.scale;update();},true);
  for(const type of ['pointerup','pointercancel'])stage.addEventListener(type,event=>{if(!canvasPan)return;event.preventDefault();event.stopImmediatePropagation();endPan();},true);
  canvas.addEventListener('lostpointercapture',()=>{canvasPan=null;canvas.classList.remove('panning');});
  stage.addEventListener('click',event=>{const empty=emptyCanvasClick;emptyCanvasClick=false;if(suppressClick){suppressClick=false;event.preventDefault();event.stopImmediatePropagation();return;}if(empty&&canvas.contains(event.target))canvas.dispatchEvent(new Event('canvas-deselect'));},true);
  canvas.addEventListener('auxclick',event=>{if(event.button===1)event.preventDefault();});
  get('zoom-slider').oninput = event => zoom(Number(event.target.value) / 100 - camera.zoom);
  function contentBounds(){
    if(!get('devices').querySelector('[data-device]')&&!get('applications')?.children.length&&!get('notes')?.children.length)return {x:0,y:0,width:900,height:560};
    const boxes=['devices','applications','links','notes'].map(id=>get(id)).filter(e=>e?.children.length).map(e=>e.getBBox());
    if(!boxes.length)return {x:0,y:0,width:900,height:560};
    const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));return {x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,height:Math.max(...boxes.map(b=>b.y+b.height))-y};
  }
  function fit(){
    cancelLocate();
    const b=contentBounds(),width=canvas.clientWidth,height=canvas.clientHeight;
    if (!width || !height) return;
    // SVG meet scaling can leave gutters outside the nominal 900 x 560 viewBox.
    // Fit to the actual visible canvas, with a small screen-space safety margin.
    const margin=24,baseScale=Math.min(width/900,height/560);
    const scale=Math.min(Math.max(1,width-margin*2)/Math.max(1,b.width),
      Math.max(1,height-margin*2)/Math.max(1,b.height));
    camera.zoom=clamp(scale/baseScale,.1,4);
    camera.x=b.x+b.width/2-450/camera.zoom;
    camera.y=b.y+b.height/2-280/camera.zoom;
    update();refreshOverview();
  }
  get('zoom-slider').min='10';
  get('zoom-reset').onclick=fit;
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.repeat ||
        !event.ctrlKey || !event.altKey || event.shiftKey || event.metaKey || event.code !== 'KeyF') return;
    const typing = event.target.closest('textarea,select,input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])') || event.target.isContentEditable;
    if (typing ||
        document.body.classList.contains('welcome-open') ||
        document.querySelector('dialog[open], [popover]:popover-open') ||
        !canvas.getClientRects().length || get('zoom-reset').disabled) return;
    event.preventDefault();
    get('zoom-reset').click();
  });
  stage.addEventListener('dblclick', event => {
    if (event.button !== 0 || !canvas.contains(event.target) || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || spaceHeld || areaMode || areaDrag || itemDrag || pinching) return;
    if (canvas.classList.contains('placing') || !get('cancel-connect').hidden) return;
    if (event.target.closest('[data-device],[data-application],[data-note],[data-capacity-monitor],[data-link],[data-port-details],[data-anchor-device],.in-flight-frame')) return;
    event.preventDefault();
    event.stopPropagation();
    endPan();
    fit();
  });
  get('zoom-reset').title='Fit network (Ctrl+Alt+F)';get('zoom-reset').setAttribute('aria-label','Fit network (Ctrl+Alt+F)');
  get('zoom-reset').setAttribute('aria-keyshortcuts','Control+Alt+F');
  // Keep the grabbed point under the pointer as the camera reveals more canvas.
  function stopItemDrag() {
    itemDrag = null;
    cancelAnimationFrame(itemDragFrame);
    itemDragFrame = null;
  }
  function beginItemDrag(event, move) {
    stopItemDrag();
    cancelLocate();
    itemDrag = {id:event.pointerId, event, move, x:event.clientX, y:event.clientY, moved:false, time:performance.now()};
    function frame(time) {
      if (!itemDrag) return;
      const drag = itemDrag, e = drag.event, bounds = canvas.getBoundingClientRect();
      const elapsed = Math.min(40, time - drag.time) / 1000;
      drag.time = time;
      const edge = Math.min(48, bounds.width / 4, bounds.height / 4);
      const velocity = (p, min, max) => p < min + edge ? -clamp((min + edge - p) / edge, 0, 1) : p > max - edge ? clamp((p - max + edge) / edge, 0, 1) : 0;
      const vx = velocity(e.clientX, bounds.left, bounds.right), vy = velocity(e.clientY, bounds.top, bounds.bottom);
      if (drag.moved && (vx || vy)) {
        const scale = canvas.getScreenCTM().a;
        camera.x += vx * 360 * elapsed / scale;
        camera.y += vy * 360 * elapsed / scale;
        update();
        drag.move(e);
      }
      if (itemDrag) itemDragFrame = requestAnimationFrame(frame);
    }
    itemDragFrame = requestAnimationFrame(frame);
  }
  function updateItemDrag(event) {
    if (!itemDrag || event.pointerId !== itemDrag.id) return;
    itemDrag.event = event;
    itemDrag.moved ||= Math.hypot(event.clientX-itemDrag.x,event.clientY-itemDrag.y)>4;
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) document.addEventListener(type,event=>{
    if(itemDrag?.id===event.pointerId)stopItemDrag();
  },true);
  window.addEventListener('blur',stopItemDrag);
  document.addEventListener('keydown',event=>{if(event.key==='Escape')stopItemDrag();},true);
  window.NetworkExplorerViewport={fit,beginItemDrag,updateItemDrag,stopItemDrag,snapshot:()=>({...camera}),restore:state=>{if(!state)return;cancelLocate();Object.assign(camera,state);update();refreshOverview();}};
  overview.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    overview.focus();
    const p = point(event);
    const inside = p.x >= camera.x && p.x <= camera.x + 900 / camera.zoom &&
      p.y >= camera.y && p.y <= camera.y + 560 / camera.zoom;
    pan = inside ? {dx: p.x - camera.x, dy: p.y - camera.y} :
      {dx: 450 / camera.zoom, dy: 280 / camera.zoom};
    camera.x = p.x - pan.dx;
    camera.y = p.y - pan.dy;
    overview.setPointerCapture(event.pointerId);
    update();
  });
  overview.addEventListener('pointermove', event => {
    if (!pan) return;
    const p = point(event);
    camera.x = p.x - pan.dx;
    camera.y = p.y - pan.dy;
    update();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    overview.addEventListener(type, () => { pan = null; });
  }
  overview.addEventListener('keydown', event => {
    const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    camera.x += direction[0] * 45 / camera.zoom;
    camera.y += direction[1] * 45 / camera.zoom;
    update();
  });
  // Topology edits must not recenter the camera underneath an active pointer.
  const observer = new MutationObserver(() => { refreshOverview(); });
  observer.observe(get('devices'), {childList: true});
  observer.observe(get('links'), {childList: true});
  if(get('applications'))observer.observe(get('applications'), {childList:true});
  if(get('notes'))observer.observe(get('notes'),{childList:true});
  new ResizeObserver(() => update()).observe(canvas);
  refreshOverview();
  update();
})();
