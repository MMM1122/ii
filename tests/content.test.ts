import { describe, expect, it } from "vitest";
import { TRACKS } from "@/lib/content/research";
import { RESOURCES, RESOURCE_BY_ID } from "@/lib/content/resources";
import { resultsToCsv } from "@/lib/research/export";
import { QUESTIONS } from "@/lib/content/questions";
import { TOPIC_REFERENCES } from "@/lib/content/references";
import { TOPICS, TOPIC_BY_ID, MODULES } from "@/lib/content/curriculum";
import { STAGES } from "@/lib/content/journey";
import { playgroundScenarios, livingTopology } from "@/lib/content/topologies";
import { computeRoute } from "@/lib/engine/packetSim";

describe("content integrity", () => {
  it("has at least 30 practice questions with unique ids and valid answers", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    for (const q of QUESTIONS) {
      expect(TOPIC_BY_ID[q.topic], `topic for ${q.id}`).toBeDefined();
      if (q.kind === "mc") expect(q.answer).toBeLessThan(q.options.length);
      expect(q.prompt.zh.length).toBeGreaterThan(0);
    }
  });
  it("has at least one practice question for every roadmap topic", () => {
    const covered = new Set(QUESTIONS.map((q) => q.topic));
    const missing = TOPICS.filter((tp) => !covered.has(tp.id)).map((tp) => tp.id);
    expect(missing).toEqual([]);
  });
  it("links standards only to known topics, over HTTPS, with bilingual notes", () => {
    for (const [topicId, refs] of Object.entries(TOPIC_REFERENCES)) {
      expect(TOPIC_BY_ID[topicId], topicId).toBeDefined();
      for (const r of refs) {
        expect(r.href).toMatch(/^https:\/\/(www\.rfc-editor\.org\/rfc\/rfc\d+|csrc\.nist\.gov\/)/);
        expect(r.note.zh.length).toBeGreaterThan(0);
      }
    }
  });
  it("covers all seven question categories", () => {
    expect(new Set(QUESTIONS.map((q) => q.category)).size).toBe(7);
  });
  it("has an acyclic prerequisite graph with valid references", () => {
    const state = new Map<string, number>();
    const visit = (id: string) => {
      expect(TOPIC_BY_ID[id], id).toBeDefined();
      if (state.get(id) === 2) return;
      expect(state.get(id), `cycle at ${id}`).not.toBe(1);
      state.set(id, 1);
      TOPIC_BY_ID[id].prereqs.forEach(visit);
      state.set(id, 2);
    };
    TOPICS.forEach((tp) => visit(tp.id));
    expect(new Set(TOPICS.map((tp) => tp.module))).toEqual(new Set(MODULES.map((m) => m.id)));
  });
  it("defines all seven packet-journey stages", () => {
    expect(STAGES.map((s) => s.id)).toEqual(["initiate", "dns", "tcp", "tls", "http-req", "http-res", "arrive"]);
  });
  it("ships six playground scenarios whose default endpoints are connected", () => {
    const sc = playgroundScenarios();
    expect(sc).toHaveLength(6);
    for (const s of sc) expect(computeRoute(s.topology, s.source, s.destination).reachable, s.id).toBe(true);
  });
  it("homepage topology connects every client to every server", () => {
    const t = livingTopology();
    for (const c of t.nodes.filter((n) => n.type === "client"))
      for (const s of t.nodes.filter((n) => n.type === "server")) expect(computeRoute(t, c.id, s.id).reachable).toBe(true);
  });
});


describe("research notebook", () => {
  it("has three tracks with questions, variables and valid resources", () => {
    expect(TRACKS.map((t) => t.id)).toEqual(["ai-sec", "crypto-privacy", "agent-sec"]);
    for (const tr of TRACKS) {
      expect(tr.questions.length).toBeGreaterThanOrEqual(3);
      expect(tr.variables.split("\n").length).toBeGreaterThan(2);
      for (const id of tr.resources) expect(RESOURCE_BY_ID[id]).toBeDefined();
    }
  });
  it("links every required resource over https", () => {
    expect(RESOURCES.length).toBe(8);
    for (const r of RESOURCES) expect(r.url.startsWith("https://")).toBe(true);
  });
  it("exports results as CSV with union columns and escaping", () => {
    const csv = resultsToCsv([
      { source: "loss-lab", label: "p=0.2, n=10", at: 0, params: { p: 0.2 }, metrics: { observedLoss: 3 } },
      { source: "anomaly-lab", label: 'say "hi"', at: 0, params: { threshold: 2 }, metrics: { precision: 0.5 } },
    ]);
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe("source,label,timestamp,param.p,param.threshold,metric.observedLoss,metric.precision");
    expect(lines[1]).toBe('loss-lab,"p=0.2, n=10",1970-01-01T00:00:00.000Z,0.2,,3,');
    expect(lines[2]).toBe('anomaly-lab,"say ""hi""",1970-01-01T00:00:00.000Z,,2,,0.5');
  });
});

describe("glossary", () => {
  it("has unique ids, bilingual names and valid lesson links, and searches both languages", async () => {
    const { GLOSSARY, searchGlossary } = await import("@/lib/content/glossary");
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(60);
    expect(new Set(GLOSSARY.map((e) => e.id)).size).toBe(GLOSSARY.length);
    for (const e of GLOSSARY) {
      expect(e.zh.length, e.id).toBeGreaterThan(0);
      expect(e.definition.zh.length, e.id).toBeGreaterThan(0);
      if (e.topic) expect(TOPIC_BY_ID[e.topic], e.id).toBeDefined();
    }
    expect(searchGlossary("ttl").some((e) => e.id === "ttl")).toBe(true);
    expect(searchGlossary("拥塞窗口").some((e) => e.id === "cwnd")).toBe(true);
    expect(searchGlossary("   ").length).toBe(GLOSSARY.length);
  });
});

import { CHECKPOINTS } from "@/lib/content/journeyCheckpoints";

describe("journey checkpoints", () => {
  it("only refer to real stages and have a valid answer", () => {
    const ids = new Set(STAGES.map((s) => s.id));
    for (const [id, c] of Object.entries(CHECKPOINTS)) {
      expect(ids.has(id), id).toBe(true);
      expect(c.options.length).toBeGreaterThanOrEqual(3);
      expect(c.answer).toBeGreaterThanOrEqual(0);
      expect(c.answer).toBeLessThan(c.options.length);
    }
    expect(Object.keys(CHECKPOINTS).length).toBe(STAGES.length - 1);
  });
});
