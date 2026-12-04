const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Network}=require('../assets/js/network-explorer-engine.js');

test('traffic refreshes active ARP and source MAC entries; idle entries expire',()=>{
  const original=Date.now;let now=1000000;Date.now=()=>now;
  try {
    const n=new Network(),a=n.add('host'),b=n.add('host'),s=n.add('switch');
    n.configure(a.id,'192.168.1.10',24);n.configure(b.id,'192.168.1.20',24);
    n.connect(a.id,'p0',s.id,'p0');n.connect(b.id,'p0',s.id,'p1');
    const ping=()=>{n.ping(a.id,b.ip);let count=0;const reports=[];while(n.queue.length){assert.ok(++count<100);reports.push(n.next());}return reports;};
    ping();const first=n.arp[a.id][b.ip].expiresAt;
    n.mac[s.id].idle={mac:'02:00:00:ff:ff:ff',port:'p2',vlan:1,expiresAt:first};
    now+=100000;
    const reports=ping();
    assert.ok(!reports.some(r=>r?.frame?.type==='ARP'));
    for(const [device,peer] of [[a,b],[b,a]])assert.equal(n.arp[device.id][peer.ip].expiresAt,now+120000);
    assert.equal(n.mac[s.id][a.ports[0].mac].expiresAt,now+120000);
    assert.equal(n.mac[s.id][b.ports[0].mac].expiresAt,now+120000);
    n.age(first+1);assert.equal(n.mac[s.id].idle,undefined);assert.ok(n.arp[a.id][b.ip]);
    n.age(now+120000);assert.equal(Object.keys(n.arp[a.id]).length,0);assert.equal(Object.keys(n.mac[s.id]).length,0);
  } finally {Date.now=original;}
});

test('clear MAC table affects only the selected switch and learning resumes',()=>{
  const n=new Network(),s=n.add('switch'),other=n.add('switch'),a=n.add('host');
  n.mac[s.id]={one:{mac:'one'}};n.mac[other.id]={two:{mac:'two'}};n.arp[a.id]={neighbor:{mac:'three'}};
  n.clearMacTable(s.id);
  assert.deepEqual(n.mac[s.id],{});assert.ok(n.mac[other.id].two);assert.ok(n.arp[a.id].neighbor);
  assert.throws(()=>n.clearMacTable(a.id),/Select a switch/);
  n.enqueue({device:s.id,ingress:'p0',kind:'frame',frame:{type:'ARP',src:a.ports[0].mac,dst:'ff:ff:ff:ff:ff:ff',sip:'192.168.1.10',tip:'192.168.1.20',op:'Request'}});
  assert.throws(()=>n.clearMacTable(s.id),/Finish the exchange/);
  n.next();assert.ok(n.mac[s.id][a.ports[0].mac]);
});
