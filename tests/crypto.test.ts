import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import {
  sha256, toHex, utf8Bytes, hammingBits, flipBit, modPow, modInverse, isPrime, primitiveRoot,
  diffieHellman, dhWithMitm, discreteLogBrute, rsaKeygen, rsaEncrypt, rsaDecrypt, rsaSign, rsaVerify,
  factorTrial, xorBytes, demoKeystream, cribDrag, mulMod,
} from "@/lib/crypto/toy";

describe("toy cryptography", () => {
  it("SHA-256 matches known vectors and node:crypto", () => {
    expect(toHex(sha256(utf8Bytes("")))).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(toHex(sha256(utf8Bytes("abc")))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    for (const s of ["The Invisible Internet", "a".repeat(55), "b".repeat(64), "c".repeat(1000)]) {
      expect(toHex(sha256(utf8Bytes(s)))).toBe(createHash("sha256").update(s).digest("hex"));
    }
  });

  it("one flipped input bit changes about half of the output bits (avalanche)", () => {
    const m = utf8Bytes("transfer 100 to alice");
    let total = 0;
    for (let bit = 0; bit < 64; bit++) total += hammingBits(sha256(m), sha256(flipBit(m, bit)));
    const avg = total / 64;
    expect(avg).toBeGreaterThan(110);
    expect(avg).toBeLessThan(146);
  });

  it("modular arithmetic", () => {
    expect(modPow(4, 13, 497)).toBe(445);
    expect(modInverse(3, 11)).toBe(4);
    expect(modInverse(6, 9)).toBeNull();
    expect(mulMod(2 ** 40 + 3, 2 ** 40 + 5, 1_000_000_007)).toBe(Number((BigInt(2 ** 40 + 3) * BigInt(2 ** 40 + 5)) % BigInt(1_000_000_007)));
    expect([2, 3, 97, 7919].every(isPrime)).toBe(true);
    expect([1, 4, 91, 7917].some(isPrime)).toBe(false);
    expect(primitiveRoot(23)).toBe(5);
  });

  it("Diffie–Hellman agrees on a secret; a MITM splits it", () => {
    const ex = diffieHellman(23, 5, 6, 15);
    expect([ex.A, ex.B]).toEqual([8, 19]);
    expect(ex.aliceSecret).toBe(2);
    expect(ex.bobSecret).toBe(2);
    const mitm = dhWithMitm(23, 5, 6, 15, 9);
    expect(mitm.aliceSecret).toBe(mitm.malloryWithAlice);
    expect(mitm.bobSecret).toBe(mitm.malloryWithBob);
    expect(mitm.aliceSecret).not.toBe(mitm.bobSecret);
  });

  it("brute-force discrete log recovers a private exponent", () => {
    const p = 1009, g = primitiveRoot(1009);
    const A = modPow(g, 777, p);
    const r = discreteLogBrute(g, A, p);
    expect(r.x).toBe(777);
    expect(r.tries).toBe(778);
  });

  it("textbook RSA round-trips, signs, and is broken by factoring small n", () => {
    const k = rsaKeygen(61, 53, 17)!;
    expect(k.n).toBe(3233);
    expect(k.d).toBe(2753);
    expect(rsaEncrypt(65, k)).toBe(2790);
    expect(rsaDecrypt(2790, k)).toBe(65);
    const sig = rsaSign(123, k);
    expect(rsaVerify(sig, 123, k)).toBe(true);
    expect(rsaVerify(sig, 124, k)).toBe(false);
    expect(factorTrial(3233)).toMatchObject({ p: 53, q: 61 });
    expect(rsaKeygen(61, 61)).toBeNull();
  });

  it("reusing a keystream leaks m1 ⊕ m2 and crib dragging recovers plaintext", () => {
    const m1 = utf8Bytes("MEET AT THE LIBRARY AT NOON");
    const m2 = utf8Bytes("PASSWORD IS HUNTER2 PLEASE ");
    const k = demoKeystream(42, m1.length);
    const x = xorBytes(xorBytes(m1, k), xorBytes(m2, k));
    expect(Array.from(x)).toEqual(Array.from(xorBytes(m1, m2)));
    const revealed = new TextDecoder().decode(cribDrag(x, utf8Bytes("PASSWORD"), 0));
    expect(revealed).toBe("MEET AT ");
  });
});
