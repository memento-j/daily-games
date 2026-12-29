// Ripple's rules as a small state machine, like Slice's own (game.ts): two countries a day (one until
// 2026-12-29), each with two taps, the better one counting. Pure, unit tested. Each country:
//
//   tapping --tap--> result --again--> tapping --tap--> settled --results--> finished
//                      \--keep--> settled
//
// The smallest circle and other players' taps show only once it's settled, so they never help a try.
// `results` moves on, to the next country or the day's results. The day counts from the moment its
// last country is settled: there's nothing left to play.

import { circleScore, radiusAt, type CircleRound } from "./circle";
import { MAX_TRIES } from "./game";
import type { Point } from "./types";

export type SavedTap = { at: Point; km: number; score: number };

export type CircleState = {
  tries: number;
  last: SavedTap | null; // what the board shows
  best: SavedTap | null; // what counts
  again: boolean;
  kept: boolean;
  hint: boolean;
  seen: boolean; // the player moved on to the results
};

export type CircleAction = { type: "tap"; at: Point } | { type: "again" } | { type: "keep" } | { type: "results" } | { type: "hint" };
export type CirclePhase = "tapping" | "result" | "settled" | "finished";

export const circleStart: CircleState = { tries: 0, last: null, best: null, again: false, kept: false, hint: false, seen: false };

export function circlePhase(s: CircleState): CirclePhase {
  if (s.seen) return "finished";
  if (s.tries === 0 || s.again) return "tapping";
  return s.kept || s.tries >= MAX_TRIES ? "settled" : "result";
}

/** The next state, or the same object if the action doesn't apply. */
export function circleStep(s: CircleState, action: CircleAction, round: CircleRound): CircleState {
  const now = circlePhase(s);
  switch (action.type) {
    case "tap": {
      if (now !== "tapping") return s;
      const km = radiusAt(round, action.at);
      const tap = { at: action.at, km, score: circleScore(round.best, km) };
      return { ...s, tries: s.tries + 1, last: tap, best: s.best && s.best.km <= km ? s.best : tap, again: false };
    }
    case "again":
      return now === "result" ? { ...s, again: true } : s;
    case "keep":
      return now === "result" ? { ...s, kept: true } : s;
    case "results":
      return now === "settled" ? { ...s, seen: true } : s;
    case "hint":
      return now === "tapping" && !s.hint && round.cities?.length ? { ...s, hint: true } : s;
  }
}

const isTap = (t: unknown): t is SavedTap => {
  const x = t as SavedTap | null;
  return !!x && Array.isArray(x.at) && x.at.length === 2 && x.at.every(Number.isFinite) && Number.isFinite(x.km) && Number.isInteger(x.score);
};

/** Is a saved country's state usable? (Storage can hold anything.) */
export function isValidCircleState(saved: unknown): saved is CircleState {
  const s = saved as CircleState | null;
  return (
    !!s &&
    typeof s === "object" &&
    [0, 1, 2].includes(s.tries) &&
    [s.again, s.kept, s.hint, s.seen].every((b) => typeof b === "boolean") &&
    (s.tries === 0 ? s.last === null && s.best === null : isTap(s.last) && isTap(s.best))
  );
}

/** The day: each country's own state, and which one is being played. */
export type CircleDay = { at: number; rounds: CircleState[] };

export const circleDayStart = (rounds: number): CircleDay => ({ at: 0, rounds: Array.from({ length: rounds }, () => circleStart) });

/** The current country's phase; "finished" only once the last one's is. */
export const dayPhase = (day: CircleDay): CirclePhase => circlePhase(day.rounds[day.at]);

export function dayStep(day: CircleDay, action: CircleAction, rounds: CircleRound[]): CircleDay {
  const now = day.rounds[day.at];
  const next = circleStep(now, action, rounds[day.at]);
  if (next === now) return day;
  return { at: next.seen && day.at + 1 < day.rounds.length ? day.at + 1 : day.at, rounds: day.rounds.map((s, i) => (i === day.at ? next : s)) };
}

/** Is a saved half-played day usable? Countries before the current one done, those after it untouched.
 *  (The last one settled is a result, never this.) */
export function isValidCircleDay(saved: unknown, rounds: number): saved is CircleDay {
  const d = saved as CircleDay | null;
  if (!d || typeof d !== "object" || !Array.isArray(d.rounds) || d.rounds.length !== rounds || !d.rounds.every(isValidCircleState)) return false;
  return (
    Number.isInteger(d.at) && d.at >= 0 && d.at < rounds &&
    d.rounds.every((s, i) => (i < d.at ? s.seen && s.tries > 0 : i > d.at ? s.tries === 0 && !s.seen : !s.seen && !(s.kept && !s.tries))) &&
    !(d.at === rounds - 1 && dayPhase(d) === "settled")
  );
}
