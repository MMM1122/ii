/**
 * Confidentiality model: what can a passive on-path observer see when a
 * fictional browser talks to example.test over HTTP versus HTTPS?
 *
 * The "ciphertext" shown is an illustrative keyed scramble for teaching only.
 * It is NOT real encryption.
 */
import { hashSeed } from "../engine/random";

export type Visibility = "visible" | "encrypted" | "metadata";

export interface ObservedField {
  key: string;
  layer: "network" | "transport" | "tls" | "dns" | "application";
  /** What the observer actually records. */
  observed: string;
  visibility: Visibility;
  /** True when the field is part of the application payload (vs. metadata). */
  payload: boolean;
}

export interface ConfidentialityInput {
  https: boolean;
  /** Encrypted DNS (DoH/DoT) hides the DNS query name from the local observer. */
  encryptedDns: boolean;
  /** Encrypted Client Hello hides the TLS SNI hostname. */
  ech: boolean;
  username: string;
  password: string;
  path: string;
}

export const CLIENT_IP = "192.168.1.23";
export const SERVER_IP = "198.51.100.10";
export const HOSTNAME = "example.test";

export function illustrativeCiphertext(plain: string, key = "session-key"): string {
  let h = hashSeed(key + "|" + plain);
  const out: string[] = [];
  const len = Math.max(16, Math.ceil((plain.length + 16) / 4) * 4);
  for (let i = 0; i < len; i++) {
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
    h = (h + i * 0x9e3779b9) >>> 0;
    out.push((h & 0xff).toString(16).padStart(2, "0"));
  }
  return out.join("").slice(0, len * 2);
}

export function buildRequest(input: Pick<ConfidentialityInput, "username" | "password" | "path">) {
  const body = `user=${encodeURIComponent(input.username)}&pass=${encodeURIComponent(input.password)}`;
  return {
    requestLine: `POST ${input.path || "/"} HTTP/1.1`,
    headers: `Host: ${HOSTNAME}\nCookie: session=7f3a9c\nContent-Type: application/x-www-form-urlencoded`,
    body,
  };
}

export function observe(input: ConfidentialityInput): ObservedField[] {
  const req = buildRequest(input);
  const fullPlain = `${req.requestLine}\n${req.headers}\n\n${req.body}`;
  const size = fullPlain.length + (input.https ? 29 : 0);
  const fields: ObservedField[] = [
    { key: "srcIp", layer: "network", observed: CLIENT_IP, visibility: "metadata", payload: false },
    { key: "dstIp", layer: "network", observed: SERVER_IP, visibility: "metadata", payload: false },
    { key: "dstPort", layer: "transport", observed: input.https ? "443" : "80", visibility: "metadata", payload: false },
    { key: "size", layer: "transport", observed: `≈ ${size} bytes`, visibility: "metadata", payload: false },
    { key: "timing", layer: "transport", observed: "t = 0 ms, 38 ms, 41 ms, 212 ms", visibility: "metadata", payload: false },
    {
      key: "dnsQuery",
      layer: "dns",
      observed: input.encryptedDns ? illustrativeCiphertext("dns:" + HOSTNAME, "doh").slice(0, 24) + "…" : `A? ${HOSTNAME}`,
      visibility: input.encryptedDns ? "encrypted" : "metadata",
      payload: false,
    },
  ];
  if (input.https) {
    fields.push({
      key: "sni",
      layer: "tls",
      observed: input.ech ? "public-name.test (outer)" : HOSTNAME,
      visibility: input.ech ? "encrypted" : "metadata",
      payload: false,
    });
    fields.push({ key: "requestLine", layer: "application", observed: illustrativeCiphertext(req.requestLine, "k1"), visibility: "encrypted", payload: true });
    fields.push({ key: "headers", layer: "application", observed: illustrativeCiphertext(req.headers, "k2"), visibility: "encrypted", payload: true });
    fields.push({ key: "body", layer: "application", observed: illustrativeCiphertext(req.body, "k3"), visibility: "encrypted", payload: true });
  } else {
    fields.push({ key: "requestLine", layer: "application", observed: req.requestLine, visibility: "visible", payload: true });
    fields.push({ key: "headers", layer: "application", observed: req.headers, visibility: "visible", payload: true });
    fields.push({ key: "body", layer: "application", observed: req.body, visibility: "visible", payload: true });
  }
  return fields;
}

/** Can the observer recover the secret (password) from what they saw? */
export function secretExposed(input: ConfidentialityInput): boolean {
  if (!input.password) return false;
  return observe(input).some((f) => f.visibility === "visible" && f.observed.includes(encodeURIComponent(input.password)));
}

/** Does the observer learn which site was visited? */
export function siteExposed(input: ConfidentialityInput): boolean {
  return observe(input).some((f) => f.visibility !== "encrypted" && f.observed.includes(HOSTNAME));
}
