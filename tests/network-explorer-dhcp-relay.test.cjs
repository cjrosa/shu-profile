const {test}=require('node:test');const assert=require('node:assert/strict');const {Network,BROADCAST}=require('../assets/js/network-explorer-engine.js');
function setup(){const n=new Network(),a=n.add('host'),sw=n.add('switch'),r1=n.add('router'),r2=n.add('router'),s=n.add('host');n.configureAddressMode(a.id,'dhcp');n.configureInterface(r1.id,'p0','192.168.1.1',24);n.configureInterface(r1.id,'p1','10.0.0.1',30);n.configureInterface(r2.id,'p0','10.0.0.2',30);n.configureInterface(r2.id,'p1','192.168.2.1',24);n.configure(s.id,'192.168.2.2',24);n.configureGateway(s.id,'192.168.2.1');n.setStaticRoute(r1.id,'192.168.2.0',24,'10.0.0.2');n.setStaticRoute(r2.id,'192.168.1.0',24,'10.0.0.1');n.configureDhcpRelay(r1.id,'p0',s.ip);n.configureDhcpServer(s.id,{enabled:true,start:'192.168.1.100',end:'192.168.1.110',prefix:24,gateway:'192.168.1.1',leaseSeconds:120});n.connect(a.id,'p0',sw.id,'p0');n.connect(sw.id,'p1',r1.id,'p0');n.connect(r1.id,'p1',r2.id,'p0');n.connect(r2.id,'p1',s.id,'p0');return {n,a,sw,r1,r2,s};}
function drain(n){let count=0;while(n.queue.length){n.next();assert.ok(++count<500);}return n.results.at(-1);}
test('relay route evidence compares the server address rather than the client broadcast',()=>{
 const {n,a,s}=setup();n.acquireDhcp(a.id);drain(n);
 const reports=n.history.filter(e=>/^Relay DHCP (Discover|Request) to the server$/.test(e.title));
 assert.ok(reports.length>=2);
 for(const report of reports){
  assert.equal(report.frame.dip,'255.255.255.255');
  assert.equal(report.routeDestination,s.ip);
  assert.equal(report.selectedRoute.network,'192.168.2.0');
 }
 const fs=require('node:fs'),src=fs.readFileSync(require.resolve('../assets/js/network-explorer-ui.js'),'utf8');
 const render=new Function('esc',src.slice(src.indexOf('  function watchLpmDetails('),src.indexOf('  function watchDevicePill('))+';return watchLpmDetails;')(String);
 const html=render(reports[0]);
 assert.ok(html.includes('Destination: '+s.ip));
 assert.ok(!html.includes('255.255.255.255'));
});
test('remote DHCP uses giaddr and routed unicast, installs client subnet, then pings',()=>{const {n,a,r1,r2,s}=setup();n.acquireDhcp(a.id);assert.equal(drain(n).ok,true);assert.equal(a.ip,'192.168.1.100');assert.equal(a.gateway,'192.168.1.1');const relayed=n.history.filter(e=>e.device===r1.id).flatMap(e=>e.outgoingFrames).map(o=>o.frame).find(f=>f.dhcp==='Discover');assert.equal(relayed.giaddr,'192.168.1.1');assert.equal(relayed.dip,s.ip);assert.equal(relayed.sport,67);assert.equal(relayed.dport,67);assert.notEqual(relayed.dst,BROADCAST);const reply=n.history.find(e=>e.device===r2.id&&e.frame?.dhcp==='Offer');assert.equal(reply.frame.dip,'192.168.1.1');assert.equal(reply.frame.dport,67);assert.ok(n.history.some(e=>e.title==='Relay DHCP ACK to the client'));n.ping(a.id,s.ip);assert.equal(drain(n).ok,true);});
test('remote renewal routes directly to server and returns without relay interception',()=>{const {n,a,s}=setup();n.acquireDhcp(a.id);drain(n);const start=n.history.length;n.acquireDhcp(a.id);assert.equal(drain(n).ok,true);const events=n.history.slice(start);assert.ok(events.some(e=>e.device===s.id&&e.frame?.renew));assert.equal(events.some(e=>e.title.startsWith('Relay DHCP')),false);assert.equal(a.ip,'192.168.1.100');});
test('missing relay, forward route, return route, or server gateway causes timeout',()=>{for(const broken of ['relay','forward','return','gateway']){const {n,a,r1,r2,s}=setup();if(broken==='relay')n.configureDhcpRelay(r1.id,'p0','');if(broken==='forward')n.removeStaticRoute(r1.id,r1.staticRoutes[0].name);if(broken==='return')n.removeStaticRoute(r2.id,r2.staticRoutes[0].name);if(broken==='gateway')n.configureGateway(s.id,'');n.acquireDhcp(a.id);assert.equal(drain(n).ok,false,broken);assert.equal(a.ip,'');}});
test('server rejects a pool that does not match relay giaddr',()=>{const {n,a,s}=setup();n.configureDhcpServer(s.id,{...s.dhcpServer,start:'192.168.3.100',end:'192.168.3.110',gateway:'192.168.3.1'});n.acquireDhcp(a.id);assert.equal(drain(n).ok,false);assert.ok(n.history.some(e=>e.title==='No matching DHCP pool'));});
test('relay and explicit pool prefix persist and malformed relay imports fail',()=>{const {n,a,r1}=setup();const saved=n.save(),restored=new Network(saved);assert.deepEqual(restored.save(),saved);restored.acquireDhcp(a.id);assert.equal(drain(restored).ok,true);const bad=n.save();bad.devices.find(d=>d.id===r1.id).ports[0].dhcpRelay='bad';assert.throws(()=>new Network(bad));assert.throws(()=>n.configureDhcpRelay(r1.id,'p0','255.255.255.255'));});

test('multiple pools serve local and relayed clients, renew and persist',()=>{
 const {n,a,r2,s}=setup(),sw=n.add('switch'),local=n.add('host');
 const link=n.links.find(l=>l.a===s.id||l.b===s.id);
 n.links=n.links.filter(l=>l!==link);
 n.connect(r2.id,'p1',sw.id,'p0');n.connect(s.id,'p0',sw.id,'p1');n.connect(local.id,'p0',sw.id,'p2');n.configureAddressMode(local.id,'dhcp');
 n.configureDhcpServer(s.id,{enabled:true,pools:[{...s.dhcpServer,name:'Remote'},{name:'Local',start:'192.168.2.100',end:'192.168.2.110',prefix:24,gateway:'192.168.2.1',leaseSeconds:240}]});
 for(const client of [a,local]){n.acquireDhcp(client.id);assert.equal(drain(n).ok,true);}
 assert.equal(a.ip,'192.168.1.100');assert.equal(local.ip,'192.168.2.100');assert.equal(local.lease.leaseSeconds,240);
 assert.equal(n.dhcpLeases[s.id][a.ports[0].mac].pool,'Remote');assert.equal(n.dhcpLeases[s.id][local.ports[0].mac].pool,'Local');
 for(const client of [a,local]){n.acquireDhcp(client.id);assert.equal(drain(n).ok,true);}
 const saved=n.save(),restored=new Network(saved);assert.deepEqual(restored.save(),saved);restored.acquireDhcp(local.id);assert.equal(drain(restored).ok,true);
 const before=JSON.stringify(s.dhcpServer);assert.throws(()=>n.configureDhcpServer(s.id,{enabled:true,pools:[{...s.dhcpServer.pools[0]},{...s.dhcpServer.pools[0],name:'Overlap'}]}),/non-overlapping/);assert.equal(JSON.stringify(s.dhcpServer),before);
 assert.throws(()=>n.configureDhcpServer(s.id,{enabled:true,pools:[]}),/at least one/);
});


test('single-router relay explains missing server gateway and succeeds after repair',()=>{
 const n=new Network(),client=n.add('host'),router=n.add('router'),server=n.add('host');
 n.configureAddressMode(client.id,'dhcp');
 n.configureInterface(router.id,'p0','10.1.1.1',24);
 n.configureInterface(router.id,'p1','10.1.2.1',24);
 n.configure(server.id,'10.1.2.2',24);
 n.configureDhcpRelay(router.id,'p0',server.ip);
 n.configureDhcpServer(server.id,{enabled:true,start:'10.1.1.2',end:'10.1.1.220',prefix:24,gateway:'10.1.1.1',leaseSeconds:120});
 n.connect(client.id,'p0',router.id,'p0');n.connect(router.id,'p1',server.id,'p0');
 n.acquireDhcp(client.id);assert.equal(drain(n).ok,false);
 const blocked=n.history.find(e=>e.title==='DHCP Offer blocked: no server gateway');
 assert.ok(blocked);assert.equal(blocked.outgoingFrames.length,0);
 assert.ok(blocked.notes.some(note=>note.includes('10.1.1.1')&&note.includes('no usable default gateway')));
 assert.ok(blocked.notes.some(note=>note.includes('pool gateway configures clients, not the server')));
 n.configureGateway(server.id,'10.1.2.1');n.acquireDhcp(client.id);
 assert.equal(drain(n).ok,true);assert.equal(client.ip,'10.1.1.2');assert.equal(client.gateway,'10.1.1.1');
 assert.ok(n.history.some(e=>e.title==='Relay DHCP Offer to the client'));
});
