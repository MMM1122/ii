"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type TopicStatus = "new" | "learning" | "mastered";

export interface PracticeRecord {
  correct: boolean;
  attempts: number;
  lastAnswer: string;
  at: number;
}

export interface ErrorLogEntry {
  qid: string;
  answer: string;
  at: number;
}

interface ProgressState {
  topics: Record<string, TopicStatus>;
  labs: Record<string, number>;
  experiments: Record<string, boolean>;
  practice: Record<string, PracticeRecord>;
  errorLog: ErrorLogEntry[];
  setTopic: (id: string, status: TopicStatus) => void;
  visitLab: (id: string) => void;
  completeExperiment: (id: string) => void;
  recordAnswer: (qid: string, answer: string, correct: boolean) => void;
  clearErrorLog: () => void;
  resetAll: () => void;
}

export const useProgress = create<ProgressState>()(
  persist(
    (set) => ({
      topics: {},
      labs: {},
      experiments: {},
      practice: {},
      errorLog: [],
      setTopic: (id, status) => set((s) => ({ topics: { ...s.topics, [id]: status } })),
      visitLab: (id) => set((s) => (s.labs[id] ? s : { labs: { ...s.labs, [id]: Date.now() } })),
      completeExperiment: (id) => set((s) => (s.experiments[id] ? s : { experiments: { ...s.experiments, [id]: true } })),
      recordAnswer: (qid, answer, correct) =>
        set((s) => {
          const prev = s.practice[qid];
          return {
            practice: { ...s.practice, [qid]: { correct, attempts: (prev?.attempts ?? 0) + 1, lastAnswer: answer, at: Date.now() } },
            errorLog: correct ? s.errorLog : [{ qid, answer, at: Date.now() }, ...s.errorLog].slice(0, 300),
          };
        }),
      clearErrorLog: () => set({ errorLog: [] }),
      resetAll: () => set({ topics: {}, labs: {}, experiments: {}, practice: {}, errorLog: [] }),
    }),
    { name: "ii-progress", skipHydration: true, version: 1 },
  ),
);
