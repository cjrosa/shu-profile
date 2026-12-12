/* Watch selects explanations, independently of traffic visibility. */
(function (root) {
  "use strict";
  const labels = {
    physical: "Physical / signals and link timing",
    arp: "ARP / neighbor resolution", routing: "Routing / OSPF / longest-prefix match",
    switching: "MAC learning / switching", nat: "NAT / PAT", firewall: "Firewall policy",
    icmp: "ICMP / ping", tcp: "TCP", udp: "UDP / DNS / DHCP", other: "Other decisions"
  };
  function options(d) { return [...deviceOptions(d), "physical"]; }
  function deviceOptions(d) {
    if (d.firewallMode === "transparent") return ["firewall", "other"];
    if (d.type === "switch") return ["arp", "switching", "other"];
    if (d.type === "router") return ["arp", "routing", "nat", "firewall", "icmp", "tcp", "udp", "other"];
    return ["arp", "icmp", "tcp", "udp", "other"];
  }
  function categories(d, r) {
    const result = [], f = r.frame || {};
    if (r.routingTable || r.selectedRoute || r.ospf) result.push("routing");
    if (r.nat) result.push("nat");
    if (r.firewall) result.push("firewall");
    if (f.type === "ARP") result.push("arp");
    // DHCP can originate locally without an incoming frame, or wait for ARP.
    if (d.type === "host" && (r.kind === "dhcp-start" ||
        r.outgoingFrames?.some(o => o.frame.dhcp))) result.push("udp");
    if (!result.length) {
      if (d.type === "switch") result.push("switching");
      else if (d.type === "host") {
        if (f.protocol === "TCP") result.push("tcp");
        else if (f.protocol === "UDP") result.push("udp");
        else if (f.icmp || r.kind === "start" || r.kind === "timeout") result.push("icmp");
      }
      if (!result.length && r.outgoingFrames?.some(o => o.frame.type === "ARP")) result.push("arp");
    }
    if (d.type === 'host' || d.type === 'router' && d.firewallMode !== 'transparent') {
      for (const frame of [r.frame, ...(r.outgoingFrames || []).map(o => o.frame), ...(r.waitingPackets || []).map(w => w.packet)]) {
        const key = protocolCategory(frame);
        if (key && !result.includes(key)) result.push(key);
      }
    }
    if (!result.length) result.push("other");
    if (r.physical || r.physicalSent?.length) result.push("physical");
    return result;
  }
  function protocolCategory(frame) {
    if (!frame) return null;
    if (frame.type === 'ARP') return 'arp';
    if (frame.protocol === 'TCP') return 'tcp';
    if (frame.protocol === 'UDP') return 'udp';
    return frame.icmp || frame.protocol === 'ICMP' || frame.protocol === 1 ? 'icmp' : null;
  }
  function protocolReport(report, category) {
    return {...report, contextFrame: report.frame,
      frame: protocolCategory(report.frame) === category ? report.frame : undefined,
      outgoingFrames: (report.outgoingFrames || []).filter(o => protocolCategory(o.frame) === category)};
  }
  function matches(d, r) {
    return !!d?.watch && !r.kind?.endsWith("-application") &&
      (!Array.isArray(d.watchDecisions) || categories(d, r).some(k => d.watchDecisions.includes(k)));
  }
  function frameRelationship(d, incoming, outgoing, nat) {
    if (!incoming) return 'originated';
    if (incoming.type === 'ARP' && outgoing.type === 'IPv4') return 'released';
    if (incoming.type === 'IPv4' && outgoing.type === 'ARP') return 'resolution';
    if (incoming.type === 'ARP' && outgoing.type === 'ARP') return 'reply';
    const before = nat?.after || incoming;
    if (incoming.type === 'IPv4' && outgoing.type === 'IPv4' &&
        (d.type === 'router' || d.firewallMode === 'transparent') &&
        before.sip === outgoing.sip && before.dip === outgoing.dip &&
        before.protocol === outgoing.protocol && before.icmp === outgoing.icmp)
      return 'forwarded';
    return 'response';
  }
  function connectionMatches(link, report) {
    return !!(link?.watch && link.enabled && report?.kind === 'receive' &&
      report.link === link.id && report.frame);
  }
  const api = { labels, options, categories, matches, connectionMatches, frameRelationship, protocolCategory, protocolReport };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.NetworkExplorerWatch = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
