// Where other players cut a country, from the scores API: what Slice's crowd lines are drawn
// from. Like the scores (lib/scores.ts), the game never depends on it: a failed read is null
// and the reveal simply leaves the crowd out.
//
// Cuts carry nothing about the player: no id, and the server keeps only the day. Daily cuts
// travel with the finished day's score (lib/scores.ts), practice cuts one at a time from here.

import { apiRequest, postJson } from "./api";
import { debugDay } from "./devDay";
import { getSetting, setSetting } from "./storage";

/** A cut on the country's 0..1000 board: the line's angle (0 <= angle < pi) and offset, and
 *  the share it cut off. */
export type CutLine = { angle: number; offset: number; share: number };
/** A cut as sent: `country` is the ISO two-letter code, `mode` what the round asked for. */
export type CutPayload = CutLine & { country: string; mode: string };
/** Ripple: a tapped point on the same board, kept beside the cuts. */
export type Tap = { x: number; y: number };
export type TapPayload = Tap & { country: string; mode: "circle" };
// This device's own cuts, so they don't come back later as another player's: nothing on the server
// says whose a cut is. The last few hundred, on the device only.
const OWN_KEPT = 400;
const nameOf = (country: string, mode: string, c: CutLine | Tap) =>
  "x" in c ? `${country}:${mode}:${c.x.toFixed(1)}:${c.y.toFixed(1)}` : `${country}:${mode}:${c.angle.toFixed(5)}:${c.offset.toFixed(2)}`;
const ownCuts = () => getSetting<string[]>("slice", "ownCuts", []);

export function rememberOwnCuts(cuts: (CutPayload | TapPayload)[]): void {
  if (debugDay() !== null || !cuts.length) return; // a pretend day's cuts are never sent
  setSetting("slice", "ownCuts", [...ownCuts(), ...cuts.map((c) => nameOf(c.country, c.mode, c))].slice(-OWN_KEPT));
}

/** `total`: every cut saved for the country; `cuts`: a random sample of up to 300. */
export type CutsResponse<T = CutLine> = { total: number; cuts: T[] };

function isCutLine(c: unknown): c is CutLine {
  const v = c as CutLine | null;
  return Number.isFinite(v?.angle) && Number.isFinite(v?.offset) && Number.isFinite(v?.share);
}

const isTap = (c: unknown): c is Tap => Number.isFinite((c as Tap | null)?.x) && Number.isFinite((c as Tap | null)?.y);

// One read per country for this page's life, so a country's crowd doesn't change between a
// round and the day's summary. Failures aren't kept: the next look asks again.
const known = new Map<string, Promise<CutsResponse<never> | null>>();

function read<T extends CutLine | Tap>(country: string, mode: string, valid: (c: unknown) => c is T): Promise<CutsResponse<T> | null> {
  const key = `${country}:${mode}`;
  const had = known.get(key);
  if (had) return had;
  const asked = apiRequest(`/api/v1/cuts?country=${country}&mode=${mode}`)
    .then((data) => {
      const d = data as CutsResponse<unknown> | null;
      if (typeof d?.total !== "number" || !Array.isArray(d.cuts)) throw new Error("scores API: unexpected response");
      const own = new Set(ownCuts());
      return { total: d.total, cuts: d.cuts.filter(valid).filter((c) => !own.has(nameOf(country, mode, c))) };
    })
    .catch(() => {
      known.delete(key);
      return null;
    });
  known.set(key, asked as Promise<CutsResponse<never> | null>);
  return asked;
}

export const loadCuts = (country: string, mode: string) => read(country, mode, isCutLine);
/** Where other players tapped a country in Ripple. */
export const loadTaps = (country: string) => read(country, "circle", isTap);

/** Sends one practice cut, once: if it's lost, it's lost. */
export function sendPracticeCut(puzzle: number, cut: CutPayload): void {
  if (debugDay() !== null) return; // a pretend day (dev only) never reaches the API
  rememberOwnCuts([cut]);
  apiRequest("/api/v1/cuts", postJson({ puzzle, cut })).catch(() => {});
}
