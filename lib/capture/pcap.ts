/**
 * Browser-side packet capture reader. Supports classic libpcap files (micro- and
 * nanosecond, either byte order) and pcapng (SHB, IDB, EPB, SPB blocks). Decodes
 * Ethernet / 802.1Q, raw IP, Linux cooked (SLL), ARP, IPv4, IPv6, ICMP, TCP, UDP,
 * DNS, a first HTTP/1.x line, and TLS record / handshake headers including SNI.
 *
 * Everything runs locally on an ArrayBuffer; nothing is uploaded.
 */

export interface DecodedField {
  name: string;
  value: string;
  /** Byte range in the frame, [start, end). */
  range?: [number, number];
}

export interface DecodedLayer {
  id: string;
  name: string;
  range: [number, number];
  fields: DecodedField[];
}

export interface CapturedPacket {
  index: number;
  /** Seconds since the first packet. */
  time: number;
  absTime: number;
  capturedLength: number;
  originalLength: number;
  linkType: number;
  data: Uint8Array;
  layers: DecodedLayer[];
  src: string;
  dst: string;
  protocol: string;
  info: string;
  /** Normalised conversation key, e.g. "TCP 10.0.0.1:443 ↔ 10.0.0.2:51000". */
  conversation?: string;
}

export interface CaptureFile {
  format: "pcap" | "pcapng";
  packets: CapturedPacket[];
  warnings: string[];
}

export class CaptureParseError extends Error {}

export const LINKTYPE = { ETHERNET: 1, RAW: 101, LINUX_SLL: 113, IPV4: 228, IPV6: 229 } as const;
const MAX_PACKETS = 20000;

const hex2 = (n: number) => n.toString(16).padStart(2, "0");
export const macStr = (b: Uint8Array, o: number) => Array.from(b.subarray(o, o + 6), hex2).join(":");
export const ipv4Str = (b: Uint8Array, o: number) => `${b[o]}.${b[o + 1]}.${b[o + 2]}.${b[o + 3]}`;

export function ipv6Str(b: Uint8Array, o: number): string {
  const groups: string[] = [];
  for (let i = 0; i < 8; i++) groups.push(((b[o + 2 * i] << 8) | b[o + 2 * i + 1]).toString(16));
  // Compress the longest run of zero groups.
  let best = -1, bestLen = 0;
  for (let i = 0; i < 8; ) {
    if (groups[i] !== "0") { i++; continue; }
    let j = i;
    while (j < 8 && groups[j] === "0") j++;
    if (j - i > bestLen && j - i > 1) { best = i; bestLen = j - i; }
    i = j;
  }
  if (best < 0) return groups.join(":");
  return `${groups.slice(0, best).join(":")}::${groups.slice(best + bestLen).join(":")}`;
}

const u16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

const IP_PROTO: Record<number, string> = { 1: "ICMP", 6: "TCP", 17: "UDP", 58: "ICMPv6" };
const DNS_TYPES: Record<number, string> = { 1: "A", 2: "NS", 5: "CNAME", 6: "SOA", 12: "PTR", 15: "MX", 16: "TXT", 28: "AAAA", 33: "SRV", 65: "HTTPS" };
const TLS_CONTENT: Record<number, string> = { 20: "ChangeCipherSpec", 21: "Alert", 22: "Handshake", 23: "Application Data" };
const TLS_HS: Record<number, string> = { 1: "Client Hello", 2: "Server Hello", 4: "New Session Ticket", 8: "Encrypted Extensions", 11: "Certificate", 12: "Server Key Exchange", 13: "Certificate Request", 14: "Server Hello Done", 15: "Certificate Verify", 16: "Client Key Exchange", 20: "Finished" };
const ICMP_TYPES: Record<number, string> = { 0: "Echo reply", 3: "Destination unreachable", 8: "Echo request", 11: "Time exceeded" };
const WELL_KNOWN: Record<number, string> = { 20: "FTP-data", 21: "FTP", 22: "SSH", 23: "Telnet", 25: "SMTP", 53: "DNS", 67: "DHCP", 68: "DHCP", 80: "HTTP", 123: "NTP", 443: "HTTPS", 853: "DoT", 3389: "RDP", 5353: "mDNS" };

function readDnsName(b: Uint8Array, start: number, offset: number, end: number, depth = 0): { name: string; next: number } {
  const labels: string[] = [];
  let o = offset;
  let next = -1;
  let guard = 0;
  while (o < end && guard++ < 128) {
    const len = b[o];
    if (len === 0) { o++; break; }
    if ((len & 0xc0) === 0xc0) {
      if (o + 1 >= end || depth > 8) break;
      const ptr = ((len & 0x3f) << 8) | b[o + 1];
      if (next < 0) next = o + 2;
      const inner = readDnsName(b, start, start + ptr, end, depth + 1);
      labels.push(inner.name);
      o = -1;
      break;
    }
    o++;
    labels.push(new TextDecoder().decode(b.subarray(o, Math.min(o + len, end))));
    o += len;
  }
  return { name: labels.filter(Boolean).join(".") || "<root>", next: next >= 0 ? next : o };
}

function decodeDns(b: Uint8Array, o: number, end: number, layers: DecodedLayer[]): string | null {
  if (end - o < 12) return null;
  const id = u16(b, o), flags = u16(b, o + 2);
  const qd = u16(b, o + 4), an = u16(b, o + 6);
  const isResponse = (flags & 0x8000) !== 0;
  const rcode = flags & 0xf;
  const fields: DecodedField[] = [
    { name: "Transaction ID", value: `0x${id.toString(16).padStart(4, "0")}`, range: [o, o + 2] },
    { name: "Flags", value: `0x${flags.toString(16).padStart(4, "0")} (${isResponse ? "response" : "query"}${isResponse ? `, rcode ${rcode}` : ""})`, range: [o + 2, o + 4] },
    { name: "Questions", value: String(qd), range: [o + 4, o + 6] },
    { name: "Answer RRs", value: String(an), range: [o + 6, o + 8] },
  ];
  let p = o + 12;
  const questions: string[] = [];
  for (let i = 0; i < qd && p < end; i++) {
    const { name, next } = readDnsName(b, o, p, end);
    if (next + 4 > end) break;
    const type = u16(b, next);
    questions.push(`${DNS_TYPES[type] ?? `type ${type}`} ${name}`);
    fields.push({ name: "Query", value: `${name} (${DNS_TYPES[type] ?? type})`, range: [p, next + 4] });
    p = next + 4;
  }
  const answers: string[] = [];
  for (let i = 0; i < an && p < end; i++) {
    const { name, next } = readDnsName(b, o, p, end);
    if (next + 10 > end) break;
    const type = u16(b, next), ttl = u32(b, next + 4), rdlen = u16(b, next + 8);
    const rd = next + 10;
    let value = `${rdlen} bytes`;
    if (type === 1 && rdlen === 4) value = ipv4Str(b, rd);
    else if (type === 28 && rdlen === 16) value = ipv6Str(b, rd);
    else if (type === 5 || type === 2 || type === 12) value = readDnsName(b, o, rd, end).name;
    answers.push(`${DNS_TYPES[type] ?? type} ${value}`);
    fields.push({ name: "Answer", value: `${name} ${DNS_TYPES[type] ?? type} ${value} (TTL ${ttl}s)`, range: [p, Math.min(rd + rdlen, end)] });
    p = rd + rdlen;
  }
  layers.push({ id: "dns", name: "Domain Name System", range: [o, end], fields });
  return isResponse ? `Standard query response ${questions.join(", ")}${answers.length ? " → " + answers.join(", ") : ""}` : `Standard query ${questions.join(", ")}`;
}

function decodeTls(b: Uint8Array, o: number, end: number, layers: DecodedLayer[]): string | null {
  if (end - o < 5) return null;
  const type = b[o];
  const major = b[o + 1];
  if (!TLS_CONTENT[type] || major !== 3) return null;
  const version = u16(b, o + 1);
  const parts: string[] = [];
  const fields: DecodedField[] = [];
  let p = o;
  let guard = 0;
  while (p + 5 <= end && guard++ < 16) {
    const ct = b[p];
    if (!TLS_CONTENT[ct]) break;
    const len = u16(b, p + 3);
    fields.push({ name: "Record", value: `${TLS_CONTENT[ct]}, version 0x${u16(b, p + 1).toString(16)}, length ${len}`, range: [p, Math.min(p + 5 + len, end)] });
    if (ct === 22 && p + 9 <= end) {
      const hs = b[p + 5];
      parts.push(TLS_HS[hs] ?? `Handshake ${hs}`);
      if (hs === 1) {
        const sni = extractSni(b, p + 5, Math.min(p + 5 + len, end));
        if (sni) {
          fields.push({ name: "Server Name Indication", value: `${sni.name} (sent in clear text)`, range: sni.range });
          parts[parts.length - 1] += ` (SNI ${sni.name})`;
        }
      }
    } else parts.push(TLS_CONTENT[ct]);
    p += 5 + len;
  }
  layers.push({ id: "tls", name: `Transport Layer Security (record version 0x${version.toString(16)})`, range: [o, end], fields });
  return parts.join(", ");
}

/** Finds the server_name extension inside a ClientHello handshake message. */
export function extractSni(b: Uint8Array, hsStart: number, end: number): { name: string; range: [number, number] } | null {
  let p = hsStart + 4; // handshake type(1) + length(3)
  p += 2 + 32; // legacy_version + random
  if (p >= end) return null;
  p += 1 + b[p]; // session id
  if (p + 2 > end) return null;
  p += 2 + u16(b, p); // cipher suites
  if (p >= end) return null;
  p += 1 + b[p]; // compression methods
  if (p + 2 > end) return null;
  const extEnd = Math.min(end, p + 2 + u16(b, p));
  p += 2;
  while (p + 4 <= extEnd) {
    const type = u16(b, p), len = u16(b, p + 2);
    if (type === 0 && p + 9 <= extEnd) {
      const nameLen = u16(b, p + 7);
      const s = p + 9;
      return { name: new TextDecoder().decode(b.subarray(s, Math.min(s + nameLen, extEnd))), range: [p, Math.min(s + nameLen, extEnd)] };
    }
    p += 4 + len;
  }
  return null;
}

function decodeTransport(b: Uint8Array, proto: number, o: number, end: number, pkt: Partial<CapturedPacket>, layers: DecodedLayer[]) {
  if (proto === 6 && end - o >= 20) {
    const sp = u16(b, o), dp = u16(b, o + 2), seq = u32(b, o + 4), ack = u32(b, o + 8);
    const off = (b[o + 12] >> 4) * 4;
    const flagBits = b[o + 13];
    const flags = ["FIN", "SYN", "RST", "PSH", "ACK", "URG"].filter((_, i) => flagBits & (1 << i));
    const win = u16(b, o + 14);
    const payloadStart = Math.min(end, o + off);
    const payloadLen = end - payloadStart;
    layers.push({
      id: "tcp",
      name: `Transmission Control Protocol, ${sp} → ${dp}`,
      range: [o, payloadStart],
      fields: [
        { name: "Source port", value: `${sp}${WELL_KNOWN[sp] ? ` (${WELL_KNOWN[sp]})` : ""}`, range: [o, o + 2] },
        { name: "Destination port", value: `${dp}${WELL_KNOWN[dp] ? ` (${WELL_KNOWN[dp]})` : ""}`, range: [o + 2, o + 4] },
        { name: "Sequence number (raw)", value: String(seq), range: [o + 4, o + 8] },
        { name: "Acknowledgment number (raw)", value: String(ack), range: [o + 8, o + 12] },
        { name: "Header length", value: `${off} bytes`, range: [o + 12, o + 13] },
        { name: "Flags", value: flags.join(", ") || "none", range: [o + 13, o + 14] },
        { name: "Window", value: String(win), range: [o + 14, o + 16] },
        { name: "Checksum", value: `0x${u16(b, o + 16).toString(16).padStart(4, "0")}`, range: [o + 16, o + 18] },
        { name: "Payload", value: `${payloadLen} bytes` },
      ],
    });
    pkt.protocol = "TCP";
    pkt.info = `${sp} → ${dp} [${flags.join(", ")}] Seq=${seq} Ack=${ack} Win=${win} Len=${payloadLen}`;
    pkt.conversation = conversationKey("TCP", pkt.src!, sp, pkt.dst!, dp);
    if (payloadLen > 0) {
      const tls = decodeTls(b, payloadStart, end, layers);
      if (tls) { pkt.protocol = "TLS"; pkt.info = tls; return; }
      const head = new TextDecoder().decode(b.subarray(payloadStart, Math.min(end, payloadStart + 200)));
      const line = head.split("\r\n")[0];
      if (/^(GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH) \S+ HTTP\/1\.[01]$/.test(line) || /^HTTP\/1\.[01] \d{3}/.test(line)) {
        layers.push({ id: "http", name: "Hypertext Transfer Protocol", range: [payloadStart, end], fields: head.split("\r\n").filter(Boolean).slice(0, 8).map((h, i) => ({ name: i === 0 ? "Start line" : "Header", value: h })) });
        pkt.protocol = "HTTP";
        pkt.info = line;
        return;
      }
      if ((sp === 53 || dp === 53) && end - payloadStart > 2) {
        const dns = decodeDns(b, payloadStart + 2, end, layers);
        if (dns) { pkt.protocol = "DNS"; pkt.info = dns; }
      }
    }
    return;
  }
  if (proto === 17 && end - o >= 8) {
    const sp = u16(b, o), dp = u16(b, o + 2), len = u16(b, o + 4);
    layers.push({
      id: "udp",
      name: `User Datagram Protocol, ${sp} → ${dp}`,
      range: [o, o + 8],
      fields: [
        { name: "Source port", value: `${sp}${WELL_KNOWN[sp] ? ` (${WELL_KNOWN[sp]})` : ""}`, range: [o, o + 2] },
        { name: "Destination port", value: `${dp}${WELL_KNOWN[dp] ? ` (${WELL_KNOWN[dp]})` : ""}`, range: [o + 2, o + 4] },
        { name: "Length", value: String(len), range: [o + 4, o + 6] },
        { name: "Checksum", value: `0x${u16(b, o + 6).toString(16).padStart(4, "0")}`, range: [o + 6, o + 8] },
      ],
    });
    pkt.protocol = "UDP";
    pkt.info = `${sp} → ${dp} Len=${Math.max(0, len - 8)}`;
    pkt.conversation = conversationKey("UDP", pkt.src!, sp, pkt.dst!, dp);
    if (sp === 53 || dp === 53 || sp === 5353 || dp === 5353) {
      const dns = decodeDns(b, o + 8, end, layers);
      if (dns) { pkt.protocol = sp === 5353 || dp === 5353 ? "mDNS" : "DNS"; pkt.info = dns; }
    } else if (dp === 443 || sp === 443) {
      pkt.protocol = "QUIC?";
      pkt.info += " (UDP/443 — likely QUIC, payload encrypted)";
    }
    return;
  }
  if ((proto === 1 || proto === 58) && end - o >= 4) {
    const type = b[o], code = b[o + 1];
    const name = proto === 1 ? ICMP_TYPES[type] ?? `type ${type}` : `ICMPv6 type ${type}`;
    layers.push({ id: "icmp", name: proto === 1 ? "Internet Control Message Protocol" : "ICMPv6", range: [o, end], fields: [{ name: "Type", value: `${type} (${name})`, range: [o, o + 1] }, { name: "Code", value: String(code), range: [o + 1, o + 2] }] });
    pkt.protocol = proto === 1 ? "ICMP" : "ICMPv6";
    pkt.info = name;
  }
}

function conversationKey(proto: string, a: string, ap: number, b: string, bp: number) {
  const x = `${a}:${ap}`, y = `${b}:${bp}`;
  return x < y ? `${proto} ${x} ↔ ${y}` : `${proto} ${y} ↔ ${x}`;
}

function decodeIp(b: Uint8Array, o: number, end: number, pkt: Partial<CapturedPacket>, layers: DecodedLayer[]) {
  if (o >= end) return;
  const version = b[o] >> 4;
  if (version === 4 && end - o >= 20) {
    const ihl = (b[o] & 0xf) * 4;
    const total = u16(b, o + 2);
    const ttl = b[o + 8], proto = b[o + 9];
    pkt.src = ipv4Str(b, o + 12);
    pkt.dst = ipv4Str(b, o + 16);
    const fragOff = u16(b, o + 6) & 0x1fff;
    layers.push({
      id: "ipv4",
      name: `Internet Protocol Version 4, ${pkt.src} → ${pkt.dst}`,
      range: [o, o + ihl],
      fields: [
        { name: "Version / header length", value: `4 / ${ihl} bytes`, range: [o, o + 1] },
        { name: "Total length", value: String(total), range: [o + 2, o + 4] },
        { name: "Identification", value: `0x${u16(b, o + 4).toString(16).padStart(4, "0")}`, range: [o + 4, o + 6] },
        { name: "Fragment offset", value: String(fragOff * 8), range: [o + 6, o + 8] },
        { name: "Time to live", value: String(ttl), range: [o + 8, o + 9] },
        { name: "Protocol", value: `${proto} (${IP_PROTO[proto] ?? "other"})`, range: [o + 9, o + 10] },
        { name: "Header checksum", value: `0x${u16(b, o + 10).toString(16).padStart(4, "0")}`, range: [o + 10, o + 12] },
        { name: "Source address", value: pkt.src, range: [o + 12, o + 16] },
        { name: "Destination address", value: pkt.dst, range: [o + 16, o + 20] },
      ],
    });
    pkt.protocol = IP_PROTO[proto] ?? `IP proto ${proto}`;
    pkt.info = `IPv4 protocol ${proto}`;
    const ipEnd = Math.min(end, o + Math.max(total, ihl));
    if (fragOff === 0) decodeTransport(b, proto, o + ihl, ipEnd, pkt, layers);
    else pkt.info = `Fragment (offset ${fragOff * 8})`;
    return;
  }
  if (version === 6 && end - o >= 40) {
    const plen = u16(b, o + 4), next = b[o + 6], hop = b[o + 7];
    pkt.src = ipv6Str(b, o + 8);
    pkt.dst = ipv6Str(b, o + 24);
    layers.push({
      id: "ipv6",
      name: `Internet Protocol Version 6, ${pkt.src} → ${pkt.dst}`,
      range: [o, o + 40],
      fields: [
        { name: "Payload length", value: String(plen), range: [o + 4, o + 6] },
        { name: "Next header", value: `${next} (${IP_PROTO[next] ?? "other"})`, range: [o + 6, o + 7] },
        { name: "Hop limit", value: String(hop), range: [o + 7, o + 8] },
        { name: "Source address", value: pkt.src, range: [o + 8, o + 24] },
        { name: "Destination address", value: pkt.dst, range: [o + 24, o + 40] },
      ],
    });
    pkt.protocol = IP_PROTO[next] ?? `IPv6 next ${next}`;
    pkt.info = `IPv6 next header ${next}`;
    decodeTransport(b, next, o + 40, Math.min(end, o + 40 + plen), pkt, layers);
  }
}

function decodeEtherPayload(b: Uint8Array, type: number, o: number, pkt: Partial<CapturedPacket>, layers: DecodedLayer[]) {
  const end = b.length;
  if (type === 0x0800 || type === 0x86dd) decodeIp(b, o, end, pkt, layers);
  else if (type === 0x0806 && end - o >= 28) {
    const op = u16(b, o + 6);
    const spa = ipv4Str(b, o + 14), tpa = ipv4Str(b, o + 24), sha = macStr(b, o + 8);
    layers.push({
      id: "arp",
      name: `Address Resolution Protocol (${op === 1 ? "request" : "reply"})`,
      range: [o, o + 28],
      fields: [
        { name: "Opcode", value: op === 1 ? "1 (request)" : op === 2 ? "2 (reply)" : String(op), range: [o + 6, o + 8] },
        { name: "Sender MAC", value: sha, range: [o + 8, o + 14] },
        { name: "Sender IP", value: spa, range: [o + 14, o + 18] },
        { name: "Target MAC", value: macStr(b, o + 18), range: [o + 18, o + 24] },
        { name: "Target IP", value: tpa, range: [o + 24, o + 28] },
      ],
    });
    pkt.src = sha;
    pkt.dst = op === 1 ? "Broadcast" : macStr(b, o + 18);
    pkt.protocol = "ARP";
    pkt.info = op === 1 ? `Who has ${tpa}? Tell ${spa}` : `${spa} is at ${sha}`;
  } else {
    pkt.protocol = `EtherType 0x${type.toString(16).padStart(4, "0")}`;
  }
}

export function decodeFrame(data: Uint8Array, linkType: number): Pick<CapturedPacket, "layers" | "src" | "dst" | "protocol" | "info" | "conversation"> {
  const layers: DecodedLayer[] = [];
  const pkt: Partial<CapturedPacket> = { src: "", dst: "", protocol: "Unknown", info: "" };
  try {
    if (linkType === LINKTYPE.ETHERNET && data.length >= 14) {
      let type = u16(data, 12);
      let o = 14;
      const fields: DecodedField[] = [
        { name: "Destination MAC", value: macStr(data, 0), range: [0, 6] },
        { name: "Source MAC", value: macStr(data, 6), range: [6, 12] },
      ];
      while ((type === 0x8100 || type === 0x88a8) && data.length >= o + 4) {
        fields.push({ name: "802.1Q VLAN ID", value: String(u16(data, o) & 0x0fff), range: [o - 2, o + 2] });
        type = u16(data, o + 2);
        o += 4;
      }
      fields.push({ name: "EtherType", value: `0x${type.toString(16).padStart(4, "0")}${type === 0x0800 ? " (IPv4)" : type === 0x86dd ? " (IPv6)" : type === 0x0806 ? " (ARP)" : ""}`, range: [o - 2, o] });
      layers.push({ id: "eth", name: `Ethernet II, ${macStr(data, 6)} → ${macStr(data, 0)}`, range: [0, o], fields });
      pkt.src = macStr(data, 6);
      pkt.dst = macStr(data, 0);
      decodeEtherPayload(data, type, o, pkt, layers);
    } else if (linkType === LINKTYPE.LINUX_SLL && data.length >= 16) {
      const type = u16(data, 14);
      layers.push({ id: "sll", name: "Linux cooked capture", range: [0, 16], fields: [{ name: "Protocol", value: `0x${type.toString(16)}`, range: [14, 16] }] });
      decodeEtherPayload(data, type, 16, pkt, layers);
    } else if (linkType === LINKTYPE.RAW || linkType === LINKTYPE.IPV4 || linkType === LINKTYPE.IPV6) {
      decodeIp(data, 0, data.length, pkt, layers);
    } else if (linkType === LINKTYPE.ETHERNET || linkType === LINKTYPE.LINUX_SLL) {
      pkt.info = "Frame too short to decode";
    } else {
      pkt.protocol = `Link type ${linkType}`;
      pkt.info = "Unsupported link type";
    }
  } catch {
    pkt.info = (pkt.info ? pkt.info + " " : "") + "[malformed]";
  }
  return { layers, src: pkt.src!, dst: pkt.dst!, protocol: pkt.protocol!, info: pkt.info!, conversation: pkt.conversation };
}

type RawPacket = Omit<CapturedPacket, "time" | "layers" | "src" | "dst" | "protocol" | "info" | "conversation">;

function finish(raw: RawPacket[]): CapturedPacket[] {
  const t0 = raw.length ? raw[0].absTime : 0;
  return raw.map((r) => ({ ...r, time: r.absTime - t0, ...decodeFrame(r.data, r.linkType) }));
}

function parseClassic(buf: ArrayBuffer): CaptureFile {
  const view = new DataView(buf);
  const magic = view.getUint32(0, false);
  let little: boolean;
  let nano = false;
  if (magic === 0xa1b2c3d4) little = false;
  else if (magic === 0xd4c3b2a1) little = true;
  else if (magic === 0xa1b23c4d) { little = false; nano = true; }
  else if (magic === 0x4d3cb2a1) { little = true; nano = true; }
  else throw new CaptureParseError("Not a pcap file");
  if (buf.byteLength < 24) throw new CaptureParseError("Truncated pcap header");
  const linkType = view.getUint32(20, little) & 0xffff;
  const warnings: string[] = [];
  const raw: RawPacket[] = [];
  let o = 24;
  while (o + 16 <= buf.byteLength && raw.length < MAX_PACKETS) {
    const sec = view.getUint32(o, little), frac = view.getUint32(o + 4, little);
    const incl = view.getUint32(o + 8, little), orig = view.getUint32(o + 12, little);
    if (o + 16 + incl > buf.byteLength) { warnings.push(`Packet ${raw.length + 1} is truncated; stopped reading.`); break; }
    raw.push({ index: raw.length + 1, absTime: sec + frac / (nano ? 1e9 : 1e6), capturedLength: incl, originalLength: orig, linkType, data: new Uint8Array(buf, o + 16, incl) });
    o += 16 + incl;
  }
  if (raw.length >= MAX_PACKETS) warnings.push(`Only the first ${MAX_PACKETS} packets were loaded.`);
  return { format: "pcap", packets: finish(raw), warnings };
}

function parseNg(buf: ArrayBuffer): CaptureFile {
  const view = new DataView(buf);
  const warnings: string[] = [];
  const raw: RawPacket[] = [];
  let little = true;
  let interfaces: { linkType: number; tsResol: number }[] = [];
  let o = 0;
  while (o + 12 <= buf.byteLength && raw.length < MAX_PACKETS) {
    let type = view.getUint32(o, little);
    if (type === 0x0a0d0d0a) {
      const bom = view.getUint32(o + 8, true);
      little = bom === 0x1a2b3c4d;
      type = 0x0a0d0d0a;
      interfaces = [];
    }
    const len = view.getUint32(o + 4, little);
    if (len < 12 || o + len > buf.byteLength) { warnings.push("Truncated pcapng block; stopped reading."); break; }
    if (type === 0x00000001) {
      const linkType = view.getUint16(o + 8, little);
      // Parse options for if_tsresol (code 9).
      let tsResol = 1e-6;
      let p = o + 16;
      while (p + 4 <= o + len - 4) {
        const code = view.getUint16(p, little), olen = view.getUint16(p + 2, little);
        if (code === 0) break;
        if (code === 9 && olen >= 1) {
          const v = view.getUint8(p + 4);
          tsResol = v & 0x80 ? Math.pow(2, -(v & 0x7f)) : Math.pow(10, -v);
        }
        p += 4 + Math.ceil(olen / 4) * 4;
      }
      interfaces.push({ linkType, tsResol });
    } else if (type === 0x00000006) {
      const ifId = view.getUint32(o + 8, little);
      const hi = view.getUint32(o + 12, little), lo = view.getUint32(o + 16, little);
      const capLen = view.getUint32(o + 20, little), origLen = view.getUint32(o + 24, little);
      const iface = interfaces[ifId] ?? { linkType: LINKTYPE.ETHERNET, tsResol: 1e-6 };
      const ts = (hi * 4294967296 + lo) * iface.tsResol;
      raw.push({ index: raw.length + 1, absTime: ts, capturedLength: capLen, originalLength: origLen, linkType: iface.linkType, data: new Uint8Array(buf, o + 28, Math.min(capLen, len - 32)) });
    } else if (type === 0x00000003) {
      const origLen = view.getUint32(o + 8, little);
      const iface = interfaces[0] ?? { linkType: LINKTYPE.ETHERNET, tsResol: 1e-6 };
      const capLen = Math.min(origLen, len - 16);
      raw.push({ index: raw.length + 1, absTime: raw.length ? raw[raw.length - 1].absTime : 0, capturedLength: capLen, originalLength: origLen, linkType: iface.linkType, data: new Uint8Array(buf, o + 12, capLen) });
    }
    o += len;
  }
  if (raw.length >= MAX_PACKETS) warnings.push(`Only the first ${MAX_PACKETS} packets were loaded.`);
  return { format: "pcapng", packets: finish(raw), warnings };
}

export function parseCapture(buf: ArrayBuffer): CaptureFile {
  if (buf.byteLength < 12) throw new CaptureParseError("File is too small to be a capture");
  const first = new DataView(buf).getUint32(0, false);
  if (first === 0x0a0d0d0a) return parseNg(buf);
  return parseClassic(buf);
}

export interface CaptureSummary {
  protocols: { name: string; packets: number; bytes: number }[];
  talkers: { host: string; packets: number; bytes: number }[];
  conversations: { key: string; packets: number; bytes: number; first: number; last: number }[];
  duration: number;
  bytes: number;
  sniNames: string[];
  dnsNames: string[];
}

export function summarize(packets: CapturedPacket[]): CaptureSummary {
  const proto = new Map<string, { packets: number; bytes: number }>();
  const hosts = new Map<string, { packets: number; bytes: number }>();
  const convs = new Map<string, { packets: number; bytes: number; first: number; last: number }>();
  const sni = new Set<string>();
  const dns = new Set<string>();
  let bytes = 0;
  for (const p of packets) {
    bytes += p.originalLength;
    const pr = proto.get(p.protocol) ?? { packets: 0, bytes: 0 };
    pr.packets++; pr.bytes += p.originalLength; proto.set(p.protocol, pr);
    for (const h of [p.src, p.dst]) {
      if (!h || h === "Broadcast") continue;
      const e = hosts.get(h) ?? { packets: 0, bytes: 0 };
      e.packets++; e.bytes += p.originalLength; hosts.set(h, e);
    }
    if (p.conversation) {
      const c = convs.get(p.conversation) ?? { packets: 0, bytes: 0, first: p.time, last: p.time };
      c.packets++; c.bytes += p.originalLength; c.last = p.time; convs.set(p.conversation, c);
    }
    for (const l of p.layers) {
      for (const f of l.fields) {
        if (f.name === "Server Name Indication") sni.add(f.value.replace(/ \(sent in clear text\)$/, ""));
        if (f.name === "Query") dns.add(f.value.replace(/ \(.*\)$/, ""));
      }
    }
  }
  const sortDesc = <T extends { bytes: number }>(a: T, b: T) => b.bytes - a.bytes;
  return {
    protocols: [...proto].map(([name, v]) => ({ name, ...v })).sort(sortDesc),
    talkers: [...hosts].map(([host, v]) => ({ host, ...v })).sort(sortDesc),
    conversations: [...convs].map(([key, v]) => ({ key, ...v })).sort(sortDesc),
    duration: packets.length ? packets[packets.length - 1].time : 0,
    bytes,
    sniNames: [...sni],
    dnsNames: [...dns],
  };
}

/** Simple display filter: protocol name, address substring, port, or "a && b". */
export function matchesFilter(p: CapturedPacket, filter: string): boolean {
  const terms = filter.toLowerCase().split("&&").map((s) => s.trim()).filter(Boolean);
  return terms.every((term) => {
    const neg = term.startsWith("!");
    const t = neg ? term.slice(1).trim() : term;
    const hit =
      p.protocol.toLowerCase() === t ||
      p.layers.some((l) => l.id === t) ||
      p.src.toLowerCase().includes(t) ||
      p.dst.toLowerCase().includes(t) ||
      (/^\d+$/.test(t) && p.layers.some((l) => (l.id === "tcp" || l.id === "udp") && l.fields.some((f) => f.name.endsWith("port") && f.value.split(" ")[0] === t))) ||
      p.info.toLowerCase().includes(t);
    return neg ? !hit : hit;
  });
}
