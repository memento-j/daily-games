// What Ripple asks for, in the card before every tap, for every player: a circle grows by itself from
// a pin and stops with half the people (dots) inside, then the smallest circle that also holds half
// appears in gold, so the goal is something to see (developer's call, 2026-12-29). Both circles are
// true: 12 of the 24 dots each. CSS `.ripple-demo*` in globals.css, whose middle and size for the
// player's circle match PIN and R. Reduced motion: the finished picture.

const PIN = [37, 44] as const;
const R = 30.6;
const BEST = { at: [61.5, 57], r: 14.6 } as const;
const DOTS = [
  // The crowded corner, all inside the smallest circle.
  [57, 54], [65, 52], [61, 60], [69, 59], [54, 62], [62, 68], [70, 67], [61, 46], [53, 47], [73, 52], [68, 45], [55, 69],
  // Everyone else.
  [12, 13], [30, 10], [22, 30], [40, 28], [10, 46], [28, 50], [16, 66], [34, 64], [48, 12], [88, 34], [89, 66], [82, 42],
] as const;
const INSIDE = DOTS.filter(([x, y]) => Math.hypot(x - PIN[0], y - PIN[1]) < R);

function Dots({ at, className }: { at: readonly (readonly [number, number])[]; className: string }) {
  return at.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r="2.1" className={className} />);
}

const LAYER = "absolute top-0 left-0 h-[76px] w-24";

export default function CircleDemo() {
  return (
    <span className="relative block h-[76px] w-24 shrink-0 overflow-hidden rounded-xl bg-mat max-[359px]:-mr-1 max-[359px]:w-[84px]" aria-hidden="true">
      <svg viewBox="0 0 96 76" className={LAYER}>
        <Dots at={DOTS} className="fill-ink/35" />
      </svg>
      <svg viewBox="0 0 96 76" className={`ripple-demo-in ${LAYER}`}>
        <Dots at={INSIDE} className="fill-coral" />
      </svg>
      <svg viewBox="0 0 96 76" className={LAYER}>
        <circle cx={PIN[0]} cy={PIN[1]} r={R} vectorEffect="non-scaling-stroke" className="ripple-demo-ring fill-coral/15 stroke-coral stroke-2" />
        <circle cx={PIN[0]} cy={PIN[1]} r="3.6" className="fill-card stroke-coral stroke-[2.5]" />
        <circle cx={BEST.at[0]} cy={BEST.at[1]} r={BEST.r} className="ripple-demo-best fill-gold/25 stroke-gold stroke-[2.5]" />
      </svg>
      <span className="ripple-demo-half absolute top-1.5 right-1.5 rounded-full bg-ink px-1.5 py-0.5 text-[11px] leading-none font-bold text-card tabular-nums">50%</span>
    </span>
  );
}
