// The crowd: other players' cuts of the same country, and how the player's compares.
// (Until 2026-12-28 their middle was drawn too, as "the crowd line": one line too many beside
// the player's cut and the perfect one, and nobody could tell what it was.)
// Pure, unit tested. lib/cuts.ts fetches and sends the cuts; scene.ts draws them.
//
// Only cuts at a similar angle to the player's are shown, however few (developer's call, 2026-12-28): someone
// who cut north to south is shown others who did too. Cuts of every angle at once made a
// tangle. Filling in with other angles while cuts were few looked disorganised too.
//
// A line has no direction, so its angle repeats every 180 degrees: 179 and 1 are 2 apart.

import type { CutLine, CutPayload } from "../../lib/cuts";
import { scoreCut } from "./scoring";
import { landSegments, lineAt } from "./geometry";
import type { Line, Round } from "./types";

/** How far another cut may be turned from the player's and still be similar: 22.5 degrees,
 *  so the eight compass directions stay apart. */
export const SIMILAR_ANGLE = Math.PI / 8;

export type Crowd = {
  cuts: Line[]; // the similar cuts, at least one
  beaten: number; // how many of them were further from the target than the player's cut
};

/** What a round asks for, as the API names it; null for rounds whose cuts aren't shared. */
export function cutMode(round: Round): string | null {
  if (round.mode !== "population") return null;
  return round.target === 0.5 ? "half" : `fraction${Math.round(round.target * 100)}`;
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

/** The crowd around the player's cut, or null when nobody else has cut that way. */
export function crowdFor(round: Round, line: Line, all: CutLine[]): Crowd | null {
  const own = toAngle(line).angle;
  const cuts = all
    .filter((c) => Math.abs(turn(own, c.angle)) <= SIMILAR_ANGLE)
    .map((c) => lineAt(c.angle, c.offset))
    .filter((cut) => landSegments(cut, round.outline).length > 0);
  if (!cuts.length) return null;
  // To a tenth of a point, as shares are shown: a cut that reads the same isn't beaten.
  const off = (l: Line) => Math.round(scoreCut(round, l).miss * 1000);
  const mine = off(line);
  return { cuts, beaten: cuts.filter((c) => off(c) > mine).length };
}
