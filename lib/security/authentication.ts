/**
 * Authentication model: a toy certificate check that shows why encryption
 * alone does not tell you WHO you are talking to.
 */
export interface Certificate {
  subject: string;
  issuer: string;
  /** Whether the issuer's signature over this certificate verifies. */
  signatureValid: boolean;
  expired: boolean;
}

export type VerifyMode = "none" | "verify";
export type Responder = "genuine" | "impostor-self-signed" | "impostor-wrong-name";

export interface AuthScenario {
  mode: VerifyMode;
  responder: Responder;
  expectedHost: string;
  trustStore: string[];
}

export interface AuthOutcome {
  connected: boolean;
  encrypted: boolean;
  /** Who the client is actually talking to. */
  peer: "genuine" | "impostor";
  checks: { id: "trusted-issuer" | "signature" | "name" | "validity"; pass: boolean }[];
  verdict: "accepted-genuine" | "accepted-impostor" | "rejected-impostor" | "rejected-genuine";
}

export const TRUSTED_CA = "Example Test Root CA";

export function certificateFor(responder: Responder, host: string): Certificate {
  switch (responder) {
    case "genuine":
      return { subject: host, issuer: TRUSTED_CA, signatureValid: true, expired: false };
    case "impostor-self-signed":
      return { subject: host, issuer: "Mallory Self-Signed", signatureValid: true, expired: false };
    case "impostor-wrong-name":
      return { subject: "mallory.test", issuer: TRUSTED_CA, signatureValid: true, expired: false };
  }
}

export function verifyCertificate(cert: Certificate, expectedHost: string, trustStore: string[]) {
  return [
    { id: "trusted-issuer" as const, pass: trustStore.includes(cert.issuer) },
    { id: "signature" as const, pass: cert.signatureValid },
    { id: "name" as const, pass: cert.subject === expectedHost },
    { id: "validity" as const, pass: !cert.expired },
  ];
}

export function connect(s: AuthScenario): AuthOutcome {
  const cert = certificateFor(s.responder, s.expectedHost);
  const peer = s.responder === "genuine" ? "genuine" : "impostor";
  const checks = verifyCertificate(cert, s.expectedHost, s.trustStore);
  if (s.mode === "none") {
    // Encrypted channel is set up with whoever answered: confidentiality without authentication.
    return { connected: true, encrypted: true, peer, checks, verdict: peer === "genuine" ? "accepted-genuine" : "accepted-impostor" };
  }
  const ok = checks.every((c) => c.pass);
  if (ok) return { connected: true, encrypted: true, peer, checks, verdict: peer === "genuine" ? "accepted-genuine" : "accepted-impostor" };
  return { connected: false, encrypted: false, peer, checks, verdict: peer === "genuine" ? "rejected-genuine" : "rejected-impostor" };
}
