# Network Explorer

Open [Network Explorer](../cs339/network_explorer.html) directly or from the CS-339 hub. No build or server is required.

## First lesson

Add two hosts and a switch. Connect each host's eth0 to a separate switch port. Configure 192.168.1.10/24 and 192.168.1.20/24. Select the switch and enable **Watch this device**, then ping the second host from the first. Continue through the switch examinations to see ARP flooding, source-MAC learning, and destination-MAC forwarding. Repeat the ping to compare the cached exchange. The example button supplies the same network.

Each watched device pauses traffic with an examination overlay. It shows the incoming frame, table before processing, explanation, table after processing, and egress ports. Continue commits the staged event. Multiple broadcast recipients are processed sequentially. Run/Pause/Step use the same event queue.

## Files and extension boundaries

- [Engine](../assets/js/network-explorer-engine.js): topology, interfaces, event queue, ARP, MAC learning, ICMP. Exports to the browser and Node tests.
- [UI](../assets/js/network-explorer-ui.js): SVG topology, connection picker, inspector, examination dialogs, commands, examples, save/load.
- [Styles](../assets/css/pages/network-explorer.css): standalone course-style layout.
- [Tests](../tests/network-explorer.test.cjs): protocol and topology checks, run with `node --test tests/network-explorer.test.cjs`.

## ARP security

[ARP security engine](../assets/js/network-explorer-arp-security.js) owns bounded forged Request/Reply runs, endpoint discovery through real simulated ARP, drop/forward interception, and switch ingress inspection. [ARP security Inspector](../assets/js/network-explorer-arp-security-ui.js) renders application controls, static bindings, trust settings, and bounded decision/capture logs. The three Home → Security examples cover gateway impersonation, hidden interception, and a protected LAN. See the [manual workflow](../cs339/network_explorer_manual.html#arp-security).

ARP frames carry separate `sha`/`tha` fields alongside Ethernet `src`/`dst`; `sip`/`tip` remain the ARP protocol addresses. Older in-memory frames without hardware fields fall back to Ethernet values. Targeted requests and unsolicited replies update dynamic endpoint caches; gratuitous announcements are not modeled. Forwarding is Ethernet relaying (no TTL change), preserves HTTP/TLS/TCP state, and carries an internal relay guard to prevent loops. TLS records never expose plaintext through the attacker log.

Switch `arpInspection` stores enabled VLAN IDs, independently trusted ports, and approved static IP/MAC/VLAN/port bindings. Validation runs before MAC learning and forwarding. This vendor-neutral teaching policy applies immediately through the Inspector for both platform profiles; it does not implement vendor security CLI syntax or DHCP snooping. Unlike normal topology edits, policy changes preserve runtime caches. `clearArpCache(id)` repairs an endpoint independently; global reset cancels attacks and clears runtime observations. Stop cancels future forged sends but retains forwarding until reset. Only configuration survives save/load.

Victim and impersonated address fields support the existing `@` picker, including router interfaces. Technique, direction, and traffic controls use the shared accessible SVG dropdown component. Run `node --test tests/network-explorer-arp-security.test.cjs` for targeted coverage, and `node --test tests/network-explorer*.test.cjs` for Network Explorer regression coverage.

Topology JSON version 1 stores configuration, interface identities, layout, and watched devices. Runtime caches and queued exchanges are not persisted. Configuration changes reset runtime state and are blocked during an exchange; clearing learned state cancels the exchange explicitly. Both MAC and ARP entries expire 120 seconds after learning, using wall-clock deadlines. Compact ring countdowns update while idle; expiry removes live entries and learning refreshes the deadline. The clock advances with events, not wall time, and animation speed does not affect outcomes.

## Scope and expansion

This release models untagged Ethernet, IPv4 host interfaces, ARP, and a single ICMP Echo exchange per ping. It blocks Layer 2 loops, requires /1–/30 unicast host configuration, and does not model physical errors, bandwidth contention, real operating-system timing, or real network access. Access VLANs are supported. Connected routing and default gateways are supported. Static routes are supported. DHCP supports local clients and routed relay. DNS, NAT, trunks, and spanning tree are not implemented.

Later add service handlers for DNS and transport messages for TCP/HTTP and NAT. Retain stable device/interface IDs and structured reports so terminal output, animations, and examination use the same state. As lesson count grows, move the initial UI lesson checks to a dedicated lesson-data module. Do not couple this explorer to runtime state in the existing visualizers.

## Access VLANs

All switch ports start in access VLAN 1. Click a port to change its access VLAN or administrative state; right-click for quick enable/disable. Create and name VLANs in the inspector. Configuration changes clear learned state. The Two VLANs example has hosts 1/2 on VLAN 10 and hosts 3/4 on VLAN 20, using the same IP subnet to expose Layer 2 isolation.

The CLI supports `configure terminal`, `vlan 10`, `name Students`, `exit`, `interface P1`, `switchport mode access`, `switchport access vlan 10`, `shutdown`, `no shutdown`, and `end`. Use `show vlan brief`, `show interfaces switchport`, and `show mac address-table` (optionally `vlan 10`). `exit` leaves a configuration mode; at the top level it dismisses the console. `close` always dismisses it.

MAC learning and flooding are scoped to the ingress access VLAN. Watch explains excluded ports, and capture lists switch classification in its VLAN column (filter `vlan.id==10`). These are untagged access frames, not 802.1Q tags. Saved topology remains version 1; older networks load with all ports in VLAN 1. Trunks are deferred; separate physical router interfaces can connect access networks.

## Global platform setting

The header's Global settings control selects Cisco IOS or Palo Alto PAN-OS for the entire Layer 2 teaching model. Selection persists locally and is included in saved topology JSON; legacy saves continue to load. Switching preserves device IDs, cables, VLAN membership, colors, and layout. Cisco uses P1-P8 port names and immediate configuration. PAN-OS uses ethernet1/1-ethernet1/8, named VLAN objects, and shared UI/CLI candidate changes with Commit/Revert in the header. Host CLI follows its own Windows, Linux, or macOS selection.

PAN-OS syntax is a supported subset of the [official configuration hierarchy](https://docs.paloaltonetworks.com/ngfw/pan-os-cli-quick-start/cli-command-hierarchy/pan-os-11-2-configure-cli-command-hierarchy). Use `configure`, `set network interface ethernet ethernet1/1 layer2`, `set network vlan Students interface ethernet1/1`, `set network interface ethernet ethernet1/1 link-state down` (or `auto`), `show network vlan`, `show network interface ethernet`, `commit`, `revert config`, and `exit`. Operational commands include `show interface all` and `show mac all`. Quoted names and bracketed interface lists are accepted. Unassigned VLAN objects can be deleted with `delete network vlan Name`; the model retains its Default object.

Teaching simplifications: all switch interfaces are Layer 2, VLAN object internal IDs are not wire tags, and the app requires committing or reverting candidate changes before traffic or export. Commit/Revert cover the workspace's configuration together rather than modeling separate management sessions per physical appliance. Revert retains layout and watch choices. Examples load as committed configurations with Watch off. The switch profile does not model firewall policies, zones, or trunks. Routers support connected and static routing, with interface addresses configured through the inspector.

## Connected routing

Add a two-interface router from the palette. Click G0/0 or G0/1 to assign an IPv4 address/prefix or change administrative state. Enabled addressed interfaces add connected routes automatically; overlapping interface subnets are rejected. Hosts have an optional default gateway in their own subnet. Load Examples > Two subnets, then use Host 1's CLI to run `ping 192.168.2.20`. Examples start with Watch off; double-click the router to watch its decisions.

Off-subnet hosts ARP for their gateway, keeping the remote destination IP. Routers keep separate ARP entries per interface, resolve the directly connected next hop, replace the Ethernet header, preserve IP endpoints, and decrement IP TTL. Watch shows incoming/outgoing frames and connected-route decisions. Broadcasts stay on their LAN. Unreachable next hops and missing forward/return routes time out; routers return ICMP Destination Unreachable when no route matches and ICMP Time Exceeded when TTL expires, provided a return route exists. Unresolved ARP still times out.

The router console provides `show ip route`, `show ip interface brief`, and `show arp` as a small display-command subset. Configure addresses through the interface inspector; static routes can also be configured through the routing table or console. Router interfaces and host gateways persist in topology JSON; legacy hosts load without a gateway.

## Static routing

Examples > Two routers connects two /24 LANs through a /30 router link. Each router has a static return path to the other LAN. The routing table supports adding, editing, and deleting routes, including a default route (0.0.0.0/0). Forwarding selects the longest prefix, preferring connected routes for equal prefixes. Disabled interfaces withdraw their routes without deleting configuration. Watch highlights the chosen route and shows the next hop and rewritten frame.

Cisco configuration mode accepts `ip route NETWORK MASK NEXT_HOP` and `no ip route NETWORK MASK NEXT_HOP`; use `show ip route` to inspect routes. PAN-OS configuration mode accepts `set network virtual-router default routing-table ip static-route NAME destination NETWORK/PREFIX nexthop ip-address NEXT_HOP` and `delete network virtual-router default routing-table ip static-route NAME`, followed by `commit` or `revert config`. Use `show routing route` operationally. This teaching subset requires a complete destination and next hop in each set command, and only models the default virtual router. Next hops must be directly reachable; recursive routing and dynamic protocols are not modeled.

Command references: [Cisco ip route](https://www.cisco.com/E-Learning/bulk/public/tac/cim/cib/using_cisco_ios_software/cmdrefs/ip_route.htm) and [PAN-OS static routes](https://knowledgebase.paloaltonetworks.com/KCSArticleDetail?id=kA10g000000Cm2lCAC&lang=en_US).

## Traceroute and routing errors

On a Windows host run `tracert 192.168.2.20`; on Linux or macOS run `traceroute 192.168.2.20`. Load Two routers to see two router hops followed by the destination. Each probe starts with TTL 1, then 2, then 3, until the destination replies or the 30-hop limit is reached. This teaching subset sends one probe per hop, uses numeric IPv4 addresses, and does not simulate measured RTTs, DNS lookup, or optional command flags.

Windows sends ICMP Echo Requests. Linux/macOS send UDP probes to closed destination ports starting at 33434; a destination Port Unreachable response completes that trace. Intermediate routers return Time Exceeded. No matching route produces Network Unreachable and stops the trace. Silent hops show an asterisk and tracing continues. Error replies travel through ordinary routing and ARP; a missing return route therefore still causes a timeout. ICMP errors do not trigger further ICMP errors. Clear learned state cancels the trace.

Watch and Events show TTL, UDP ports, ICMP type/code, and the original destination quoted by an error. Pause can freeze any probe or response in flight.

References: [Windows tracert](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/tracert), [Linux traceroute](https://man7.org/linux/man-pages/man8/traceroute.8.html).


## DHCP application

Load Examples > DHCP LAN. Select DHCP Client and use the circular-arrow Acquire DHCP lease control, or run `ipconfig /renew` in its Windows terminal. The server at 192.168.1.2 offers addresses 192.168.1.100-120, a /24 prefix and a 120-second lease, with no default gateway. This simple example contains only a client, switch and server. After ACK, try `ping 192.168.1.2`.

Any manually addressed host can run the DHCP server application. Expand Applications > DHCP server and use the small + beside Pools. Give each pool a unique name, endpoints, prefix, optional gateway and lease duration, then save with the disk icon. Enable the server after saving its first pool. Expand an existing pool to edit or delete it; X cancels unsaved changes. Each pool serves a different, non-overlapping subnet, either local or relayed. Pool size is limited to 1024 addresses and lease duration to 30-86400 seconds. Known manually configured addresses, active client addresses and the gateway are excluded from allocation; conflict detection by ARP probe is not modeled.

Choose Automatic (DHCP) on a client to start acquisition (PAN-OS candidate changes must be committed first). IPv4 address, prefix and gateway become read-only and are installed only after ACK. Changing back to Manual clears the dynamic configuration. Windows supports `ipconfig /renew`, Linux `dhclient eth0`, and macOS `ipconfig set eth0 DHCP` for the simulated eth0 interface; these are educational command subsets, not programs executed on the user's computer.

Discover and selecting Request are broadcasts. The simulated client supports receiving unicast before IP configuration and clears the BOOTP broadcast flag, so Offer and ACK unicast directly to its MAC address. Watch explains each decision; Events supports a `dhcp` filter and shows message, UDP ports, transaction, pool parameters and broadcast/unicast delivery. VLAN isolation applies. Routers relay DHCP only when a server address is configured on the client-facing interface.

Client and server leases count down in real time, including while animation is paused. The renewal control sends a unicast Request/ACK exchange. Renewal is manual in this increment: automatic T1/T2, rebinding, NAK/retry handling and DHCP release are deferred. On expiry, the client loses its address/gateway and must acquire again. Clearing learned state cancels pending acquisition while retaining bound leases. Saved topologies include client mode and server configuration, but omit runtime leases and DHCP-assigned addresses; clients acquire again after loading. Examples start with Watch off.

Protocol reference: [RFC 2131](https://www.rfc-editor.org/rfc/rfc2131.html).


### Advanced DHCP relay example

Examples > DHCP relay places the client on 192.168.1.0/24 and the server at 192.168.2.2/24, with two routers joined by 10.0.0.0/30. The client-facing interface at 192.168.1.1 relays to 192.168.2.2. Static routes connect both LANs; the server uses gateway 192.168.2.1. All devices start with Watch off.

Click a router interface to set or clear its DHCP relay server address. The setting belongs on the client-facing interface; the transit router only needs ordinary routes. Relay settings use the same PAN-OS candidate/commit workflow as interface settings. Cisco relay configuration is also available in interface CLI mode. PAN-OS relay configuration remains in the inspector.

The relay receives Discover/Request broadcasts, sets giaddr to its client-facing IP, and sends unicast UDP 67-to-67 traffic to the server through routing and ARP. The server compares giaddr with its configured pool subnet and sends Offer/ACK back to the relay. The relay delivers the reply to the client MAC on the original LAN using UDP port 68. Watch and Events show giaddr and the incoming/outgoing headers. Missing relay configuration, a mismatched pool, or missing forward/return routes prevents acquisition. Manual renewal after acquisition uses normal routed unicast directly between client and server.

This version supports up to 32 named pools per host and one relay server per router interface. Local discovery selects the pool matching the server interface subnet; relayed discovery uses giaddr, and renewal uses the client source IP. Lease rows show the selected pool. Legacy single-pool saved topologies remain supported and appear as Default. Relay chaining and Option 82 are not modeled. To demonstrate DORA again, switch the client to Manual and back to Automatic, or reload the example. After acquisition, ping 192.168.2.2 to exercise the complete routed path.


Cisco DHCP relay CLI:

```text
configure terminal
interface GigabitEthernet0/0
ip helper-address 192.168.2.2
exit
end
```

In interface mode, use `no ip helper-address 192.168.2.2` to remove that helper. `G0/0` and `Gi0/0` aliases are accepted. `exit` returns from interface mode to global configuration; `end` returns directly to operational mode. The model permits one helper per interface and shares its value with the port dialog. Interface IPv4 addresses are still configured in the inspector.

### Canvas applications

Applications live in the left palette. Drag DHCP Server onto a host to install it, or place it on empty canvas and drag its top attachment anchor to a host. Clicking the palette adds an uninstalled application; its inspector also offers Connect to host, followed by a host click. Escape cancels connection. A host supports one DHCP server application with multiple pools.

Select the application icon to configure its enable state, pools and leases in the right inspector. The host inspector contains a compact shortcut to its installed application. Dashed attachment lines represent installation, not Ethernet cables: applications share the host address and interfaces, and traffic still arrives at the host. Move the host to move its application, or drag the application to adjust its position. Uninstall removes the server settings and server lease records while retaining the host and cables. Existing clients keep their leases until expiry. Existing DHCP saves and examples automatically display installed application icons. Detached applications and installed positions persist in saved networks.

### DNS application

The expanded and collapsed palettes both include DHCP and DNS applications. A host can run both. Install DNS, select its application icon, and add A records with the + control; each record contains a name, IPv4 address and TTL. Save, cancel and delete controls apply each record. Enable the application to answer queries. Names are case-insensitive and an optional trailing dot is accepted. This release supports local A and MX records (see Email applications), not recursion, forwarding, CNAME, IPv6, TCP fallback or negative caching.

Set the host DNS server address manually, or supply it in a DHCP pool. DHCP clients receive that setting in the ACK and lose it when their lease expires. `nslookup server.example` sends a UDP query to the configured DNS server. `ping server.example` resolves the name first and then sends ICMP. Ping may reuse an unexpired DNS cache entry; nslookup queries the server directly. The host inspector shows cached names, addresses and real-time TTL countdowns. Clear the simulated OS cache with Windows `ipconfig /flushdns`, Linux `resolvectl flush-caches`, or macOS `sudo dscacheutil -flushcache` (educational subsets of the OS commands).

DNS uses the existing ARP, VLAN and routing model. A host receiving a query delivers it to the DNS application in a separate animated step. Application Watch pauses there and explains the record lookup and response; Host Watch pauses at network arrival. Unknown names return NXDOMAIN. Unreachable or disabled servers time out without starting a ping. Events supports `dns` filtering and DNS question, response, answer and TTL details. Examples > DNS LAN provides a client, switch and server with `server.example` and `client.example` records. Watch starts off.

Application attachment paths now use device and application edge anchors. Animation follows the attachment curve. Canvas labels choose alternate positions when a connection crosses their normal position.

### Web browsing: HTTP over TCP

Install Web Server and Browser from either application palette. Web Server has an enable switch, TCP port (default 80), page title and plain-text body (up to 800 UTF-8 bytes). It serves / and /index.html; other paths return 404. Select Browser and open an http:// URL using a DNS name or IPv4 address and optional port. All browsing stays inside the simulation; page text is rendered as text, never executed as HTML or scripts.

Examples > Web browsing (DNS + TCP + HTTP) supplies a client, switch, and server with server.example. Opening the page resolves DNS (or uses the host cache), sends SYN / SYN-ACK / ACK, sends HTTP GET and its response, then closes both TCP directions with FIN and ACK. TCP sequence and acknowledgment numbers advance by UTF-8 payload bytes, and SYN/FIN each consume one number. Events supports tcp and http filters and exposes the TCP fields and HTTP message. Host Watch pauses at TCP processing; application Watch pauses at Browser request submission, Web Server request delivery, and Browser response delivery. Application Watch is also toggled by double-clicking its icon.

This is one small HTTP/1.1 connection per request: no TLS, retransmission, segmentation, congestion control, persistent connections, or full browser rendering. TIME-WAIT is abbreviated. Disabled or incorrect server ports return RST; unreachable paths time out; DNS failure prevents connection establishment. Applications, Watch settings, and positions persist; runtime pages and connections do not.

### Campus network example

Examples > Campus network creates three routers in a triangle, each with three interfaces and its own LAN switch. Client LAN is 192.168.10.0/24, Services LAN is 192.168.20.0/24, and Web LAN is 192.168.30.0/24. The router links use 10.0.12.0/30, 10.0.23.0/30 and 10.0.13.0/30. Static routes select the direct router neighbor for each remote LAN; automatic failover is not modeled.

Acquire a lease on Browser Client using the renew icon or ipconfig /renew. Client Router relays DHCP to 192.168.20.2; the pool supplies 192.168.10.100-120, gateway 192.168.10.1 and DNS 192.168.20.3. Open the Browser application and visit http://www.campus.example/ to resolve and fetch the page at 192.168.30.10. Watch starts off on all devices and applications. Three-interface routers and routed cycles persist in saved networks; Layer 2 cycles are still rejected.

Arrange spaces devices by connected branches, keeps routed triangles, places installed applications beside their hosts, and fits the complete drawing with padding. Fit network includes device/application labels and leaves space for the overview. Zoom supports 10-400%. Drag empty canvas space to pan; middle-drag or Space-drag also pans over devices. Pan changes only the camera. Placement and cable connection modes retain their gestures.

## UI maintenance

The page remains a static script-based application that works through the course viewer and directly from a local file. Keep the script order in [network_explorer.html](../cs339/network_explorer.html); no bundler is required.

- [UI controller](../assets/js/network-explorer-ui.js) owns the current network, selection, simulation scheduling, dialogs and protocol actions.
- [Terminal sessions](../assets/js/network-explorer-terminal.js) owns each device's transcript, command history, draft and scroll position. Simulation snapshots and configuration undo adopt the existing session map; opening a different network starts a fresh map even when device IDs are reused. Terminal data is not serialized into network saves.
- [Search](../assets/js/network-explorer-search.js) and [canvas pickers](../assets/js/network-explorer-pickers.js) receive a current-network getter and selection callbacks. Their refresh methods preserve focused result IDs. They own dropdown keyboard and outside-click behavior.
- [Inspector ports](../assets/js/network-explorer-inspector-ports.js) produces port and VLAN markup; the controller binds configuration actions.
- [Status](../assets/js/network-explorer-status.js) renders Ready or Running from explicit active/paused flags. Examination state stays in the controller; labels never control simulation behavior.
- [Actions](../assets/js/network-explorer-actions.js) registers commands and example metadata for Home and the guides, without hidden toolbar proxies.

The [stylesheet](../assets/css/pages/network-explorer.css) is formatted for review. Preserve cascade order when consolidating selectors: later component refinements can override earlier rules with equal specificity. Header, search and toolbar control sizes have shared CSS variables.

Run the focused suite with:

~~~powershell
node --test tests/network-explorer*.test.cjs
~~~

For browser regression checks, use a separate test tab: load Campus network, renew Browser Client's DHCP lease, resolve www.campus.example, then retrieve http://www.campus.example and check HTTP 200. Check animated traffic as well as Fast forward, Watch/Continue, per-device CLI drafts/history, detached Terminal/Dock, keyboard search and inventory pickers, and the course viewer. Verify desktop and narrow layouts before changing spacing.

## Internet and outbound NAT/PAT

Home > Advanced > Internet and NAT loads two private browser clients, a switch, a NAT gateway, an ISP router and a simulated DNS/Web server. Open either Browser and visit http://www.internet.example/. The ISP has no route to the private LAN; replies use the gateway outside address. Documentation address blocks represent public addresses in this simulation; no external requests are sent.

Any router can enable NAT/PAT with the switch in its Inspector. Choose None, Inside, or Outside / WAN in each router port settings dialog; roles save immediately. One outside interface and at least one inside interface are required before enabling NAT. Removing a required role disables NAT until the configuration is complete and you enable it again. NAT starts off on new routers. The NAT badge marks the router. The existing Subnets control provides all highlighting; subnets connected through the enabled NAT outside interface, including those beyond ordinary ISP routers, are labeled Outside on its cloud, in the subnet picker, and in its tooltip. Traversal respects enabled links, interfaces, and access VLANs, stops at other NAT gateways, and describes topology rather than guaranteed routing reachability. Each subnet retains its own cloud. There is no separate NAT overlay. Subnets Off hides the clouds and labels. The Internet example starts with all subnets highlighted. Outside means WAN, not necessarily globally routable addressing. Clearing a participating interface address disables NAT. PAN-OS settings use the existing candidate/commit workflow.

TCP and UDP mappings are scoped to the internal and remote endpoints, use distinct outside ports, and expire after 120 seconds of inactivity. ICMP echo uses the simulator probe identifier. Inspect mappings in the router Inspector; Watch displays the original received frame, translated outgoing frame, and translation explanation. Configurations persist; mappings do not, and clearing learned state removes them. This first increment omits port forwarding, hairpin NAT, ICMP error quotation translation (including full traceroute through NAT), and firewall policy. NAT is not a firewall implementation.

## Example groups and traffic filters

Home groups all ten examples into Basic, Intermediate, and Advanced accordions, in that order. Basic opens initially; expand another group to browse its examples.

The Activity filter also controls animated canvas packets and Watch pauses. Nonmatching traffic still runs and stays in capture history. Protocol filters (for example `tcp`), `ip.addr == 192.168.1.10`, source/destination IP or MAC filters, VLAN filters, and `tcp.port == 80` / `udp.port == 53` are supported. Use `srcport` or `dstport` for one direction. One expression can combine conditions with `and`, `or`, `not` (or `&&`, `||`, `!`) and parentheses. NOT binds before AND, then OR. Valid expressions apply automatically after a brief typing pause. Invalid syntax or field values show an error and leave the applied filter unchanged. The x inside the filter field clears it. Plain text continues to search event descriptions. This is a supported subset of display-filter syntax, not the full Wireshark language. NAT address and port matching uses the packet as observed at that hop.

The filter control in the status bar indicates whether an expression is active. Hover over the control to open a popup showing the expression and its scope; click it to open Activity and focus the filter field. Keyboard users can press Down Arrow to open the popup. During filtered traffic, a small status dot flashes green for included packets, red for excluded packets, or yellow when both occur in the same 700 ms window. The clear button removes the filter; Edit in Activity focuses the filter field. Escape or an outside click dismisses the popup.

The CLI @ picker includes hostnames from enabled DNS servers on the canvas alongside configured interface IPs. Search by hostname, record address, or DNS server name; selecting a DNS record inserts its hostname, leaving resolution to the simulation. Duplicate hostnames appear once. With no device selected, @ continues to select a CLI device.

## Operation history

The Operations dock records ping, traceroute, DNS, DHCP, web, and Nmap operations. [Operation recording](../assets/js/network-explorer-operations.js) annotates causal queue events and frames with an operation ID. Speculative engine clones annotate their reports, but the UI captures only committed events (including Immediate execution). Background protocol work does not create entries. Narration groups evidence into at most five expandable stages.

[Operations presentation](../assets/js/network-explorer-operations-ui.js) uses the existing dock, pop-out controls, SVG buttons, device navigation, and Activity. Replay presents recorded events on a separate topology with initial tables, freezes editing and maintenance, and restores the live network instance and camera on exit. It never re-executes a protocol operation. Run again invokes the original operation against the current network and records a new entry. Incident narration unlocks with the final hint, fault reveal, or verified repair.

Operations clears when another network is opened. Clear learned state retains entries and marks running operations interrupted. It is session-only, bounded to 50 recent/completed entries (active attempts are retained) and 2,000 recorded events per entry; truncated recordings are labeled. Relevant tests: node --test tests/network-explorer-operations.test.cjs. See the [manual workflow](../cs339/network_explorer_manual.html#operation-history).

## Email applications (SMTP, MX and IMAP)

Email Server (`mailserverServer`) stores domain, distinct smtpPort/submissionPort/imapPort listeners and users (name/password). Email Client (`mailclientServer`) stores address, username/password, smtpHost/smtpPort and imapHost/imapPort. Both are host applications with their own offsets, Watch flag and WatchPoints (smtp, mx, imap). Legacy topology v1 remains readable; new settings are validated before import adoption.

The mail module implements bounded SMTP submission/relay and IMAP mailbox sessions using dedicated TCP connection state, ordinary queued frames, shared ARP/routing/NAT/firewall processing, and separate application events. No direct client access to server mailboxes is used. SMTP uses EHLO, AUTH PLAIN, MAIL/RCPT, DATA and QUIT. IMAP uses LOGIN, SELECT INBOX, UID FETCH and LOGOUT; envelope fetch omits bodies, body fetch sets Seen. Structured packet annotations drive the teaching state machines; they are not an arbitrary SMTP/IMAP parser.

DNS accepts legacy A records and typed {type:'MX', name, preference, exchange, ttl} records. A cache keys retain the legacy hostname key; MX keys use MX:hostname, so record types cannot collide. NOERROR/NODATA, NXDOMAIN and null MX are distinct. Mail servers select up to eight MX candidates by ascending preference, resolve exchanger A records and relay on TCP 25; NODATA permits implicit A fallback. Equal preferences use configured order. A temporary failure has one bounded retry; permanent SMTP rejection does not try alternate recipients or bounce mail.

Runtime state: mailStore holds server mailboxes, mailViews holds the client snapshot, mailJobs holds submission/relay/access outcomes, and mailConnections holds TCP sessions. Mail serials remain monotonic over learned-state reset. Reset cancels exchanges and retains delivered messages; topology save excludes all runtime state. Explicit mailbox clearing removes server messages and cached client views. SMTP submission acceptance and remote delivery outcomes are separate. Lost final SMTP replies can leave delivery uncertain.

Application Watch uses the existing speculative trial network and only commits on Continue. mailScope/mailPoint classify SMTP, IMAP and MX decisions, including failures. Device TCP/routing Watch remains independent. Activity renders plaintext SMTP/IMAP and typed DNS answers. Mail methods participate in operation history/replay. Demo credentials persist in topology configuration; TLS, MIME/attachments, bounce notifications, IPv6, recursive DNS, background polling, arbitrary IMAP folders, TCP retransmission and congestion control are out of scope.

Example: Home > Special Applications > Email: SMTP, MX and IMAP. Alice (alpha.test) submits to Alpha Mail; DNS resolves beta.test MX then mail.beta.test A; Alpha relays to Beta Mail; Bob reads through IMAP. Demo passwords are demo. Tests cover cross-domain and local delivery, authentication/relay rejection, DNS policies/failover, reset/save/load, and speculative Watch isolation.

Email traffic: immediate SMTP/IMAP responses piggyback TCP acknowledgments; closing FIN also acknowledges the peer FIN. Separate ACKs remain for handshake completion and final close. Application processing remains a distinct Watch event, not another network transmission. Activity can show the same packet at multiple switch/router hops. Each Refresh/Read currently opens and closes its own IMAP session.

Email Client deletion uses `deleteMail(id, uid)` and an authenticated IMAP session: SELECT, UID STORE +FLAGS.SILENT (\Deleted), UID EXPUNGE, LOGOUT. UIDPLUS is advertised. Only the selected UID is expunged, including when other messages are marked Deleted. Client rows and the open message clear after acknowledgement; Watch exposes both server decisions. Deletion is permanent (no Trash folder).

Email server `deliveryMode` is `immediate` (legacy/default), `random`, or `manual`. Remote relay jobs hold outside the event queue with `held`, `deliveryMode`, and `remaining`; Random chooses 3-8 seconds. The idle UI clock advances remaining time, never while staged, running, candidate-editing, or step-paused. `deliverMail(serverId, jobId)` releases once through the existing MX/SMTP state machine. Settings retain held jobs and affect future submissions; reset cancels pending jobs. Local mailbox delivery is unchanged.
