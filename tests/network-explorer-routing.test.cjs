const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Network}=require('../assets/js/network-explorer-engine.js');
function topology(){const n=new Network(),a=n.add('host'),s=n.add('switch'),r=n.add('router'),t=n.add('switch'),b=n.add('host');n.configure(a.id,'192.168.1.10',24);n.configure(b.id,'192.168.2.20',24);n.configureInterface(r.id,'p0','192.168.1.1',24);n.configureInterface(r.id,'p1','192.168.2.1',24);n.configureGateway(a.id,'192.168.1.1');n.configureGateway(b.id,'192.168.2.1');n.connect(a.id,'p0',s.id,'p0');n.connect(s.id,'p1',r.id,'p0');n.connect(r.id,'p1',t.id,'p0');n.connect(t.id,'p1',b.id,'p0');return {n,a,b,r,s,t};}
function drain(n){let count=0;while(n.queue.length){n.next();assert.ok(++count<200);}return n.results.at(-1);}
test('four-port routers route through the fourth interface and round trip',()=>{
 const n=new Network(),r=n.add('router'),hosts=[];
 assert.deepEqual(r.ports.map(p=>p.name),['G0/0','G0/1','G0/2','G0/3']);
 for(let i=0;i<4;i++){
  const h=n.add('host');hosts.push(h);
  n.configureInterface(r.id,'p'+i,`192.168.${i+1}.1`,24);
  n.configure(h.id,`192.168.${i+1}.10`,24);
  n.configureGateway(h.id,`192.168.${i+1}.1`);
  n.connect(r.id,'p'+i,h.id,'p0');
 }
 const restored=new Network(n.save());
 for(const h of hosts.slice(1)){restored.ping(hosts[0].id,h.ip);assert.equal(drain(restored).ok,true);}
 assert.equal(restored.device(r.id).ports.length,4);
 for(const count of [2,3]){const old=new Network();const d=old.add('router',200,200,count);assert.equal(new Network(old.save()).device(d.id).ports.length,4);}
 assert.equal(n.add('firewall').ports.length,2);
});
test('routed ping resolves gateway, rewrites Ethernet, preserves IP and decrements TTL',()=>{const {n,a,b,r}=topology();n.ping(a.id,b.ip);assert.equal(drain(n).ok,true);assert.ok(n.arp[a.id][a.gateway]);assert.equal(n.arp[a.id][b.ip],undefined);const forwarded=n.history.filter(e=>e.device===r.id).flatMap(e=>e.outgoingFrames).find(o=>o.frame.icmp==='Echo Request');assert.equal(forwarded.port,'p1');assert.equal(forwarded.frame.src,r.ports[1].mac);assert.equal(forwarded.frame.dst,b.ports[0].mac);assert.equal(forwarded.frame.sip,a.ip);assert.equal(forwarded.frame.dip,b.ip);assert.equal(forwarded.frame.ttl,63);assert.equal(n.arp[r.id]['p1:'+b.ip].interface,'p1');const h=n.history.length;n.ping(a.id,b.ip);assert.equal(drain(n).ok,true);assert.equal(n.history.slice(h).filter(e=>e.frame?.type==='ARP').length,0);});
test('router does not forward ARP broadcasts between LANs',()=>{const {n,a,b,t}=topology();n.ping(a.id,b.ip);drain(n);assert.equal(n.history.some(e=>e.device===t.id&&e.frame?.type==='ARP'&&e.frame.sip===a.ip),false);});
test('missing forward or return gateway prevents cross-subnet ping',()=>{for(const which of ['a','b']){const x=topology();x.n.configureGateway(x[which].id,'');x.n.ping(x.a.id,x.b.ip);assert.equal(drain(x.n).ok,false);}});
test('disabled interface removes connected route and prevents delivery',()=>{const {n,a,b,r}=topology();n.configurePort(r.id,'p1',{enabled:false});assert.equal(n.routes(r.id).length,1);n.ping(a.id,b.ip);assert.equal(drain(n).ok,false);assert.ok(n.history.some(e=>e.title==='No matching route'));});
test('unreachable gateway times out without routing',()=>{const {n,a,b}=topology();n.configureGateway(a.id,'192.168.1.254');n.ping(a.id,b.ip);assert.equal(drain(n).ok,false);});
test('router drops expired TTL without forwarding',()=>{const {n,a,b,r}=topology();n.enqueue({kind:'receive',device:r.id,ingress:'p0',frame:{type:'IPv4',src:a.ports[0].mac,dst:r.ports[0].mac,sip:a.ip,dip:b.ip,icmp:'Echo Request',ttl:1}});const report=n.next();assert.equal(report.title,'IP TTL expired');assert.ok(report.outgoingFrames.every(o=>o.frame.icmp!=='Echo Request'));assert.ok(report.notes.some(n=>n.includes('Time Exceeded')));});
test('router config and host gateways round trip; invalid settings rejected',()=>{const {n,a,r}=topology();const restored=new Network(n.save());assert.deepEqual(restored.routes(r.id),n.routes(r.id));assert.equal(restored.device(a.id).gateway,a.gateway);assert.throws(()=>n.configureGateway(a.id,'192.168.2.1'),/gateway/);assert.throws(()=>n.configureInterface(r.id,'p1','192.168.1.2',24),/overlapping/);const bad=n.save();bad.devices.find(d=>d.id===r.id).ports[1].ip='invalid';assert.throws(()=>new Network(bad),/IPv4/);});
