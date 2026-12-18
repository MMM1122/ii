"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Lang = "en" | "zh";
export type Theme = "dark" | "light";

interface SettingsState {
  lang: Lang;
  theme: Theme;
  setLang: (l: Lang) => void;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      lang: "en",
      theme: "dark",
      setLang: (lang) => set({ lang }),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set({ theme: get().theme === "dark" ? "light" : "dark" }),
    }),
    { name: "ii-settings", skipHydration: true },
  ),
);
