// Ripple's share text (the developer's wording, 2026-12-28; by width since the scores are; a line
// a country since there are two):
//
//   Ripple #12 · 142/200 · 🔥 5-day streak
//   🇪🇬 1.3x as wide as the smallest · 75💡
//   🇭🇷 1.5x as wide as the smallest · 67
//   Find the smallest circle around half a country's population
//   https://pondo.games/slice/?mode=circle
//
// Never how the player compares with others. Pure, unit tested.

import { flagEmoji } from "../../lib/flags";
import { widthRatio, type Best } from "./circle";

export const CIRCLE_PITCH = "Find the smallest circle around half a country's population";

export type SharedCircle = { iso?: string; best: Best; km: number; score: number; hinted: boolean };

export function circleShareText({ number, flags, circles, streak = 0, url }: { number: number; flags: boolean; circles: SharedCircle[]; streak?: number; url: string }): string {
  const points = circles.reduce((sum, c) => sum + c.score, 0);
  return [
    `Ripple #${number} · ${points}/${100 * circles.length}${streak >= 2 ? ` · 🔥 ${streak}-day streak` : ""}`,
    ...circles.map(({ iso, best, km, score, hinted }) => {
      const ratio = widthRatio(best, km);
      const where = iso ? (flags ? flagEmoji(iso) : iso.toUpperCase()) : "⭕";
      return `${where} ${ratio ? `${ratio} as wide as the smallest` : "The smallest there is"} · ${score}${hinted ? "💡" : ""}`;
    }),
    CIRCLE_PITCH,
    url,
  ].join("\n");
}
