"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface NotebookEntry {
  id: string;
  track: string;
  title: string;
  body: string;
  createdAt: number;
  updatedAt: number;
}

export interface SavedResult {
  id: string;
  source: string;
  label: string;
  at: number;
  params: Record<string, number | string | boolean>;
  metrics: Record<string, number | string>;
}

interface ResearchState {
  hypotheses: Record<string, string>;
  variables: Record<string, string>;
  entries: NotebookEntry[];
  results: SavedResult[];
  setHypothesis: (key: string, text: string) => void;
  setVariables: (track: string, text: string) => void;
  addEntry: (track: string, title: string, body: string) => void;
  updateEntry: (id: string, patch: Partial<Pick<NotebookEntry, "title" | "body">>) => void;
  deleteEntry: (id: string) => void;
  saveResult: (r: Omit<SavedResult, "id" | "at">) => void;
  deleteResult: (id: string) => void;
}

const newId = () => Math.random().toString(36).slice(2, 10);

export const useResearch = create<ResearchState>()(
  persist(
    (set) => ({
      hypotheses: {},
      variables: {},
      entries: [],
      results: [],
      setHypothesis: (key, text) => set((s) => ({ hypotheses: { ...s.hypotheses, [key]: text } })),
      setVariables: (track, text) => set((s) => ({ variables: { ...s.variables, [track]: text } })),
      addEntry: (track, title, body) =>
        set((s) => ({ entries: [{ id: newId(), track, title, body, createdAt: Date.now(), updatedAt: Date.now() }, ...s.entries] })),
      updateEntry: (id, patch) =>
        set((s) => ({ entries: s.entries.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: Date.now() } : e)) })),
      deleteEntry: (id) => set((s) => ({ entries: s.entries.filter((e) => e.id !== id) })),
      saveResult: (r) => set((s) => ({ results: [{ ...r, id: newId(), at: Date.now() }, ...s.results].slice(0, 200) })),
      deleteResult: (id) => set((s) => ({ results: s.results.filter((r) => r.id !== id) })),
    }),
    { name: "ii-research", skipHydration: true, version: 1 },
  ),
);
