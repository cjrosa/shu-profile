/* Local authoritative A/MX DNS transported through the simulated network. */
(function(root){'use strict';function create({ip}){
 const name=value=>{const n=String(value).toLowerCase().replace(/\.$/,'');if(n.length>253||!n.split('.').every(l=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l)))throw Error('Enter a valid DNS name.');return n;};
 function address(value){const n=ip(value);if(n>>>24===0||n>>>24===127||n>>>24>=224)throw Error('Use a unicast DNS address.');return value;}
 const type=r=>r.type||'A',key=(q,t)=>t==='A'?q:t+':'+q;
 function validate(c){
  if(!c||typeof c.enabled!=='boolean'||!Array.isArray(c.records)||c.records.length>256)throw Error('Invalid DNS server settings.');
  const seen=new Set();for(const r of c.records){const q=name(r.name),t=type(r);if(!['A','MX'].includes(t))throw Error('Use A or MX records.');
   let k=q+':'+t;if(t==='A')address(r.address);else {if(!Number.isInteger(r.preference)||r.preference<0||r.preference>65535)throw Error('MX preference must be 0-65535.');if(r.exchange!=='.')name(r.exchange);else if(r.preference!==0)throw Error('Null MX must have preference 0.');k+=':'+r.preference+':'+(r.exchange==='.'?'.':name(r.exchange));}
   if(seen.has(k))throw Error('Duplicate DNS record.');seen.add(k);if(!Number.isInteger(r.ttl)||r.ttl<1||r.ttl>86400)throw Error('Use a DNS TTL from 1 to 86400 seconds.');
  }
  for(const r of c.records.filter(r=>type(r)==='MX'&&r.exchange==='.'))if(c.records.some(s=>s!==r&&type(s)==='MX'&&name(s.name)===name(r.name)))throw Error('Null MX cannot coexist with other MX records.');
 }
 function lookup(n,id,query,ping=false,useCache=true,continuation=null,qtype='A'){
  const d=n.device(id);if(d?.type!=='host'||!d.ip)throw Error('Configure the host address first.');query=name(query);if(!['A','MX'].includes(qtype))throw Error('Use A or MX queries.');
  if(n.queue.length&&!n.ospfOnlyWork()&&!continuation?.kind?.startsWith('mail')&&!continuation?.kind?.startsWith('echo-')&&!(continuation?.kind==='tcp-start'&&n.isDosActive()))throw Error('Finish the current exchange first.');
  n.age();if(!n.dnsCache[id]?.[key(query,qtype)]&&!d.dnsServerAddress)throw Error('Configure a DNS server address first.');
  n.enqueue({kind:'dns-start',device:id,query,ping,useCache,continuation,qtype});
 }
 function handle(n,e,d,p,emitIp,hostHop){
  const finish=(ok,message,records=[],rcode='NOERROR')=>{
   const pending=n.dnsPending[d.id];delete n.dnsPending[d.id];n.queue=n.queue.filter(q=>!(q.kind==='dns-timeout'&&q.device===d.id));
   n.results.push({device:d.id,dns:true,ok,message});const target=records[0]?.address;
   if(pending?.continuation)n.enqueue(ok?{...pending.continuation,device:d.id,target,dnsAnswers:records,dnsRcode:rcode}:{...pending.continuation,kind:pending.continuation.failureKind||'tcp-failed',device:d.id,message,dnsRcode:rcode});
   if(ok&&pending?.ping&&target)n.enqueue({kind:'start',device:d.id,target});
  };
  const send=f=>{if(f.dip===d.ip){n.enqueue({kind:f.dns==='Query'?'dns-application':'dns-response',device:d.id,frame:{...f,src:p.mac,dst:p.mac}});return;}const hop=hostHop(f.dip);if(hop)emitIp(p,hop,f);};
  if(e.kind==='dns-start'){
   const qtype=e.qtype||'A',cached=e.useCache&&n.dnsCache[d.id]?.[key(e.query,qtype)];
   n.dnsPending[d.id]={query:e.query,qtype,continuation:e.continuation,ping:e.ping,useCache:e.useCache,xid:d.id+':'+e.order,server:d.dnsServerAddress,port:49152+(e.order%16000)};
   if(cached){finish(true,e.query+' (DNS '+qtype+' cache)',cached.records||[{address:cached.address,ttl:cached.ttl}]);return {title:'Use cached DNS answer',notes:['The cached '+qtype+' record has not expired. No DNS query is sent.']};}
   const pending=n.dnsPending[d.id];n.enqueue({kind:'dns-timeout',device:d.id,xid:pending.xid},Math.max(40,n.devices.length*12));send({type:'IPv4',protocol:'UDP',ttl:64,dns:'Query',qtype,query:e.query,xid:pending.xid,sip:d.ip,dip:pending.server,sport:pending.port,dport:53});
   return {title:'Resolve '+e.query+' ('+qtype+')',notes:['Send a DNS '+qtype+' query to '+pending.server+' using UDP port 53.']};
  }
  if(e.kind==='dns-timeout'){if(n.dnsPending[d.id]?.xid===e.xid)finish(false,'DNS lookup timed out.',[],'TIMEOUT');return {title:'DNS lookup timed out',notes:['Check the DNS server, routes and interfaces.']};}
  const f=e.frame;
  if(e.kind==='dns-application'){
   if(!d.dnsServer?.enabled)return {title:'DNS service unavailable',notes:['The DNS application is disabled.']};
   const named=d.dnsServer.records.filter(r=>name(r.name)===f.query),records=named.filter(r=>type(r)===(f.qtype||'A')).map(r=>({...r,type:type(r),...(type(r)==='MX'?{exchange:r.exchange==='.'?'.':name(r.exchange)}:{})})).sort((a,b)=>(a.preference||0)-(b.preference||0));
   const rcode=named.length?'NOERROR':'NXDOMAIN';send({type:'IPv4',protocol:'UDP',ttl:64,dns:'Response',qtype:f.qtype||'A',query:f.query,xid:f.xid,sip:d.ip,dip:f.sip,sport:53,dport:f.sport,rcode,answers:records,answer:records[0]?.address,answerTtl:records[0]?.ttl});
   return {title:records.length?'DNS '+(f.qtype||'A')+' answer':named.length?'DNS: no records of requested type':'DNS name not found',notes:[records.length?records.map(r=>r.type==='MX'?r.preference+' '+r.exchange:r.address).join(', '):named.length?'NOERROR with no answers (NODATA).':'NXDOMAIN. This server does not recurse.']};
  }
  const pending=n.dnsPending[d.id];if(!pending||f.xid!==pending.xid||f.sip!==pending.server||f.query!==pending.query||(f.qtype||'A')!==pending.qtype||f.sport!==53||f.dport!==pending.port)return {title:'Ignore unrelated DNS response',notes:[]};
  const records=f.answers||(f.answer?[{type:'A',address:f.answer,ttl:f.answerTtl}]:[]);
  if(f.rcode==='NOERROR'&&(records.length||pending.qtype==='MX')){
   if(records.length){const ttl=Math.min(...records.map(r=>r.ttl));if(pending.qtype==='A')address(records[0].address);if(pending.useCache)(n.dnsCache[d.id]||(n.dnsCache[d.id]={}))[key(f.query,pending.qtype)]={address:records[0].address,records,ttl,expiresAt:Date.now()+ttl*1000};}
   finish(true,f.query+' -> '+(records.map(r=>r.type==='MX'?r.preference+' '+r.exchange:r.address).join(', ')||'NODATA'),records);
   return {title:'DNS answer received',notes:[records.length?'Return '+pending.qtype+' answers to the requesting application.':'Domain exists but has no MX record; SMTP may attempt implicit A fallback.']};
  }
  finish(false,f.query+': '+(f.rcode==='NOERROR'?'no A record (NODATA)':'name not found (NXDOMAIN)'),[],f.rcode==='NOERROR'?'NODATA':f.rcode);return {title:'DNS name not found',notes:['No usable '+pending.qtype+' answer.']};
 }
 return {name,address,validate,lookup,handle};}
 if(typeof module!=='undefined'&&module.exports)module.exports={create};else root.NetworkExplorerDNS={create};})(typeof globalThis!=='undefined'?globalThis:this);
