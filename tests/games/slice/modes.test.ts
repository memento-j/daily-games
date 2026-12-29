import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cutMode } from "../../../games/slice/crowd";
import { perfectLine, positiveCounts, share } from "../../../games/slice/cut";
import { lineAt } from "../../../games/slice/geometry";
import { FRACTION_TARGETS, fractionTarget, gameTitle, isOpen, modeFrom, MODES } from "../../../games/slice/modes";
import { bandOf, scoreCut, scoreOf } from "../../../games/slice/scoring";
import { sliceShareText } from "../../../games/slice/shareText";
import type { Puzzle } from "../../../games/slice/types";
import { FIRST_DAY, numberOn, siteDay } from "../../../lib/daily";

const load = (dir: string, file: string): Puzzle => JSON.parse(readFileSync(`public/data/${dir}/${file}`, "utf8"));

describe("Slice's modes", () => {
  it("plays Classic unless the address asks for Fraction", () => {
    expect(modeFrom(null)).toBe(MODES.classic);
    expect(modeFrom("nonsense")).toBe(MODES.classic);
    expect(modeFrom("fraction")).toBe(MODES.fraction);
    expect(modeFrom("circle")).toBe(MODES.circle);
  });

  it("numbers Fraction from its own first day, and converts back to the site's day", () => {
    const first = FIRST_DAY[MODES.fraction.key];
    expect(numberOn(MODES.fraction.key, first)).toBe(1);
    expect(siteDay(MODES.fraction.key, 12)).toBe(first + 11);
    expect(numberOn(MODES.classic.key, 84)).toBe(84);
    expect(isOpen(MODES.fraction, first - 1)).toBe(false);
    expect(isOpen(MODES.fraction, first)).toBe(true);
    expect(isOpen(MODES.classic, 1)).toBe(true);
    expect(numberOn(MODES.circle.key, 70)).toBe(1); // 29 December 2026
    expect(isOpen(MODES.circle, 69)).toBe(false);
  });
});

describe("Fraction's scoring", () => {
  const at = (target: number) => [0, 0.01, 0.03, 0.08].map((miss) => scoreOf(miss, target));
  it("scores a quarter, a third and three quarters as Classic", () => {
    for (const target of [1 / 4, 1 / 3, 3 / 4]) expect(at(target)).toEqual([100, 92, 77, 50]);
  });

  it("is stricter at a tenth, where cutting off nobody is only 10 off", () => {
    expect(at(0.1)).toEqual([100, 87, 66, 33]);
    expect(scoreOf(0.1, 0.1)).toBe(25);
    expect(bandOf(0.1, 0.1)).toBe(3);
  });

  it("scores 75% and 25% the same: they're one cut, seen from either side", () => {
    const round = load("slice", "0001.json").rounds[0];
    const line = lineAt(0.4, 700);
    expect(scoreCut({ ...round, target: 0.75 }, line).score).toBe(scoreCut({ ...round, target: 0.25 }, line).score);
  });

  it("always counts the same side at a half, whatever the rounding", () => {
    for (let s = 0; s <= 1; s += 0.0137) expect(positiveCounts(s, 0.5)).toBe(true);
  });
});

describe("Fraction's share text", () => {
  it("names the day's share, and says what the game asked", () => {
    const text = sliceShareText({ game: gameTitle("Slice", 0.1), target: 0.1, number: 12, points: 210, maxPoints: 400, rounds: [{ iso: "JP", score: 70, hinted: false }], flags: false, url: "https://pondo.games/slice/?mode=fraction" });
    expect(text).toBe("Slice · 10% #12 · 210/400\nJP 70\nCut off 10% of a country's population with one line\nhttps://pondo.games/slice/?mode=fraction");
  });
});

describe("Fraction's puzzle files", () => {
  const dir = "slice-fraction";
  const files = existsSync(`public/data/${dir}`) ? readdirSync(`public/data/${dir}`).sort() : [];
  const puzzles = files.map((f) => load(dir, f));

  it("ask for the share the site announces, all day", () => {
    expect(puzzles.length).toBeGreaterThan(0);
    puzzles.forEach((p, i) => {
      expect(p.puzzle).toBe(i + 1);
      expect(p.rounds).toHaveLength(4);
      for (const r of p.rounds) expect(r.target).toBeCloseTo(fractionTarget(p.puzzle), 9);
    });
    expect(FRACTION_TARGETS.map((target) => cutMode({ ...puzzles[0].rounds[0], target }))).toEqual(["fraction25", "fraction33", "fraction75", "fraction10"]);
  });

  // People come grouped in points, so an exact angle can miss by a little (Classic: up to 3.8).
  it("have a near-perfect cut at every angle", () => {
    for (const p of puzzles) {
      for (const r of p.rounds) {
        for (let i = 0; i < 12; i++) {
          const line = lineAt((i * Math.PI) / 12, 500);
          const s = share(r, perfectLine(r, line));
          expect(Math.min(Math.abs(s - r.target), Math.abs(1 - s - r.target)), `#${p.puzzle} ${r.country} at ${i * 15}`).toBeLessThan(0.025);
        }
      }
    }
  });
});
