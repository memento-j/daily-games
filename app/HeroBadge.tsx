"use client";

// The hero's badge: the Peeker looking over today's date, puzzle number and progress. Everything
// in it is read in the browser (the date, which games are done), so the server's HTML has an empty
// pill. It used to rise empty and then fill in and widen; now it stays fully hidden until both are
// known, then the pill rises and the Peeker pops up from behind it, as if over its horizon
// (.hero-badge in globals.css). Reduced motion: it simply appears.

import { useToday } from "@/lib/useToday";
import { HomePeeker, TodayProgress, useDone } from "./HomeToday";
import TodayDate from "./TodayDate";

export default function HeroBadge() {
  const today = useToday();
  const done = useDone();
  const ready = today !== null && done !== null;
  return (
    <div className="hero-badge flex flex-col items-center" data-ready={ready ? "" : undefined}>
      {/* Clipped at the pill's top edge, so the Peeker can sit hidden behind it before it pops up. */}
      <span className="hero-badge-peek relative z-0 -mb-[21px] block" aria-hidden="true">
        <span className="hero-badge-peeker block">
          <HomePeeker size="size-14" horizon={false} />
        </span>
      </span>
      <div className="hero-badge-pill relative z-10 flex min-h-8 flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-full border border-line bg-card px-4 py-1.5">
        <TodayDate />
        <TodayProgress />
      </div>
    </div>
  );
}
