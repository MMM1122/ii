/**
 * Generates a small, fully fictional capture of a browser visiting example.test
 * (RFC 6761 test domain, RFC 5737 / RFC 1918 addresses). Used as a built-in
 * sample so the viewer works without any real traffic. All "encrypted" bytes
 * are seeded random filler, not real ciphertext.
 */
import { internetChecksum } from "@/lib/engine/protocols";
import { createRng } from "@/lib/engine/random";

const CLIENT_MAC = [0x02, 0x00, 0x5e, 0x10, 0x00, 0x23];
const ROUTER_MAC = [0x02, 0x00, 0x5e, 0x10, 0x00, 0x01];
const BROADCAST = [0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
const CLIENT_IP = [192, 168, 1, 23];
const ROUTER_IP = [192, 168, 1, 1];
const SERVER_IP = [198, 51, 100, 10];
const PLAIN_IP = [203, 0, 113, 80];

const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const ascii = (s: string) => Array.from(new TextEncoder().encode(s));

function ether(dst: number[], src: number[], type: number, payload: number[]) {
  return [...dst, ...src, ...be16(type), ...payload];
}

let ipId = 0x4a10;
function ipv4(src: number[], dst: number[], proto: number, payload: number[], ttl = 64) {
  const header = [0x45, 0, ...be16(20 + payload.length), ...be16(ipId++ & 0xffff), 0x40, 0, ttl, proto, 0, 0, ...src, ...dst];
  const c = internetChecksum(header);
  header[10] = c >> 8;
  header[11] = c & 0xff;
  return [...header, ...payload];
}

function pseudo(src: number[], dst: number[], proto: number, len: number) {
  return [...src, ...dst, 0, proto, ...be16(len)];
}

function udp(src: number[], dst: number[], sp: number, dp: number, data: number[]) {
  const seg = [...be16(sp), ...be16(dp), ...be16(8 + data.length), 0, 0, ...data];
  const c = internetChecksum([...pseudo(src, dst, 17, seg.length), ...seg]) || 0xffff;
  seg[6] = c >> 8;
  seg[7] = c & 0xff;
  return ipv4(src, dst, 17, seg);
}

const F = { FIN: 1, SYN: 2, RST: 4, PSH: 8, ACK: 16 };
function tcp(src: number[], dst: number[], sp: number, dp: number, seq: number, ack: number, flags: number, data: number[] = [], ttl = 64) {
  const seg = [...be16(sp), ...be16(dp), ...be32(seq), ...be32(ack), 0x50, flags, ...be16(64240), 0, 0, 0, 0, ...data];
  const c = internetChecksum([...pseudo(src, dst, 6, seg.length), ...seg]);
  seg[16] = c >> 8;
  seg[17] = c & 0xff;
  return ipv4(src, dst, 6, seg, ttl);
}

function dnsName(name: string) {
  return [...name.split(".").flatMap((p) => [p.length, ...ascii(p)]), 0];
}

function tlsRecord(type: number, body: number[]) {
  return [type, 0x03, 0x03, ...be16(body.length), ...body];
}

function clientHello(sni: string, rnd: () => number) {
  const random = Array.from({ length: 32 }, () => Math.floor(rnd() * 256));
  const session = Array.from({ length: 32 }, () => Math.floor(rnd() * 256));
  const ciphers = [0x13, 0x01, 0x13, 0x02, 0x13, 0x03];
  const name = ascii(sni);
  const sniExt = [0x00, 0x00, ...be16(name.length + 5), ...be16(name.length + 3), 0x00, ...be16(name.length), ...name];
  const versions = [0x00, 0x2b, 0x00, 0x03, 0x02, 0x03, 0x04];
  const exts = [...sniExt, ...versions];
  const body = [0x03, 0x03, ...random, session.length, ...session, ...be16(ciphers.length), ...ciphers, 1, 0, ...be16(exts.length), ...exts];
  return tlsRecord(22, [1, 0, ...be16(body.length), ...body]);
}

export interface SampleFrame {
  time: number;
  bytes: Uint8Array;
}

export function sampleFrames(seed = 317): SampleFrame[] {
  ipId = 0x4a10;
  const rng = createRng(seed);
  const rnd = () => rng.next();
  const filler = (n: number) => Array.from({ length: n }, () => Math.floor(rnd() * 256));
  const frames: { t: number; f: number[] }[] = [];
  const out = (t: number, payload: number[], toRouter = true, type = 0x0800) => frames.push({ t, f: ether(toRouter ? ROUTER_MAC : CLIENT_MAC, toRouter ? CLIENT_MAC : ROUTER_MAC, type, payload) });

  // ARP for the default gateway.
  frames.push({ t: 0, f: ether(BROADCAST, CLIENT_MAC, 0x0806, [0, 1, 0x08, 0, 6, 4, 0, 1, ...CLIENT_MAC, ...CLIENT_IP, 0, 0, 0, 0, 0, 0, ...ROUTER_IP]) });
  frames.push({ t: 0.0011, f: ether(CLIENT_MAC, ROUTER_MAC, 0x0806, [0, 1, 0x08, 0, 6, 4, 0, 2, ...ROUTER_MAC, ...ROUTER_IP, ...CLIENT_MAC, ...CLIENT_IP]) });

  // DNS lookup.
  const q = [...dnsName("example.test"), 0, 1, 0, 1];
  out(0.002, udp(CLIENT_IP, ROUTER_IP, 53001, 53, [0x5a, 0x17, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0, ...q]));
  out(0.0185, udp(ROUTER_IP, CLIENT_IP, 53, 53001, [0x5a, 0x17, 0x81, 0x80, 0, 1, 0, 1, 0, 0, 0, 0, ...q, 0xc0, 0x0c, 0, 1, 0, 1, ...be32(300), 0, 4, ...SERVER_IP]), false);

  // TCP handshake + TLS to example.test:443.
  const cs = 2_000_000_000, ss = 3_500_000_000;
  out(0.0192, tcp(CLIENT_IP, SERVER_IP, 51724, 443, cs, 0, F.SYN));
  out(0.0431, tcp(SERVER_IP, CLIENT_IP, 443, 51724, ss, cs + 1, F.SYN | F.ACK, [], 52), false);
  out(0.0433, tcp(CLIENT_IP, SERVER_IP, 51724, 443, cs + 1, ss + 1, F.ACK));
  const ch = clientHello("example.test", rnd);
  out(0.0436, tcp(CLIENT_IP, SERVER_IP, 51724, 443, cs + 1, ss + 1, F.PSH | F.ACK, ch));
  const sh = [...tlsRecord(22, [2, 0, 0, 0x46, ...filler(0x46)]), ...tlsRecord(20, [1]), ...tlsRecord(23, filler(1100))];
  out(0.0679, tcp(SERVER_IP, CLIENT_IP, 443, 51724, ss + 1, cs + 1 + ch.length, F.PSH | F.ACK, sh, 52), false);
  const fin = [...tlsRecord(20, [1]), ...tlsRecord(23, filler(53))];
  out(0.0702, tcp(CLIENT_IP, SERVER_IP, 51724, 443, cs + 1 + ch.length, ss + 1 + sh.length, F.PSH | F.ACK, fin));
  const req = tlsRecord(23, filler(96));
  out(0.0705, tcp(CLIENT_IP, SERVER_IP, 51724, 443, cs + 1 + ch.length + fin.length, ss + 1 + sh.length, F.PSH | F.ACK, req));
  let sseq = ss + 1 + sh.length;
  const cAck = cs + 1 + ch.length + fin.length + req.length;
  for (let i = 0; i < 3; i++) {
    const rec = tlsRecord(23, filler(i < 2 ? 1395 : 612));
    out(0.0951 + i * 0.0004, tcp(SERVER_IP, CLIENT_IP, 443, 51724, sseq, cAck, F.ACK | (i === 2 ? F.PSH : 0), rec, 52), false);
    sseq += rec.length;
  }
  out(0.0959, tcp(CLIENT_IP, SERVER_IP, 51724, 443, cAck, sseq, F.ACK));

  // A plaintext HTTP request for contrast (port 80 on another fictional host).
  const ps = 1_100_000_000, pss = 900_000_000;
  out(0.31, tcp(CLIENT_IP, PLAIN_IP, 51730, 80, ps, 0, F.SYN));
  out(0.329, tcp(PLAIN_IP, CLIENT_IP, 80, 51730, pss, ps + 1, F.SYN | F.ACK, [], 55), false);
  out(0.3292, tcp(CLIENT_IP, PLAIN_IP, 51730, 80, ps + 1, pss + 1, F.ACK));
  const get = ascii("GET /notes/week-3 HTTP/1.1\r\nHost: plain.example.test\r\nUser-Agent: InvisibleInternet/1.0\r\nCookie: session=demo-not-secret\r\n\r\n");
  out(0.3295, tcp(CLIENT_IP, PLAIN_IP, 51730, 80, ps + 1, pss + 1, F.PSH | F.ACK, get));
  const resp = ascii("HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 29\r\n\r\nWeek 3 notes: TCP handshakes.");
  out(0.349, tcp(PLAIN_IP, CLIENT_IP, 80, 51730, pss + 1, ps + 1 + get.length, F.PSH | F.ACK, resp, 55), false);
  out(0.3493, tcp(CLIENT_IP, PLAIN_IP, 51730, 80, ps + 1 + get.length, pss + 1 + resp.length, F.FIN | F.ACK));
  out(0.368, tcp(PLAIN_IP, CLIENT_IP, 80, 51730, pss + 1 + resp.length, ps + 2 + get.length, F.FIN | F.ACK, [], 55), false);
  out(0.3682, tcp(CLIENT_IP, PLAIN_IP, 51730, 80, ps + 2 + get.length, pss + 2 + resp.length, F.ACK));

  // ICMP echo (ping) to the server.
  const echo = (type: number, s: number) => {
    const m = [type, 0, 0, 0, 0x00, 0x2a, ...be16(s), ...filler(32)];
    const c = internetChecksum(m);
    m[2] = c >> 8;
    m[3] = c & 0xff;
    return m;
  };
  out(0.5, ipv4(CLIENT_IP, SERVER_IP, 1, echo(8, 1)));
  out(0.5238, ipv4(SERVER_IP, CLIENT_IP, 1, echo(0, 1), 52), false);

  return frames.map(({ t, f }) => ({ time: t, bytes: Uint8Array.from(f) }));
}

/** Writes classic little-endian microsecond pcap (link type Ethernet). */
export function writePcap(frames: SampleFrame[], startEpoch = 1_798_000_000): Uint8Array {
  const total = 24 + frames.reduce((a, f) => a + 16 + f.bytes.length, 0);
  const buf = new ArrayBuffer(total);
  const v = new DataView(buf);
  const out = new Uint8Array(buf);
  v.setUint32(0, 0xa1b2c3d4, true);
  v.setUint16(4, 2, true);
  v.setUint16(6, 4, true);
  v.setUint32(16, 65535, true);
  v.setUint32(20, 1, true);
  let o = 24;
  for (const f of frames) {
    const us = Math.round(f.time * 1e6);
    v.setUint32(o, startEpoch + Math.floor(us / 1e6), true);
    v.setUint32(o + 4, us % 1e6, true);
    v.setUint32(o + 8, f.bytes.length, true);
    v.setUint32(o + 12, f.bytes.length, true);
    out.set(f.bytes, o + 16);
    o += 16 + f.bytes.length;
  }
  return out;
}

/** Writes a minimal pcapng (SHB + one Ethernet IDB + EPBs, microsecond timestamps). */
export function writePcapng(frames: SampleFrame[], startEpoch = 1_798_000_000): Uint8Array {
  const blocks: Uint8Array[] = [];
  const block = (type: number, body: Uint8Array) => {
    const len = 12 + body.length;
    const b = new Uint8Array(len);
    const v = new DataView(b.buffer);
    v.setUint32(0, type, true);
    v.setUint32(4, len, true);
    b.set(body, 8);
    v.setUint32(len - 4, len, true);
    blocks.push(b);
  };
  const shb = new Uint8Array(16);
  const sv = new DataView(shb.buffer);
  sv.setUint32(0, 0x1a2b3c4d, true);
  sv.setUint16(4, 1, true);
  sv.setInt32(8, -1, true);
  sv.setInt32(12, -1, true);
  block(0x0a0d0d0a, shb);
  const idb = new Uint8Array(8);
  const iv = new DataView(idb.buffer);
  iv.setUint16(0, 1, true);
  iv.setUint32(4, 65535, true);
  block(0x00000001, idb);
  for (const f of frames) {
    const padded = Math.ceil(f.bytes.length / 4) * 4;
    const body = new Uint8Array(20 + padded);
    const v = new DataView(body.buffer);
    // 64-bit microsecond timestamp split into high/low 32-bit words (exact below 2^53).
    const ts = startEpoch * 1_000_000 + Math.round(f.time * 1e6);
    v.setUint32(0, 0, true);
    v.setUint32(4, Math.floor(ts / 4294967296), true);
    v.setUint32(8, ts % 4294967296, true);
    v.setUint32(12, f.bytes.length, true);
    v.setUint32(16, f.bytes.length, true);
    body.set(f.bytes, 20);
    block(0x00000006, body);
  }
  const total = blocks.reduce((a, b) => a + b.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const b of blocks) {
    out.set(b, o);
    o += b.length;
  }
  return out;
}
