// Ripple's share card (lib/shareCard.ts draws the common parts): the same mat and slab as
// Slice's, holding the score and, for each country, two circles to scale, the player's around the smallest one.
// They share a centre, so the picture says how much wider theirs was and never where anything is.

import { C, CARD_H, drawFooter, drawScore, drawTitle, type Fonts } from "../../lib/shareCard";
import { widthRatio, type Best } from "./circle";
import { drawSlab } from "./shareCard";

const GOLD = "#d99a00";

export function drawCircleCard(ctx: CanvasRenderingContext2D, f: Fonts, number: number, circles: { best: Best; km: number; score: number }[]) {
  const { sx, sy, sw, sh } = drawSlab(ctx);
  const x = sx + 72;
  const right = sx + sw - 72;
  drawTitle(ctx, f, "Ripple", number, x, right, sy + 132);
  drawScore(ctx, f, circles.reduce((sum, c) => sum + c.score, 0), 100 * circles.length, x, sy + 400);

  const top = sy + 450;
  const cell = (right - x) / circles.length;
  const outer = Math.min(205, cell / 2 - 40);
  const cy = (top + CARD_H - 106 - 190) / 2 - 44; // room under them for the scores
  const ring = (cx: number, r: number, colour: string, width: number, fill: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.globalAlpha = fill;
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  ctx.textAlign = "center";
  circles.forEach(({ best, km, score }, i) => {
    const cx = x + cell * (i + 0.5);
    ring(cx, outer, C.coral, 11, 0.12);
    ring(cx, Math.max(14, (outer * best.km) / Math.max(km, best.km)), GOLD, 11, 0.22);
    ctx.fillStyle = C.ink;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `600 44px ${f.display}`;
    ctx.fillText(String(score), cx, cy + outer + 66);
    ctx.font = `400 28px ${f.body}`;
    ctx.fillStyle = C.inkSoft;
    const ratio = widthRatio(best, km);
    ctx.fillText(ratio ? `${ratio} the smallest` : "The smallest there is", cx, cy + outer + 108);
  });
  // Which is which, over the circles.
  ctx.font = `600 28px ${f.body}`;
  ctx.textAlign = "left";
  ctx.fillStyle = C.coralDeep;
  ctx.fillText("My circle", x, top + 6);
  ctx.textAlign = "right";
  ctx.fillStyle = "#8a6100";
  ctx.fillText("The smallest", right, top + 6);
  ctx.textAlign = "left";

  drawFooter(ctx, f, "Can you find a smaller one?", "/slice", x, right, sy + sh - 50);
}
