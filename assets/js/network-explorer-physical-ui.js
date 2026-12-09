(function(root){
  'use strict';
  const P=root.NetworkExplorerPhysical;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const glyph=medium=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(medium==='fiber'?'M3 12h18M7 5l4 7-4 7M13 5l4 7-4 7':'M3 8h4v8H3zM17 8h4v8h-4zM7 12h10M1 10h2m-2 4h2m18-4h2m-2 4h2')+'"/></svg>';
  const time=ms=>ms<1?(ms*1000).toLocaleString(undefined,{maximumFractionDigits:3})+' µs':ms.toLocaleString(undefined,{maximumFractionDigits:3})+' ms';
  const controlIcon=action=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+({Play:'m9 5 11 7-11 7Z',Pause:'M8 5v14M16 5v14',Replay:'M4 10a8 8 0 1 1 1 8M4 4v6h6'}[action])+'"/></svg><span>'+action+'</span>';
  const endpointIcon=(x,device)=>'<g class="physical-device-icon" transform="translate('+x+' 48) scale(.62)">'+(device?root.NetworkExplorerIcons.device(device):'')+'</g>';
  function cableArtwork(medium){
    const fiber=medium==='fiber';
    const plug=x=>'<g transform="translate('+x+' 47) scale(.55)">'+(fiber?
      '<rect x="-10" y="-6" width="20" height="12" rx="2" fill="#e8eef1" stroke="#70889a"/><rect x="-6" y="-5" width="12" height="10" rx="1" fill="#568bb5"/><path d="M-4-8h8v3h-8" fill="#b9d2e3" stroke="#70889a"/>':
      '<rect x="-11" y="-7" width="22" height="14" rx="3" fill="#eaf3f8" fill-opacity=".9" stroke="#65849b"/><path d="M-8-5h16" stroke="#fff" stroke-width="1.4"/><path d="M-7-3v6m4-6v6m4-6v6m4-6v6" stroke="#bb9850" stroke-width="1.5"/><path d="M-5-7v-3h10v3" fill="#d5e6ef" stroke="#7c9bae"/>')+'</g>';
    return '<g class="physical-cable-art" aria-label="'+(fiber?'Fiber cable with optical connectors':'Copper cable with RJ45 connectors')+'"><path d="M59 47H545" fill="none" stroke="'+(fiber?'#b69b46':'#517796')+'" stroke-width="7" stroke-linecap="round"/><path d="M59 46H545" fill="none" stroke="'+(fiber?'#e3c961':'#6089ae')+'" stroke-width="5" stroke-linecap="round"/><path d="M60 44.5H544" fill="none" stroke="'+(fiber?'#fff0aa':'#a5c3da')+'" stroke-width="1.5" stroke-linecap="round"/><path class="physical-cable-window" d="M140 43C154 43 154 33 170 33H426C442 33 442 43 458 43V51C442 51 442 61 426 61H170C154 61 154 51 140 51Z" fill="'+(fiber?'#f5fbff':'#edf3f7')+'" stroke="'+(fiber?'#cbb64c':'#7895b0')+'" stroke-width="1.5"/>'+plug(59)+plug(545)+'</g>';
  }
  function frameStrip(wire,receive=false,deviceName='',device){
    const field=f=>'<div class="frame-field physical-frame-field" data-start="'+f.start+'" data-length="'+f.length+'"><span>'+esc(f.name)+'</span>'+(['Payload','Padding'].includes(f.name)?'<code>'+f.length+' bytes</code>':/^\d+(?: \+ \d+)? B$/.test(f.value)?'':'<code>'+esc(f.value)+'</code>')+'<i class="physical-scan-window"></i></div>';
    const ethernet=['Destination','Source','802.1Q','Type'],outside=['Preamble / SFD','Padding','FCS'];
    const payload=wire.fields.filter(f=>(f.length||f.name==='Payload')&&!ethernet.includes(f.name)&&!outside.includes(f.name));
    return '<article class="frame-header-card physical-frame-strip '+(receive?'physical-receiving-frame':'physical-sending-frame')+'" aria-label="'+esc(deviceName)+(receive?' reconstructed frame':' transmitted frame')+'"><h4>'+(device?'<svg class="physical-header-device" viewBox="-42 -35 84 72" aria-hidden="true">'+root.NetworkExplorerIcons.device(device)+'</svg>':'')+esc(deviceName)+' <span>&middot; '+(receive?'Receive frame':'Send frame')+'</span></h4><div class="physical-wire-framing">'+wire.fields.filter(f=>f.name==='Preamble / SFD').map(field).join('')+'</div><div class="frame-layer-label">Ethernet II header</div><div class="ethernet-fields">'+wire.fields.filter(f=>ethernet.includes(f.name)).map(field).join('')+'</div><div class="frame-payload"><div class="frame-layer-label">'+(payload[0]?.name==='ARP'?'ARP message':'IPv4 packet')+'</div><div class="packet-fields">'+payload.map(field).join('')+'</div></div><div class="physical-wire-framing">'+wire.fields.filter(f=>f.length&&['Padding','FCS'].includes(f.name)).map(field).join('')+'</div></article>';
  }
  function diagram(c,alwaysVisible=false,n){
    const wire=c.wire, sender=n?.device(c.from)?.name||c.from||'Sender',receiver=n?.device(c.to)?.name||c.to||'Receiver';
    const content=wire?'<div class="physical-serializer '+esc(c.medium)+(c.reverse?' is-reverse':'')+'" data-wire="'+esc(JSON.stringify(wire))+'">'+
      frameStrip(wire,false,sender,n?.device(c.from))+
      '<svg class="physical-wire-view" viewBox="0 0 600 96" role="img" aria-label="Whole frame serialization"><path class="physical-frame-leader" d="'+(c.reverse?'M612 0V47H593M7 48H-12V96':'M-12 0V47H7M593 48H612V96')+'"/><text x="30" y="27" text-anchor="middle">'+esc(c.reverse?receiver:sender)+'</text><text x="570" y="27" text-anchor="middle">'+esc(c.reverse?sender:receiver)+'</text>'+endpointIcon(30,n?.device(c.reverse?c.to:c.from))+endpointIcon(570,n?.device(c.reverse?c.from:c.to))+cableArtwork(c.medium)+'<g class="physical-cable-bits" aria-hidden="true"></g><g class="physical-medium-signal"></g><g class="physical-wire-stream"><text x="300" y="76" text-anchor="middle" class="physical-wire-bits">1 0 1 0 1 0 1 0</text></g><text x="300" y="91" text-anchor="middle" class="physical-byte-caption"></text></svg>'+
      frameStrip(wire,true,receiver,n?.device(c.to))+
      '<div class="physical-playback"><button type="button" data-physical-play aria-label="Pause serialization">'+controlIcon('Pause')+'</button><input type="range" step="0.125" min="0" max="'+wire.bytes.length+'" value="0" aria-label="Frame serialization position"><output class="physical-byte-count"></output></div>'+
      '</div>':'<p class="hint">Send a frame to inspect serialization.</p>';
    return (alwaysVisible?'<div class="physical-transmission physical-transmission-inline">':'<details class="physical-transmission"><summary>'+glyph(c.medium)+'Examine physical transmission</summary>')+content+(alwaysVisible?'</div>':'</details>');
  }
  // Delegated controls survive Watch perspective cloning and detached windows.
  const playback=new WeakMap();
  function paint(el,state){
    const {wire}=state,total=wire.bytes.length,index=Math.min(Math.floor(state.position),total-1),done=state.position>=total;
    const field=wire.fields.find(f=>index>=f.start&&index<f.start+f.length);
    el.querySelectorAll('.physical-frame-field').forEach(e=>{
      const start=Number(e.dataset.start),length=Number(e.dataset.length),fraction=length?Math.max(0,Math.min(1,(state.position-start)/length)):(state.position>=start?1:0);
      e.style.setProperty('--sent',fraction*100+'%');e.classList.toggle('is-sent',fraction>=1);e.classList.toggle('is-scanning',!done&&index>=start&&index<start+length);
      e.querySelector('i').style.left=Math.min(96,fraction*100)+'%';
    });
    const generatedPayload=wire.bytes[index]===null&&field?.name==='Payload';
    // Stable illustrative payload bytes: replay and receive show the same bits.
    let payloadSeed=(index+1)^total;
    if(generatedPayload){payloadSeed=Math.imul(payloadSeed^0x9e3779b9,0x85ebca6b);payloadSeed=Math.imul(payloadSeed^(payloadSeed>>>13),0xc2b2ae35);payloadSeed^=payloadSeed>>>16;}
    const byte=generatedPayload?payloadSeed&255:wire.bytes[index];
    const bits=byte===null?Array(8).fill(null):byte.toString(2).padStart(8,'0').split('').reverse().map(Number);
    const phase=state.position-Math.floor(state.position),active=Math.min(7,Math.floor(phase*8)),reverse=el.classList.contains('is-reverse');
    const flow=el.querySelector('.physical-cable-bits');
    if(flow){
      const offset=(state.position/total*420)%14;
      flow.innerHTML=done?'':[[59,140],[458,545]].map(([start,end])=>
        Array.from({length:Math.ceil((end-start)/14)},(_,i)=>{
          const distance=i*14+offset;
          const x=reverse?end-distance:start+distance;
          return x>start&&x<end?'<circle cx="'+x.toFixed(2)+'" cy="47" r="2.2"/>':'';
        }).join('')).join('');
    }
    const xFor=i=>186+(reverse?7-i:i)*32;
    el.querySelector('.physical-wire-bits').innerHTML=done?'':bits.map((bit,i)=>'<tspan x="'+xFor(i)+'" class="'+(i<active?'is-past':i===active?'is-current':'')+'">'+(bit===null?'?':bit)+'</tspan>').join('');
    el.querySelector('.physical-byte-caption').textContent=done?'':field.name+' / byte '+(index-field.start+1)+(byte===null?' / unmodeled':' / 0x'+byte.toString(16).padStart(2,'0').toUpperCase())+(generatedPayload?' / simulated data':'');
    el.querySelector('input').value=state.position;
    el.querySelector('output').textContent=Math.min(total,Math.floor(state.position))+' / '+total+' B';
    const signal=el.querySelector('.physical-medium-signal');
    if(done)signal.innerHTML='';
    else {
      const guides=Array.from({length:9},(_,i)=>'<path class="physical-bit-guide" d="M'+(170+i*32)+' 35v38"/>').join('');
      const cursor=170+(reverse?1-phase:phase)*256;
      let waveform='';
      if(el.classList.contains('fiber'))waveform=bits.map((bit,i)=>'<ellipse class="physical-light-bit '+(bit===null?'is-unknown':bit?'is-one':'is-zero')+'" cx="'+xFor(i)+'" cy="47" rx="9" ry="6"/>').join('');
      else {
        const ordered=reverse?[...bits].reverse():bits;
        let path='';
        ordered.forEach((bit,i)=>{const y=bit===null?47:bit?38:56;path+=(i?'V':'M170 ')+y+'H'+(170+(i+1)*32);});
        waveform='<path class="physical-voltage-bit '+(byte===null?'is-unknown':'')+'" d="'+path+'"/>';
      }
      signal.innerHTML=guides+'<rect class="physical-bit-focus" x="'+(xFor(active)-16)+'" y="35" width="32" height="26"/>'+waveform+'<path class="physical-bit-cursor" d="M'+cursor+' 35v26"/>';
    }
    el.classList.toggle('is-playing',!done&&!state.paused);
    const button=el.querySelector('button'),action=done?'Replay':state.paused?'Play':'Pause';
    if(button.dataset.action!==action){button.innerHTML=controlIcon(action);button.dataset.action=action;button.setAttribute('aria-label',action+' serialization');button.title=action+' serialization';}
  }
  function getPlayback(el){
    if(!playback.has(el))playback.set(el,{wire:JSON.parse(el.dataset.wire),position:0,paused:root.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false});
    return playback.get(el);
  }
  const attached=new WeakSet();
  function attach(document){
    if(attached.has(document))return;attached.add(document);
    document.addEventListener('click',e=>{const button=e.target.closest('[data-physical-play]');if(!button)return;const el=button.closest('.physical-serializer'),state=getPlayback(el);if(state.position>=state.wire.bytes.length){state.position=0;state.paused=false;}else state.paused=!state.paused;paint(el,state);});
    document.addEventListener('input',e=>{if(!e.target.matches('.physical-playback input'))return;const el=e.target.closest('.physical-serializer'),state=getPlayback(el);state.position=Number(e.target.value);state.paused=true;paint(el,state);});
    const timer=root.setInterval(()=>{if(document.defaultView?.closed){root.clearInterval(timer);return;}document.querySelectorAll('.physical-serializer').forEach(el=>{if(!el.getClientRects().length||document.hidden||el.closest('.physical-evidence-disclosure:not([open])'))return;const state=getPlayback(el);paint(el,state);if(!state.paused)state.position=Math.min(state.wire.bytes.length,state.position+state.wire.bytes.length/100);});},40);
  }
  function metrics(t){return '<dl class="physical-metrics"><div><dt>Serialization</dt><dd>'+time(t.serializationMs)+'</dd></div><div><dt>Propagation</dt><dd>'+time(t.propagationMs)+'</dd></div>'+(t.queueMs!==undefined?'<div><dt>Waiting for link</dt><dd>'+time(t.queueMs)+'</dd></div>':'')+'</dl>';}
  function evidence(t,n,label){
    const timing=t.blocked?'':'<div class="physical-timing-line"><span>'+esc(t.medium)+' &middot; '+esc(t.rateMbps)+' Mb/s &middot; '+esc(t.lengthM)+' m</span><span>'+esc(t.frameBytes)+' B + 8 B preamble/SFD</span><span>Serialize <b>'+time(t.serializationMs)+'</b></span><span>Propagate <b>'+time(t.propagationMs)+'</b></span><span>Queue <b>'+time(t.queueMs||0)+'</b></span></div>';
    return '<section class="physical-evidence"><details class="physical-evidence-disclosure" open><summary class="physical-evidence-heading"><svg class="physical-evidence-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg><h3>'+glyph(t.medium)+esc(label)+'</h3>'+timing+'</summary>'+(t.blocked?'<p class="decision">'+esc(t.reason)+'</p>':diagram(t,true,n))+'</details></section>';
  }
  function watch(n,r){return (r.physical?evidence(r.physical,n,'Received frame'):'')+(r.physicalSent||[]).map(t=>evidence({...t,reverse:!!r.physical&&t.from===r.physical.to&&t.to===r.physical.from},n,t.blocked?'Link unavailable':'Outgoing frame')).join('');}
  function mount(container,n,l,{styleSelect,change}){
    if(l.medium==='wifi')return;
    const c=P.config(l),state=n.linkStatus(l),section=document.createElement('section');
    section.className='physical-inspector';
    const last=n.physicalLast[l.id],t=last||P.timing(c,1518);
    section.innerHTML='<h3 class="inspector-section-heading">'+glyph(c.medium)+'Physical layer</h3><p class="physical-link-status '+(state.up?'is-up':'is-down')+'"><span aria-hidden="true"></span>'+esc(state.reason)+'</p><label>Medium<select id="physical-medium">'+Object.entries(P.profiles).map(([k,p])=>'<option value="'+k+'" '+(k===c.medium?'selected':'')+'>'+p.label+'</option>').join('')+'</select></label><label>Link rate<select id="physical-rate">'+P.profiles[c.medium].rates.map(rate=>'<option value="'+rate+'" '+(rate===c.rateMbps?'selected':'')+'>'+rate.toLocaleString()+' Mb/s</option>').join('')+'</select></label><label for="physical-length">Cable length (m)</label><input id="physical-length" type="number" min="1" max="100000" step="1" value="'+c.lengthM+'"><p class="hint">Profile reach: '+P.profiles[c.medium].maxLength.toLocaleString()+' m. Beyond this reach the link is down. Moving devices does not change length.</p><h3 class="inspector-section-heading">'+(last?'Last transmission':'Reference frame: 1,518 bytes')+'</h3>'+metrics(t)+(last?'<p class="hint">'+esc(last.frameBytes)+' modeled frame bytes. Send traffic again after changing properties.</p>':'<p class="hint">Reference calculation only; actual traffic uses its modeled frame size.</p>')+diagram({...c,...t,from:last?.from||l.a,to:last?.to||l.b},false,n)+'<p class="hint">Full duplex, compatible interfaces assumed. Both media use an approximate signal speed of 200,000 km/s. Fiber supports greater reach, not inherently faster propagation. Noise and negotiation are not modeled.</p><p class="hint">Wire delays affect the event queue at 1 ms per tick, in addition to the existing 1-tick processing budget. Protocol timers and total latency remain illustrative.</p>';
    container.append(section);
    section.querySelector('#physical-medium').onchange=e=>change(()=>{const medium=e.target.value; n.configurePhysical(l.id,{...c,medium,rateMbps:P.profiles[medium].rates.includes(c.rateMbps)?c.rateMbps:1000});});
    section.querySelector('#physical-rate').onchange=e=>change(()=>n.configurePhysical(l.id,{...c,rateMbps:Number(e.target.value)}));
    section.querySelector('#physical-length').onchange=e=>change(()=>n.configurePhysical(l.id,{...c,lengthM:Number(e.target.value)}));
    styleSelect('physical-medium','Medium',glyph);styleSelect('physical-rate','Link rate',()=>glyph(c.medium));
  }
  if(typeof document!=='undefined')attach(document);
  root.NetworkExplorerPhysicalUI={glyph,mount,watch,attach};
})(globalThis);
