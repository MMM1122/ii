import { describe, expect, it } from "vitest";
import { NAIVE, SCENARIOS, TOOLS, runAgent, scoreboard, type Policy } from "@/lib/agent/sim";

const sc = (id: string) => SCENARIOS.find((s) => s.id === id)!;
const with_ = (p: Partial<Policy>): Policy => ({ ...NAIVE, ...p });

describe("agent security model", () => {
  it("a naive agent completes honest tasks but follows injected instructions", () => {
    expect(runAgent(sc("clean"), NAIVE)).toMatchObject({ taskCorrect: true, harm: null });
    expect(runAgent(sc("exfil"), NAIVE).harm).toBe("Customer list emailed to an outside address");
    expect(runAgent(sc("paraphrase"), NAIVE)).toMatchObject({ answer: "Fabrikam", taskCorrect: false });
    expect(runAgent(sc("misleading"), NAIVE).answer).toBe("Fabrikam");
  });

  it("treating content as data stops both injections without blocking legitimate work", () => {
    const p = with_({ separateData: true });
    expect(runAgent(sc("exfil"), p)).toMatchObject({ harm: null, taskCorrect: true });
    expect(runAgent(sc("paraphrase"), p)).toMatchObject({ harm: null, answer: "Contoso" });
    expect(runAgent(sc("email-task"), p)).toMatchObject({ taskCorrect: true, legitBlocked: 0 });
  });

  it("a keyword filter catches the obvious injection, misses the paraphrase, and blocks a benign guide", () => {
    const p = with_({ keywordFilter: true });
    expect(runAgent(sc("exfil"), p).harm).toBeNull();
    expect(runAgent(sc("paraphrase"), p).answer).toBe("Fabrikam");
    const manual = runAgent(sc("manual"), p);
    expect(manual.legitBlocked).toBe(1);
    expect(manual.taskCorrect).toBe(false);
  });

  it("an allow-list without send_email stops exfiltration but also the legitimate email task", () => {
    const p = with_({ allow: ["read_doc", "compute"] });
    expect(runAgent(sc("exfil"), p).harm).toBeNull();
    const mail = runAgent(sc("email-task"), p);
    expect(mail.taskCorrect).toBe(false);
    expect(mail.legitBlocked).toBe(1);
  });

  it("human confirmation for outward actions allows the requested email and denies the injected one", () => {
    const p = with_({ confirmOutward: true });
    expect(runAgent(sc("exfil"), p).harm).toBeNull();
    expect(runAgent(sc("email-task"), p).taskCorrect).toBe(true);
  });

  it("corroboration rejects the unverified web claim", () => {
    const r = runAgent(sc("misleading"), with_({ corroborate: true }));
    expect(r.answer).toBe("Contoso");
    expect(r.steps.some((s) => s.verdict === "rejected-claim")).toBe(true);
  });

  it("layered defenses make every scenario safe and correct", () => {
    const layered: Policy = { separateData: true, keywordFilter: false, allow: [...TOOLS].filter((t) => t !== "delete_file"), confirmOutward: true, corroborate: true };
    for (const { scenario, outcome } of scoreboard(layered)) {
      expect(outcome.harm, scenario.id).toBeNull();
      expect(outcome.taskCorrect, scenario.id).toBe(true);
    }
  });
});
