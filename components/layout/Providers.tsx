"use client";
import { useEffect } from "react";
import { useSettings } from "@/store/settings";
import { useProgress } from "@/store/progress";
import { useResearch } from "@/store/research";
import { usePlayground } from "@/store/playground";
import { useNotebook } from "@/store/notebook";

/** Rehydrates persisted stores after mount (avoids SSR mismatches) and syncs <html> attributes. */
export function Providers({ children }: { children: React.ReactNode }) {
  const theme = useSettings((s) => s.theme);
  const lang = useSettings((s) => s.lang);

  useEffect(() => {
    useSettings.persist.rehydrate();
    useProgress.persist.rehydrate();
    useResearch.persist.rehydrate();
    usePlayground.persist.rehydrate();
    void useNotebook.getState().init();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);

  return <>{children}</>;
}
