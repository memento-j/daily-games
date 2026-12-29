// Where other players cut a country, from the scores API: what Slice's crowd lines are drawn
// from. Like the scores (lib/scores.ts), the game never depends on it: a failed read is null
// and the reveal simply leaves the crowd out.
//
// Cuts carry nothing about the player: no id, and the server keeps only the day. Daily cuts
// travel with the finished day's score (lib/scores.ts), practice cuts one at a time from here.

import { apiRequest, postJson } from "./api";
import { debugDay } from "./devDay";

/** A cut on the country's 0..1000 board: the line's angle (0 <= angle < pi) and offset, and
 *  the share it cut off. */
export type CutLine = { angle: number; offset: number; share: number };
/** A cut as sent: `country` is the ISO two-letter code, `mode` what the round asked for. */
export type CutPayload = CutLine & { country: string; mode: string };
/** `total`: every cut saved for the country; `cuts`: a random sample of up to 300. */
export type CutsResponse = { total: number; cuts: CutLine[] };

function isCutLine(c: unknown): c is CutLine {
  const v = c as CutLine | null;
  return Number.isFinite(v?.angle) && Number.isFinite(v?.offset) && Number.isFinite(v?.share);
}

// One read per country for this page's life, so a country's crowd doesn't change between a
// round and the day's summary. Failures aren't kept: the next look asks again.
const known = new Map<string, Promise<CutsResponse | null>>();

export function loadCuts(country: string, mode: string): Promise<CutsResponse | null> {
  const key = `${country}:${mode}`;
  const had = known.get(key);
  if (had) return had;
  const read = apiRequest(`/api/v1/cuts?country=${country}&mode=${mode}`)
    .then((data) => {
      const d = data as CutsResponse | null;
      if (typeof d?.total !== "number" || !Array.isArray(d.cuts)) throw new Error("scores API: unexpected response");
      return { total: d.total, cuts: d.cuts.filter(isCutLine) };
    })
    .catch(() => {
      known.delete(key);
      return null;
    });
  known.set(key, read);
  return read;
}

/** Sends one practice cut, once: if it's lost, it's lost. */
export function sendPracticeCut(puzzle: number, cut: CutPayload): void {
  if (debugDay() !== null) return; // a pretend day (dev only) never reaches the API
  apiRequest("/api/v1/cuts", postJson({ puzzle, cut })).catch(() => {});
}
