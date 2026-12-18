"use client";
import { useCallback } from "react";
import { useSettings, type Lang } from "@/store/settings";

import type { L } from "./plain";
export type { L } from "./plain";
export { l } from "./plain";

export type Text = L | string;

export function resolve(text: Text, lang: Lang): string {
  return typeof text === "string" ? text : text[lang] || text.en;
}

/** Returns a translator for bilingual strings, re-rendering when the language changes. */
export function useT() {
  const lang = useSettings((s) => s.lang);
  const t = useCallback((text: Text) => resolve(text, lang), [lang]);
  return { t, lang };
}
