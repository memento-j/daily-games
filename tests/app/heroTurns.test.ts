import { expect, it } from "vitest";
import { makeTurns, type Player } from "../../app/heroTurns";

function setup(names: string[]) {
  const timers: (() => void)[] = [];
  const log: string[] = [];
  const done: Record<string, () => void> = {};
  const turns = makeTurns((fn) => timers.push(fn));
  const tiles: Record<string, Player> = {};
  for (const n of names) {
    tiles[n] = { visible: true, play: (d) => (log.push(n), (done[n] = d)) };
    turns.join(tiles[n], () => false);
  }
  const tick = () => timers.splice(0).forEach((f) => f());
  return { turns, tiles, log, tick, finish: (n: string) => (done[n](), tick()) };
}

it("plays one at a time, in order, and round again", () => {
  const { log, tick, finish } = setup(["a", "b", "c"]);
  tick();
  expect(log).toEqual(["a"]);
  finish("a");
  finish("b");
  finish("c");
  expect(log.join("")).toBe("abca");
});

it("skips tiles off screen, and wakes when one appears", () => {
  const { turns, tiles, log, tick, finish } = setup(["a", "b", "c"]);
  tiles.b.visible = false;
  tick();
  finish("a");
  expect(log.join("")).toBe("ac");
  tiles.a.visible = tiles.c.visible = false;
  finish("c");
  expect(log.join("")).toBe("ac");
  tiles.b.visible = true;
  turns.seen();
  tick();
  expect(log.join("")).toBe("acb");
});

it("carries on when the tile playing goes away", () => {
  const { turns, tiles, log, tick } = setup(["a", "b"]);
  tick();
  turns.leave(tiles.a);
  tick();
  expect(log.join("")).toBe("ab");
});
