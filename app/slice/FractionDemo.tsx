// Slice Fraction's goal as a picture, on every round of every day: a cut that leaves the day's share on
// one side and the rest on the other, both labelled, so nobody takes it for Classic's half (developer's
// call, 2026-12-29). Dots are people, spread evenly, so the picture says how much and nothing about
// where. CSS `.fraction-demo*` in globals.css. Reduced motion: the finished picture.

const [LEFT, WIDE, TOP, TALL] = [8, 80, 28, 40]; // the slab, in the picture's 96 x 76
const N = 24;
const DOTS = Array.from({ length: N }, (_, i) => [LEFT + (WIDE * (i + 0.5)) / N, TOP + 6 + ((i * 17) % 29)] as const);
const LABEL = "absolute top-1.5 -translate-x-1/2 rounded-full px-1.5 py-0.5 text-[11px] leading-none font-bold tabular-nums";

export default function FractionDemo({ target }: { target: number }) {
  const cut = LEFT + WIDE * target;
  const aim = Math.round(target * 100);
  const middle = (from: number, to: number) => Math.min(77, Math.max(19, (from + to) / 2));
  return (
    <span className="relative block h-[76px] w-24 shrink-0 overflow-hidden rounded-xl bg-mat" aria-hidden="true">
      <svg viewBox="0 0 96 76" className="absolute inset-0 size-full">
        <rect x={LEFT} y={TOP + 3} width={WIDE} height={TALL} rx="7" className="fill-slab-side" />
        <rect x={LEFT} y={TOP} width={WIDE} height={TALL} rx="7" className="fill-slab" />
        {DOTS.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="1.7" className="fill-people-other" />
        ))}
        <g className="fraction-demo-part">
          <path d={`M${cut} ${TOP}H${LEFT + 7}a7 7 0 0 0-7 7v${TALL - 14}a7 7 0 0 0 7 7H${cut}Z`} className="fill-slab-counted" />
          {DOTS.filter(([x]) => x < cut).map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="1.7" className="fill-coral" />
          ))}
        </g>
        <path d={`M${cut} ${TOP - 5}V${TOP + TALL + 6}`} strokeDasharray="4 3" className="fraction-demo-line stroke-coral stroke-2" />
      </svg>
      <span className={`${LABEL} fraction-demo-label bg-coral-strong text-white`} style={{ left: middle(LEFT, cut) }}>
        {aim}%
      </span>
      <span className={`${LABEL} fraction-demo-label bg-card text-ink-soft`} style={{ left: middle(cut, LEFT + WIDE) }}>
        {100 - aim}%
      </span>
    </span>
  );
}
