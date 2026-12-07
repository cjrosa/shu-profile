(function(root){'use strict';
 const lessons=[
  ['lan','ARP and switch learning','SP-18–24 · Cold caches, flooding and source learning.','example'],
  ['routing','Crossing a router','SP-25 · Local next hop, new frames, unchanged IP endpoints.','example-routed'],
  ['ttl','TTL and traceroute','SP-17 · Follow probes through two static routers.','example-static'],
  ['subnets','Subnet boundaries','SP-10–11 · Adjacent /26 networks and allocation practice.','example-routed'],
  ['lookup','Longest-prefix match','SP-16 · Compare /26, /24 and default matches.','example-static'],
  ['dhcp','DHCP configuration','SP-12–13 · An unleased client and initial DORA.','example-dhcp'],
  ['nat','NAT and return traffic','SP-14 · Two browsers sharing one outside address.','example-internet'],
  ['vlans','VLAN boundaries','SP-26 · Same IP prefix, different broadcast domains.','example-vlans']
 ];
 function create(Network,Examples,key){
  if(!lessons.some(l=>l[0]===key))throw Error('Unknown final exam lesson.');
  let n=new Network(),client,focus;
  const add=(type,name,x,y)=>Object.assign(n.add(type,x,y),{name,watch:false});
  const host=(name,address,x,y,prefix=24)=>{const d=add('host',name,x,y);n.configure(d.id,address,prefix);return d;};
  const watch=(d,...categories)=>{d.watch=true;d.watchDecisions=categories;};
  const note=(title,text,target=null)=>{const i=n.notes.length;n.notes.push({id:'note'+(i+1),title,text,target,x:70+i*480,y:520,width:450,height:280,color:i?'blue':'yellow',tags:['Final Exam',key]});};
  if(['lan','vlans'].includes(key)){
   const sw=add('switch','Review Switch',460,240);focus=sw;
   if(key==='vlans'){n.setVlan(sw.id,10,'Students','#287d78');n.setVlan(sw.id,20,'Staff','#96652b');}
   const names=key==='lan'?['Host A','Host B','Host C']:['Host A','Host B','Host C','Host D'];
   names.forEach((name,i)=>{const h=host(name,'192.168.1.'+((i+1)*10),i%2?730:190,i<2?130:360);n.connect(h.id,'p0',sw.id,'p'+i);if(key==='vlans')n.configurePort(sw.id,'p'+i,{accessVlan:i<2?10:20});if(!i){client=h;watch(h,'arp','icmp');}});
   watch(sw,'switching');
   if(key==='lan'){
    note('Start here · 3-minute introduction','This collection supports a 60-minute review: 3-minute introduction, 55 minutes of demonstrations, 2-minute exit check. Predict, run, inspect, explain. OSPF is excluded; TCP sequence/ACK, windows and congestion control require separate study.\nDistinguish four tables: ARP = local IP to MAC; switch = MAC to port; routing = destination prefix to next hop/interface; NAT/PAT = internal to translated connection.');
    note('ARP and switching · 12 minutes · SP-18–24','On @Host A run ping 192.168.1.20. Predict the ARP target and Ethernet destination before stepping. Inspect the request, reply, then the separate ICMP packet. @Review Switch learns the SOURCE and forwards using the DESTINATION. Repeat with warm caches.\nThen clear ONLY the switch MAC table, leaving host ARP caches intact, and immediately ping again. Observe unknown-unicast flooding to Host C; the destination MAC remains unicast. Host C discards it. Reload to reset.',sw.id);
    note('Explain the evidence','An ARP request uses ff:ff:ff:ff:ff:ff; its reply is normally unicast. ARP is not an IPv4 packet. A switch need only know this destination, not every host.\nSource traffic refreshes MAC learning; merely forwarding TO a destination does not refresh its age. Observe the timer, but do not wait for expiration during the review. Clearing a table demonstrates a missing entry, not elapsed aging. Study-guide aging durations need not equal simulator timers.',client.id);
   }else{
    note('VLAN boundaries · 5 minutes · SP-26','On @Host A run ping 192.168.1.20, then ping 192.168.1.30. All hosts use /24, but A/B are VLAN 10 and C/D are VLAN 20. Predict which ports receive ARP. Inspect @Review Switch.\nExpected: same-VLAN ping succeeds; the other VLAN is unreachable. Sharing an IP prefix or physical switch does not bridge VLANs. Communication between VLANs requires Layer 3 routing and appropriate addressing/configuration.',sw.id);
    note('Exit check · 2 minutes','Without notes: 1. For a remote destination, whose IP is resolved by ARP? 2. Does a switch learn source or destination? 3. Which of MAC, IP and TTL change at an ordinary router? 4. Does /0 still match when /26 wins? 5. Which DHCP message confirms a lease?\nAnswers: local next hop; source; MAC and TTL (IP endpoints unchanged without NAT); yes; DHCPACK.\nContinue studying TCP SP-1–9 separately. OSPF/SP-15 is excluded.');
   }
  }else if(['routing','ttl','subnets','lookup'].includes(key)){
   const two=['ttl','lookup'].includes(key),sub=key==='subnets';
   client=host('Host A',sub?'172.16.4.130':'192.168.1.10',110,230,sub?26:24);
   const left=add('switch','Left Switch',280,230),r1=add('router','Router 1',450,230),r2=two?add('router','Router 2',640,230):null,right=add('switch','Right Switch',two?810:640,230),dest=host('Host B',sub?'172.16.4.195':'192.168.2.20',two?980:810,230,sub?26:24);
   n.configureInterface(r1.id,'p0',sub?'172.16.4.129':'192.168.1.1',sub?26:24);
   const out=r2||r1;n.configureInterface(out.id,'p1',sub?'172.16.4.193':'192.168.2.1',sub?26:24);
   n.configureGateway(client.id,r1.ports[0].ip);n.configureGateway(dest.id,out.ports[1].ip);
   n.connect(client.id,'p0',left.id,'p0');n.connect(left.id,'p1',r1.id,'p0');n.connect(out.id,'p1',right.id,'p0');n.connect(right.id,'p1',dest.id,'p0');
   if(two){n.configureInterface(r1.id,'p1','10.0.0.1',30);n.configureInterface(r2.id,'p0','10.0.0.2',30);n.connect(r1.id,'p1',r2.id,'p0');n.setStaticRoute(r1.id,'192.168.2.0',24,'10.0.0.2','remote-lan');n.setStaticRoute(r2.id,'192.168.1.0',24,'10.0.0.1','return-lan');watch(r2,'routing','icmp');}
   watch(r1,'arp','routing','icmp');focus=r1;
   if(key==='routing')note('Cross-LAN delivery · 8 minutes · SP-25','On @Host A run ping 192.168.2.20. First predict: ARP for Host B or 192.168.1.1? Watch @Router 1 and compare incoming/outgoing Ethernet source/destination, IP source/destination and TTL.\nExpected: resolve the local gateway; replace MAC addresses at the router; preserve IP endpoints; decrement TTL from 64 to 63. Switches do not decrement TTL. If outgoing ARP is needed, the IP packet waits; an ARP reply releases it, not converts into it.',r1.id);
   if(key==='ttl')note('TTL and traceroute · 2 minutes · SP-17','On @Host A run tracert 192.168.2.20. Predict where TTL 1 and TTL 2 expire. Inspect @Router 1 and @Router 2.\nA packet starting at TTL 2 leaves Router 1 with TTL 1; Router 2 discards it and usually returns ICMP Time Exceeded. Increasing probe TTLs reveals successive routers. These routes are STATIC: no OSPF is enabled.',r1.id);
   if(sub){note('Subnet boundaries · 7 minutes · SP-10–11','Before running ping 172.16.4.195 on @Host A, calculate the /26 boundaries. Left network: 172.16.4.128/26; right: 172.16.4.192/26. Why does .130 send through a gateway to reach .195?\nExpected left range: network .128, broadcast .191, usable .129–.190. Right: network .192, broadcast .255, usable .193–.254. Each has 62 usable hosts. Verify the delivery path on the canvas.',client.id);note('Allocation on paper · SP-11','Allocate 172.16.0.0/24 in order for 45, 20 and 8 hosts. Show 2^h - 2, alignment and non-overlap before checking below.\nOperations: /26, .0–.63, usable .1–.62. Finance: /27, .64–.95, usable .65–.94. IT: /28, .96–.111, usable .97–.110. Allocated 64+32+16=112 addresses; 144 remain. This is a paper exercise; the displayed topology illustrates SP-10, not these department allocations.');}
   if(key==='lookup'){n.setStaticRoute(r1.id,'192.168.2.0',26,'10.0.0.2','specific-lan');n.setStaticRoute(r1.id,'0.0.0.0',0,'10.0.0.2','default');note('Longest-prefix match · 8 minutes · SP-16','On @Host A run ping 192.168.2.20. Inspect @Router 1 Routing Watch: /26, /24 and /0 all match. /26 wins because it is most specific. Remove the specific-lan /26 static route in the inspector and repeat: /24 wins. Reload this lesson to restore it.\nAll three routes deliberately share a next hop. This demonstrates route selection, NOT different physical paths. Default still matches when another route wins.',r1.id);note('Predict the winning interface · SP-16','Paper table: A=10.10.0.0/16 via interface 0; B=10.10.1.0/24 via 1; C=10.10.1.0/26 via 2; D=0.0.0.0/0 via 3.\nPredict .45 and .200 in 10.10.1, then 10.10.2.1 and 172.16.0.1.\nAnswers: C (all match), B (A/B/D match), A (A/D match), D. These addresses belong to the paper exercise, not the live topology.');}
  }else if(key==='dhcp'){
   client=add('host','DHCP Client',160,230);const sw=add('switch','LAN Switch',430,230),server=host('DHCP Server','192.168.1.2',700,120),r=add('router','Gateway',700,350);focus=server;
   n.configureInterface(r.id,'p0','192.168.1.1',24);n.configureDnsServer(server.id,{enabled:true,records:[{name:'server.example',address:server.ip,ttl:120}]});
   n.configureDhcpServer(server.id,{enabled:true,start:'192.168.1.100',end:'192.168.1.120',prefix:24,gateway:'192.168.1.1',dns:'192.168.1.2',leaseSeconds:600});n.configureAddressMode(client.id,'dhcp');
   [client,server,r].forEach((d,i)=>n.connect(d.id,'p0',sw.id,'p'+i));watch(client,'udp');watch(server,'udp');
   note('Initial DORA · 7 minutes · SP-12–13','On @DHCP Client run ipconfig /renew. The client begins UNLEASED. Predict Discover, Offer, Request, ACK; identify senders and recipients. Before ACK, ask whether the offer is a confirmed lease. Inspect the resulting address, mask, gateway and DNS configuration.\nDiscover broadcasts to find servers. Initial Request broadcasts to announce the selected offer/server. ACK confirms the lease. Offer/ACK delivery can vary with client state and flags.',client.id);
   note('Initial allocation versus renewal','Run ipconfig after completion, then ping 192.168.1.2. @DHCP Server also supplies local DNS service. @Gateway provides a configured local gateway, not Internet access in this lesson.\nA second ipconfig /renew with a valid lease demonstrates renewal, not necessarily four-message DORA. Reload this lesson for a fresh unleased client.',server.id);
  }else if(key==='nat'){
   const example=Examples.internet(Network);n=example.network;client=n.device(example.clientId);n.notes=[];focus=n.devices.find(d=>d.name==='NAT Gateway');n.devices.forEach(d=>d.watch=false);watch(focus,'nat');
   note('NAT/PAT · 6 minutes · SP-14','Open the Browser applications on @Browser A and @Browser B; visit http://www.internet.example/ in each. DNS resolves the name to 198.51.100.10. Inspect @NAT Gateway translations and compare one outbound connection with its return traffic.\nTwo private clients share the outside IP. Use the ACTUAL displayed source-port mappings; do not assume source ports are preserved. Follow the inbound destination translation to the right internal client.',focus.id);
   note('Explain the return path','Which public destination address/port and protocol identify the connection mapping? Why does an unsolicited inbound connection normally lack a dynamic mapping? How does NAT differ from ordinary routing, which preserves IP endpoints?\nSP-14 explicitly preserves port 4400: follow that stated assumption in the paper problem. No low-level TCP sequence/ACK, congestion-control or OSPF work is part of this lesson.');
  }
  n.title='Final Exam · '+lessons.find(l=>l[0]===key)[1];
  return {network:n,clientId:client.id,focusId:focus?.id};
 }
 const api={lessons,create};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NetworkExplorerFinalExam=api;
})(globalThis);
