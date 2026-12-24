/** Data model of the personal notebook. Everything here is stored only in this browser (IndexedDB). */
import type { L } from "../i18n/plain";

/** Version of the record shape. Raise it and add a step to RECORD_MIGRATIONS when the shape changes. */
export const RECORD_SCHEMA = 1;

export type SourceModule = "open-question" | "design" | "simulation" | "math" | "security" | "research" | "practice" | "independent";

export const FIELD_IDS = [
  "intuition",
  "assumptions",
  "requirements",
  "architecture",
  "math",
  "alternatives",
  "tradeoffs",
  "failures",
  "revised",
  "followups",
] as const;
export type FieldId = (typeof FIELD_IDS)[number];

/** Where a record came from. Copied into the record, so the original question survives later site edits. */
export interface Activity {
  /** Stable record id for this activity, e.g. "design:tcp". Never derived from display text. */
  id: string;
  module: SourceModule;
  topicId: string | null;
  topic: L;
  question: L;
  /** Internal link back to the learning activity. */
  href: string;
}

export interface SimRun {
  id: string;
  source: string;
  label: string;
  at: number;
  params: Record<string, number | string | boolean>;
  metrics: Record<string, number | string>;
}

export interface Attachment {
  id: string;
  name: string;
  mime: string;
  size: number;
}

export interface RecordLink {
  /** Record id, or "topic:<id>" for a lesson. */
  to: string;
  note: string;
}

export type SketchNodeKind = "client" | "server" | "database" | "replica" | "router" | "switch" | "firewall" | "dns" | "text";
export interface SketchNode {
  id: string;
  kind: SketchNodeKind;
  label: string;
  x: number;
  y: number;
}
export interface SketchEdge {
  id: string;
  from: string;
  to: string;
  directed: boolean;
  label: string;
}
export interface SketchStroke {
  id: string;
  /** Flat x,y pairs in canvas coordinates. */
  points: number[];
  color: SketchColor;
}
export type SketchColor = "fg" | "cyan" | "teal" | "violet" | "amber" | "red";
export interface Sketch {
  nodes: SketchNode[];
  edges: SketchEdge[];
  strokes: SketchStroke[];
}

/** The parts of a record the learner writes. Versions snapshot exactly this. */
export interface RecordContent {
  title: string;
  body: string;
  fields: Partial<Record<FieldId, string>>;
  sketch: Sketch | null;
  attachments: Attachment[];
}

export interface NotebookRecord extends Activity, RecordContent {
  schema: number;
  tags: string[];
  bookmarked: boolean;
  links: RecordLink[];
  runs: SimRun[];
  createdAt: number;
  updatedAt: number;
  /** Set while the record is in the trash. */
  deletedAt: number | null;
  /** Incremented on every write; used to detect edits from another tab. */
  rev: number;
}

export interface NotebookVersion {
  id: string;
  recordId: string;
  name: string;
  /** Why the design changed. */
  reason: string;
  createdAt: number;
  /** "named" versions are made by the learner, "auto" ones protect content that would otherwise be replaced. */
  kind: "named" | "auto";
  content: RecordContent;
}

export interface NotebookBlob {
  id: string;
  recordId: string;
  mime: string;
  data: Blob;
}

export const emptySketch = (): Sketch => ({ nodes: [], edges: [], strokes: [] });
export const sketchIsEmpty = (s: Sketch | null) => !s || (s.nodes.length === 0 && s.strokes.length === 0);
