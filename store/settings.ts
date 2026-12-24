"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Lang = "en" | "zh";
export type Theme = "dark" | "light";

interface SettingsState {
  lang: Lang;
  theme: Theme;
  /** When the learner last downloaded a backup, to remind them how old it is. */
  lastBackupAt: number | null;
  setLang: (l: Lang) => void;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  markBackup: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      lang: "en",
      theme: "dark",
      lastBackupAt: null,
      setLang: (lang) => set({ lang }),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set({ theme: get().theme === "dark" ? "light" : "dark" }),
      markBackup: () => set({ lastBackupAt: Date.now() }),
    }),
    { name: "ii-settings", skipHydration: true },
  ),
);
