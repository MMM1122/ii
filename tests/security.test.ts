import { describe, expect, it } from "vitest";
import { evaluate, generateTraffic, moveRule, type FirewallRule } from "@/lib/security/firewall";
import { observe, secretExposed, siteExposed } from "@/lib/security/confidentiality";
import { connect, TRUSTED_CA } from "@/lib/security/authentication";
import { confusion, generateRecords } from "@/lib/security/anomaly";
import { encapsulate, internetChecksum, crc32, DEFAULT_ENCAP, headersOnSegment } from "@/lib/engine/protocols";

describe("firewall policy engine", () => {
  const rules: FirewallRule[] = [
    { id: "1", action: "deny", protocol: "TCP", port: 22 },
    { id: "2", action: "allow", protocol: "TCP", port: null },
  ];
  it("uses the first matching rule", () => {
    expect(evaluate(rules, { protocol: "TCP", dstPort: 22 })).toEqual({ action: "deny", ruleIndex: 0, ruleId: "1" });
    expect(evaluate(rules, { protocol: "TCP", dstPort: 443 }).action).toBe("allow");
  });
  it("denies by default when nothing matches", () => {
    expect(evaluate(rules, { protocol: "UDP", dstPort: 53 })).toEqual({ action: "deny", ruleIndex: -1, ruleId: null });
  });
  it("rule order changes the outcome", () => {
    const swapped = moveRule(rules, 1, -1);
    expect(evaluate(swapped, { protocol: "TCP", dstPort: 22 }).action).toBe("allow");
  });
  it("generates reproducible fictional traffic in documentation ranges", () => {
    const t = generateTraffic(3, 50);
    expect(t).toEqual(generateTraffic(3, 50));
    expect(t.every((c) => c.srcIp.startsWith("203.0.113."))).toBe(true);
  });
});

describe("confidentiality experiment", () => {
  const base = { username: "ada", password: "hunter2", path: "/login", encryptedDns: false, ech: false };
  it("HTTP exposes payload to a passive observer", () => {
    const http = observe({ ...base, https: false });
    expect(http.filter((f) => f.payload).every((f) => f.visibility === "visible")).toBe(true);
    expect(secretExposed({ ...base, https: false })).toBe(true);
  });
  it("HTTPS hides payload but metadata remains observable", () => {
    const https = observe({ ...base, https: true });
    expect(https.filter((f) => f.payload).every((f) => f.visibility === "encrypted")).toBe(true);
    expect(secretExposed({ ...base, https: true })).toBe(false);
    const meta = https.filter((f) => !f.payload && f.visibility === "metadata").map((f) => f.key);
    expect(meta).toEqual(expect.arrayContaining(["srcIp", "dstIp", "dstPort", "size", "timing"]));
    expect(siteExposed({ ...base, https: true })).toBe(true);
  });
  it("encrypted DNS and ECH hide the hostname but not the IP addresses", () => {
    const input = { ...base, https: true, encryptedDns: true, ech: true };
    expect(siteExposed(input)).toBe(false);
    expect(observe(input).find((f) => f.key === "dstIp")!.visibility).toBe("metadata");
  });
});

describe("authentication experiment", () => {
  const s = { expectedHost: "example.test", trustStore: [TRUSTED_CA] };
  it("without verification an impostor is accepted even though the channel is encrypted", () => {
    const o = connect({ ...s, mode: "none", responder: "impostor-self-signed" });
    expect(o.encrypted).toBe(true);
    expect(o.verdict).toBe("accepted-impostor");
  });
  it("verification accepts the genuine server", () => {
    expect(connect({ ...s, mode: "verify", responder: "genuine" }).verdict).toBe("accepted-genuine");
  });
  it("verification rejects untrusted issuers and name mismatches", () => {
    expect(connect({ ...s, mode: "verify", responder: "impostor-self-signed" }).verdict).toBe("rejected-impostor");
    const wrong = connect({ ...s, mode: "verify", responder: "impostor-wrong-name" });
    expect(wrong.verdict).toBe("rejected-impostor");
    expect(wrong.checks.find((c) => c.id === "name")!.pass).toBe(false);
  });
});

describe("anomaly detection", () => {
  const recs = generateRecords(1, 500);
  it("partitions every record into the confusion matrix", () => {
    const c = confusion(recs, 100);
    expect(c.tp + c.fp + c.tn + c.fn).toBe(500);
  });
  it("raising the threshold trades recall for fewer false positives", () => {
    const low = confusion(recs, 60);
    const high = confusion(recs, 180);
    expect(high.recall).toBeLessThan(low.recall);
    expect(high.fp).toBeLessThan(low.fp);
  });
  it("contains benign-but-unusual traffic, so abnormal is not the same as malicious", () => {
    expect(recs.some((r) => !r.malicious && r.rpm > 120)).toBe(true);
    expect(recs.some((r) => r.malicious && r.rpm < 60)).toBe(true);
  });
});

describe("protocol encapsulation", () => {
  it("computes the RFC 1071 checksum for a known IPv4 header", () => {
    // Example header from RFC 1071 discussions / common references (checksum field zeroed).
    const hdr = [0x45, 0x00, 0x00, 0x73, 0x00, 0x00, 0x40, 0x00, 0x40, 0x11, 0x00, 0x00, 0xc0, 0xa8, 0x00, 0x01, 0xc0, 0xa8, 0x00, 0xc7];
    expect(internetChecksum(hdr)).toBe(0xb861);
  });
  it("computes the standard CRC-32 check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("adds correct header sizes at each layer", () => {
    const tcp = encapsulate(DEFAULT_ENCAP);
    const payload = tcp.payloadBytes;
    expect(tcp.layers.map((l) => l.headerBytes)).toEqual([0, 20, 20, 14]);
    expect(tcp.totalBytes).toBe(Math.max(payload + 40, 46) + 18);
    const udp = encapsulate({ ...DEFAULT_ENCAP, transport: "UDP" });
    expect(udp.layers[1].headerBytes).toBe(8);
    expect(udp.layers[2].fields.find((f) => f.key === "protocol")!.value).toContain("17");
  });
  it("keeps IP addresses end to end while MAC addresses change hop by hop", () => {
    const first = headersOnSegment(0);
    const later = headersOnSegment(3);
    expect(first.srcIp).toBe(later.srcIp);
    expect(first.dstIp).toBe(later.dstIp);
    expect(first.srcMac).not.toBe(later.srcMac);
    expect(later.ttl).toBeLessThan(first.ttl);
  });
});
