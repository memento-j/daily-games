"use client";

// Today's Slice puzzle as seen from outside the game (the homepage card), and the
// player's stats. Re-reads storage whenever a result is saved.

import { useSyncExternalStore } from "react";
import { getHistory, subscribe } from "@/lib/storage";
import { computeStats, type Stats } from "@/lib/stats";
import { getPuzzleNumber, numberOn } from "@/lib/daily";
import { MODES, type SliceMode, type SliceModeId } from "./modes";
import type { SavedResult } from "./useSliceGame";

export type TodayResult = {
  number: number; // the mode's own number, below 1 before it starts
  result: SavedResult | null; // null = not finished today
  stats: Stats;
};

const cache: Partial<Record<SliceModeId, { key: string; value: TodayResult }>> = {};

function read(mode: SliceMode): TodayResult {
  const number = numberOn(mode.key, getPuzzleNumber());
  const history = getHistory<SavedResult>(mode.key);
  const key = `${number}|${JSON.stringify(history)}`;
  const had = cache[mode.id];
  if (had?.key === key) return had.value; // same object while nothing changed
  const value = { number, result: history[number] ?? null, stats: computeStats(history, number) };
  cache[mode.id] = { key, value };
  return value;
}

/** null during the build and first render (storage is browser-only), then the real value. */
export function useTodayResult(mode: SliceMode = MODES.classic): TodayResult | null {
  return useSyncExternalStore(subscribe, () => read(mode), () => null);
}

let statsCache: { key: string; value: Stats } | null = null;

/** Stats for one storage key, as of puzzle `today` (the day's summary uses this). */
export function useStats(storageKey: string, today: number): Stats | null {
  return useSyncExternalStore(
    subscribe,
    () => {
      const history = getHistory<SavedResult>(storageKey);
      const key = `${storageKey}|${today}|${JSON.stringify(history)}`;
      if (statsCache?.key !== key) statsCache = { key, value: computeStats(history, today) };
      return statsCache.value;
    },
    () => null,
  );
}
