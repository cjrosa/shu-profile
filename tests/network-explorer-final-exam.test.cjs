const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Network}=require('../assets/js/network-explorer-engine.js');
const examples=require('../assets/js/network-explorer-examples.js');
const review=require('../assets/js/network-explorer-final-exam.js');
const make=key=>review.create(Network,examples,key);
function drain(n){let steps=0;while(n.queue.length){n.next();assert.ok(++steps<2000);}return n.results.at(-1);}
for(const key of ['lan','routing','ttl','vlans'])test(key+' auto layout uses tiers and keeps notes close',()=>{
 const {network:n}=make(key);const links=structuredClone(n.links);
 examples.arrange(n,'auto');const positions=n.devices.map(d=>[d.x,d.y]);
 assert.deepEqual(n.links,links);
 for(const note of n.notes.filter(note=>note.target)){
  const d=n.device(note.target);assert.ok(Math.hypot(note.x-d.x,note.y-d.y)<160);
 }
 examples.arrange(n,'hierarchical');assert.deepEqual(n.devices.map(d=>[d.x,d.y]),positions);
 if(key==='lan'){
  const sw=n.devices.find(d=>d.type==='switch'),hosts=n.devices.filter(d=>d.type==='host');
  assert.ok(hosts.every(h=>h.y>sw.y));assert.equal(new Set(hosts.map(h=>h.y)).size,1);
  assert.ok(n.notes.find(note=>!note.target).y>Math.max(...hosts.map(h=>h.y)));
 }
});
for(const [key] of review.lessons)test(key+' saves and reloads with notes and no dynamic routing',()=>{
 const {network:n,clientId}=make(key);const restored=new Network(n.save());
 assert.ok(restored.device(clientId));assert.deepEqual(restored.save(),n.save());
 assert.ok(n.notes.length);assert.ok(n.notes.every(note=>note.text.length<=2000));
 assert.ok(n.devices.every(d=>!d.ospf?.enabled));
});
test('LAN cold ARP then warm-cache unknown-unicast flooding',()=>{
 const {network:n,clientId}=make('lan');const sw=n.devices.find(d=>d.type==='switch');
 n.ping(clientId,'192.168.1.20');assert.equal(drain(n).ok,true);
 n.clearMacTable(sw.id);const start=n.history.length;
 n.ping(clientId,'192.168.1.20');assert.equal(drain(n).ok,true);
 const events=n.history.slice(start);assert.ok(!events.some(e=>e.frame?.type==='ARP'));
 assert.ok(events.some(e=>e.device===sw.id&&e.frame?.icmp==='Echo Request'&&e.outputs.length===2));
});
for(const [key,ip] of [['routing','192.168.2.20'],['subnets','172.16.4.195']])test(key+' crosses router with preserved IP and decremented TTL',()=>{
 const {network:n,clientId}=make(key);n.ping(clientId,ip);assert.equal(drain(n).ok,true);
 assert.ok(n.history.some(e=>n.device(e.device).type==='router'&&e.outgoingFrames.some(o=>o.frame.icmp==='Echo Request'&&o.frame.dip===ip&&o.frame.ttl===63)));
});
test('two-router traceroute reaches both routers and destination',()=>{
 const {network:n,clientId}=make('ttl');n.traceroute(clientId,'192.168.2.20');drain(n);
 assert.deepEqual(n.results.map(r=>r.responder),['192.168.1.1','10.0.0.2','192.168.2.20']);
});
test('lookup chooses /26 then /24 after removing specific route',()=>{
 const {network:n,clientId,focusId}=make('lookup');
 for(const prefix of [26,24]){const start=n.history.length;n.ping(clientId,'192.168.2.20');assert.equal(drain(n).ok,true);assert.ok(n.history.slice(start).some(e=>e.device===focusId&&e.selectedRoute?.prefix===prefix));if(prefix===26)n.removeStaticRoute(focusId,'specific-lan');}
});
test('DHCP starts unleased and installs DNS, mask and gateway',()=>{
 const {network:n,clientId}=make('dhcp');assert.equal(n.device(clientId).ip,'');
 n.acquireDhcp(clientId);assert.equal(drain(n).ok,true);
 const c=n.device(clientId);assert.equal(c.ip,'192.168.1.100');assert.equal(c.prefix,24);assert.equal(c.gateway,'192.168.1.1');assert.equal(c.dnsServerAddress,'192.168.1.2');
 n.ping(clientId,'192.168.1.2');assert.equal(drain(n).ok,true);
});
test('both NAT clients browse successfully through translations',()=>{
 const {network:n}=make('nat');for(const d of n.devices.filter(d=>d.browserServer)){n.browse(d.id,'http://www.internet.example/');assert.equal(drain(n).ok,true);assert.ok(n.httpPages[d.id].body);}
});
test('VLAN peers succeed and cross-VLAN ARP stays isolated',()=>{
 const {network:n,clientId}=make('vlans');n.ping(clientId,'192.168.1.20');assert.equal(drain(n).ok,true);
 const start=n.history.length;n.ping(clientId,'192.168.1.30');assert.equal(drain(n).ok,false);
 const other=n.devices.find(d=>d.ip==='192.168.1.30');assert.ok(!n.history.slice(start).some(e=>e.device===other.id));
});
