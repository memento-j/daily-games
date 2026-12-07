"use client";

// The homepage's Slice card status: today's score (with how many rounds used the hint,
// by the hint's lightbulb) and the countdown once played,
// a streak nudge when there is one, else the game's basics.

import Countdown from "@/components/Countdown";
import { useStreak } from "@/lib/useStreak";
import { hintCount } from "@/games/slice/game";
import { HintIcon } from "@/games/slice/HintIcon";
import { maxScore } from "@/games/slice/scoring";
import { useTodayResult } from "@/games/slice/useTodayResult";

export default function SliceStatus() {
  const t = useTodayResult();
  const streak = useStreak(t?.number ?? null);
  if (t?.result) {
    const hints = hintCount(t.result.hints);
    return (
      <span className="flex flex-col gap-0.5 text-sm">
        <span className="font-semibold text-coral-deep tabular-nums">
          Done today · {t.result.points}/{maxScore(t.result.cuts.length)}
        </span>
        {/* Its own line: on a phone, a third item after the score wrapped with a stray dot. */}
        {hints > 0 && (
          <span className="flex items-center gap-1 font-semibold text-coral-deep">
            <HintIcon on className="size-3.5" />
            {hints} {hints === 1 ? "hint" : "hints"} used
          </span>
        )}
        <Countdown prefix="Next slices in" className="text-ink-faint" />
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-faint">
      {/* The shared streak (both games), only while today hasn't counted yet in either. */}
      {streak && streak.current > 0 && !streak.playedToday ? (
        <span className="font-semibold text-coral-deep">Keep your {streak.current}-day streak going</span>
      ) : (
        // One unbreakable group, so a narrow card never leaves a stray dot at a line end;
        // the homepage's phone tiles (two side by side) have room for the count only.
        <span className="whitespace-nowrap">
          4 countries<span className="max-sm:hidden"> · 2 to 5 minutes</span>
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
