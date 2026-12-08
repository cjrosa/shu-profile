/* Bounded SMTP/IMAP teaching state machines. All peer communication is TCP traffic.
 * Ordered segments, no retransmission/congestion control; plaintext, no real sockets. */
(function(root){
 'use strict';
 const copy=x=>JSON.parse(JSON.stringify(x)),bytes=s=>new TextEncoder().encode(s).length;
 const domain=s=>typeof s==='string'&&s.length<=253&&s.split('.').every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(x));
 const email=s=>typeof s==='string'&&s.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+$/i.test(s)&&domain(s.split('@')[1]);
 const validText=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\r\n\x00]/.test(s);
 const defaults=type=>type==='mailserver'?{enabled:true,domain:'example.test',deliveryMode:'immediate',smtpPort:25,submissionPort:587,imapPort:143,users:[{name:'student',password:'demo'}]}:{enabled:true,address:'student@example.test',username:'student',password:'demo',smtpHost:'mail.example.test',smtpPort:587,imapHost:'mail.example.test',imapPort:143};
 function validate(c,type){
  if(!c||typeof c.enabled!=='boolean')throw Error('Invalid email application settings.');
  for(const k of type==='mailserver'?['smtpPort','submissionPort','imapPort']:['smtpPort','imapPort'])if(!Number.isInteger(c[k])||c[k]<1||c[k]>65535)throw Error('Use TCP ports 1-65535.');
  if(type==='mailserver'){
   if(c.deliveryMode!==undefined&&!['random','immediate','manual'].includes(c.deliveryMode))throw Error('Choose Random, Immediate or Manual delivery.');
   if(!domain(c.domain)||!Array.isArray(c.users)||!c.users.length||c.users.length>32)throw Error('Set a domain and 1-32 accounts.');
   if(new Set([c.smtpPort,c.submissionPort,c.imapPort]).size!==3)throw Error('SMTP relay, submission and IMAP need different ports.');
   const seen=new Set();for(const u of c.users){if(!/^[a-z0-9._-]{1,64}$/i.test(u.name)||!validText(u.password,80)||!u.password||seen.has(u.name.toLowerCase()))throw Error('Use unique account names and nonempty passwords (up to 80 characters).');seen.add(u.name.toLowerCase());}
  }else if(type!=='mailclient'||!email(c.address)||!validText(c.username,64)||!c.username||!validText(c.password,80)||!c.password||![c.smtpHost,c.imapHost].every(domain))throw Error('Configure an email address, account, password and server hostnames or IPv4 addresses.');
 }
 function init(n){n.mailStore||={};n.mailJobs||={};n.mailConnections||={};n.mailViews||={};n.mailSerial||=0;}
 function reset(n){init(n);for(const j of Object.values(n.mailJobs))if(!j.done){j.done=true;j.status='Cancelled by network reset';}n.mailConnections={};for(const v of Object.values(n.mailViews))if(v.busy){v.busy=false;v.status='Cancelled by network reset';}}
 function configure(n,id,c,type){const d=n.device(id);if(d?.type!=='host')throw Error('Select a host.');validate(c,type);if(n.queue.length&&!n.ospfOnlyWork())throw Error('Finish the current exchange first.');
  if(type==='mailserver'&&d.webServer?.enabled&&[c.smtpPort,c.submissionPort,c.imapPort].includes(d.webServer.port))throw Error('Email and Web Server cannot share a listening port.');
  const held=Object.values(n.mailJobs||{}).filter(j=>j.held&&!j.done).map(copy);d[type+'Server']=copy(c);n.reset();for(const j of held)n.mailJobs[j.id]=j;
 }
 function mailbox(n,id,user){init(n);return (n.mailStore[id]||={})[user.toLowerCase()]||((n.mailStore[id])[user.toLowerCase()]=[]);}
 function clear(n,id){if(n.queue.length&&!n.ospfOnlyWork())throw Error('Finish the current exchange first.');delete n.mailStore[id];n.mailViews={};}
 function start(n,id,action,message){init(n);const d=n.device(id),c=d?.mailclientServer;if(!d?.ip||!c?.enabled)throw Error('Install and enable Email Client on a configured host.');validate(c,'mailclient');if(n.queue.length&&!n.ospfOnlyWork())throw Error('Finish the current exchange first.');
  if(!['send','refresh','read','delete'].includes(action))throw Error('Unknown email action.');
  if(action==='send'&&(!message||!email(message.to)||!validText(message.subject,160)||typeof message.body!=='string'||bytes(message.body)>8000||message.body.includes('\x00')))throw Error('Use one recipient, a subject up to 160 characters, and a plain-text body up to 8000 UTF-8 bytes.');
  if(['read','delete'].includes(action)&&(!Number.isInteger(message?.uid)||message.uid<1))throw Error('Select an Inbox message.');
  const job='mail'+(++n.mailSerial),j=n.mailJobs[job]={id:job,owner:id,action,protocol:action==='send'?'SMTP':'IMAP',config:copy(c),message:action==='send'?{id:job,from:c.address.toLowerCase(),to:message.to.toLowerCase(),subject:message.subject,body:message.body}:undefined,uid:message?.uid,status:'Connecting',done:false};
  n.mailViews[id]={...(n.mailViews[id]||{inbox:[]}),busy:true,status:'Connecting to '+(action==='send'?c.smtpHost:c.imapHost)};
  n.enqueue({kind:'mailclient-application',device:id,action:'start',job:j.id});
 }
 function deliver(n,id,jobId){init(n);const j=n.mailJobs[jobId];if(!j||j.owner!==id||j.done||!j.held)throw Error('Select a queued message.');if(!n.device(id)?.mailserverServer?.enabled)throw Error('Enable the Email Server before delivery.');j.held=false;j.remaining=0;j.status='Starting delivery';n.enqueue({kind:'mailserver-application',device:id,action:'relay',job:j.id});}
 function advance(n,seconds){init(n);let changed=false;for(const j of Object.values(n.mailJobs)){if(j.done||!j.held||j.deliveryMode!=='random'||!n.device(j.owner)?.mailserverServer?.enabled)continue;j.remaining=Math.max(0,j.remaining-seconds);changed=true;if(j.remaining===0)deliver(n,j.owner,j.id);}return changed;}
 function finish(n,j,ok,message){if(!j||j.done)return;j.done=true;j.status=message;n.results.push({device:j.owner,mail:true,ok,message});if(j.action!=='relay'){const v=n.mailViews[j.owner]||={inbox:[]};v.busy=false;v.status=message;}n.queue=n.queue.filter(e=>!(e.kind==='mail-timeout'&&e.job===j.id));}
 function resolve(n,j,host,action='connect'){
  const event={kind:j.action==='relay'?'mailserver-application':'mailclient-application',device:j.owner,action,job:j.id,failureKind:'mail-failed'};
  if(/^\d+\.\d+\.\d+\.\d+$/.test(host)){const parts=host.split('.').map(Number);if(parts.some(v=>v>255)||parts[0]===0||parts[0]===127||parts[0]>=224){fail(n,j,'Invalid server IPv4 address.');return;}n.enqueue({...event,target:host});}
  else try{n.lookupDns(j.owner,host,false,true,event);}catch(err){fail(n,j,err.message);}
 }
 function fail(n,j,message,temporary=false){
  if(!j||j.done)return;
  n.queue=n.queue.filter(e=>!(e.kind==='mail-timeout'&&e.job===j.id));
  if(j.action==='relay'&&j.mx?.length){j.status='Trying next MX: '+message;n.enqueue({kind:'mailserver-application',device:j.owner,action:'next-mx',job:j.id});return;}
  if(j.action==='relay'&&temporary&&!j.retried){j.retried=true;j.status='Queued for one retry';n.enqueue({kind:'mailserver-application',device:j.owner,action:'retry',job:j.id},30);return;}
  finish(n,j,false,(j.action==='relay'?'Delivery failed: ':'Email failed: ')+message);
 }
 function handle(n,e,d,p,emitIp,hostHop){
  init(n);const f=e.frame,j=n.mailJobs[e.job];let title='',notes=[];
  const send=f=>{if(f.dip===d.ip)n.enqueue({kind:'receive',device:d.id,ingress:p.id,frame:{...f,src:p.mac,dst:p.mac}});else{const hop=hostHop(f.dip);if(hop)emitIp(p,hop,f);}};
  const connection=e.connection||f?.connection,port=e.localPort??f?.dport,k=d.id+':'+connection+':'+port;let c=n.mailConnections[k];
  const segment=(flags,extra={})=>{const packet={type:'IPv4',protocol:'TCP',ttl:64,connection:c.id,sip:d.ip,dip:c.peer,sport:c.localPort,dport:c.remotePort,flags,seq:c.snd,ack:flags.includes('ACK')?c.rcv:0,length:0,...extra};c.snd+=(packet.length||0)+(flags.includes('SYN')||flags.includes('FIN')?1:0);send(packet);};
  const application=(scope,action,extra={})=>n.enqueue({kind:scope+'-application',device:d.id,connection:c?.id,localPort:c?.localPort,job:c?.job,action,...extra});
  const transmit=(data,raw)=>{segment('PSH ACK',{mail:c.protocol,mailData:data,raw,length:bytes(raw)});};
  const reply=(code,text,extra={})=>{
   let raw=code+' '+text+'\r\n';
   if(c.protocol==='IMAP'){
    const quoted=value=>JSON.stringify(String(value)),addr=value=>{const [user,host]=value.split('@');return '((NIL NIL '+quoted(user)+' '+quoted(host)+'))';};
    let data=extra.expunged?'* '+extra.expunged+' EXPUNGE\r\n':'';
    if(c.request==='SELECT'&&code<400)data='* '+mailbox(n,d.id,c.user).length+' EXISTS\r\n* FLAGS (\\Seen \\Deleted)\r\n';
    for(const message of extra.messages||[]){
     const index=mailbox(n,d.id,c.user).findIndex(x=>x.uid===message.uid)+1,flags=[message.seen?'\\Seen':'',message.deleted?'\\Deleted':''].filter(Boolean).join(' ');
     const content='From: '+message.from+'\r\nTo: '+message.to+'\r\nSubject: '+message.subject+'\r\n\r\n'+(message.body||'').replace(/\r?\n/g,'\r\n');
     const fields=c.request==='FETCH'?'BODY[] {'+bytes(content)+'}\r\n'+content:'ENVELOPE (NIL '+quoted(message.subject)+' '+addr(message.from)+' '+addr(message.from)+' '+addr(message.from)+' '+addr(message.to)+' NIL NIL NIL '+quoted('<'+message.id+'@simulator>')+')';
     data+='* '+index+' FETCH (UID '+message.uid+' FLAGS ('+flags+') '+fields+')\r\n';
    }
    raw=data+(extra.tag||c.tag||'*')+' '+(code>=400?'NO':'OK')+' '+text+'\r\n';
   }
   transmit({reply:true,code,text,...extra},raw);
  };
  const command=(cmd,extra={})=>{c.command=cmd;const tag='A'+(++c.tagNumber|| (c.tagNumber=1));let raw=cmd;
   if(c.protocol==='SMTP'){
    if(cmd==='EHLO')raw+=' '+d.name.replace(/\s+/g,'-');
    if(cmd==='AUTH')raw='AUTH PLAIN '+btoa(Array.from(new TextEncoder().encode('\x00'+extra.username+'\x00'+extra.password),b=>String.fromCharCode(b)).join(''));
    if(cmd==='MAIL')raw='MAIL FROM:<'+extra.from+'>';
    if(cmd==='RCPT')raw='RCPT TO:<'+extra.to+'>';
    if(cmd==='CONTENT')raw='From: '+extra.message.from+'\r\nTo: '+extra.message.to+'\r\nSubject: '+extra.message.subject+'\r\nMessage-ID: <'+extra.message.id+'@simulator>\r\n\r\n'+extra.message.body.replace(/\r?\n/g,'\r\n').replace(/(^|\r\n)\./g,'$1..')+'\r\n.';
   }else {if(cmd==='LOGIN')raw+=' '+JSON.stringify(extra.username)+' '+JSON.stringify(extra.password);if(cmd==='SELECT')raw+=' INBOX';if(cmd==='FETCH')raw='UID FETCH '+extra.uid+' (BODY[] FLAGS)';if(cmd==='LIST')raw='UID FETCH 1:* (ENVELOPE FLAGS)';if(cmd==='STORE')raw='UID STORE '+extra.uid+' +FLAGS.SILENT (\\Deleted)';if(cmd==='EXPUNGE')raw='UID EXPUNGE '+extra.uid;raw=tag+' '+raw;}
   transmit({command:cmd,tag,...extra},raw+'\r\n');
  };
  if(e.kind==='mail-failed'){fail(n,j,e.message||'DNS resolution failed.');return {title:'Mail name resolution failed',notes:[e.message||'No usable DNS answer.']};}
  if(e.kind==='mail-timeout'){
   if(j&&!j.done){for(const [key,v] of Object.entries(n.mailConnections))if(v.id===e.connection)delete n.mailConnections[key];fail(n,j,'Connection timed out; check routes, firewall and service.',true);}
   return {title:'Mail connection timeout',notes:['The teaching TCP model does not retransmit segments. Delivery may be uncertain if the final SMTP response was lost.']};
  }
  if(e.action==='start'){
   resolve(n,j,j.protocol==='SMTP'?j.config.smtpHost:j.config.imapHost);return {title:j.protocol==='SMTP'?'Submit email using configured SMTP server':'Open configured IMAP mailbox',notes:['Clients use configured servers; only the sending mail server queries the recipient domain MX.']};
  }
  if(e.action==='relay'){
   try{n.lookupDns(d.id,j.message.to.split('@')[1],false,true,{kind:'mailserver-application',action:'mx',job:j.id,failureKind:'mail-failed'},'MX');}catch(err){fail(n,j,err.message);}
   return {title:'Resolve recipient domain MX',notes:['Find the receiving mail exchanger for '+j.message.to.split('@')[1]+'.']};
  }
  if(e.action==='mx'){
   const answers=e.dnsAnswers||[];if(answers.some(r=>r.exchange==='.'))finish(n,j,false,'Delivery failed: recipient domain publishes null MX (does not accept email).');
   else {j.mx=answers.length?answers.slice().sort((a,b)=>a.preference-b.preference).slice(0,8):[{preference:0,exchange:j.message.to.split('@')[1]}];n.enqueue({kind:'mailserver-application',device:d.id,action:'next-mx',job:j.id});}
   return {title:'Choose MX by preference',notes:[answers.length?answers.map(r=>r.preference+' '+r.exchange).join('\n'):'No MX: use implicit A fallback for the existing domain.','Lower MX preference is attempted first; up to eight candidates. Null MX forbids fallback.']};
  }
  if(e.action==='next-mx'||e.action==='retry'){
   if(e.action==='next-mx')j.exchange=j.mx.shift().exchange;
   resolve(n,j,j.exchange);return {title:'Resolve mail exchanger address',notes:[j.exchange+' needs an A record before SMTP can connect.']};
  }
  if(e.action==='connect'){
   if(!j||j.done)return {title:'Ignore completed mail connection',notes:[]};
   const id=d.id+':mail:'+j.id+':'+e.order,localPort=49152+e.order%16000,remotePort=j.action==='relay'?25:j.protocol==='SMTP'?j.config.smtpPort:j.config.imapPort;
   c=n.mailConnections[d.id+':'+id+':'+localPort]={id,job:j.id,client:true,protocol:j.protocol,peer:e.target,localPort,remotePort,snd:1000,rcv:0,state:'SYN-SENT',tagNumber:0};
   n.enqueue({kind:'mail-timeout',device:d.id,job:j.id,connection:id},Math.max(600,n.devices.length*100));segment('SYN');return {title:'Open TCP connection',notes:['Send SYN to '+e.target+':'+remotePort+'.']};
  }
  if(f?.flags==='SYN'&&!c){
   const config=d.mailserverServer,protocol=config?.enabled&&f.dport===config.imapPort?'IMAP':config?.enabled&&[config.smtpPort,config.submissionPort].includes(f.dport)?'SMTP':null;
   if(!protocol){send({type:'IPv4',protocol:'TCP',ttl:64,connection:f.connection,sip:d.ip,dip:f.sip,sport:f.dport,dport:f.sport,flags:'RST ACK',seq:0,ack:f.seq+1,length:0});return {title:'Email service port closed',notes:['No email listener is enabled on TCP '+f.dport+'.']};}
   c=n.mailConnections[k]={id:f.connection,client:false,protocol,peer:f.sip,localPort:f.dport,remotePort:f.sport,snd:5000,rcv:f.seq+1,state:'SYN-RECEIVED',submission:f.dport===config.submissionPort};segment('SYN ACK');return {title:'Accept email TCP connection',notes:['Return SYN-ACK.']};
  }
  if(!c)return {title:'Ignore unrelated mail segment',notes:[]};
  if(f&&(f.sip!==c.peer||f.sport!==c.remotePort||f.dport!==c.localPort))return {title:'Ignore mismatched mail connection',notes:[]};
  if(f?.flags?.includes('RST')){fail(n,n.mailJobs[c.job],'Email service refused the connection.',true);delete n.mailConnections[k];return {title:'Email connection refused',notes:['The peer returned TCP RST.']};}
  if(c.state==='SYN-SENT'&&f?.flags==='SYN ACK'&&f.ack===c.snd){c.rcv=f.seq+1;c.state='ESTABLISHED';segment('ACK');return {title:'Complete email TCP handshake',notes:['Wait for the server greeting.']};}
  if(c.state==='SYN-RECEIVED'&&f?.flags==='ACK'&&f.ack===c.snd){c.state='ESTABLISHED';application('mailserver','greet');return {title:'Email TCP connection established',notes:['Deliver the connection to '+c.protocol+'.']};}
  if(f?.flags?.includes('FIN')&&f.seq===c.rcv){c.rcv++;if(c.state!=='FIN-WAIT'){segment('FIN ACK');c.state='LAST-ACK';}else {segment('ACK');delete n.mailConnections[k];}return {title:'Close email TCP connection',notes:['Acknowledge FIN and close cleanly.']};}
  if(f?.flags==='ACK'&&c.state==='LAST-ACK'&&f.ack===c.snd){delete n.mailConnections[k];return {title:'Email connection closed',notes:[]};}
  if(f?.mail&&e.kind==='receive'){
   if(f.seq!==c.rcv||f.ack>c.snd||c.state!=='ESTABLISHED')return {title:'Ignore out-of-order mail data',notes:['No application mutation occurs.']};
   // Every supported mail request/reply immediately produces data or FIN.
   // That segment acknowledges these bytes; do not also emit a standalone ACK.
   c.rcv+=f.length;application(c.client?(n.mailJobs[c.job]?.action==='relay'?'mailserver':'mailclient'):'mailserver','process',{frame:copy(f)});return {title:'Deliver '+c.protocol+' data to email application',notes:['The next application response carries the TCP acknowledgment. Application processing remains a separate Watch point.']};
  }
  if(e.action==='greet'){reply(c.protocol==='SMTP'?220:200,c.protocol==='SMTP'?'Mail service ready':'[CAPABILITY IMAP4rev1 UIDPLUS] ready');return {title:c.protocol+' server greeting',notes:['Plaintext teaching transport. Use demonstration credentials only.']};}
  if(e.action!=='process')return {title:'Email TCP acknowledgement',notes:[]};
  const m=f.mailData;
  if(c.client){
   const job=n.mailJobs[c.job];if(!job||job.done)return {title:'Email exchange finished',notes:[]};
   title=c.protocol+' reply: '+m.code+' '+m.text;notes=[f.raw];
   if(m.code>=400){segment('FIN ACK');c.state='FIN-WAIT';if(m.code>=500)job.mx=[];fail(n,job,m.text,m.code<500);return {title,notes};}
   if(c.protocol==='SMTP'){
    if(!c.command)command('EHLO');
    else if(c.command==='EHLO'){if(job.action==='relay')command('MAIL',{from:job.message.from});else command('AUTH',{username:job.config.username,password:job.config.password});}
    else if(c.command==='AUTH')command('MAIL',{from:job.message.from});
    else if(c.command==='MAIL')command('RCPT',{to:job.message.to});
    else if(c.command==='RCPT')command('DATA');
    else if(c.command==='DATA'&&m.code===354)command('CONTENT',{message:job.message});
    else if(c.command==='CONTENT'){job.accepted=true;job.status=job.action==='relay'?'Delivered to receiving server':'Accepted for submission (not a delivery receipt)';command('QUIT');}
    else if(c.command==='QUIT'){segment('FIN ACK');c.state='FIN-WAIT';finish(n,job,true,job.status);}
   }else{
    if(!c.command)command('LOGIN',{username:job.config.username,password:job.config.password});
    else if(c.command==='LOGIN')command('SELECT');
    else if(c.command==='SELECT')command(job.action==='delete'?'STORE':job.action==='read'?'FETCH':'LIST',{uid:job.uid});
    else if(c.command==='STORE')command('EXPUNGE',{uid:job.uid});
    else if(c.command==='EXPUNGE'){const view=n.mailViews[job.owner];view.inbox=view.inbox.filter(x=>x.uid!==job.uid);if(view.open?.uid===job.uid)delete view.open;command('LOGOUT');}
    else if(['FETCH','LIST'].includes(c.command)){
     const view=n.mailViews[job.owner]||={inbox:[]};if(c.command==='LIST')view.inbox=copy(m.messages||[]);else {view.open=copy(m.messages?.[0]);const row=view.inbox.find(x=>x.uid===job.uid);if(row)row.seen=true;}command('LOGOUT');
    }else if(c.command==='LOGOUT'){segment('FIN ACK');c.state='FIN-WAIT';finish(n,job,true,job.action==='delete'?'Message deleted from server using IMAP':job.action==='read'?'Message fetched; marked read on server':'Inbox refreshed using IMAP');}
   }
   return {title,notes};
  }
  const config=d.mailserverServer;if(!config?.enabled){reply(421,'Service unavailable');return {title:'Email service disabled',notes:['Reject the application request.']};}
  c.tag=m.tag;c.request=m.command;title=c.protocol+' '+m.command;notes=[f.raw];
  if(c.protocol==='SMTP'){
   if(m.command==='EHLO'){c.hello=true;reply(250,'Hello; AUTH PLAIN supported on submission');}
   else if(m.command==='QUIT')reply(221,'Bye');
   else if(!c.hello)reply(503,'Send EHLO first');
   else if(m.command==='AUTH'){const user=config.users.find(u=>u.name.toLowerCase()===String(m.username).toLowerCase()&&u.password===m.password);c.user=user?.name.toLowerCase();reply(user?235:535,user?'Authentication successful':'Authentication failed');title='SMTP authentication decision';}
   else if(m.command==='MAIL'){
    c.from=null;c.to=null;c.data=false;
    if(!email(m.from))reply(550,'Invalid sender');else if(c.submission&&(!c.user||m.from.toLowerCase()!==c.user+'@'+config.domain.toLowerCase()))reply(550,'Authenticated account must match sender');else {c.from=m.from.toLowerCase();reply(250,'Sender accepted');}
   }else if(m.command==='RCPT'){
    const local=email(m.to)&&m.to.split('@')[1].toLowerCase()===config.domain.toLowerCase(),user=local&&config.users.find(u=>u.name.toLowerCase()===m.to.split('@')[0].toLowerCase());
    if(!c.from)reply(503,'Send MAIL FROM first');else if(!email(m.to))reply(550,'Invalid recipient');else if(local&&!user)reply(550,'Unknown local recipient');else if(!local&&(!c.submission||!c.user))reply(550,'Relay denied');else {c.to=m.to.toLowerCase();c.localUser=user?user.name.toLowerCase():undefined;reply(250,local?'Local recipient accepted':'Remote recipient accepted for relay');}title='SMTP recipient / relay decision';
   }else if(m.command==='DATA'){if(!c.to)reply(503,'Send RCPT TO first');else {c.data=true;reply(354,'End data with CRLF.CRLF');}}
   else if(m.command==='CONTENT'){
    const message=m.message;
    if(!c.data||!message||message.from!==c.from||message.to!==c.to||!validText(message.subject,160)||typeof message.body!=='string'||bytes(message.body)>8000)reply(550,'Invalid message or SMTP state');
    else {
     c.data=false;
     if(c.localUser){const box=mailbox(n,d.id,c.localUser);if(box.length>=100){reply(452,'Mailbox full; try later');return {title:'Mailbox capacity reached',notes:['The teaching mailbox holds 100 messages.']};}if(!box.some(x=>x.id===message.id&&x.from===message.from))box.push({...copy(message),uid:++n.mailSerial,seen:false});title='Store message in recipient mailbox';notes.push('Delivery changes the server mailbox exactly once. The recipient still needs IMAP to read it.');}
     else {const id='relay'+(++n.mailSerial);n.mailJobs[id]={id,owner:d.id,action:'relay',protocol:'SMTP',message:copy(message),status:'Queued',done:false,deliveryMode:config.deliveryMode||'immediate',held:true,remaining:config.deliveryMode==='random'?3+Math.floor(Math.random()*6):0};if((config.deliveryMode||'immediate')==='immediate')deliver(n,d.id,id);title='Queue message for remote delivery';notes.push('SMTP acceptance is not final delivery. The delivery queue releases the message according to the server delivery mode, then resolves MX and relays.');}
     reply(250,c.localUser?'Stored in recipient mailbox':'Queued for delivery');
    }
   }else reply(502,'Unsupported SMTP command');
  }else {
   if(m.command==='LOGOUT')reply(200,'Logout completed');
   else if(m.command==='LOGIN'){const user=config.users.find(u=>u.name.toLowerCase()===String(m.username).toLowerCase()&&u.password===m.password);c.user=user?.name.toLowerCase();reply(user?200:535,user?'LOGIN completed':'Authentication failed');title='IMAP authentication decision';}
   else if(!c.user)reply(535,'Authenticate first');
   else if(m.command==='SELECT'){c.selected=true;reply(200,'INBOX selected');title='IMAP selects INBOX';}
   else if(!c.selected)reply(503,'Select INBOX first');
   else if(m.command==='LIST'){reply(200,'FETCH envelopes completed',{messages:mailbox(n,d.id,c.user).map(({body,...rest})=>rest)});title='IMAP lists mailbox messages';}
   else if(m.command==='FETCH'){const message=mailbox(n,d.id,c.user).find(x=>x.uid===m.uid);if(!message)reply(550,'Message UID not found');else {message.seen=true;reply(200,'FETCH body completed',{messages:[copy(message)]});}title='IMAP fetches message and sets Seen';notes.push('Fetching retains the message on the server.');}
   else if(m.command==='STORE'){const message=mailbox(n,d.id,c.user).find(x=>x.uid===m.uid);if(!message)reply(550,'Message UID not found');else {message.deleted=true;reply(200,'STORE completed');}title='IMAP marks message Deleted';notes.push('Only the selected UID is marked; expunge removes it permanently.');}
   else if(m.command==='EXPUNGE'){const box=mailbox(n,d.id,c.user),index=box.findIndex(x=>x.uid===m.uid);if(index<0)reply(550,'Message UID not found');else if(!box[index].deleted)reply(550,'Message is not marked Deleted');else {box.splice(index,1);reply(200,'UID EXPUNGE completed',{expunged:index+1});}title='IMAP permanently deletes selected message';notes.push('Other messages, including other Deleted messages, are retained.');}
   else reply(502,'Unsupported IMAP command');
  }
  return {title,notes};
 }
 const api={defaults,validate,configure,reset,clear,start,handle,mailbox,deliver,advance};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NetworkExplorerMail=api;
})(typeof globalThis!=='undefined'?globalThis:this);
