(function(){
 'use strict';
 function commandPills(container,deviceId){
  const doc=container.ownerDocument,win=doc.defaultView;
  const nodes=[];
  function visit(node){if(node.nodeType===3)nodes.push(node);else if(node.nodeType===1){if(node.matches('button')){if(node.dataset.deviceId)nodes.push(node);return;}for(const child of node.childNodes)visit(child);}}
  visit(container);
  for(const node of nodes){
   if(node.nodeType===1){deviceId=node.dataset.deviceId;continue;}
   const pattern=/\b(?:ping|tracert|traceroute|nslookup)\s+(?:localhost|[a-z0-9_-]+(?:\.[a-z0-9_-]+)+)\b|\bipconfig(?:\s+\/(?:renew|release|all))?\b|\barp\s+-a\b/gi;
   const text=node.textContent;let offset=0,match;const fragment=doc.createDocumentFragment();
   while((match=pattern.exec(text))){
    fragment.append(doc.createTextNode(text.slice(offset,match.index)));
    const pill=doc.createElement('button'),command=match[0].toLowerCase(),target=deviceId;
    pill.type='button';pill.className='note-mention-link note-command-pill';pill.dataset.noteCommand=command;pill.dataset.commandDevice=target||'';
    pill.innerHTML='<span class="mention-glyph"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m4 6 6 6-6 6M13 18h7"/></svg></span>';
    const code=doc.createElement('code');code.textContent=command;pill.append(code);
    pill.title='Fill terminal command (does not run)';
    pill.onclick=()=>doc.dispatchEvent(new win.CustomEvent('note-command-fill',{detail:{device:target,command}}));
    fragment.append(pill);offset=pattern.lastIndex;
   }
   if(offset){fragment.append(doc.createTextNode(text.slice(offset)));node.replaceWith(fragment);}
  }
 }
 window.NetworkExplorerNoteCommands={render:commandPills};
 function install(win){const doc=win.document;if(doc.getElementById('network-tooltip'))return;const tip=doc.createElement('div');tip.id='network-tooltip';tip.className='network-tooltip';tip.setAttribute('role','tooltip');tip.hidden=true;doc.body.append(tip);let owner=null,hideTimer=null,showTimer=null,pendingOwner=null;const pinned=new Map();let connectorLayer=null,connectorFrame=null;
 function prepare(root){if(root.nodeType!==1)return;for(const el of [root,...root.querySelectorAll('[title]')]){if(el.hasAttribute('title')){el.dataset.tooltip=el.getAttribute('title');el.removeAttribute('title');}}}
 doc.addEventListener('pointerover',e=>{
  const pill=e.target.closest('.note-mention-link[data-device-id]');
  if(pill&&!pill.contains(e.relatedTarget))doc.dispatchEvent(new win.CustomEvent('note-device-hover',{detail:pill.dataset.deviceId}));
 });
 doc.addEventListener('focusin',e=>{
  const pill=e.target.closest('.note-mention-link[data-device-id]');
  if(pill)doc.dispatchEvent(new win.CustomEvent('note-device-hover',{detail:pill.dataset.deviceId}));
 });
 prepare(doc.body);const observer=new win.MutationObserver(records=>{for(const r of records){if(r.type==='attributes')prepare(r.target);else r.addedNodes.forEach(prepare);}if(owner&&!owner.isConnected)hide();for(const [id,card] of pinned){const source=doc.querySelector('#notes [data-note="'+id+'"]');if(!source){card.noteConnector?.remove();card.remove();pinned.delete(id);}else{const signature=source.dataset.tooltip+'|'+source.dataset.noteTitle+'|'+source.dataset.noteTags+'|'+source.dataset.noteMentions+'|'+source.getAttribute('class');if(card.noteSignature!==signature){card.noteSignature=signature;card.querySelector('.note-tooltip-content').replaceWith(noteContent(source,source.dataset.tooltip||''));card.querySelector('strong').textContent=source.dataset.noteTitle||'Note';for(const color of ['yellow','blue','green','pink'])card.classList.toggle(color,source.classList.contains(color));}}}});observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['title']});
 function cancelShow(){win.clearTimeout(showTimer);showTimer=null;pendingOwner=null;}
 function hide(){cancelShow();win.clearTimeout(hideTimer);tip.hidden=true;if(owner){const ids=(owner.getAttribute('aria-describedby')||'').split(' ').filter(id=>id&&id!==tip.id);if(ids.length)owner.setAttribute('aria-describedby',ids.join(' '));else owner.removeAttribute('aria-describedby');}owner=null;}
 function show(e){if(e.target.closest('.pinned-note'))return;if(tip.contains(e.target)){win.clearTimeout(hideTimer);return;}const el=e.target.closest('[data-tooltip],button[aria-label]');if(!el)return;if(doc.getElementById(el.getAttribute('aria-controls'))?.hasAttribute('popover')){hide();return;}if(el.dataset.note&&pinned.has(el.dataset.note)){hide();return;}win.clearTimeout(hideTimer);const text=el.dataset.tooltip||el.getAttribute('aria-label');if(!text)return;if(owner===el&&!tip.hidden)return;hide();owner=el;tip.className='network-tooltip';tip.setAttribute('role','tooltip');tip.replaceChildren();if(el.matches('[data-note]')){const color=['yellow','blue','green','pink'].find(c=>el.classList.contains(c))||'yellow';tip.classList.add('note-tooltip',color);const heading=doc.createElement('div');heading.className='note-tooltip-heading';heading.innerHTML='<svg viewBox="0 0 32 36" aria-hidden="true"><path d="M4 2h17l7 7v25H4Z"/><path d="M21 2v8h7M9 16h14M9 22h14M9 28h8"/></svg><strong>Note</strong>';const content=noteContent(el,text);tip.setAttribute('role','dialog');tip.setAttribute('aria-label','Note preview');const pin=doc.createElement('button');pin.type='button';pin.className='note-pin';pin.setAttribute('aria-label','Pin note open');pin.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 3 6 0-1 6 4 4v2H6v-2l4-4-1-6Zm3 12v6"/></svg>';pin.onclick=()=>pinNote(el);heading.querySelector('strong').textContent=el.dataset.noteTitle||'Note';heading.append(pin);tip.append(heading,content);}else tip.textContent=text;(el.closest('dialog[open], [popover]:popover-open')||doc.body).append(tip);tip.hidden=false;el.setAttribute('aria-describedby',((el.getAttribute('aria-describedby')||'')+' '+tip.id).trim());const r=el.getBoundingClientRect();tip.style.left=Math.max(6,Math.min(r.left+(r.width-tip.offsetWidth)/2,win.innerWidth-tip.offsetWidth-6))+'px';tip.style.top=(r.bottom+tip.offsetHeight+12<win.innerHeight?r.bottom+8:Math.max(6,r.top-tip.offsetHeight-8))+'px';}

 function noteContent(el,text){const content=doc.createElement('div');content.className='note-tooltip-content';const mentions=JSON.parse(el.dataset.noteMentions||'[]').sort((a,b)=>b.label.length-a.label.length);let remaining=text;while(remaining){let found=null,index=remaining.length;for(const mention of mentions){const i=remaining.indexOf(mention.label);if(i>=0&&i<index){found=mention;index=i;}}if(!found){content.append(doc.createTextNode(remaining));break;}content.append(doc.createTextNode(remaining.slice(0,index)));const link=doc.createElement('button');link.type='button';link.className='note-mention-link';link.dataset.deviceId=found.id;if(found.icon){const glyph=doc.createElement('span');glyph.className='mention-glyph';glyph.innerHTML=found.icon;link.append(glyph);}const name=doc.createElement('span');name.textContent=found.label.slice(1);link.append(name);link.title='Select '+found.label.slice(1);link.onclick=()=>{doc.dispatchEvent(new win.CustomEvent('note-device-navigate',{detail:found.id}));hide();};content.append(link);remaining=remaining.slice(index+found.label.length);}const body=doc.createElement('div');body.className='note-tooltip-body';body.append(...content.childNodes);commandPills(body,el.dataset.noteCommandDevice);content.append(body);const tags=new Map();for(const value of [...JSON.parse(el.dataset.noteTags||'[]'),...Array.from(text.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu),m=>m[1])]){const tag=String(value).replace(/^#/,'').trim();if(tag&&!tags.has(tag.toLowerCase()))tags.set(tag.toLowerCase(),tag);}if(tags.size){const footer=doc.createElement('footer');footer.className='note-tags-footer';footer.setAttribute('aria-label','Note tags');for(const tag of tags.values()){const chip=doc.createElement('span');chip.className='note-tag';chip.textContent='#'+tag;footer.append(chip);}content.append(footer);}return content;}

 win.NetworkExplorerNoteContent=noteContent;
 function startConnectors(){if(!connectorLayer){connectorLayer=doc.createElementNS('http://www.w3.org/2000/svg','svg');connectorLayer.classList.add('pinned-note-connectors');connectorLayer.setAttribute('aria-hidden','true');doc.body.append(connectorLayer);}if(connectorFrame===null)updateConnectors();}
 function updateConnectors(){connectorFrame=null;const canvas=doc.getElementById('canvas');for(const [id,card] of pinned){const source=doc.querySelector('#notes [data-note="'+id+'"]');if(!source||!canvas)continue;source.style.visibility='hidden';source.setAttribute('aria-hidden','true');source.setAttribute('tabindex','-1');const original=doc.querySelector('[data-note-connector="'+id+'"]');if(original)original.style.visibility='hidden';if(!card.noteConnector){card.noteConnector=doc.createElementNS('http://www.w3.org/2000/svg','path');connectorLayer.append(card.noteConnector);}const line=card.noteConnector,matrix=canvas.getScreenCTM();if(source.dataset.noteTargetX===''||!matrix){line.setAttribute('d','');continue;}const point=canvas.createSVGPoint();point.x=Number(source.dataset.noteTargetX);point.y=Number(source.dataset.noteTargetY);const target=point.matrixTransform(matrix),r=card.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,dx=target.x-cx,dy=target.y-cy,scale=1/Math.max(Math.abs(dx)/(r.width/2),Math.abs(dy)/(r.height/2),1);line.setAttribute('d','M'+(cx+dx*scale)+' '+(cy+dy*scale)+'L'+target.x+' '+target.y);const bounds=canvas.getBoundingClientRect();connectorLayer.style.clipPath='inset('+Math.max(0,bounds.top)+'px '+Math.max(0,win.innerWidth-bounds.right)+'px '+Math.max(0,win.innerHeight-bounds.bottom)+'px '+Math.max(0,bounds.left)+'px)';}if(pinned.size)connectorFrame=win.requestAnimationFrame(updateConnectors);}
 function pinNote(source){const id=source.dataset.note;if(pinned.has(id)){pinned.get(id).querySelector('.note-grab').focus();hide();return;}const card=tip.cloneNode(true);card.removeAttribute('id');card.classList.add('pinned-note');card.dataset.pinnedNote=id;card.setAttribute('aria-label','Pinned note');card.hidden=false;const heading=card.querySelector('.note-tooltip-heading'),pin=card.querySelector('.note-pin');pin.setAttribute('aria-label','Unpin note');pin.setAttribute('aria-pressed','true');pin.onclick=()=>{card.noteConnector?.remove();card.remove();pinned.delete(id);const current=doc.querySelector('#notes [data-note="'+id+'"]');if(current){current.style.visibility='';current.removeAttribute('aria-hidden');current.setAttribute('tabindex','0');const line=doc.querySelector('[data-note-connector="'+id+'"]');if(line)line.style.visibility='';current.focus();}};
 const grab=doc.createElement('button');grab.type='button';grab.className='note-grab';grab.setAttribute('aria-label','Move pinned note; drag or use arrow keys');grab.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" stroke="none"><circle cx="9" cy="5" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="19" r="1.5"/></g></svg>';heading.prepend(grab);doc.body.append(card);pinned.set(id,card);startConnectors();
 const move=(x,y)=>{card.style.left=Math.max(6,Math.min(x,win.innerWidth-card.offsetWidth-6))+'px';card.style.top=Math.max(6,Math.min(y,win.innerHeight-card.offsetHeight-6))+'px';};let drag=null;grab.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();const r=card.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,left:r.left,top:r.top};grab.setPointerCapture(e.pointerId);};grab.onpointermove=e=>{if(drag)move(drag.left+e.clientX-drag.x,drag.top+e.clientY-drag.y);};grab.onpointerup=grab.onpointercancel=e=>{drag=null;if(grab.hasPointerCapture(e.pointerId))grab.releasePointerCapture(e.pointerId);};grab.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const r=card.getBoundingClientRect(),step=e.shiftKey?30:10;move(r.left+(e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0),r.top+(e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0));};
 card.querySelector('.note-tooltip-content').replaceWith(noteContent(source,source.dataset.tooltip||''));card.querySelectorAll('.note-mention-link:not(.note-command-pill)').forEach(link=>link.onclick=()=>doc.dispatchEvent(new win.CustomEvent('note-device-navigate',{detail:link.dataset.deviceId})));hide();grab.focus();
 }
 // Pointer capture can produce hover/focus events while a handle is dragged.
 // Cancel delayed tooltips before the handle focuses, and require a fresh hover afterward.
 const pressedPointers = new Set();
 doc.addEventListener('pointerdown', e => {
  pressedPointers.add(e.pointerId);
  if (!tip.contains(e.target)) hide();
 }, true);
 for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  doc.addEventListener(type, e => pressedPointers.delete(e.pointerId), true);
 }
 win.addEventListener('blur', () => { pressedPointers.clear(); hide(); });
 function scheduleShow(e){
  if (pressedPointers.size || e.buttons) return;
  if(tip.contains(e.target)){win.clearTimeout(hideTimer);return;}
  const el=e.target.closest('[data-tooltip],button[aria-label]');
  if(!el||el.closest('.pinned-note')||el.matches('[data-port-details],[data-port-details-trigger]'))return;
  if(owner===el&&!tip.hidden){win.clearTimeout(hideTimer);return;}
  if(pendingOwner===el)return;
  hide();pendingOwner=el;
  showTimer=win.setTimeout(()=>{cancelShow();if(el.isConnected)show({target:el});},700);
 }
 const scheduleHide=()=>{win.clearTimeout(hideTimer);hideTimer=win.setTimeout(hide,220);};
 tip.addEventListener('pointerenter',()=>win.clearTimeout(hideTimer));tip.addEventListener('pointerleave',scheduleHide);
 doc.addEventListener('pointerover',scheduleShow);doc.addEventListener('focusin',scheduleShow);doc.addEventListener('pointerout',e=>{if(pendingOwner&&!pendingOwner.contains(e.relatedTarget))cancelShow();if(owner&&!owner.contains(e.relatedTarget)&&!tip.contains(e.relatedTarget))scheduleHide();});doc.addEventListener('focusout',e=>{if(pendingOwner&&!pendingOwner.contains(e.relatedTarget))cancelShow();if(!tip.contains(e.relatedTarget)&&!owner?.contains(e.relatedTarget))scheduleHide();});doc.addEventListener('pointerdown',e=>{if(!tip.contains(e.target))hide();});doc.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});doc.addEventListener('scroll',e=>{if(!tip.contains(e.target))hide();},true);win.addEventListener('blur',hide);win.addEventListener('resize',hide);
 }
 window.NetworkExplorerTooltips={install};install(window);
})();
