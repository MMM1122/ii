/**
 * Teaching-sized cryptography. Every function here works on small numbers so the
 * arithmetic is visible; none of it is secure. Real systems use vetted libraries,
 * 2048+ bit RSA with padding (OAEP/PSS), elliptic-curve Diffie–Hellman, and
 * authenticated encryption.
 */

/** SHA-256 (FIPS 180-4) over bytes. Synchronous, so it can drive live visualizations. */
export function sha256(msg: Uint8Array): Uint8Array {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const bitLen = msg.length * 8;
  const padLen = (((msg.length + 9 + 63) >> 6) << 6);
  const p = new Uint8Array(padLen);
  p.set(msg);
  p[msg.length] = 0x80;
  const dv = new DataView(p.buffer);
  dv.setUint32(padLen - 8, Math.floor(bitLen / 4294967296));
  dv.setUint32(padLen - 4, bitLen >>> 0);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  H.forEach((x, i) => ov.setUint32(i * 4, x));
  return out;
}

export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const utf8Bytes = (s: string) => new TextEncoder().encode(s);

/** Number of differing bits between two equal-length byte arrays. */
export function hammingBits(a: Uint8Array, b: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    let x = a[i] ^ b[i];
    while (x) { n += x & 1; x >>= 1; }
  }
  return n;
}

/** Flips one bit of the input (bit index counted from the first byte's MSB). */
export function flipBit(bytes: Uint8Array, bit: number): Uint8Array {
  const out = bytes.slice();
  if (out.length === 0) return out;
  const i = Math.floor(bit / 8) % out.length;
  out[i] ^= 0x80 >> (bit % 8);
  return out;
}

// ---- Modular arithmetic on safe integers (operands < 2^26 keep products exact). ----

export function mulMod(a: number, b: number, m: number): number {
  // Russian-peasant multiplication keeps intermediates below 2m, exact for m < 2^52.
  let r = 0;
  a %= m; b %= m;
  while (b > 0) {
    if (b & 1) r = (r + a) % m;
    a = (a * 2) % m;
    b = Math.floor(b / 2);
  }
  return r;
}

export function modPow(base: number, exp: number, m: number): number {
  if (m === 1) return 0;
  let r = 1;
  let b = base % m;
  let e = exp;
  while (e > 0) {
    if (e % 2 === 1) r = mulMod(r, b, m);
    b = mulMod(b, b, m);
    e = Math.floor(e / 2);
  }
  return r;
}

export function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return Math.abs(a);
}

export function modInverse(a: number, m: number): number | null {
  let [oldR, r] = [a % m, m];
  let [oldS, s] = [1, 0];
  while (r !== 0) {
    const q = Math.floor(oldR / r);
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  if (oldR !== 1) return null;
  return ((oldS % m) + m) % m;
}

export function isPrime(n: number): boolean {
  if (n < 2) return false;
  if (n % 2 === 0) return n === 2;
  for (let i = 3; i * i <= n; i += 2) if (n % i === 0) return false;
  return true;
}

export function primesBetween(lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let n = Math.max(2, lo); n <= hi; n++) if (isPrime(n)) out.push(n);
  return out;
}

/** Smallest primitive root modulo prime p. */
export function primitiveRoot(p: number): number {
  const phi = p - 1;
  const factors: number[] = [];
  let n = phi;
  for (let f = 2; f * f <= n; f++) {
    if (n % f === 0) {
      factors.push(f);
      while (n % f === 0) n /= f;
    }
  }
  if (n > 1) factors.push(n);
  for (let g = 2; g < p; g++) if (factors.every((f) => modPow(g, phi / f, p) !== 1)) return g;
  return 2;
}

export interface DhExchange {
  p: number;
  g: number;
  a: number;
  b: number;
  A: number;
  B: number;
  aliceSecret: number;
  bobSecret: number;
}

export function diffieHellman(p: number, g: number, a: number, b: number): DhExchange {
  const A = modPow(g, a, p);
  const B = modPow(g, b, p);
  return { p, g, a, b, A, B, aliceSecret: modPow(B, a, p), bobSecret: modPow(A, b, p) };
}

/** Man-in-the-middle: Mallory replaces A and B with her own public values. */
export function dhWithMitm(p: number, g: number, a: number, b: number, m: number) {
  const M = modPow(g, m, p);
  const A = modPow(g, a, p);
  const B = modPow(g, b, p);
  return {
    A, B, M,
    aliceSecret: modPow(M, a, p), // Alice thinks she shares this with Bob.
    bobSecret: modPow(M, b, p), // Bob thinks he shares this with Alice.
    malloryWithAlice: modPow(A, m, p),
    malloryWithBob: modPow(B, m, p),
  };
}

/** Eve's brute-force discrete log: smallest x with g^x ≡ y (mod p), and the number of tries. */
export function discreteLogBrute(g: number, y: number, p: number, limit = 5_000_000): { x: number | null; tries: number } {
  let v = 1;
  for (let x = 0; x < Math.min(p, limit); x++) {
    if (v === y) return { x, tries: x + 1 };
    v = mulMod(v, g, p);
  }
  return { x: null, tries: Math.min(p, limit) };
}

export interface RsaKey {
  p: number;
  q: number;
  n: number;
  phi: number;
  e: number;
  d: number;
}

export function rsaKeygen(p: number, q: number, preferredE = 65537): RsaKey | null {
  if (!isPrime(p) || !isPrime(q) || p === q) return null;
  const n = p * q;
  const phi = (p - 1) * (q - 1);
  const candidates = [preferredE, 65537, 257, 17, 5, 3];
  for (const e of candidates) {
    if (e < phi && gcd(e, phi) === 1) {
      const d = modInverse(e, phi)!;
      return { p, q, n, phi, e, d };
    }
  }
  for (let e = 3; e < phi; e += 2) if (gcd(e, phi) === 1) return { p, q, n, phi, e, d: modInverse(e, phi)! };
  return null;
}

export const rsaEncrypt = (m: number, k: Pick<RsaKey, "e" | "n">) => modPow(m, k.e, k.n);
export const rsaDecrypt = (c: number, k: Pick<RsaKey, "d" | "n">) => modPow(c, k.d, k.n);
export const rsaSign = (h: number, k: Pick<RsaKey, "d" | "n">) => modPow(h, k.d, k.n);
export const rsaVerify = (sig: number, h: number, k: Pick<RsaKey, "e" | "n">) => modPow(sig, k.e, k.n) === h % k.n;

/** Trial division: how an attacker recovers p and q from a small n. */
export function factorTrial(n: number): { p: number; q: number; tries: number } | null {
  if (n % 2 === 0) return { p: 2, q: n / 2, tries: 1 };
  let tries = 1;
  for (let i = 3; i * i <= n; i += 2) {
    tries++;
    if (n % i === 0) return { p: i, q: n / i, tries };
  }
  return null;
}

export function xorBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.min(a.length, b.length));
  for (let i = 0; i < out.length; i++) out[i] = a[i] ^ b[i];
  return out;
}

/** Deterministic pseudo-random keystream for the key-reuse demo (NOT a secure cipher). */
export function demoKeystream(seed: number, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let s = seed >>> 0 || 1;
  for (let i = 0; i < length; i++) {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    out[i] = s & 0xff;
  }
  return out;
}

/**
 * Crib dragging: if c1 ⊕ c2 = m1 ⊕ m2 and the attacker guesses part of m1 at some
 * offset, XOR reveals the matching part of m2.
 */
export function cribDrag(x: Uint8Array, crib: Uint8Array, offset: number): Uint8Array {
  const out = new Uint8Array(Math.max(0, Math.min(crib.length, x.length - offset)));
  for (let i = 0; i < out.length; i++) out[i] = x[offset + i] ^ crib[i];
  return out;
}
