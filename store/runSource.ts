"use client";
import { useEffect, useRef } from "react";
import { create } from "zustand";
import type { SavedResult } from "@/store/research";

type Build = () => Omit<SavedResult, "id" | "at">;

/** The lab on screen, so a note beside it can record the current parameters and results. */
export const useRunSource = create<{ read: Build | null }>()(() => ({ read: null }));

export function useProvideRun(build: Build) {
  const latest = useRef(build);
  useEffect(() => {
    latest.current = build;
  });
  useEffect(() => {
    const read: Build = () => latest.current();
    useRunSource.setState({ read });
    return () => {
      if (useRunSource.getState().read === read) useRunSource.setState({ read: null });
    };
  }, []);
}
