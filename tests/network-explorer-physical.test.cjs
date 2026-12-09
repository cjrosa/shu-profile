const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Network}=require('../assets/js/network-explorer-engine.js');
const P=require('../assets/js/network-explorer-physical.js');
const W=require('../assets/js/network-explorer-watch.js');
const Examples=require('../assets/js/network-explorer-examples.js');
function pair(){const {network:n}=Examples.direct(Network);return {n,a:n.devices[0],b:n.devices[1],l:n.links[0]};}
function drain(n){let count=0;while(n.queue.length){n.next();assert.ok(++count<1000);}return n.results.at(-1);}
function frame(a,b){return {type:'IPv4',protocol:'TCP',length:1460,src:a.ports[0].mac,dst:b.ports[0].mac,sip:a.ip,dip:b.ip};}
test('legacy and explicit physical settings round trip; invalid imports are atomic',()=>{
 const {n,l}=pair();assert.deepEqual(P.config(l),P.defaults);assert.deepEqual(new Network(n.save()).save(),n.save());
 n.configurePhysical(l.id,{medium:'fiber',rateMbps:10000,lengthM:9000});assert.deepEqual(new Network(n.save()).save(),n.save());
 const saved=n.save();for(const config of [{medium:'fiber',rateMbps:10,lengthM:1},{medium:'copper',rateMbps:100,lengthM:NaN},{medium:'invalid',rateMbps:100,lengthM:1}]){
  const bad=structuredClone(saved);bad.links[0].physical=config;assert.throws(()=>n.load(bad));assert.deepEqual(n.save(),saved);
 }
});
test('serialization changes inversely with rate; length changes only propagation',()=>{
 const slow=P.timing({medium:'copper',rateMbps:10,lengthM:10},1518),fast=P.timing({medium:'copper',rateMbps:100,lengthM:100},1518);
 assert.ok(Math.abs(slow.serializationMs-fast.serializationMs*10)<1e-12);assert.ok(Math.abs(fast.propagationMs-slow.propagationMs*10)<1e-12);
 assert.equal(P.frameBytes({type:'ARP'}),64);assert.equal(P.frameBytes({type:'IPv4',protocol:'TCP',length:1460}),1518);
});
test('the signal sample uses actual destination MAC bits in Ethernet wire order',()=>{
 const {n,a,b}=pair();n.transmit(a,'p0',frame(a,b));
 const sample=n.queue[0].physical.sample;
 assert.deepEqual(sample,{field:'Destination MAC, byte 1',hex:'02',bits:'01000000'});
 assert.equal(P.headerSample({dst:'ff:ff:ff:ff:ff:ff'}).bits,'11111111');
 assert.equal(P.headerSample({dst:'not a MAC'}),null);
 assert.equal(n.queue[0].physical.frameLabel,'TCP');
});
test('real ping completion timing changes with cable rate and distance',()=>{
 function run(c){const {n,a,b,l}=pair();n.configurePhysical(l.id,c);n.ping(a.id,b.ip);const result=drain(n);assert.equal(result.ok,true);return result.exchangeTicks;}
 const fast=run({medium:'copper',rateMbps:1000,lengthM:10});
 assert.ok(run({medium:'copper',rateMbps:10,lengthM:10})>fast);
 assert.ok(run({medium:'fiber',rateMbps:1000,lengthM:10000})>fast);
});
test('complete wire scan preserves byte positions, VLAN headers and explicit payload without exposing metadata',()=>{
 const f={type:'IPv4',protocol:'TCP',src:'02:00:00:00:00:01',dst:'ff:ff:ff:ff:ff:ff',sip:'192.168.1.1',dip:'192.168.1.2',ttl:32,sport:1234,dport:80,seq:1,ack:2,flags:'PSH ACK',length:3,raw:'abc',vlanTag:12,privateKey:'secret',operationId:'private'};
 const wire=P.serializeFrame(f);
 assert.equal(wire.bytes.length,P.frameBytes(f)+8);
 assert.deepEqual(wire.bytes.slice(0,8),[85,85,85,85,85,85,85,213]);
 assert.deepEqual(wire.bytes.slice(8,14),Array(6).fill(255));
 assert.deepEqual(wire.bytes.slice(20,24),[129,0,0,12]);
 const payload=wire.fields.find(x=>x.name==='Payload');assert.deepEqual(wire.bytes.slice(payload.start,payload.start+3),[97,98,99]);
 assert.deepEqual(wire.bytes.slice(-4),[null,null,null,null]);
 assert.ok(!JSON.stringify(wire).includes('secret'));assert.ok(!JSON.stringify(wire).includes('private'));
 assert.equal(wire.fields.reduce((sum,f)=>sum+f.length,0),wire.bytes.length);
 const arp=P.serializeFrame({type:'ARP',op:'Request',src:f.src,dst:f.dst,sip:f.sip,tip:f.dip});
 assert.equal(arp.bytes.length,72);assert.deepEqual(arp.bytes.slice(28,30),[0,1]);
});
test('same-direction bursts queue; full-duplex reverse traffic is independent',()=>{
 const {n,a,b,l}=pair();n.configurePhysical(l.id,{medium:'copper',rateMbps:10,lengthM:100});
 n.transmit(a,'p0',frame(a,b));n.transmit(a,'p0',frame(a,b));n.transmit(b,'p0',frame(b,a));
 const sent=n.queue.filter(e=>e.from===a.id),reverse=n.queue.find(e=>e.from===b.id);
 assert.equal(sent[0].physical.queueMs,0);assert.ok(sent[1].physical.queueMs>sent[0].physical.serializationMs);assert.equal(reverse.physical.queueMs,0);
 assert.equal(reverse.time,sent[0].time);
});
test('over-reach and unplugged links fail; repair succeeds without IP changes',()=>{
 const {n,a,b,l}=pair();n.configurePhysical(l.id,{medium:'copper',rateMbps:100,lengthM:101});assert.equal(n.linkStatus(l).up,false);
 n.ping(a.id,b.ip);assert.equal(drain(n).ok,false);assert.ok(n.history.some(r=>r.physicalSent?.[0].blocked));
 n.configurePhysical(l.id,{medium:'fiber',rateMbps:100,lengthM:101});n.reset();n.ping(a.id,b.ip);assert.equal(drain(n).ok,true);
 l.enabled=false;n.reset();n.ping(a.id,b.ip);assert.equal(drain(n).ok,false);
 l.enabled=true;n.reset();n.ping(a.id,b.ip);assert.equal(drain(n).ok,true);
});
test('physical Watch covers sends and receives while protocol-only watches still match',()=>{
 const {n,a,b}=pair();a.watch=b.watch=true;a.watchDecisions=b.watchDecisions=['physical'];
 n.ping(a.id,b.ip);drain(n);const sent=n.history.find(r=>r.physicalSent?.length),received=n.history.find(r=>r.physical);
 assert.equal(W.matches(n.device(sent.device),sent),true);assert.equal(W.matches(n.device(received.device),received),true);
 a.watchDecisions=['arp'];assert.equal(W.matches(a,sent),true);a.watchDecisions=['routing'];assert.equal(W.matches(a,sent),false);
 assert.doesNotThrow(()=>new Network(n.save()));
});
test('staged JSON trial preserves serialization queues and deterministic delivery',()=>{
 const {n,a,b}=pair();n.transmit(a,'p0',frame(a,b));
 const trial=Object.assign(new Network(),JSON.parse(JSON.stringify(n)));trial.transmit(trial.device(a.id),'p0',frame(a,b));
 n.transmit(a,'p0',frame(a,b));assert.deepEqual(trial.queue,n.queue);n.reset();assert.deepEqual(n.physicalBusy,{});
});
test('wireless retains association behavior and only its wired uplink gains cable metadata',()=>{
 const {network:n,clientId}=require('../assets/js/network-explorer-wireless.js').example(Network);
 const client=n.device(clientId),server=n.devices.find(d=>d.name==='Wired Server');n.history=[];n.ping(client.id,server.ip);assert.equal(drain(n).ok,true);
 for(const r of n.history.filter(r=>r.link)){const l=n.links.find(l=>l.id===r.link);if(l.medium==='wifi')assert.equal(r.physical,undefined);else assert.ok(r.physical);}
 assert.throws(()=>n.configurePhysical(n.links.find(l=>l.medium==='wifi').id,P.defaults));
});
test('Inside the Link is a working saved-network-compatible teaching example',()=>{
 const {network:n,clientId}=Examples.physical(Network);assert.ok(n.devices.every(d=>d.watchDecisions.includes('physical')));
 const restored=new Network(n.save());restored.ping(clientId,'192.168.1.2');assert.equal(drain(restored).ok,true);
});

test('minimum-frame padding is separate from payload and excluded from IP and UDP lengths',()=>{
 for(const [protocol,length,padding] of [['TCP',0,6],['TCP',3,3],['UDP',0,18],['TCP',100,0]]){
  const f={type:'IPv4',protocol,length},wire=P.serializeFrame(f);
  assert.equal(wire.fields.find(f=>f.name==='Payload').length,length);
  assert.equal(wire.fields.find(f=>f.name==='Padding')?.length||0,padding);
  assert.equal(wire.bytes.length,P.frameBytes(f)+8);
  const ip=wire.fields.find(f=>f.name==='IPv4').start;
  assert.equal(wire.bytes[ip+2]*256+wire.bytes[ip+3],20+(protocol==='TCP'?20:8)+length);
  if(protocol==='UDP'){const udp=wire.fields.find(f=>f.name==='UDP').start;assert.equal(wire.bytes[udp+4]*256+wire.bytes[udp+5],8+length);}
 }
});
