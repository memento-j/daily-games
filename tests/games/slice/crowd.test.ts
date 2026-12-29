import { describe, expect, it } from "vitest";
import { crowdFor, cutPayload, toAngle, turn } from "../../../games/slice/crowd";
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

  it("shows from the first cut", () => {
    expect(crowdFor(round, lineAt(0, 50), [])).toBeNull();
    expect(crowdFor(round, lineAt(0, 50), upright(1))).toMatchObject({ beaten: 1 });
  });

  it("keeps to similar angles, however few", () => {
    const across = Array.from({ length: 50 }, () => cut(deg(90), 80));
    const crowd = crowdFor(round, lineAt(0, 50), [...upright(10), ...across, cut(deg(170), -40)]);
    expect(crowd?.cuts).toHaveLength(11);
    expect(crowdFor(round, lineAt(0, 50), [...upright(1), ...across])?.cuts).toHaveLength(1);
    expect(crowdFor(round, lineAt(0, 50), across)).toBeNull();
  });

  it("counts the cuts the player's was closer than, whichever way it was drawn", () => {
    const cuts = upright(5); // 40, 41, 42, 43, 44: 10 to 6 points off
    expect(crowdFor(round, lineAt(0, 50), cuts)!.beaten).toBe(5);
    expect(crowdFor(round, lineAt(0, 58), cuts)!.beaten).toBe(2); // 8 off: a tie isn't beaten
    expect(crowdFor(round, lineAt(Math.PI, -58), cuts)!.beaten).toBe(2);
    expect(crowdFor(round, lineAt(0, 80), cuts)!.beaten).toBe(0);
  });

  it("compares by the share asked for", () => {
    const quarter = { ...round, target: 0.25 };
    expect(crowdFor(quarter, lineAt(0, 30), [20, 24, 40, 77, 90].map((x) => cut(0, x)))!.beaten).toBe(2); // 5 off; 40 and 90 are 15
  });

  it("skips cuts that miss the country", () => {
    expect(crowdFor(round, lineAt(0, 50), [cut(0, 900)])).toBeNull();
  });
});

describe("cutPayload", () => {
  it("sends population rounds, named by what they asked for", () => {
    const made = { line: lineAt(Math.PI, -50), share: 0.5 };
    expect(cutPayload(round, made)).toEqual({ country: "TL", mode: "half", angle: 0, offset: 50, share: 0.5 });
    expect(cutPayload({ ...round, target: 0.1 }, made)?.mode).toBe("fraction10");
    expect(cutPayload({ ...round, target: 1 / 3 }, made)?.mode).toBe("fraction33");
    expect(cutPayload({ ...round, mode: "area" }, made)).toBeNull();
    expect(cutPayload({ ...round, iso: undefined }, made)).toBeNull();
  });
});
