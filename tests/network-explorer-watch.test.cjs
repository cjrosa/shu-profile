const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Network } = require('../assets/js/network-explorer-engine.js');
const Watch = require('../assets/js/network-explorer-watch.js');

test('selecting a cable or wireless link builds its header and binds its Watch control', () => {
  const source = require('node:fs').readFileSync(require.resolve('../assets/js/network-explorer-ui.js'), 'utf8');
  const start = source.indexOf('  function buildInspector()');
  const code = source.slice(start, source.indexOf('  const externalPanels', start));
  for (const medium of ['wired', 'wifi']) {
    const link = {id:'l1', medium}, header = {classList:{toggle(){}}, removeAttribute(){}};
    const noop = () => {};
    const bound = new Error('Header built');
    const context = {
      selected:link.id, net:{device:noop, links:[link]}, applications:()=>[],
      $:id=>id==='inspector-title' ? header : {classList:{toggle(){}}},
      switchTerminal:noop, cliDevice:noop, refreshTerminalOS:noop, refreshTerminalPicker:noop,
      noteInspector:()=>false, applicationInspector:()=>false,
      bindWatch(target, app, isConnection) {
        assert.equal(target, link);
        assert.equal(isConnection, true);
        throw bound;
      }
    };
    assert.throws(()=>require('node:vm').runInNewContext(code+';buildInspector();',context), err=>err===bound);
    assert.match(header.innerHTML, /<svg class="inspector-device-icon"/);
    assert.ok(header.innerHTML.includes(medium==='wifi' ? 'Wireless association' : 'Ethernet connection'));
  }
});

test('connection frames use the standard Watch renderer and existing pop-out path', () => {
  const source = require('node:fs').readFileSync(require.resolve('../assets/js/network-explorer-ui.js'), 'utf8');
  const code = source.slice(source.indexOf('  function examine('), source.indexOf('  function commit('));
  for (const detached of [false, true]) {
    const elements = new Map();
    const $ = id => {
      if (!elements.has(id)) elements.set(id, {dataset:{}, remove(){}, focus(){this.focused=true;}, showModal(){this.open=true;}});
      return elements.get(id);
    };
    const devices = [{id:'d1',name:'Sender',ports:[]}, {id:'d2',name:'Receiver',ports:[{id:'p0',name:'eth0'}]}];
    const link = {id:'l1',watch:true};
    const report = {kind:'receive',link:'l1',from:'d1',device:'d2',ingress:'p0',frame:{type:'ARP'}};
    let synced=0, focused=0;
    const context = {$, staged:{report}, net:{links:[link],devices,notes:[],device:id=>devices.find(d=>d.id===id)},
      document:{activeElement:{}}, esc:String, noteTargetIcon:()=>'',
      watchDevicePill:d=>'<pill>'+d.name+'</pill>', frameHeaderCard:f=>'<frame>'+f.type+'</frame>',
      watchAddressPills(){},formatWatchAddresses(){},syncWatchAdvance(){},setSimulationStatus(){},
      externalPanels:new Map(detached ? [['examine',{window:{focus(){focused++;}}}]] : []),
      syncExternal(){synced++;}};
    require('node:vm').runInNewContext(code + '; examine("connection");', context);
    assert.equal(context.staged.watchScope, 'connection');
    assert.equal($('examine-watch').dataset.scope, 'connection');
    assert.equal($('examine-watch').checked, true);
    assert.equal($('examine-body').innerHTML, '<frame>ARP</frame>');
    assert.match($('examine-title').innerHTML, /<pill>Sender<\/pill>.*<pill>Receiver<\/pill>/);
    assert.equal(!!$('examine').open, !detached);
    assert.equal(synced, Number(detached));
    assert.equal(focused, Number(detached));
  }
});

test('shared Watch Continue hands a connection frame to device Watch before committing', () => {
  const source = require('node:fs').readFileSync(require.resolve('../assets/js/network-explorer-ui.js'), 'utf8');
  const code = source.slice(source.indexOf('  function advanceWatch()'), source.indexOf('  $("continue").onclick = advanceWatch;'));
  const report = {link:'l1'};
  const seen = [];
  const context = {staged:{report,watchScope:'connection'}, nextWatchPerspective:()=>null,
    $:()=>({close(){}}), finishFrameArrival:r=>seen.push(r), commit:()=>seen.push('commit'),
    simulationExamining:true};
  require('node:vm').runInNewContext(code + '; advanceWatch();', context);
  assert.equal(seen[0], report);
  assert.equal(context.staged.watchScope, 'device');
  require('node:vm').runInNewContext('advanceWatch();', context);
  assert.deepEqual(seen, [report, 'commit']);
});

test('connection inspector uses the shared Watch dropdown with Off and All', () => {
  const source = require('node:fs').readFileSync(require.resolve('../assets/js/network-explorer-ui.js'), 'utf8');
  const code = source.slice(source.indexOf('  function watchCategoryMarkup('), source.indexOf('  function watchList('));
  const link = {id:'l1', enabled:true};
  const summary = {}, button = {querySelector:()=>summary, setAttribute(){}, dataset:{},
    getBoundingClientRect:()=>({right:200,bottom:50})};
  const choices = ['off','all'].map(mode => ({dataset:{mode},focus(){}}));
  const row = {value:'frames', checked:false};
  const menu = {matches:()=>false, style:{}, offsetWidth:180, offsetHeight:80,
    showPopover(){}, querySelector:()=>choices[0],
    querySelectorAll:selector=>selector==='[data-mode]' ? choices : (selector==='input' || row.checked) ? [row] : []};
  let renderCount = 0;
  const bind = new Function('$','net','watchMenu','render','NetworkExplorerWatch', `
    const innerWidth=800, innerHeight=600, esc=String;
    ${code}; return bindWatch;
  `)(()=>button, {links:[link],device(){throw Error('A connection is not a device');}}, menu,
    ()=>renderCount++, Watch);
  bind(link, undefined, true);
  assert.equal(button.hidden, false);
  assert.equal(summary.textContent, 'Off');
  button.onclick();
  assert.match(menu.innerHTML, /Watch for\.\.\./);
  assert.match(menu.innerHTML, /watch-category-title">All frames</);
  assert.equal((menu.innerHTML.match(/role="switch"/g)||[]).length, 1);
  row.checked=true; row.onchange();
  assert.equal(link.watch,true);
  row.checked=false; row.onchange();
  assert.equal(link.watch,false);
  choices[1].onclick();
  assert.equal(link.watch, true);
  bind(link, undefined, true);
  assert.equal(summary.textContent, 'All');
  choices[0].onclick();
  assert.equal(link.watch, false);
  assert.equal(renderCount, 4);
});

test('connection Watch catches real frames in both directions, independently of device Watch', () => {
  const { n, reports } = routed();
  const link = n.links[0];
  link.watch = true;
  const hits = reports.filter(r => Watch.connectionMatches(link, r));
  assert.ok(hits.some(r => r.from === link.a && r.device === link.b));
  assert.ok(hits.some(r => r.from === link.b && r.device === link.a));
  assert.ok(hits.some(r => r.frame.type === 'ARP'));
  assert.ok(hits.some(r => r.frame.type === 'IPv4'));
  assert.ok(reports.filter(r => r.link !== link.id).every(r => !Watch.connectionMatches(link, r)));
  assert.equal(Watch.connectionMatches(link, {link:link.id, kind:'receive'}), false);
  assert.equal(Watch.connectionMatches(link, {...hits[0], kind:'echo-application'}), false);
  assert.equal(Watch.connectionMatches({...link, enabled:false}, hits[0]), false);
  assert.equal(Watch.connectionMatches({...link, watch:false}, hits[0]), false);
  assert.equal(Watch.connectionMatches(undefined, hits[0]), false);
});

test('connection Watch survives save/load and accepts legacy links without watches', () => {
  const { n } = routed();
  n.links[0].watch = true;
  n.links[1].watch = false;
  const saved = n.save();
  const restored = new Network();
  restored.load(saved);
  assert.deepEqual(restored.links.map(l => l.watch), [true, false]);
  delete saved.links[0].watch;
  restored.load(saved);
  assert.equal(!!restored.links[0].watch, false);
  saved.links[0].watch = 'true';
  assert.throws(() => restored.load(saved), /Invalid connection watch/);
});

test('shared Watch shortcut advances on plain F5 only during examination', () => {
  const fs = require('node:fs');
  const source = fs.readFileSync(require.resolve('../assets/js/network-explorer-ui.js'), 'utf8');
  const code = source.slice(source.indexOf('  function finishWatchFlow()'), source.indexOf('  $("finish-watch-flow").onclick'));
  let calls = 0;
  const make = (staged, simulationExamining) => new Function('staged', 'simulationExamining', 'advanceWatch', code + '; return watchAdvanceShortcut;')(staged, simulationExamining, () => calls++);
  const event = changes => ({key:'F5', preventDefault(){this.prevented=true;}, stopImmediatePropagation(){this.stopped=true;}, ...changes});
  const active = make({}, true), first = event();
  assert.equal(active(first), true);
  assert.ok(first.prevented && first.stopped);
  assert.equal(calls, 1);
  active(event({repeat:true}));
  assert.equal(calls, 1);
  for (const modifier of ['ctrlKey','altKey','metaKey','shiftKey']) assert.equal(active(event({[modifier]:true})), false);
  assert.equal(make(null, false)(event()), false);
  assert.equal(make({}, false)(event()), false);
  assert.equal(calls, 1);
});

function routed() {
  const n = new Network(), a = n.add('host'), r = n.add('router'), b = n.add('host');
  n.configure(a.id, '192.168.1.10', 24); n.configure(b.id, '192.168.2.10', 24);
  n.configureInterface(r.id, 'p0', '192.168.1.1', 24);
  n.configureInterface(r.id, 'p1', '192.168.2.1', 24);
  a.gateway = '192.168.1.1'; b.gateway = '192.168.2.1';
  n.connect(a.id, 'p0', r.id, 'p0'); n.connect(b.id, 'p0', r.id, 'p1');
  r.watch = true; r.watchDecisions = ['routing'];
  n.ping(a.id, b.ip);
  const reports = [];
  while(n.queue.length) { assert.ok(reports.length < 100); reports.push(n.next()); }
  return { n, r, reports };
}
test('queued packets expose their pending next hop without claiming transmission', () => {
  const { n, reports } = routed();
  const waiting = reports.filter(r => r.waitingPackets?.length);
  assert.ok(waiting.some(r => n.device(r.device).type === 'host'));
  assert.ok(waiting.some(r => n.device(r.device).type === 'router'));
  for (const r of waiting) {
    assert.ok(Watch.categories(n.device(r.device),r).includes('icmp'));
    for (const w of r.waitingPackets) {
      assert.equal(w.packet.type,'IPv4');
      assert.ok(r.outgoingFrames.some(o => o.frame.type === 'ARP' && o.frame.tip === w.nextHop));
      assert.ok(!r.outgoingFrames.some(o => o.frame.type === 'IPv4' && o.frame.probe === w.packet.probe));
      assert.ok(n.device(r.device).ports.some(p => p.id === w.port));
    }
  }
});

test('host and router ARP releases are causal stages, not packet transformations', () => {
  const { n, reports } = routed();
  const releases = reports.flatMap(r => (r.outgoingFrames || []).filter(o => r.frame?.type === 'ARP' && o.frame.type === 'IPv4').map(o => ({r,o})));
  assert.ok(releases.some(({r}) => n.device(r.device).type === 'host'));
  assert.ok(releases.some(({r}) => n.device(r.device).type === 'router'));
  for (const {r,o} of releases) assert.equal(Watch.frameRelationship(n.device(r.device),r.frame,o.frame,r.nat),'released');
  const forwards = reports.flatMap(r => (r.outgoingFrames || []).filter(o => r.frame?.type === 'IPv4' && o.frame.type === 'IPv4' && n.device(r.device).type === 'router').map(o => ({r,o})));
  assert.ok(forwards.length);
  for (const {r,o} of forwards) assert.equal(Watch.frameRelationship(n.device(r.device),r.frame,o.frame,r.nat),'forwarded');
});
test('resolution requests and replies are not before/after comparisons', () => {
  const d = {type:'router'}, ip = {type:'IPv4',sip:'192.0.2.1',dip:'192.0.2.2',icmp:'Echo Request'};
  assert.equal(Watch.frameRelationship(d,ip,{type:'ARP'}),'resolution');
  assert.equal(Watch.frameRelationship(d,{type:'ARP',op:'Request'},{type:'ARP',op:'Reply'}),'reply');
  assert.equal(Watch.frameRelationship(d,ip,{...ip,sip:ip.dip,dip:ip.sip,icmp:'Echo Reply'}),'response');
  const translated = {...ip,sip:'198.51.100.1'};
  assert.equal(Watch.frameRelationship(d,ip,translated,{after:translated}),'forwarded');
});

test('ARP release retains original incoming headers without transmitting watch metadata', () => {
  const { n, r, reports } = routed();
  const release = reports.find(report => report.device === r.id && report.frame?.type === 'ARP' && report.outgoingFrames.some(o => o.waitingEvidence?.frame));
  assert.ok(release);
  const out = release.outgoingFrames.find(o => o.waitingEvidence?.frame);
  assert.equal(out.waitingEvidence.ingress, 'p0');
  assert.equal(out.waitingEvidence.frame.ttl, 64);
  assert.equal(out.frame.ttl, 63);
  assert.notEqual(out.waitingEvidence.frame.src, out.frame.src);
  assert.notEqual(out.waitingEvidence.frame.dst, out.frame.dst);
  const local = reports.flatMap(report => report.outgoingFrames).find(o => o.waitingEvidence && !o.waitingEvidence.frame);
  assert.ok(local.waitingEvidence.packet);
  for (const report of reports) {
    assert.equal(report.frame?._arpWaitEvidence, undefined);
    for (const sent of report.outgoingFrames) assert.equal(sent.frame._arpWaitEvidence, undefined);
  }
  assert.ok(n.results.some(result => result.ok));
});
test('ARP releases expose separate protocol perspectives for hosts and routers', () => {
  const { n, reports } = routed();
  for (const r of reports.filter(r => r.frame?.type === 'ARP' && r.outgoingFrames?.some(o => o.frame.icmp))) {
    const d = n.device(r.device);
    assert.ok(Watch.options(d).includes('icmp'));
    assert.ok(Watch.categories(d,r).includes('arp'));
    assert.ok(Watch.categories(d,r).includes('icmp'));
    assert.equal(Watch.protocolReport(r,'arp').outgoingFrames.length,0);
    const icmp = Watch.protocolReport(r,'icmp');
    assert.equal(icmp.frame,undefined);
    assert.ok(icmp.outgoingFrames.every(o => o.frame.icmp));
    assert.equal(icmp.contextFrame,r.frame);
    assert.equal(Watch.matches({...d,watch:true,watchDecisions:['icmp']},r),true);
  }
  for (const protocol of ['TCP','UDP']) {
    const r = {frame:{type:'ARP'},outgoingFrames:[{frame:{type:'IPv4',protocol}}]};
    assert.ok(Watch.categories({type:'router'},r).includes(protocol.toLowerCase()));
    assert.equal(Watch.protocolReport(r,'arp').outgoingFrames.length,0);
    assert.equal(Watch.protocolReport(r,protocol.toLowerCase()).outgoingFrames.length,1);
  }
});
test('routing-only Watch skips real ARP reports without changing successful ping', () => {
  const { n, r, reports } = routed();
  assert.equal(n.results.at(-1).ok, true);
  const router = reports.filter(e => e.device === r.id);
  assert.ok(router.some(e => e.frame?.type === 'ARP'));
  assert.ok(router.filter(e => e.frame?.type === 'ARP').every(e => !Watch.matches(r,e)));
  const pauses = router.filter(e => Watch.matches(r,e));
  assert.equal(pauses.length, 2);
  assert.ok(pauses.every(e => e.selectedRoute));
  assert.ok(pauses.some(e => e.outgoingFrames.some(o => o.frame.type === 'ARP')));
});
test('legacy All, Off, combinations and application separation', () => {
  const { r, reports } = routed(); const route = reports.find(e => e.selectedRoute);
  delete r.watchDecisions;
  assert.equal(Watch.matches(r, route), true);
  assert.equal(Watch.matches(r, {kind:'dns-application'}), false);
  r.watch = false; assert.equal(Watch.matches(r, route), false);
  r.watch = true; r.watchDecisions = ['arp','routing'];
  assert.equal(Watch.matches(r, {kind:'receive',frame:{type:'ARP'}}), true);
  r.watchDecisions = ['nat']; assert.equal(Watch.matches(r, {...route,nat:{}}), true);
});
test('Watch preferences round trip and malformed imported preferences are rejected', () => {
  const { n, r } = routed();
  assert.deepEqual(new Network(n.save()).device(r.id).watchDecisions, ['routing']);
  for (const bad of ['routing', [], ['wrong'], ['arp','arp']]) {
    const data = n.save(); data.devices.find(d => d.id === r.id).watchDecisions = bad;
    assert.throws(() => new Network(data), /Watch decisions/);
  }
});

test('UDP Watch includes DHCP discovery and renewal originating at the client', () => {
  const n=new Network(),client=n.add('host'),server=n.add('host');
  n.configure(server.id,'192.168.1.2',24);
  n.configureDhcpServer(server.id,{enabled:true,start:'192.168.1.100',end:'192.168.1.110',gateway:'',leaseSeconds:120});
  n.configureAddressMode(client.id,'dhcp');n.connect(client.id,'p0',server.id,'p0');
  client.watch=true;client.watchDecisions=['udp'];
  const run=()=>{n.acquireDhcp(client.id);const reports=[];while(n.queue.length){assert.ok(reports.length<100);reports.push(n.next());}return reports.filter(e=>e.device===client.id);};
  const first=run(),start=first.find(e=>e.kind==='dhcp-start');
  assert.equal(Watch.matches(client,start),true);
  assert.equal(start.outgoingFrames[0].frame.dhcp,'Discover');
  const offer=first.find(e=>e.frame?.dhcp==='Offer');
  assert.equal(Watch.matches(client,offer),true);
  assert.equal(offer.outgoingFrames[0].frame.dhcp,'Request');
  n.reset();const renewal=run();
  assert.equal(Watch.matches(client,renewal.find(e=>e.kind==='dhcp-start')),true);
  assert.ok(renewal.some(e=>e.outgoingFrames.some(o=>o.frame.dhcp==='Request')&&Watch.matches(client,e)));
  client.watchDecisions=['tcp'];assert.equal(Watch.matches(client,start),false);
  client.watch=false;assert.equal(Watch.matches(client,start),false);
});

test('disabled configured watches retain their scope after saving, without adding never-watched targets', () => {
  const { n } = routed();
  const router = n.devices.find(d => d.type === 'router');
  router.configuredWatches = ['watch'];
  router.watchDecisions = ['routing'];
  router.watch = false;
  n.links[0].configuredWatches = ['watch'];
  n.links[0].watch = false;
  const saved = n.save(), restored = new Network();
  restored.load(saved);
  const device = restored.device(router.id);
  assert.equal(device.watch, false);
  assert.deepEqual(device.watchDecisions, ['routing']);
  assert.deepEqual(device.configuredWatches, ['watch']);
  assert.deepEqual(restored.links[0].configuredWatches, ['watch']);
  assert.equal(restored.links[1].configuredWatches, undefined);
  saved.links[0].configuredWatches = ['dnsWatch'];
  assert.throws(() => restored.load(saved), /Invalid configured watches/);
});
