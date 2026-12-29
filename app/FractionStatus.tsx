"use client";

// The homepage's Slice Fraction tile (app/page.tsx): a "New" tag until this player has
// finished one, and its status, as SliceStatus: today's score, else what today asks for.

import Countdown from "@/components/Countdown";
import { NewTag } from "@/components/NextUp";
import { fractionTarget, MODES } from "@/games/slice/modes";
import { maxScore } from "@/games/slice/scoring";
import { useTodayResult } from "@/games/slice/useTodayResult";
import { fractionWords } from "@/games/slice/words";

export function FractionNewTag() {
  const today = useTodayResult(MODES.fraction);
  if (today?.stats.played !== 0) return null;
  return (
    // On a phone the name fills the line, so it sits on the picture instead.
    <span className="ml-2 inline-flex align-middle font-sans tracking-normal max-sm:absolute max-sm:top-2.5 max-sm:right-2.5 max-sm:ml-0">
      <NewTag />
    </span>
  );
}

export default function FractionStatus() {
  const today = useTodayResult(MODES.fraction);
  if (today?.result) {
    return (
      <span className="flex flex-col gap-0.5 text-sm">
        <span className="font-semibold text-coral-deep tabular-nums">
          Done today · {today.result.points}/{maxScore(today.result.cuts.length)}
        </span>
        <Countdown prefix="Next slices in" className="text-ink-faint" />
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-faint">
      <span className="sm:whitespace-nowrap">
        <span className="max-sm:hidden">Today: cut</span>
        <span className="sm:hidden">Cut</span> off {today ? fractionWords(fractionTarget(today.number)) : ""}
      </span>
      <span className="flex items-center gap-1 font-semibold text-coral-deep">
        Play
        <svg viewBox="0 0 20 20" className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true">
          <path d="M4 10h11M11 5.5 15.5 10 11 14.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </span>
  );
}
