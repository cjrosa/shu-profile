const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Network}=require('../assets/js/network-explorer-engine.js');
const examples=require('../assets/js/network-explorer-examples.js');
const MAIL=require('../assets/js/network-explorer-mail.js');
function setup(){const e=examples.email(Network);for(const d of e.network.devices)if(d.mailserverServer)d.mailserverServer.deliveryMode='immediate';return {...e,n:e.network};}
function drain(n){let count=0;while(n.queue.length){n.next();assert.ok(++count<10000,'bounded exchange');}}
function send(e,to='bob@beta.test'){e.n.sendMail(e.clientId,{to,subject:'A message',body:'Hello Bob\n.leading dot\nUnicode: café'});drain(e.n);}
test('mail responses piggyback TCP ACKs without dropping protocol steps',()=>{
 const e=setup(),n=e.n;
 const check=(action,protocol,messages,connections)=>{
  const start=n.history.length;action();drain(n);const reports=n.history.slice(start);
  const sent=reports.filter(r=>n.device(r.device).type==='host').flatMap(r=>r.outgoingFrames.map(o=>o.frame)).filter(f=>f.protocol==='TCP');
  assert.equal(sent.filter(f=>f.mail===protocol).length,messages);
  assert.equal(sent.filter(f=>f.flags==='ACK').length,connections*2,'only handshake and final close require standalone ACKs');
  for(const r of reports.filter(r=>r.action==='process'&&r.frame?.mail)){
   const reply=r.outgoingFrames.map(o=>o.frame).find(f=>f.protocol==='TCP');
   assert.ok(reply,'processing produces a response or FIN');
   assert.equal(reply.ack,r.frame.seq+r.frame.length,'response acknowledges received bytes');
  }
  assert.equal(Object.keys(n.mailConnections).length,0);
 };
 check(()=>n.sendMail(e.clientId,{to:'bob@beta.test',subject:'ACKs',body:'One copy'}),'SMTP',28,2);
 check(()=>n.refreshMail(e.recipientId),'IMAP',9,1);
 check(()=>n.readMail(e.recipientId,n.mailViews[e.recipientId].inbox[0].uid),'IMAP',9,1);
 assert.equal(MAIL.mailbox(n,e.recipientServerId,'bob').length,1);
});
test('cross-domain SMTP delivery queries MX then A; IMAP lists and reads without deleting',()=>{
 const e=setup();send(e);const {n}=e,box=MAIL.mailbox(n,e.recipientServerId,'bob');assert.equal(box.length,1);assert.equal(box[0].seen,false);
 assert.ok(n.history.some(r=>r.frame?.dns==='Query'&&r.frame.qtype==='MX'&&r.frame.query==='beta.test'));
 assert.ok(n.history.some(r=>r.frame?.mail==='SMTP'&&r.frame.dport===25));assert.match(n.mailViews[e.clientId].status,/Accepted for submission/);
 n.refreshMail(e.recipientId);drain(n);assert.equal(n.mailViews[e.recipientId].inbox.length,1);assert.equal(n.mailViews[e.recipientId].inbox[0].body,undefined);
 n.readMail(e.recipientId,box[0].uid);drain(n);assert.equal(n.mailViews[e.recipientId].open.body,box[0].body);assert.equal(box[0].seen,true);assert.equal(box.length,1);
 assert.ok(n.history.some(r=>r.frame?.mail==='IMAP'&&r.frame.dport===143));assert.equal(Object.keys(n.mailConnections).length,0);
});
test('authentication and unknown recipient failures do not deliver mail',()=>{
 const e=setup();e.n.device(e.clientId).mailclientServer.password='wrong';send(e);assert.match(e.n.mailViews[e.clientId].status,/Authentication failed/);assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,0);
 e.n.device(e.clientId).mailclientServer.password='demo';send(e,'missing@beta.test');assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,0);assert.ok(Object.values(e.n.mailJobs).some(j=>/Unknown local recipient/.test(j.status)));
});
test('null MX rejects delivery, while NODATA uses implicit A fallback',()=>{
 const e=setup(),dns=e.n.device(e.dnsId);dns.dnsServer.records=dns.dnsServer.records.filter(r=>r.name!=='beta.test');dns.dnsServer.records.push({type:'MX',name:'beta.test',preference:0,exchange:'.',ttl:120});send(e);assert.ok(Object.values(e.n.mailJobs).some(j=>/null MX/.test(j.status)));assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,0);
 e.n.reset();dns.dnsServer.records=dns.dnsServer.records.filter(r=>r.name!=='beta.test');dns.dnsServer.records.push({name:'beta.test',address:e.n.device(e.recipientServerId).ip,ttl:120});send(e);assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,1);
});
test('MX preference failover and DNS cache type separation',()=>{
 const e=setup(),dns=e.n.device(e.dnsId);dns.dnsServer.records.push({type:'MX',name:'beta.test',preference:1,exchange:'offline.beta.test',ttl:120},{name:'offline.beta.test',address:'192.168.20.99',ttl:120});send(e);assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,1);assert.ok(e.n.dnsCache[e.serverId]['MX:beta.test']);assert.ok(e.n.dnsCache[e.serverId]['mail.beta.test']);
});
test('mail configuration round trips, runtime mail survives reset but not topology reload',()=>{
 const e=setup();send(e);e.n.reset();assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,1);const saved=e.n.save(),restored=new Network(saved);assert.deepEqual(restored.save(),saved);assert.equal(MAIL.mailbox(restored,e.recipientServerId,'bob').length,0);
 const before=e.n.save();assert.throws(()=>e.n.configureMail(e.serverId,{...e.n.device(e.serverId).mailserverServer,imapPort:25}));assert.deepEqual(e.n.save(),before);
 for(const type of ['mailclient','mailserver']){const a=e.n.addApplication(100,100,type);const host=e.n.add('host');e.n.installApplication(a.id,host.id);assert.ok(host[type+'Server']);}assert.doesNotThrow(()=>new Network(e.n.save()));
});
test('speculative Watch next does not mutate original mailbox',()=>{
 const e=setup();e.n.sendMail(e.clientId,{to:'bob@beta.test',subject:'Watch',body:'Once'});let reached=false;
 for(let i=0;e.n.queue.length&&i<3000;i++){
  const event=e.n.queue[0];if(event.kind==='mailserver-application'&&event.frame?.mailData?.command==='CONTENT'&&event.device===e.recipientServerId){const trial=Object.assign(new Network(),JSON.parse(JSON.stringify(e.n)));trial.next();assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,0);assert.equal(MAIL.mailbox(trial,e.recipientServerId,'bob').length,1);reached=true;}
  e.n.next();
 }assert.equal(reached,true);assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,1);
});
test('local delivery does not query MX; clearing mailboxes is explicit',()=>{
 const e=setup();send(e,'alice@alpha.test');assert.equal(MAIL.mailbox(e.n,e.serverId,'alice').length,1);assert.equal(e.n.history.some(r=>r.frame?.qtype==='MX'),false);e.n.clearMail(e.serverId);assert.equal(MAIL.mailbox(e.n,e.serverId,'alice').length,0);
});
test('relay port rejects unauthenticated remote relay; disabled service refuses submission',()=>{
 const e=setup();e.n.device(e.clientId).mailclientServer.smtpPort=25;send(e);assert.match(e.n.mailViews[e.clientId].status,/Relay denied/);assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,0);
 e.n.device(e.serverId).mailserverServer.enabled=false;send(e);assert.match(e.n.mailViews[e.clientId].status,/refused/);
});
test('IMAP wrong credentials cannot read or mark mailbox messages',()=>{
 const e=setup();send(e);const box=MAIL.mailbox(e.n,e.recipientServerId,'bob');e.n.device(e.recipientId).mailclientServer.password='wrong';e.n.readMail(e.recipientId,box[0].uid);drain(e.n);assert.equal(box[0].seen,false);assert.equal(e.n.mailViews[e.recipientId].open,undefined);assert.match(e.n.mailViews[e.recipientId].status,/Authentication failed/);
});
test('blocked relay follows firewall policy and cannot store recipient mail',()=>{
 const e=setup(),F=require('../assets/js/network-explorer-firewall.js'),r=e.n.devices.find(d=>d.type==='router'),c=F.defaults(r,true);c.defaultAction='allow';c.rules=[{...c.rules[0],name:'Block SMTP relay',action:'drop',protocol:'TCP',destinationPort:25}];e.n.configureFirewall(r.id,c);send(e);assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,0);assert.ok(e.n.history.some(r=>r.firewall?.action==='drop'));assert.ok(Object.values(e.n.mailJobs).some(j=>j.action==='relay'&&/failed/.test(j.status)));
});
test('mail Watch selectors classify application decisions independently of TCP visibility',()=>{
 const UI=require('../assets/js/network-explorer-mail-ui.js'),WATCH=require('../assets/js/network-explorer-watch.js'),d={type:'host',watch:true,watchDecisions:['tcp'],mailserverWatch:true,mailserverWatchPoints:['mx']};
 assert.equal(UI.watch(d,{kind:'mailserver-application',mailScope:'mailserver',mailPoint:'mx'}),true);assert.equal(UI.watch(d,{kind:'mailserver-application',mailScope:'mailserver',mailPoint:'smtp'}),false);assert.equal(WATCH.matches(d,{kind:'receive',frame:{protocol:'TCP',mail:'SMTP'}}),true);assert.equal(WATCH.matches(d,{kind:'mailserver-application',frame:{protocol:'TCP'}}),false);
 assert.equal(UI.watch({...d,mailserverWatch:false},{kind:'mailserver-application',action:'mx'}),false);
});
test('MX validation rejects duplicate, invalid preference, and conflicting null MX atomically',()=>{
 const e=setup(),n=e.n,c=n.device(e.dnsId).dnsServer,before=n.save();for(const record of [{type:'MX',name:'beta.test',preference:10,exchange:'mail.beta.test',ttl:120},{type:'MX',name:'beta.test',preference:-1,exchange:'mail.beta.test',ttl:120},{type:'MX',name:'beta.test',preference:0,exchange:'.',ttl:120}]){assert.throws(()=>n.configureDnsServer(e.dnsId,{...c,records:[...c.records,record]}));assert.deepEqual(n.save(),before);}
});
test('unknown recipient domain is NXDOMAIN without implicit fallback',()=>{
 const e=setup();send(e,'someone@missing.test');assert.ok(Object.values(e.n.mailJobs).some(j=>/NXDOMAIN/.test(j.status)));assert.equal(e.n.history.some(r=>r.frame?.query==='missing.test'&&r.frame?.qtype==='A'),false);
});
test('mail operation results ignore DNS completions and snapshot mail for replay',()=>{
 const {Store}=require('../assets/js/network-explorer-operations.js'),e=setup();send(e);const store=new Store(),entry=store.begin(e.n,{method:'readMail',args:[e.recipientId,MAIL.mailbox(e.n,e.recipientServerId,'bob')[0].uid]},'test');
 assert.equal(entry.initial.mailStore[e.recipientServerId].bob.length,1);e.n.results.push({device:e.recipientId,operationId:entry.id,dns:true,ok:true,message:'DNS complete'});e.n.queue.push({operationId:entry.id});store.settle(e.n,'test');assert.equal(entry.status,'running');e.n.results.push({device:e.recipientId,operationId:entry.id,mail:true,ok:true,message:'Read complete'});store.settle(e.n,'test');assert.equal(entry.result,'Read complete');
});

test('IMAP deletion expunges only the selected UID and updates the client after acknowledgement',()=>{
 const e=setup();send(e);send(e);const box=MAIL.mailbox(e.n,e.recipientServerId,'bob'),uid=box[0].uid,keep=box[1].uid;box[1].deleted=true;
 e.n.refreshMail(e.recipientId);drain(e.n);e.n.readMail(e.recipientId,uid);drain(e.n);
 e.n.deleteMail(e.recipientId,uid);assert.equal(box.length,2);drain(e.n);
 assert.deepEqual(box.map(m=>m.uid),[keep]);assert.deepEqual(e.n.mailViews[e.recipientId].inbox.map(m=>m.uid),[keep]);assert.equal(e.n.mailViews[e.recipientId].open,undefined);
 assert.match(e.n.mailViews[e.recipientId].status,/deleted from server/);
 assert.ok(e.n.history.some(r=>r.frame?.raw?.includes('UID STORE '+uid+' +FLAGS.SILENT')));
 assert.ok(e.n.history.some(r=>r.frame?.raw?.includes('UID EXPUNGE '+uid)));
 assert.equal(Object.keys(e.n.mailConnections).length,0);
});
test('IMAP deletion rejects wrong credentials and missing UIDs without deleting other mail',()=>{
 const e=setup();send(e);const box=MAIL.mailbox(e.n,e.recipientServerId,'bob'),uid=box[0].uid;
 e.n.device(e.recipientId).mailclientServer.password='wrong';e.n.deleteMail(e.recipientId,uid);drain(e.n);assert.equal(box.length,1);assert.equal(box[0].deleted,undefined);
 e.n.device(e.recipientId).mailclientServer.password='demo';e.n.deleteMail(e.recipientId,uid+1000);drain(e.n);assert.equal(box.length,1);assert.match(e.n.mailViews[e.recipientId].status,/UID not found/);
 assert.throws(()=>e.n.deleteMail(e.recipientId,0),/Select an Inbox/);
});

test('mail connection opening belongs to device TCP Watch, not SMTP or IMAP Watch',()=>{
 const e=setup(),W=require('../assets/js/network-explorer-watch.js'),UI=require('../assets/js/network-explorer-mail-ui.js');send(e);
 e.n.refreshMail(e.recipientId);drain(e.n);
 const reports=e.n.history.filter(r=>r.title==='Open TCP connection');assert.ok(reports.length>=3);
 for(const r of reports){const d={...e.n.device(r.device),watch:true,watchDecisions:['tcp'],mailclientWatch:true,mailserverWatch:true};assert.equal(r.mailScope,undefined);assert.equal(W.matches(d,r),true);assert.equal(UI.watch(d,r),false);}
});

test('recipient mentions combine clients and server-only accounts without duplicate addresses',()=>{
 const e=setup(),UI=require('../assets/js/network-explorer-mail-ui.js');e.n.device(e.recipientServerId).mailserverServer.users.push({name:'help',password:'demo'});
 const rows=UI.recipients(e.n);assert.equal(rows.filter(r=>r.address==='bob@beta.test').length,1);assert.equal(rows.find(r=>r.address==='bob@beta.test').label,'bob');assert.equal(rows.find(r=>r.address==='help@beta.test').label,'help');for(const r of rows)assert.equal(r.label,r.address.split('@')[0]);
});

test('reply uses the sender and a single Re prefix in the shared draft',()=>{
 const UI=require('../assets/js/network-explorer-mail-ui.js');assert.deepEqual(UI.replyDraft({from:'alice@alpha.test',subject:'Hello'}),{to:'alice@alpha.test',subject:'Re: Hello',body:'',reply:true});assert.equal(UI.replyDraft({from:'alice@alpha.test',subject:'Re: Hello'}).subject,'Re: Hello');
});

test('Arrange includes both email apps and places them below their hosts',()=>{
 for(const mode of ['auto','hierarchical','radial']){const e=setup();examples.arrange(e.n,mode);for(const d of e.n.devices)for(const type of ['mailserver','mailclient'])if(d[type+'Server'])assert.ok(d[type+'Offset'].y>0,type+' below '+d.name+' in '+mode);}
});

test('Manual delivery holds accepted mail and Deliver now releases exactly once through MX and SMTP',()=>{
 const e=setup();e.n.device(e.serverId).mailserverServer.deliveryMode='manual';send(e);const j=Object.values(e.n.mailJobs).find(j=>j.action==='relay');assert.equal(j.held,true);assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,0);
 MAIL.advance(e.n,100);assert.equal(j.held,true);assert.throws(()=>e.n.deliverMail(e.recipientServerId,j.id));
 e.n.deliverMail(e.serverId,j.id);assert.throws(()=>e.n.deliverMail(e.serverId,j.id));drain(e.n);assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,1);assert.ok(e.n.history.some(r=>r.frame?.qtype==='MX'));
});
test('Random countdown is bounded, does not progress with network events, and releases on elapsed time',()=>{
 const e=setup();e.n.device(e.serverId).mailserverServer.deliveryMode='random';send(e);const j=Object.values(e.n.mailJobs).find(j=>j.action==='relay');assert.ok(j.remaining>=3&&j.remaining<=8);const delay=j.remaining;drain(e.n);assert.equal(j.remaining,delay);
 MAIL.advance(e.n,delay-1);assert.equal(j.held,true);assert.equal(j.remaining,1);MAIL.advance(e.n,1);assert.equal(j.held,false);drain(e.n);assert.equal(MAIL.mailbox(e.n,e.recipientServerId,'bob').length,1);
});
test('Delivery mode validates and persists; settings preserve held mail and reset cancels it',()=>{
 const e=setup(),d=e.n.device(e.serverId);e.n.configureMail(d.id,{...d.mailserverServer,deliveryMode:'manual'});send(e);let j=Object.values(e.n.mailJobs).find(j=>j.action==='relay');e.n.configureMail(d.id,{...d.mailserverServer,deliveryMode:'random'});j=e.n.mailJobs[j.id];assert.equal(j.done,false);assert.equal(j.deliveryMode,'manual');
 assert.equal(new Network(e.n.save()).device(d.id).mailserverServer.deliveryMode,'random');assert.throws(()=>e.n.configureMail(d.id,{...d.mailserverServer,deliveryMode:'bad'}));e.n.reset();assert.equal(j.done,true);assert.throws(()=>e.n.deliverMail(d.id,j.id));
});
