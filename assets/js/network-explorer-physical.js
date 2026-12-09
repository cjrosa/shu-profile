/* Wired Layer 1. One millisecond of wire time maps to one simulation tick;
 * existing device/protocol processing remains illustrative, not wall-clock time. */
(function(root){
  'use strict';
  const defaults={medium:'copper',rateMbps:1000,lengthM:10};
  const profiles={copper:{label:'Copper (Cat 5e/6)',speed:200000000,maxLength:100,rates:[10,100,1000]},fiber:{label:'Fiber (single-mode)',speed:200000000,maxLength:10000,rates:[100,1000,10000]}};
  const clone=x=>JSON.parse(JSON.stringify(x));
  function config(link){return {...defaults,...link.physical};}
  function validate(c){
    if(!c||typeof c!=='object'||Array.isArray(c)||!profiles[c.medium]||!profiles[c.medium].rates.includes(c.rateMbps)||!Number.isFinite(c.lengthM)||c.lengthM<1||c.lengthM>100000)throw Error('Choose a supported medium/rate and a cable length from 1 to 100,000 m.');
  }
  function status(n,l){
    if(!l)return {up:false,reason:'No cable'};
    if(!l.enabled)return {up:false,reason:'Disconnected'};
    if([[l.a,l.ap],[l.b,l.bp]].some(([id,p])=>!n.device(id)?.ports.find(q=>q.id===p)?.enabled))return {up:false,reason:'Interface disabled'};
    if(l.medium==='wifi')return {up:n.wifiStatus([n.device(l.a),n.device(l.b)].find(d=>d.wifi)?.id)==='Associated',reason:'Wireless association'};
    const c=config(l);
    if(c.lengthM>profiles[c.medium].maxLength)return {up:false,reason:'Beyond '+profiles[c.medium].maxLength.toLocaleString()+' m profile reach'};
    return {up:true,reason:'Link up'};
  }
  // Estimate the bytes represented by a teaching frame, never stringify internal
  // operation IDs or private TLS state. Large modeled payloads remain unsegmented.
  function payloadBytes(f){
    if(f.type==='ARP')return 0;
    const bytes=s=>new TextEncoder().encode(String(s)).length;
    const payload=Number.isFinite(f.length)&&f.length>=0?f.length:f.raw?bytes(f.raw):f.data?bytes(f.data):f.dhcp?300:f.dns?80:f.ospf?64:f.icmp?32:0;
    return payload;
  }
  function frameBytes(f){
    if(f.type==='ARP')return 64;
    return Math.max(64,14+(f.vlanTag!==undefined?4:0)+20+(f.protocol==='TCP'?20:8)+payloadBytes(f)+4);
  }
  function timing(c,bytes=64){return {frameBytes:bytes,serializationMs:(bytes+8)*8/(c.rateMbps*1000),propagationMs:c.lengthM/profiles[c.medium].speed*1000,ifgMs:96/(c.rateMbps*1000)};}
  function headerSample(f){
    const hex=/^[0-9a-f]{2}(?=:)/i.exec(f.dst||'')?.[0];
    return hex?{field:'Destination MAC, byte 1',hex:hex.toUpperCase(),bits:parseInt(hex,16).toString(2).padStart(8,'0').split('').reverse().join('')}:null;
  }
  // null preserves unmodeled byte positions rather than inventing wire values.
  function serializeFrame(f){
    const bytes=[],fields=[];
    const num=(v,n)=>Number.isFinite(v)?Array.from({length:n},(_,i)=>Math.floor(v/2**(8*(n-i-1)))&255):Array(n).fill(null);
    const mac=v=>/^(?:[a-f\d]{2}:){5}[a-f\d]{2}$/i.test(v||'')?v.split(':').map(x=>parseInt(x,16)):Array(6).fill(null);
    const ip=v=>/^(?:\d+\.){3}\d+$/.test(v||'')?v.split('.').map(Number):Array(4).fill(null);
    const add=(name,data,value)=>{fields.push({name,start:bytes.length,length:data.length,value:String(value??'')});bytes.push(...data);};
    add('Preamble / SFD',[85,85,85,85,85,85,85,213],'7 + 1 B');
    add('Destination',mac(f.dst),f.dst);add('Source',mac(f.src),f.src);
    if(f.vlanTag!==undefined)add('802.1Q',[129,0,...num(f.vlanTag,2)],f.vlanTag);
    add('Type',f.type==='ARP'?[8,6]:[8,0],f.type==='ARP'?'0x0806':'0x0800');
    if(f.type==='ARP'){
      add('ARP',[0,1,8,0,6,4,0,/request/i.test(f.op||'')?1:2,...mac(f.sha||f.src),...ip(f.sip),...mac(f.tha),...ip(f.tip)],f.sip+' → '+f.tip);
    }else{
      const proto=f.protocol==='TCP'?6:f.protocol==='UDP'?17:f.protocol==='OSPF'?89:1;
      add('IPv4',[69,null,...num(20+(f.protocol==='TCP'?20:8)+payloadBytes(f),2),null,null,null,null,f.ttl??64,proto,null,null,...ip(f.sip),...ip(f.dip)],f.sip+' → '+f.dip);
      if(proto===6){
        const flags=String(f.flags||'').split(/[ ,|]+/).reduce((v,k)=>v|({FIN:1,SYN:2,RST:4,PSH:8,ACK:16,URG:32}[k]||0),0);
        add('TCP',[...num(f.sport,2),...num(f.dport,2),...num(f.seq,4),...num(f.ack,4),80,flags,...num(f.window,2),null,null,null,null],f.sport+' → '+f.dport+' '+(f.flags||''));
      }else if(proto===17)add('UDP',[...num(f.sport,2),...num(f.dport,2),...num(8+payloadBytes(f),2),null,null],f.sport+' → '+f.dport);
      else add(proto===1?'ICMP':'Protocol header',proto===1?[({'Echo Request':8,'Echo Reply':0,'Time Exceeded':11,'Destination Unreachable':3})[f.icmp]??null,f.code??0,null,null,null,null,null,null]:Array(8).fill(null),f.icmp||f.protocol);
    }
    const remaining=Math.max(0,frameBytes(f)+8-4-bytes.length);
    // Never stringify protocol objects or private TLS / operation metadata.
    const text=!f.tls?(typeof f.raw==='string'?f.raw:typeof f.data==='string'?f.data:''):'';
    const raw=Array.from(new TextEncoder().encode(text));
    const payload=payloadBytes(f);
    if(f.type!=='ARP')add('Payload',Array.from({length:payload},(_,i)=>raw[i]??null),payload+' B');
    const padding=Math.max(0,remaining-payload);
    if(padding)add('Padding',Array(padding).fill(null),padding+' B');
    add('FCS',Array(4).fill(null),'4 B');
    return {bytes,fields};
  }
  function install(Network){
    const P=Network.prototype,base={};
    for(const k of ['reset','load','transmit','next','completeProbe'])base[k]=P[k];
    P.reset=function(){base.reset.call(this);this.physicalBusy={};this.physicalLast={};};
    P.linkStatus=function(l){return status(this,l);};
    P.completeProbe=function(id,result){
      const started=this.pending[id]?.started;
      return base.completeProbe.call(this,id,{...result,...(Number.isFinite(started)?{exchangeTicks:this.clock-started}:{})});
    };
    P.configurePhysical=function(id,c){
      const l=this.links.find(l=>l.id===id);if(!l||l.medium==='wifi')throw Error('Select a wired connection.');
      validate(c);l.physical={medium:c.medium,rateMbps:c.rateMbps,lengthM:c.lengthM};
      this.physicalBusy={};this.physicalLast={};
    };
    P.load=function(data){
      for(const l of data?.links||[])if(l.physical!==undefined){if(l.medium==='wifi')throw Error('Wireless links cannot have cable properties.');validate(l.physical);}
      base.load.call(this,data);
      for(const l of this.links){const saved=data.links.find(x=>x.id===l.id);if(saved.physical)l.physical=clone(saved.physical);}
    };
    P.transmit=function(d,port,frame){
      const p=d.ports.find(p=>p.id===port),wirePort=p?.parentPort||port;
      const l=this.links.find(l=>(l.a===d.id&&l.ap===wirePort)||(l.b===d.id&&l.bp===wirePort));
      if(l?.medium==='wifi')return base.transmit.call(this,d,port,frame);
      const state=status(this,l);
      if(!state.up||!this.interfaceEnabled(d,p)){
        if(l)this._physicalSent?.push({link:l.id,from:d.id,to:l.a===d.id?l.b:l.a,port:wirePort,...config(l),blocked:true,reason:state.reason});
        return;
      }
      const first=this.sequence;
      base.transmit.call(this,d,port,frame);
      const event=this.queue.find(e=>e.order>=first&&e.kind==='receive'&&e.link===l.id);
      if(!event)return;
      const c=config(l),t=timing(c,frameBytes(event.frame)),key=l.id+':'+d.id;
      // Full duplex: opposite directions have independent serializers. Keep the
      // existing one-tick processing budget, then add physical wire time.
      const ready=this.clock+1,start=Math.max(ready,this.physicalBusy[key]||0),queueMs=start-ready;
      const details={link:l.id,from:d.id,to:event.device,port:wirePort,sample:headerSample(event.frame),wire:serializeFrame(event.frame),transport:['TCP','UDP'].includes(event.frame.protocol)?{protocol:event.frame.protocol,sport:event.frame.sport,dport:event.frame.dport,flags:event.frame.flags,seq:event.frame.seq,ack:event.frame.ack,window:event.frame.window}:null,frameLabel:frame.type==='ARP'?'ARP '+(frame.op||''):frame.icmp?'ICMP '+frame.icmp:frame.protocol||frame.type,...c,...t,queueMs,start,end:start+t.serializationMs+t.propagationMs};
      this.physicalBusy[key]=start+t.serializationMs+t.ifgMs;
      event.time=details.end;event.physical=clone(details);
      this.queue.sort((a,b)=>a.time-b.time||a.order-b.order);
      this.physicalLast[l.id]=clone(details);this._physicalSent?.push(details);
    };
    P.next=function(){
      this._physicalSent=[];
      const r=base.next.call(this);
      if(r&&this._physicalSent.length)r.physicalSent=clone(this._physicalSent);
      delete this._physicalSent;
      return r;
    };
  }
  const api={defaults,profiles,config,validate,status,frameBytes,timing,headerSample,serializeFrame,install};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NetworkExplorerPhysical=api;
})(globalThis);
