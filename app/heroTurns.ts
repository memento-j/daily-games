// The hero tiles take turns (developer's call, 2026-12-29; playing only on hover was tried and
// dropped the same day): one plays its few seconds, settles on its finished picture and hands over to
// the next on screen, in reading order. Never two at once: four ran at 27 frames a second on a slow
// phone, and nobody can watch four things. Hovering changes nothing here: when it played the tile
// pointed at, it cut the other off and restarted tiles, which felt random (developer's call).
//
// Pure of three.js and the DOM's layout, so the order is unit tested (tests/app/heroTurns.test.ts).

export type Player = {
  visible: boolean;
  /** Play once from the resting picture back to it, then call `done`. */
  play(done: () => void): void;
};

export function makeTurns(wait: (fn: () => void, ms: number) => unknown = (fn, ms) => setTimeout(fn, ms)) {
  const GAP = 250; // between one tile and the next
  const ALONE = 2500; // the only tile on screen rests before it plays again
  const FIRST = 900; // the tiles arrive first
  let players: Player[] = [];
  let playing: Player | null = null;
  let last: Player | null = null;
  let waiting = 0; // the hand-over under way, so that an older one is ignored

  const nextOne = () => {
    const from = last ? players.indexOf(last) + 1 : 0;
    const order = [...players.slice(from), ...players.slice(0, from)];
    return order.find((p) => p.visible) ?? null;
  };
  const start = (p: Player) => {
    waiting++;
    playing = last = p;
    p.play(() => {
      if (playing !== p) return;
      playing = null;
      queue(nextOne() === p ? ALONE : GAP);
    });
  };
  const queue = (ms: number) => {
    const mine = ++waiting;
    wait(() => {
      if (mine !== waiting || playing) return;
      const p = nextOne();
      if (p) start(p);
    }, ms);
  };

  return {
    /** `at`: its place in reading order. */
    join(p: Player, before: (other: Player) => boolean) {
      const at = players.findIndex(before);
      players = at < 0 ? [...players, p] : [...players.slice(0, at), p, ...players.slice(at)];
      if (!playing) queue(FIRST);
    },
    leave(p: Player) {
      const i = players.indexOf(p);
      if (last === p) last = players[i - 1] ?? null;
      players = players.filter((x) => x !== p);
      if (playing === p) {
        playing = null;
        queue(GAP);
      }
    },
    /** A tile came on screen. */
    seen() {
      if (!playing) queue(GAP);
    },
  };
}

export const turns = makeTurns();
