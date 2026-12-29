// How Slice says things: the round's question, its goal, where a perfect cut lies.
// Pure, unit tested. A people round says "population" (friendlier than "people").

import { formatShare } from "./scoring";
import type { Line, Round } from "./types";

/** "Egypt's", "the Philippines'". */
export function possessive(name: string): string {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}

const FRACTIONS: [number, string][] = [
  [1 / 2, "half"],
  [1 / 3, "a third"],
  [2 / 3, "two thirds"],
  [1 / 4, "a quarter"],
  [3 / 4, "three quarters"],
];

/** "half", "a third", or a percentage for anything else ("10%"). */
export function fractionWords(target: number): string {
  const hit = FRACTIONS.find(([f]) => Math.abs(f - target) < 1e-6);
  return hit ? hit[1] : formatShare(target);
}

/** What a round measures: "land" or "population". */
export function measure(round: Round): string {
  return round.mode === "area" ? "land" : "population";
}

/** "Split Egypt's population in half." (a half), or "Cut off a third of Egypt's population." */
export function instruction(round: Round): string {
  const amount = fractionWords(round.target);
  if (amount === "half") return `Split ${possessive(round.country)} ${measure(round)} in half.`;
  return `Cut off ${amount} of ${possessive(round.country)} ${measure(round)}.`;
}

/** Fraction's reminder, on every round: "25% on one side, 75% on the other". */
export function splitWords(target: number): string {
  const aim = Math.round(target * 100);
  return `${aim}% on one side, ${100 - aim}% on the other`;
}

/** "a quarter (25%)", or just "10%" where there's no word for it. */
export function fractionInFull(target: number): string {
  const words = fractionWords(target);
  return words.includes("%") ? words : `${words} (${Math.round(target * 100)}%)`;
}

/** Ripple's question. */
export function circleInstruction(round: Round): string {
  return `Fit half of ${possessive(round.country)} population in the smallest circle.`;
}

/** The goal on its own, for the day's summary: "Half the land", "A third of the population". */
export function goal(round: Round): string {
  const amount = fractionWords(round.target);
  return amount === "half" ? `Half the ${measure(round)}` : `${capitalise(amount)} of the ${measure(round)}`;
}

/** "the United States" -> "The United States", for the start of a sentence. */
export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const COMPASS = ["east", "north-east", "north", "north-west", "west", "south-west", "south", "south-east"];

/** Which way the perfect cut lies from the player's (same angle), as a compass word.
 *  Board y points down, so north is -y. Null when the two lines (nearly) coincide. */
export function perfectDirection(line: Line, perfect: Line): string | null {
  const gap = perfect.offset - line.offset;
  if (Math.abs(gap) < 0.5) return null; // half a board unit: on the line
  const dx = line.normal[0] * gap;
  const dy = -line.normal[1] * gap;
  const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return COMPASS[(sector + 8) % 8];
}

/** "At your angle, a perfect cut sits further north." There's one for every angle. */
export function perfectLineText(line: Line, perfect: Line): string {
  const dir = perfectDirection(line, perfect);
  return dir ? `At your angle, a perfect cut sits further ${dir}.` : "You found a perfect line.";
}
