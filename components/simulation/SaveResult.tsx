"use client";
import { useState } from "react";
import { useResearch, type SavedResult } from "@/store/research";
import { useProvideRun } from "@/store/runSource";
import { useT, l } from "@/lib/i18n";
import { Button } from "@/components/ui/primitives";

/** Saves the current experiment parameters and metrics to the local research notebook. */
export function SaveResult({ build }: { build: () => Omit<SavedResult, "id" | "at"> }) {
  const { t } = useT();
  useProvideRun(build);
  const save = useResearch((s) => s.saveResult);
  const [saved, setSaved] = useState(false);
  return (
    <Button
      size="sm"
      onClick={() => {
        save(build());
        setSaved(true);
        window.setTimeout(() => setSaved(false), 1600);
      }}
    >
      {saved ? t(l("Saved to notebook ✓", "已保存到笔记 ✓")) : t(l("Save result to notebook", "保存结果到笔记"))}
    </Button>
  );
}
