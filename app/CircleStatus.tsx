"use client";

// The homepage's Ripple tile (app/page.tsx): a "New" tag until this player has finished
// one, and its status, as FractionStatus: today's score, else what the game asks for.

import Countdown from "@/components/Countdown";
import { NewTag } from "@/components/NextUp";
import { MODES } from "@/games/slice/modes";
import { useTodayResult } from "@/games/slice/useTodayResult";

export function CircleNewTag() {
  const today = useTodayResult(MODES.circle);
  if (today?.stats.played !== 0) return null;
  return (
    // On a phone the name fills the line, so it sits on the picture instead.
    <span className="ml-2 inline-flex align-middle font-sans tracking-normal max-sm:absolute max-sm:top-2.5 max-sm:right-2.5 max-sm:ml-0">
      <NewTag />
    </span>
  );
}

export default function CircleStatus() {
  const today = useTodayResult(MODES.circle);
  if (today?.result) {
    // A day finished before there were two countries is out of 100.
    const countries = (today.result as { taps?: unknown[] }).taps?.length ?? 1;
    return (
      <span className="flex flex-col gap-0.5 text-sm">
        <span className="font-semibold text-coral-deep tabular-nums">Done today · {today.result.points}/{100 * countries}</span>
        <Countdown prefix="Next countries in" className="text-ink-faint" />
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-faint">
      <span className="whitespace-nowrap">
        2 countries<span className="max-sm:hidden"> · 1 to 2 minutes</span>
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
