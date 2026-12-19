/** Server-safe bilingual helpers (no React). */
export interface L {
  en: string;
  zh: string;
}
export const l = (en: string, zh: string): L => ({ en, zh });
