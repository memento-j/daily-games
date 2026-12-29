// Slice's ways to play. Classic is the daily game as it always was: four countries, each split
// in half. Fraction asks for another share, a different one each day. Ripple (circle.ts) swaps the
// cut for a circle: two countries, a tap each. Every mode has its own
// puzzle files, puzzle numbers, saved results, chart of scores and crowd lines.
//
// Puzzle numbers count from the mode's own first day, so they differ from the site's day
// number (lib/daily.ts), which the shared streak counts in: numberOn and siteDay convert.
// Pure, unit tested.

import { FIRST_DAY, numberOn } from "../../lib/daily";

export type SliceModeId = "classic" | "fraction" | "circle";

export type SliceMode = {
  id: SliceModeId;
  name: string; // on the tabs
  key: string; // results in storage, and the streak's FIRST_DAY
  previewKey: string; // yesterday's puzzle, kept apart (schedule.ts)
  data: string; // where its puzzle files are
  scores: "slice" | "slice_fraction" | "slice_circle"; // its name in the scores API
  path: string;
};

export const MODES: Record<SliceModeId, SliceMode> = {
  // The preview key moved on 2026-10-19 when cuts started scoring out of 100 instead of
  // in colour tiers: playtest results saved the old way are left behind, not misread.
  classic: { id: "classic", name: "Classic", key: "slice", previewKey: "slice-preview-v2", data: "/data/slice", scores: "slice", path: "/slice/" },
  fraction: { id: "fraction", name: "Fraction", key: "slice-fraction", previewKey: "slice-fraction-preview", data: "/data/slice-fraction", scores: "slice_fraction", path: "/slice/?mode=fraction" },
  circle: { id: "circle", name: "Ripple", key: "slice-circle", previewKey: "slice-circle-preview", data: "/data/slice-circle", scores: "slice_circle", path: "/slice/?mode=circle" },
};

/** The mode an address asks for (?mode=fraction, ?mode=circle); anything else is Classic. */
export function modeFrom(param: string | null): SliceMode {
  return param === "fraction" || param === "circle" ? MODES[param] : MODES.classic;
}

/** Has the mode started by this site day? Until then nothing on the site mentions it. */
export function isOpen(mode: SliceMode, day: number): boolean {
  return numberOn(mode.key, day) >= 1;
}

/** The first site day of a mode, for the screens that work out yesterday's puzzle. */
export function firstDay(mode: SliceMode): number {
  return FIRST_DAY[mode.key] ?? 1;
}

/** What Fraction asks for, day by day, in turn. scripts/slice/config.py FRACTION_TARGETS writes
 *  the puzzles with the same list (a test compares them): change both together. */
export const FRACTION_TARGETS = [1 / 4, 1 / 3, 3 / 4, 1 / 10];

export function fractionTarget(number: number): number {
  return FRACTION_TARGETS[(number - 1) % FRACTION_TARGETS.length];
}

/** 1/3 -> "33%": a mode's share in its title ("Slice · 33%"). */
export function percentName(target: number): string {
  return `${Math.round(target * 100)}%`;
}

/** What a puzzle is called: "Slice", or "Slice · 10%". */
export function gameTitle(game: string, target: number): string {
  return target === 0.5 ? game : `${game} · ${percentName(target)}`;
}
