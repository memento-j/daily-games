"use client";

// The homepage's Downstream card status: today's score and the countdown once
// played, a streak nudge when there is one, else the game's basics.

import Countdown from "@/components/Countdown";
import { useStreak } from "@/lib/useStreak";
import { maxPoints, totalPoints } from "@/games/downstream/scoring";
import { useTodayResult } from "@/games/downstream/useTodayResult";

export default function DownstreamStatus() {
  const t = useTodayResult();
  const streak = useStreak(t?.number ?? null);
  if (t?.result) {
    return (
      // Two short lines rather than one wrapping line (which left a stray "·").
      <span className="flex flex-col gap-0.5 text-sm">
        <span className="font-semibold text-coral-deep">
          Done today · {totalPoints(t.result.results)}/{maxPoints(t.result.results.length)}
        </span>
        <span className="flex items-center gap-1 font-semibold text-coral-deep">
          See results
          <svg viewBox="0 0 20 20" className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true">
            <path d="M4 10h11M11 5.5 15.5 10 11 14.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <Countdown className="text-ink-faint" />
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-faint">
      {/* The shared streak (both games), only while today hasn't counted yet in either. */}
      {streak && streak.current > 0 && !streak.playedToday ? (
        <span className="font-semibold text-coral-deep">Keep your {streak.current}-day streak going</span>
      ) : (
        // As on Slice's card: one unbreakable group, the count only on the homepage's phone tiles.
        <span className="whitespace-nowrap">
          5 drops<span className="max-sm:hidden"> · 2 to 5 minutes</span>
        </span>
      )}
      <span className="flex items-center gap-1 font-semibold text-coral-deep">
        Play
        <svg viewBox="0 0 20 20" className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true">
          <path d="M4 10h11M11 5.5 15.5 10 11 14.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </span>
  );
}
