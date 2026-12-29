import { describe, expect, it } from "vitest";
import type { CircleRound } from "../../../games/slice/circle";
import { circleDayStart, circlePhase, circleStart, circleStep, dayPhase, dayStep, isValidCircleDay, isValidCircleState, type CircleAction, type CircleDay, type CircleState } from "../../../games/slice/circleGame";
import { circleShareText } from "../../../games/slice/circleShare";

const round: CircleRound = {
  country: "Test", mode: "population", target: 0.5, outline: [], population: 100, fact: "", cities: [[500, 500]],
  points: [[500, 500, 40], [510, 500, 40], [900, 500, 20]], geo: { x: 500, y: 500, km: 1 }, best: { x: 500, y: 500, km: 10 },
};
const play = (...actions: CircleAction[]): CircleState => actions.reduce((s, a) => circleStep(s, a, round), circleStart);
const good: CircleAction = { type: "tap", at: [500, 500] };
const bad: CircleAction = { type: "tap", at: [600, 500] };

describe("Ripple's rules", () => {
  it("two taps, then it's settled", () => {
    expect(circlePhase(play(bad))).toBe("result");
    expect(circlePhase(play(bad, { type: "again" }))).toBe("tapping");
    expect(circlePhase(play(bad, { type: "again" }, good))).toBe("settled");
    expect(circlePhase(play(bad, { type: "again" }, good, { type: "results" }))).toBe("finished");
  });
  it("the better tap counts, the board shows the latest", () => {
    const s = play(good, { type: "again" }, bad);
    expect(s.best?.score).toBe(100);
    expect(s.last?.score).toBeLessThan(20);
    expect(play(bad, { type: "again" }, good).best?.score).toBe(100);
  });
  it("keeping the first settles it, and nothing else applies out of turn", () => {
    const kept = play(good, { type: "keep" });
    expect(circlePhase(kept)).toBe("settled");
    expect(circleStep(kept, bad, round)).toBe(kept);
    expect(circleStep(circleStart, { type: "keep" }, round)).toBe(circleStart);
    expect(circleStep(circleStart, { type: "results" }, round)).toBe(circleStart);
  });
  it("one hint, only before a tap", () => {
    const hinted = play({ type: "hint" });
    expect(hinted.hint).toBe(true);
    expect(circleStep(hinted, { type: "hint" }, round)).toBe(hinted);
    expect(play(good, { type: "hint" }).hint).toBe(false);
  });
  it("a country's saved state is checked", () => {
    expect(isValidCircleState(JSON.parse(JSON.stringify(play(bad))))).toBe(true);
    expect(isValidCircleState(JSON.parse(JSON.stringify(play(bad, { type: "again" }))))).toBe(true);
    for (const junk of [null, 3, {}, { ...play(bad), last: { at: [1] } }]) expect(isValidCircleState(junk)).toBe(false);
  });
});

describe("a day of two countries", () => {
  const rounds = [round, round];
  const day = (...actions: CircleAction[]): CircleDay => actions.reduce((d, a) => dayStep(d, a, rounds), circleDayStart(2));
  const first: CircleAction[] = [good, { type: "keep" }];
  const over: CircleAction[] = [...first, { type: "results" }];
  it("moves on to the second country, then to the results", () => {
    expect(day(...first).at).toBe(0);
    expect(dayPhase(day(...first))).toBe("settled");
    expect(day(...over).at).toBe(1);
    expect(dayPhase(day(...over))).toBe("tapping");
    expect(dayPhase(day(...over, bad, { type: "keep" }, { type: "results" }))).toBe("finished");
    expect(day(...over, bad).rounds.map((s) => s.best?.score === 100)).toEqual([true, false]);
  });
  it("resumes wherever it was left, but not once it's a result", () => {
    const saved = (d: CircleDay) => JSON.parse(JSON.stringify(d));
    for (const d of [day(), day({ type: "hint" }), day(bad), day(bad, { type: "again" }), day(...first), day(bad, { type: "again" }, good), day(...over), day(...over, bad)]) expect(isValidCircleDay(saved(d), 2)).toBe(true);
    for (const junk of [null, {}, play(bad), { at: 1, rounds: circleDayStart(2).rounds }, { ...day(...over), at: 0 }, circleDayStart(1), day(...over, bad, { type: "keep" })]) expect(isValidCircleDay(junk, 2)).toBe(false);
  });
});

it("the share text", () => {
  const egypt = { iso: "EG", best: { x: 0, y: 0, km: 81 }, km: 108, score: 75, hinted: true };
  const croatia = { iso: "HR", best: { x: 0, y: 0, km: 81 }, km: 81, score: 100, hinted: false };
  const base = { number: 12, flags: true, circles: [egypt, croatia], url: "https://pondo.games/slice/?mode=circle" };
  expect(circleShareText(base)).toBe(
    "Ripple #12 · 175/200\n🇪🇬 1.3x as wide as the smallest · 75💡\n🇭🇷 The smallest there is · 100\nFind the smallest circle around half a country's population\nhttps://pondo.games/slice/?mode=circle",
  );
  expect(circleShareText({ ...base, flags: false, streak: 5 })).toContain("Ripple #12 · 175/200 · 🔥 5-day streak\nEG 1.3x");
});
