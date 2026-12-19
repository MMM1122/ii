/**
 * Protocol construction for the Protocol Anatomy page: builds real byte
 * layouts for simplified TCP/UDP, IPv4 and Ethernet headers and computes the
 * genuine Internet checksum and Ethernet CRC-32 over those bytes.
 *
 * Simplifications (labelled in the UI): no IP/TCP options, a fixed window,
 * illustrative addresses from documentation ranges, and no Ethernet preamble.
 */

export interface HeaderField {
  key: string;
  label: string;
  value: string;
  bits: number;
  simplified?: boolean;
}

export interface Layer {
  id: "app" | "transport" | "network" | "link";
  pdu: "message" | "segment" | "datagram" | "packet" | "frame";
  name: string;
  headerBytes: number;
  trailerBytes: number;
  fields: HeaderField[];
}

export interface EncapsulationInput {
  message: string;
  transport: "TCP" | "UDP";
  srcPort: number;
  dstPort: number;
  seq: number;
  ack: number;
  srcIp: string;
  dstIp: string;
  ttl: number;
  srcMac: string;
  dstMac: string;
}

export const DEFAULT_ENCAP: EncapsulationInput = {
  message: "GET /index.html HTTP/1.1\r\nHost: example.test\r\n\r\n",
  transport: "TCP",
  srcPort: 51724,
  dstPort: 80,
  seq: 1001,
  ack: 5001,
  srcIp: "192.168.1.23",
  dstIp: "198.51.100.10",
  ttl: 64,
  srcMac: "02:00:5e:10:00:23",
  dstMac: "02:00:5e:10:00:01",
};

export function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

export function ipToBytes(ip: string): number[] {
  const parts = ip.split(".").map((x) => Number(x));
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) throw new Error(`Invalid IPv4 address: ${ip}`);
  return parts;
}

export function macToBytes(mac: string): number[] {
  const parts = mac.split(/[:-]/).map((x) => parseInt(x, 16));
  if (parts.length !== 6 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) throw new Error(`Invalid MAC address: ${mac}`);
  return parts;
}

/** RFC 1071 Internet checksum (16-bit ones' complement of the ones' complement sum). */
export function internetChecksum(bytes: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 2) {
    const hi = bytes[i];
    const lo = i + 1 < bytes.length ? bytes[i + 1] : 0;
    sum += (hi << 8) | lo;
    while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
  }
  return ~sum & 0xffff;
}

let crcTable: Uint32Array | null = null;
/** IEEE 802.3 CRC-32, as used for the Ethernet frame check sequence. */
export function crc32(bytes: ArrayLike<number>): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const u16 = (n: number) => [(n >>> 8) & 0xff, n & 0xff];
const u32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
export const hex = (n: number, width: number) => "0x" + n.toString(16).padStart(width, "0");

export function buildTransport(input: EncapsulationInput, payload: Uint8Array) {
  const src = ipToBytes(input.srcIp);
  const dst = ipToBytes(input.dstIp);
  if (input.transport === "TCP") {
    const flags = 0x18; // PSH + ACK
    const header = [
      ...u16(input.srcPort), ...u16(input.dstPort), ...u32(input.seq >>> 0), ...u32(input.ack >>> 0),
      0x50, flags, ...u16(65535), 0, 0, 0, 0,
    ];
    const len = header.length + payload.length;
    const pseudo = [...src, ...dst, 0, 6, ...u16(len)];
    const checksum = internetChecksum([...pseudo, ...header, ...payload]);
    header[16] = checksum >>> 8;
    header[17] = checksum & 0xff;
    return { bytes: [...header, ...payload], checksum, headerLength: header.length };
  }
  const len = 8 + payload.length;
  const header = [...u16(input.srcPort), ...u16(input.dstPort), ...u16(len), 0, 0];
  const pseudo = [...src, ...dst, 0, 17, ...u16(len)];
  let checksum = internetChecksum([...pseudo, ...header, ...payload]);
  if (checksum === 0) checksum = 0xffff;
  header[6] = checksum >>> 8;
  header[7] = checksum & 0xff;
  return { bytes: [...header, ...payload], checksum, headerLength: 8 };
}

export function buildIp(input: EncapsulationInput, segment: number[], identification = 0x1c46) {
  const total = 20 + segment.length;
  const proto = input.transport === "TCP" ? 6 : 17;
  const header = [0x45, 0x00, ...u16(total), ...u16(identification), 0x40, 0x00, input.ttl & 0xff, proto, 0, 0, ...ipToBytes(input.srcIp), ...ipToBytes(input.dstIp)];
  const checksum = internetChecksum(header);
  header[10] = checksum >>> 8;
  header[11] = checksum & 0xff;
  return { bytes: [...header, ...segment], checksum, total };
}

export function buildFrame(input: EncapsulationInput, packet: number[]) {
  const header = [...macToBytes(input.dstMac), ...macToBytes(input.srcMac), 0x08, 0x00];
  // Ethernet requires a 46-byte minimum payload; shorter payloads are padded.
  const padded = packet.length < 46 ? [...packet, ...new Array(46 - packet.length).fill(0)] : packet;
  const body = [...header, ...padded];
  const fcs = crc32(body);
  return { bytes: [...body, ...u32(fcs).reverse()], fcs, padding: padded.length - packet.length };
}

export function encapsulate(input: EncapsulationInput): { layers: Layer[]; totalBytes: number; frameBytes: number[]; payloadBytes: number } {
  const payload = utf8(input.message);
  const seg = buildTransport(input, payload);
  const ip = buildIp(input, seg.bytes);
  const frame = buildFrame(input, ip.bytes);
  const proto = input.transport === "TCP" ? 6 : 17;

  const transportFields: HeaderField[] =
    input.transport === "TCP"
      ? [
          { key: "srcPort", label: "Source port", value: String(input.srcPort), bits: 16 },
          { key: "dstPort", label: "Destination port", value: String(input.dstPort), bits: 16 },
          { key: "seq", label: "Sequence number", value: String(input.seq), bits: 32 },
          { key: "ack", label: "Acknowledgment number", value: String(input.ack), bits: 32 },
          { key: "offset", label: "Data offset", value: "5 (20 bytes, no options)", bits: 4, simplified: true },
          { key: "flags", label: "Flags", value: "PSH, ACK", bits: 9 },
          { key: "window", label: "Window", value: "65535", bits: 16, simplified: true },
          { key: "checksum", label: "Checksum", value: hex(seg.checksum, 4), bits: 16 },
          { key: "urgent", label: "Urgent pointer", value: "0", bits: 16 },
        ]
      : [
          { key: "srcPort", label: "Source port", value: String(input.srcPort), bits: 16 },
          { key: "dstPort", label: "Destination port", value: String(input.dstPort), bits: 16 },
          { key: "length", label: "Length", value: `${8 + payload.length} bytes`, bits: 16 },
          { key: "checksum", label: "Checksum", value: hex(seg.checksum, 4), bits: 16 },
        ];

  const layers: Layer[] = [
    {
      id: "app",
      pdu: "message",
      name: "HTTP",
      headerBytes: 0,
      trailerBytes: 0,
      fields: [{ key: "data", label: "Application data", value: `${payload.length} bytes`, bits: payload.length * 8 }],
    },
    {
      id: "transport",
      pdu: input.transport === "TCP" ? "segment" : "datagram",
      name: input.transport,
      headerBytes: seg.headerLength,
      trailerBytes: 0,
      fields: transportFields,
    },
    {
      id: "network",
      pdu: "packet",
      name: "IPv4",
      headerBytes: 20,
      trailerBytes: 0,
      fields: [
        { key: "version", label: "Version / IHL", value: "4 / 5 (20 bytes)", bits: 8 },
        { key: "totalLength", label: "Total length", value: `${ip.total} bytes`, bits: 16 },
        { key: "ttl", label: "Time to live", value: String(input.ttl), bits: 8 },
        { key: "protocol", label: "Protocol", value: `${proto} (${input.transport})`, bits: 8 },
        { key: "checksum", label: "Header checksum", value: hex(ip.checksum, 4), bits: 16 },
        { key: "srcIp", label: "Source address", value: input.srcIp, bits: 32 },
        { key: "dstIp", label: "Destination address", value: input.dstIp, bits: 32 },
      ],
    },
    {
      id: "link",
      pdu: "frame",
      name: "Ethernet II",
      headerBytes: 14,
      trailerBytes: 4,
      fields: [
        { key: "dstMac", label: "Destination MAC", value: input.dstMac, bits: 48 },
        { key: "srcMac", label: "Source MAC", value: input.srcMac, bits: 48 },
        { key: "etherType", label: "EtherType", value: "0x0800 (IPv4)", bits: 16 },
        { key: "padding", label: "Padding", value: `${frame.padding} bytes`, bits: frame.padding * 8 },
        { key: "fcs", label: "Frame check sequence (CRC-32)", value: hex(frame.fcs, 8), bits: 32 },
      ],
    },
  ];
  return { layers, totalBytes: frame.bytes.length, frameBytes: frame.bytes, payloadBytes: payload.length };
}

/** A path for the hop-by-hop demonstration. */
export interface Hop {
  id: string;
  name: string;
  kind: "host" | "switch" | "router";
  mac: string | null;
}

export const HOP_PATH: Hop[] = [
  { id: "A", name: "Laptop A", kind: "host", mac: "02:00:5e:10:00:23" },
  { id: "SW", name: "Switch", kind: "switch", mac: null },
  { id: "R1", name: "Home router", kind: "router", mac: "02:00:5e:10:00:01" },
  { id: "R2", name: "ISP router", kind: "router", mac: "02:00:5e:20:00:01" },
  { id: "R3", name: "Edge router", kind: "router", mac: "02:00:5e:30:00:01" },
  { id: "B", name: "Server B", kind: "host", mac: "02:00:5e:40:00:10" },
];

/**
 * Headers seen on the link between hop i and hop i+1. IP addresses are end to
 * end and stay fixed; MAC addresses are rewritten by each router; TTL drops by
 * one at each router. Switches forward frames unchanged.
 */
export function headersOnSegment(i: number, srcIp = DEFAULT_ENCAP.srcIp, dstIp = DEFAULT_ENCAP.dstIp, ttl0 = 64) {
  // Find the L3 device that last sent the frame (skip switches backwards).
  let s = i;
  while (s > 0 && HOP_PATH[s].kind === "switch") s--;
  let d = i + 1;
  while (d < HOP_PATH.length - 1 && HOP_PATH[d].kind === "switch") d++;
  const routersPassed = HOP_PATH.slice(1, i + 1).filter((h) => h.kind === "router").length;
  return {
    srcMac: HOP_PATH[s].mac!,
    dstMac: HOP_PATH[d].mac!,
    srcIp,
    dstIp,
    ttl: ttl0 - routersPassed,
  };
}
