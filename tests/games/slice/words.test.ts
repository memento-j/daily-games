import { describe, expect, it } from "vitest";
import { lineAt } from "../../../games/slice/geometry";
import { capitalise, fractionWords, goal, instruction, perfectDirection, perfectLineText, possessive, fractionInFull, splitWords } from "../../../games/slice/words";
import type { Round } from "../../../games/slice/types";

const round = (country: string, mode: Round["mode"], target: number): Round => ({
  country,
  mode,
  target,
  outline: [],
  population: 1,
  fact: "",
});

describe("possessive", () => {
  it("adds 's, or just ' after an s", () => {
    expect(possessive("Egypt")).toBe("Egypt's");
    expect(possessive("the Philippines")).toBe("the Philippines'");
  });
});

describe("fractionWords", () => {
  it("names simple fractions and falls back to a percentage", () => {
    expect(fractionWords(0.5)).toBe("half");
    expect(fractionWords(1 / 3)).toBe("a third");
    expect(fractionWords(0.333333)).toBe("a third"); // as rounded in the puzzle file
    expect(fractionWords(0.1)).toBe("10%");
    expect(fractionWords(0.9)).toBe("90%");
  });
});

describe("instruction", () => {
  it("says what to cut off, of land or of people", () => {
    expect(instruction(round("Egypt", "population", 1 / 3))).toBe("Cut off a third of Egypt's population.");
    expect(instruction(round("the United Kingdom", "area", 0.5))).toBe("Split the United Kingdom's land in half.");
  });
});

describe("goal", () => {
  it("names the target on its own", () => {
    expect(goal(round("Germany", "area", 0.5))).toBe("Half the land");
    expect(goal(round("Kenya", "population", 1 / 3))).toBe("A third of the population");
    expect(goal(round("Australia", "population", 0.1))).toBe("10% of the population");
  });
});

describe("capitalise", () => {
  it("upper-cases the first letter only", () => {
    expect(capitalise("the United States")).toBe("The United States");
  });
});

describe("perfectDirection", () => {
  // Board y points down: a normal of (0, 1) points south.
  it("names the compass direction from the player's line to the perfect one", () => {
    expect(perfectDirection(lineAt(Math.PI / 2, 300), lineAt(Math.PI / 2, 200))).toBe("north");
    expect(perfectDirection(lineAt(Math.PI / 2, 300), lineAt(Math.PI / 2, 400))).toBe("south");
    expect(perfectDirection(lineAt(0, 300), lineAt(0, 500))).toBe("east");
    expect(perfectDirection(lineAt(Math.PI / 4, 300), lineAt(Math.PI / 4, 350))).toBe("south-east");
  });

  it("is null when the cut is on the perfect line", () => {
    expect(perfectDirection(lineAt(0, 300), lineAt(0, 300.2))).toBeNull();
  });
});

describe("perfectLineText", () => {
  it("says where the perfect cut sits", () => {
    expect(perfectLineText(lineAt(Math.PI / 2, 300), lineAt(Math.PI / 2, 200))).toBe("At your angle, a perfect cut sits further north.");
    expect(perfectLineText(lineAt(0, 300), lineAt(0, 300))).toBe("You found a perfect line.");
  });
});

it("Fraction's reminder says both sides", () => {
  expect([1 / 4, 1 / 3, 3 / 4, 0.1].map(splitWords)).toEqual(["25% on one side, 75% on the other", "33% on one side, 67% on the other", "75% on one side, 25% on the other", "10% on one side, 90% on the other"]);
  expect([1 / 4, 1 / 3, 3 / 4, 0.1].map(fractionInFull)).toEqual(["a quarter (25%)", "a third (33%)", "three quarters (75%)", "10%"]);
});
