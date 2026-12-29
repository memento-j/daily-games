import { describe, expect, it } from "vitest";
import { crowdFor, cutPayload, median, medianAngle, toAngle, turn } from "../../../games/slice/crowd";
import { landSegments, lineAt } from "../../../games/slice/geometry";
import type { PeoplePoint, Ring, Round } from "../../../games/slice/types";

const deg = (d: number) => (d * Math.PI) / 180;

const square: Ring = [
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
];
const hole: Ring = [
  [40, 40],
  [40, 60],
  [60, 60],
  [60, 40],
];
// One person on every column of the square, so a cut at x leaves x% on one side.
const people: PeoplePoint[] = Array.from({ length: 100 }, (_, i) => [i + 0.5, 50, 1]);
const round: Round = { iso: "TL", country: "Testland", mode: "population", target: 0.5, outline: [square], points: people, population: 100, fact: "" };
const cut = (angle: number, offset: number) => ({ angle, offset, share: 0.5 });

describe("angles of lines", () => {
  it("turns the short way round", () => {
    expect(turn(deg(179), deg(1))).toBeCloseTo(deg(2));
    expect(turn(deg(1), deg(179))).toBeCloseTo(deg(-2));
  });

  it("takes a median across the wrap", () => {
    expect(turn(deg(0), medianAngle([178, 179, 1, 2, 0].map(deg)))).toBeCloseTo(0);
    expect(turn(deg(1), medianAngle([179, 1, 40].map(deg)))).toBeCloseTo(0); // one stray cut barely matters
    expect(medianAngle([80, 90, 95].map(deg))).toBeCloseTo(deg(90));
  });

  it("has an ordinary median", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });

  it("writes a line the same way whichever way it was drawn", () => {
    for (const d of [0, 30, 90, 179, 180, 200, 270, 359.9]) {
      const a = toAngle(lineAt(deg(d), 40));
      const b = toAngle(lineAt(deg(d + 180), -40));
      expect(a.angle).toBeGreaterThanOrEqual(0);
      expect(a.angle).toBeLessThan(Math.PI);
      expect(turn(a.angle, b.angle)).toBeCloseTo(0);
      const back = lineAt(a.angle, a.offset);
      expect(back.normal[0] * back.offset).toBeCloseTo(Math.cos(deg(d)) * 40);
      expect(back.normal[1] * back.offset).toBeCloseTo(Math.sin(deg(d)) * 40);
    }
    expect(toAngle({ normal: [1, -1e-20], offset: 5 })).toEqual({ angle: 0, offset: 5 });
  });
});

describe("landSegments", () => {
  it("leaves out holes and misses", () => {
    expect(landSegments(lineAt(0, 20), [square, hole])).toHaveLength(1);
    const split = landSegments(lineAt(0, 50), [square, hole]);
    expect(split.map(([a, b]) => Math.abs(b[1] - a[1]))).toEqual([40, 40]);
    expect(landSegments(lineAt(0, 150), [square])).toEqual([]);
  });
});

describe("crowdFor", () => {
  const upright = (n: number) => Array.from({ length: n }, (_, i) => cut(0, 40 + (i % 5)));

  it("needs five similar cuts, and fifteen for a line", () => {
    expect(crowdFor(round, lineAt(0, 50), upright(4))).toBeNull();
    expect(crowdFor(round, lineAt(0, 50), upright(5))?.hasLine).toBe(false);
    expect(crowdFor(round, lineAt(0, 50), upright(15))?.hasLine).toBe(true);
  });

  it("counts only cuts at a similar angle", () => {
    const across = Array.from({ length: 50 }, () => cut(deg(90), 80));
    const crowd = crowdFor(round, lineAt(0, 50), [...upright(6), ...across, cut(deg(170), -40)]);
    expect(crowd?.cuts).toHaveLength(7);
  });

  it("finds the middle line and what it cuts off, on the player's side", () => {
    const cuts = upright(15);
    const right = crowdFor(round, lineAt(0, 50), cuts)!;
    expect(right.middle.offset).toBeCloseTo(42);
    expect(right.share).toBeCloseTo(0.58);
    // The same cut drawn the other way round: the other piece counts.
    expect(crowdFor(round, lineAt(Math.PI, -50), cuts)!.share).toBeCloseTo(0.42);
  });

  it("compares tilted cuts by where they cross the country, not by their offsets", () => {
    // All through the centre, tilted both ways: the middle runs through the centre too.
    const cuts = [-20, -10, 0, 10, 20].map((d) => {
      const { normal } = lineAt(deg(d), 0);
      return cut(...(Object.values(toAngle({ normal, offset: 50 * normal[0] + 50 * normal[1] })) as [number, number]));
    });
    expect(crowdFor(round, lineAt(0, 50), cuts)!.middle.offset).toBeCloseTo(50);
  });

  it("skips cuts that miss the country", () => {
    expect(crowdFor(round, lineAt(0, 50), [...upright(4), cut(0, 900)])).toBeNull();
  });
});

describe("cutPayload", () => {
  it("sends half-the-population rounds only", () => {
    const made = { line: lineAt(Math.PI, -50), share: 0.5 };
    expect(cutPayload(round, made)).toEqual({ country: "TL", mode: "half", angle: 0, offset: 50, share: 0.5 });
    expect(cutPayload({ ...round, target: 0.1 }, made)).toBeNull();
    expect(cutPayload({ ...round, iso: undefined }, made)).toBeNull();
  });
});
