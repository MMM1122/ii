"use client";
import { useEffect } from "react";
import { useProgress } from "@/store/progress";

export function useVisitLab(id: string) {
  const visit = useProgress((s) => s.visitLab);
  useEffect(() => {
    // Wait for persisted state to load so we don't overwrite it.
    const run = () => visit(id);
    if (useProgress.persist.hasHydrated()) run();
    else return useProgress.persist.onFinishHydration(run);
  }, [id, visit]);
}
