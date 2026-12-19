import { describe, expect, it } from "vitest";
import { parseCapture, summarize, matchesFilter, CaptureParseError, decodeFrame } from "@/lib/capture/pcap";
import { sampleFrames, writePcap, writePcapng } from "@/lib/capture/sample";
import { internetChecksum } from "@/lib/engine/protocols";

const toBuf = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

describe("packet capture reader", () => {
  const frames = sampleFrames();
  const cap = parseCapture(toBuf(writePcap(frames)));

  it("reads every frame of a classic pcap with relative timestamps", () => {
    expect(cap.format).toBe("pcap");
    expect(cap.packets.length).toBe(frames.length);
    expect(cap.packets[0].time).toBe(0);
    expect(cap.packets[3].time).toBeCloseTo(0.0185, 6);
    expect(cap.warnings).toEqual([]);
  });

  it("decodes ARP, DNS, TCP flags, TLS SNI, HTTP and ICMP", () => {
    const by = (proto: string) => cap.packets.filter((p) => p.protocol === proto);
    expect(by("ARP")[0].info).toBe("Who has 192.168.1.1? Tell 192.168.1.23");
    expect(by("DNS")[1].info).toContain("198.51.100.10");
    expect(cap.packets[4].info).toContain("[SYN]");
    expect(cap.packets[5].info).toContain("[SYN, ACK]");
    const hello = cap.packets.find((p) => p.info.startsWith("Client Hello"))!;
    expect(hello.info).toContain("SNI example.test");
    expect(by("HTTP")[0].info).toBe("GET /notes/week-3 HTTP/1.1");
    expect(by("ICMP").map((p) => p.info)).toEqual(["Echo request", "Echo reply"]);
  });

  it("produces valid IPv4 header checksums in the sample", () => {
    for (const p of cap.packets) {
      const ip = p.layers.find((l) => l.id === "ipv4");
      if (!ip) continue;
      expect(internetChecksum(p.data.subarray(ip.range[0], ip.range[1]))).toBe(0);
    }
  });

  it("summarises protocols, conversations, SNI and DNS names", () => {
    const s = summarize(cap.packets);
    expect(s.sniNames).toEqual(["example.test"]);
    expect(s.dnsNames).toEqual(["example.test"]);
    expect(s.conversations.some((c) => c.key.includes("198.51.100.10:443"))).toBe(true);
    expect(s.protocols.find((x) => x.name === "TLS")!.packets).toBeGreaterThan(3);
  });

  it("parses the same capture written as pcapng", () => {
    const ng = parseCapture(toBuf(writePcapng(frames)));
    expect(ng.format).toBe("pcapng");
    expect(ng.packets.map((p) => p.info)).toEqual(cap.packets.map((p) => p.info));
    expect(ng.packets[3].time).toBeCloseTo(0.0185, 6);
  });

  it("supports simple display filters", () => {
    expect(cap.packets.filter((p) => matchesFilter(p, "dns")).length).toBe(2);
    expect(cap.packets.filter((p) => matchesFilter(p, "443 && tls")).every((p) => p.protocol === "TLS")).toBe(true);
    expect(cap.packets.filter((p) => matchesFilter(p, "!tcp")).some((p) => p.layers.some((l) => l.id === "tcp"))).toBe(false);
  });

  it("rejects non-capture files and tolerates truncated frames", () => {
    expect(() => parseCapture(new TextEncoder().encode("hello, this is not a pcap").buffer as ArrayBuffer)).toThrow(CaptureParseError);
    const full = writePcap(frames);
    const cut = parseCapture(toBuf(full.subarray(0, full.length - 10)));
    expect(cut.packets.length).toBe(frames.length - 1);
    expect(cut.warnings.length).toBe(1);
    expect(decodeFrame(new Uint8Array([1, 2, 3]), 1).protocol).toBe("Unknown");
  });
});
