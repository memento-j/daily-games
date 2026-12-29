import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { circleBand, circleOnBoard, circleScore, grow, kmBetween, onLand, place, radiusAt, shareWithin, toLand, unplace, widerThan, widthRatio, widthWords, type CirclePuzzle, type CircleRound } from "../../../games/slice/circle";
import type { Point } from "../../../games/slice/types";

const geo = { x: 500, y: 500, km: 2 };
const square: Point[] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]];
const round = (points: [number, number, number][]): CircleRound => ({ country: "Test", mode: "population", target: 0.5, outline: [square], points, population: 0, fact: "", geo, best: { x: 500, y: 500, km: 100 } });

const DIR = "public/data/slice-circle";
const puzzles = readdirSync(DIR).map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, "utf8")) as CirclePuzzle);

describe("distances", () => {
  it("are great-circle, and close to the map's near its centre", () => {
    expect(kmBetween(geo, [500, 500], [510, 500])).toBeCloseTo(20, 3);
    expect(kmBetween(geo, [500, 500], [500, 500])).toBe(0);
  });
  it("a quarter of the way round the Earth is a quarter of its girth", () => {
    // On this map, 90 degrees from the centre is R times the square root of 2.
    const x = 500 + (6371.0072 * Math.SQRT2) / geo.km;
    expect(kmBetween(geo, [500, 500], [x, 500])).toBeCloseTo((Math.PI / 2) * 6371.0072, 3);
  });
  it("board points survive the trip to the sphere and back", () => {
    for (const p of [[500, 500], [12.3, 987.6], [900, 40]] as Point[]) {
      const [x, y] = unplace(geo, place(geo, p));
      expect(x).toBeCloseTo(p[0], 8);
      expect(y).toBeCloseTo(p[1], 8);
    }
  });
});

describe("the circle's radius", () => {
  it("stops at the person who makes it half", () => {
    const r = round([[500, 500, 30], [510, 500, 30], [600, 500, 40]]);
    expect(radiusAt(r, [500, 500])).toBeCloseTo(20, 3); // 30 of 100, then 60
    expect(radiusAt(r, [600, 500])).toBeCloseTo(180, 1); // 40, then 70 at the middle point
  });
  it("is zero when one place holds half", () => {
    expect(radiusAt(round([[500, 500, 50], [700, 500, 50]]), [500, 500])).toBe(0);
  });
  it("doesn't depend on the points' order", () => {
    const pts: [number, number, number][] = [[100, 100, 5], [900, 800, 9], [450, 300, 7], [500, 520, 3]];
    expect(radiusAt(round(pts), [400, 400])).toBe(radiusAt(round([...pts].reverse()), [400, 400]));
  });
  it("the running share reaches half at the radius, not before", () => {
    const r = puzzles[0].rounds[0];
    const g = grow(r, [r.best.x, r.best.y]);
    expect(shareWithin(g, g.km)).toBeGreaterThanOrEqual(0.5);
    expect(shareWithin(g, g.km * 0.999)).toBeLessThan(0.5);
    expect(shareWithin(g, 0)).toBeLessThan(0.01);
    expect(shareWithin(g, 1e5)).toBeCloseTo(1, 9);
  });
});

it("the drawn circle is the same distance from its centre all the way round", () => {
  for (const c of [[500, 500], [90, 950]] as Point[])
    for (const p of circleOnBoard(geo, c, 700, 24)) expect(kmBetween(geo, c, p)).toBeCloseTo(700, 6);
});

describe("taps", () => {
  const ring: Point[] = [[100, 100], [300, 100], [300, 300], [100, 300]];
  const lake: Point[] = [[150, 150], [150, 250], [250, 250], [250, 150]];
  it("on the land stay put; near it move to the coast; far off miss", () => {
    expect(onLand([ring, lake], [120, 120])).toBe(true);
    expect(onLand([ring, lake], [200, 200])).toBe(false);
    expect(toLand([ring], [200, 200], 20)).toEqual([200, 200]);
    expect(toLand([ring], [310, 200], 20)).toEqual([300, 200]);
    expect(toLand([ring], [400, 200], 20)).toBeNull();
  });
});

describe("scoring", () => {
  const best = { x: 0, y: 0, km: 100 };
  it("is by width", () => {
    expect([100, 125, 200, 1000].map((km) => circleScore(best, km))).toEqual([100, 80, 50, 10]);
    expect(circleScore(best, 99.9)).toBe(100); // never over
  });
  it("says how many times as wide", () => {
    expect(widthRatio(best, 100.4)).toBeNull();
    expect(widthRatio(best, 104)).toBe("1.04x");
    expect(widthRatio(best, 180)).toBe("1.8x");
    expect(widthRatio(best, 201)).toBe("2x");
    expect(widthWords(best, 133)).toBe("1.3x as wide as the smallest");
    expect(widthWords(best, 100)).toBe("The smallest circle there is");
  });
  it("bands", () => expect([100, 90, 70, 40].map(circleBand)).toEqual([0, 1, 2, 3]));
});

describe("the puzzle files", () => {
  it("run on from #1 to 31 January, two countries each, none twice within two weeks", () => {
    expect(puzzles.map((p) => p.puzzle)).toEqual(Array.from({ length: 34 }, (_, i) => i + 1));
    expect(puzzles.every((p) => p.rounds.length === 2)).toBe(true);
    const last = new Map<string, number>();
    for (const { puzzle, rounds } of puzzles)
      for (const { id, country } of rounds) {
        expect(puzzle - (last.get(id ?? country) ?? -99), country).toBeGreaterThan(14);
        last.set(id ?? country, puzzle);
      }
  });
  it("agree with the pipeline on the best circle, and no other tap beats it", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const r of puzzles.flatMap((p) => p.rounds)) {
      const km = radiusAt(r, [r.best.x, r.best.y]);
      expect(Math.abs(km - r.best.km), r.country).toBeLessThan(0.02);
      expect(toLand(r.outline, [r.best.x, r.best.y], 1), r.country).not.toBeNull();
      for (let i = 0; i < 60; i++) {
        // Half all over the board, half close to the best spot.
        const p: Point = i % 2 ? [rnd() * 1000, rnd() * 1000] : [r.best.x + (rnd() - 0.5) * 40, r.best.y + (rnd() - 0.5) * 40];
        // 1 km: how finely the pipeline looked, plus the best spot's rounding on a big country.
        if (onLand(r.outline, p)) expect(radiusAt(r, p), r.country).toBeGreaterThan(r.best.km - 1.5);
      }
    }
  }, 30_000); // about 2 s alone, but over the usual 5 s on a busy computer
});

describe("comparing with other circles", () => {
  it("counts the taps whose circle would be wider, as measuring each would", () => {
    for (const { rounds } of puzzles.slice(0, 4)) {
      const r = rounds[0];
      const taps = (r.points ?? []).filter((_, i) => i % 97 === 0).map((p): Point => [p[0], p[1]]);
      const all = taps.map((t) => grow(r, t).km).sort((a, b) => a - b);
      const km = all[Math.floor(all.length / 2)] * 1.01;
      expect(widerThan(r, km, taps)).toBe(all.filter((k) => k > km * 1.001).length);
    }
  });
  it("doesn't count the same spot as wider", () => {
    const r = puzzles[0].rounds[0];
    const at: Point = [r.best.x, r.best.y];
    expect(widerThan(r, grow(r, at).km, [at])).toBe(0);
  });
});
