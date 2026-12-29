// Ripple's maths: a circle grows from the player's tap until it holds half the country's
// people. Only the country's own people are in the puzzle, so spilling over a border or the sea
// changes nothing. Pure, unit tested; scripts/slice/circles.py does the same sums to find the
// best circle.
//
// Distances are great-circle, not measured on the flat map. The board is an equal-area azimuthal
// map, so a board point turns straight back into a direction from the Earth's centre (`geo`: where
// the map's own centre sits, and km per board unit).

import type { Point, Ring, Round } from "./types";

export type Geo = { x: number; y: number; km: number };
/** The smallest circle, worked out ahead of time: its centre on the board and its radius. */
export type Best = { x: number; y: number; km: number };
export type CircleRound = Round & { geo: Geo; best: Best };
export type CirclePuzzle = { puzzle: number; rounds: CircleRound[] };

type Vec = [number, number, number];

const EARTH_KM = 6371.0072; // the sphere with the Earth's surface area, which the map is drawn from

/** A board point as a unit vector, the map's own centre being (0, 0, 1). */
export function place(geo: Geo, [x, y]: Point): Vec {
  const e = (x - geo.x) * geo.km;
  const n = (geo.y - y) * geo.km;
  const s2 = (e * e + n * n) / (4 * EARTH_KM * EARTH_KM);
  const k = Math.sqrt(1 - s2) / EARTH_KM;
  return [e * k, n * k, 1 - 2 * s2];
}

/** And back. */
export function unplace(geo: Geo, [a, b, c]: Vec): Point {
  const k = EARTH_KM / Math.sqrt((1 + c) / 2) / geo.km;
  return [geo.x + a * k, geo.y - b * k];
}

const arc = (chord2: number) => 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(chord2) / 2));

function chord2(a: Vec, b: Vec): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

export function kmBetween(geo: Geo, a: Point, b: Point): number {
  return arc(chord2(place(geo, a), place(geo, b)));
}

const placed = new WeakMap<CircleRound, Vec[]>();
function peopleOf(round: CircleRound): Vec[] {
  let v = placed.get(round);
  if (!v) placed.set(round, (v = (round.points ?? []).map(([x, y]) => place(round.geo, [x, y]))));
  return v;
}

/** A circle's growth: how far each population point is, and the running share as it passes them. */
export type Growth = {
  km: number; // the radius that holds half
  distances: number[]; // one per population point, in the puzzle's order
  steps: { km: number; share: number }[]; // nearest first
};

/** Grow a circle from a point until it holds half. A sort of ~3,000 points: under a millisecond or so. */
export function grow(round: CircleRound, centre: Point): Growth {
  const c = place(round.geo, centre);
  const distances = peopleOf(round).map((p) => arc(chord2(c, p)));
  const points = round.points ?? [];
  const order = distances.map((_, i) => i).sort((a, b) => distances[a] - distances[b]);
  const total = points.reduce((sum, p) => sum + p[2], 0);
  let sum = 0;
  let km = 0;
  const steps = order.map((i) => {
    if (sum < total / 2) km = distances[i];
    sum += points[i][2];
    return { km: distances[i], share: sum / total };
  });
  return { km, distances, steps };
}

export function radiusAt(round: CircleRound, centre: Point): number {
  return grow(round, centre).km;
}

/** Of these circles, how many end up wider than one of `km`? A circle from each centre is wider if
 *  `km` isn't enough for it to hold half, which needs no sorting. */
export function widerThan(round: CircleRound, km: number, centres: Point[]): number {
  const people = peopleOf(round);
  const points = round.points ?? [];
  const half = points.reduce((sum, p) => sum + p[2], 0) / 2;
  const reach = (2 * Math.sin((km * 1.0005) / (2 * EARTH_KM))) ** 2; // a hair over: a tie isn't wider
  return centres.filter((at) => {
    const c = place(round.geo, at);
    let held = 0;
    for (let i = 0; i < people.length; i++) if (chord2(c, people[i]) <= reach) held += points[i][2];
    return held < half;
  }).length;
}

/** The share of the people inside `km`. */
export function shareWithin(growth: Growth, km: number): number {
  const { steps } = growth;
  let lo = 0;
  let hi = steps.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (steps[mid].km <= km) lo = mid + 1;
    else hi = mid;
  }
  return lo ? steps[lo - 1].share : 0;
}

/** The true circle on the board: `n` points, all `km` from the centre over the ground. */
export function circleOnBoard(geo: Geo, centre: Point, km: number, n = 128): Point[] {
  const c = place(geo, centre);
  const flat = Math.hypot(c[0], c[1]);
  const u: Vec = flat < 1e-9 ? [1, 0, 0] : [-c[1] / flat, c[0] / flat, 0];
  const w: Vec = [c[1] * u[2] - c[2] * u[1], c[2] * u[0] - c[0] * u[2], c[0] * u[1] - c[1] * u[0]];
  const cos = Math.cos(km / EARTH_KM);
  const sin = Math.sin(km / EARTH_KM);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI;
    const p = Math.cos(a) * sin;
    const q = Math.sin(a) * sin;
    return unplace(geo, [c[0] * cos + u[0] * p + w[0] * q, c[1] * cos + u[1] * p + w[1] * q, c[2] * cos + u[2] * p + w[2] * q]);
  });
}

// --- Where a tap may go ---

/** Is a point on the country? (Lakes and other holes aren't.) */
export function onLand(outline: Ring[], [x, y]: Point): boolean {
  let hit = false;
  for (const ring of outline)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
  return hit;
}

/** The tap itself if it's on the country, else the nearest coast within `reach` board units (a
 *  finger is bigger than a small island), else null: it missed. */
export function toLand(outline: Ring[], p: Point, reach: number): Point | null {
  if (onLand(outline, p)) return p;
  let best: Point | null = null;
  let bestD = reach;
  for (const ring of outline)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j];
      const dx = ring[i][0] - ax;
      const dy = ring[i][1] - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 ? Math.min(1, Math.max(0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / len2)) : 0;
      const q: Point = [ax + t * dx, ay + t * dy];
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
  return best;
}

// --- Scoring ---

/** Out of 100: how wide the smallest circle is next to the player's (developer's call, 2026-12-28:
 *  by width, not area, which is harsher: a circle twice as wide scores 50, not 25). */
export function circleScore(best: Best, km: number): number {
  return Math.min(100, Math.round((100 * best.km) / km));
}

/** The words' bands, by score: 0 spot on, 1 pretty close, 2 not bad, 3 way off. */
export function circleBand(score: number): number {
  return score >= 97 ? 0 : score >= 85 ? 1 : score >= 60 ? 2 : 3;
}

/** "1.3x": how many times as wide as the smallest. Null when it is the smallest, as near as shown. */
export function widthRatio(best: Best, km: number): string | null {
  const r = km / best.km;
  if (r < 1.005) return null;
  return `${Number(r.toFixed(r < 1.095 ? 2 : 1))}x`; // "2x", not "2.0x"
}

/** "1.3x as wide as the smallest", or "The smallest circle there is". */
export function widthWords(best: Best, km: number): string {
  const r = widthRatio(best, km);
  return r ? `${r} as wide as the smallest` : "The smallest circle there is";
}
