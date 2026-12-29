// The crowd: other players' cuts of the same country, and the one line that sums them up.
// Pure, unit tested. lib/cuts.ts fetches and sends the cuts; scene.ts draws them.
//
// Only cuts at a similar angle to the player's count (developer's call, 2026-12-28): someone
// who cut north to south is shown others who did too. Cuts of every angle at once made a
// tangle, and their middle could be a diagonal that nobody drew.
//
// A line has no direction, so its angle repeats every 180 degrees: 179 and 1 are 2 apart.

import type { CutLine, CutPayload } from "../../lib/cuts";
import { share } from "./cut";
import { dot, landSegments, lineAt } from "./geometry";
import type { Line, Point, Round } from "./types";

/** How far another cut may be turned from the player's and still be similar: 22.5 degrees,
 *  so the eight compass directions stay apart. */
export const SIMILAR_ANGLE = Math.PI / 8;
/** Fewer similar cuts than this and there's no crowd to show. */
export const MIN_CUTS = 5;
/** From this many, their middle line is worth drawing. */
export const MIN_FOR_LINE = 15;

export type Crowd = {
  cuts: Line[]; // the similar cuts
  middle: Line; // their median, facing the same way as the player's line
  share: number; // what `middle` cuts off, on the side the player's line faces
  hasLine: boolean; // enough cuts to call `middle` the crowd's line
};

/** What a round asks for, as the API names it; null for rounds whose cuts aren't shared. */
export function cutMode(round: Round): string | null {
  return round.mode === "population" && round.target === 0.5 ? "half" : null;
}

/** The same line, always written the same way: 0 <= angle < pi. */
export function toAngle(line: Line): { angle: number; offset: number } {
  const angle = Math.atan2(line.normal[1], line.normal[0]);
  if (angle >= Math.PI) return { angle: 0, offset: -line.offset };
  if (angle >= 0) return { angle, offset: line.offset };
  // A hair under 0 rounds up to pi itself, which is the same line as 0.
  return angle + Math.PI < Math.PI ? { angle: angle + Math.PI, offset: -line.offset } : { angle: 0, offset: line.offset };
}

/** A cut ready to send, or null if this round's cuts aren't shared. */
export function cutPayload(round: Round, cut: { line: Line; share: number }): CutPayload | null {
  const mode = cutMode(round);
  if (!mode || !round.iso) return null;
  return { country: round.iso, mode, ...toAngle(cut.line), share: cut.share };
}

/** How far to turn from one line's angle to another's, the short way: -pi/2 to pi/2. */
export function turn(from: number, to: number): number {
  const d = to - from;
  return d - Math.PI * Math.round(d / Math.PI);
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The median of line angles. An ordinary median breaks where the angles wrap round (179 and
 *  1 would give 90), so it's taken around their circular mean, on doubled angles because a
 *  line repeats every half turn. */
export function medianAngle(angles: number[]): number {
  const mean = Math.atan2(
    angles.reduce((sum, a) => sum + Math.sin(2 * a), 0),
    angles.reduce((sum, a) => sum + Math.cos(2 * a), 0),
  ) / 2;
  return mean + median(angles.map((a) => turn(mean, a)));
}

/** The middle of a line's run across the country, or null if it misses. */
function middleOnLand(line: Line, round: Round): Point | null {
  const land = landSegments(line, round.outline);
  if (!land.length) return null;
  const a = land[0][0];
  const b = land[land.length - 1][1];
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** The crowd around the player's cut, or null when too few others cut that way. */
export function crowdFor(round: Round, line: Line, all: CutLine[]): Crowd | null {
  const own = toAngle(line).angle;
  const similar: { line: Line; angle: number; middle: Point }[] = [];
  for (const c of all) {
    if (Math.abs(turn(own, c.angle)) > SIMILAR_ANGLE) continue;
    const cut = lineAt(c.angle, c.offset);
    const middle = middleOnLand(cut, round);
    if (middle) similar.push({ line: cut, angle: c.angle, middle });
  }
  if (similar.length < MIN_CUTS) return null;
  let normal = lineAt(medianAngle(similar.map((c) => c.angle)), 0).normal;
  if (dot(normal, line.normal) < 0) normal = [-normal[0], -normal[1]]; // face the player's way
  // Offsets are measured from the board's corner, so offsets at different angles don't compare.
  // Each cut's middle point does: how far along the crowd's own direction does it sit?
  const middle: Line = { normal, offset: median(similar.map((c) => dot(c.middle, normal))) };
  return { cuts: similar.map((c) => c.line), middle, share: share(round, middle), hasLine: similar.length >= MIN_FOR_LINE };
}
