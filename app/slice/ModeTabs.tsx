"use client";

// The ways to play Slice, as tabs over the board: before the day's first cut and on the results,
// never mid-puzzle, where the board needs the room. Plain links: a fresh page load starts the
// other mode's board cleanly. Nothing to pick from until a second mode has started.

import { NewTag } from "@/components/NextUp";
import { track } from "@/lib/analytics";
import { getPuzzleNumber } from "@/lib/daily";
import { isOpen, MODES, type SliceMode } from "@/games/slice/modes";
import { useTodayResult } from "@/games/slice/useTodayResult";

export default function ModeTabs({ current }: { current: SliceMode }) {
  const played = { classic: useTodayResult(MODES.classic), fraction: useTodayResult(MODES.fraction), circle: useTodayResult(MODES.circle) };
  const open = Object.values(MODES).filter((mode) => isOpen(mode, getPuzzleNumber()));
  if (open.length < 2) return null;
  return (
    <nav aria-label="Ways to play Slice" className="pointer-events-auto mt-3 [@media(max-height:600px)]:mt-1.5 flex w-fit rounded-full bg-card p-1 shadow-card">
      {open.map((mode) => {
        const on = mode.id === current.id;
        return (
          <a
            key={mode.id}
            href={mode.path}
            aria-current={on ? "page" : undefined}
            onClick={() => !on && track("slice_mode_selected", { mode: mode.id })}
            className={`relative flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] max-[359px]:gap-1 max-[359px]:px-2.5 font-semibold whitespace-nowrap transition-colors duration-150 after:absolute after:inset-x-0 after:-inset-y-1.5 ${
              on ? "bg-ink text-card" : "text-ink-soft hover:text-ink"
            }`}
          >
            {mode.name}
            {mode.id !== "classic" && played[mode.id]?.stats.played === 0 && <NewTag />}
          </a>
        );
      })}
    </nav>
  );
}
