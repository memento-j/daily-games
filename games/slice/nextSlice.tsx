"use client";

// Today's Slice puzzles as next steps on the results screens (components/NextUp.tsx), in
// Slice's own look: a paper slab on the cutting mat, with the coral dashed cut. Null while
// storage is being read, before a mode has started, and once it's been played today.

import type { NextUpItem } from "@/components/NextUp";
import { fractionTarget, MODES } from "./modes";
import { MAX_SCORE } from "./scoring";
import { useTodayResult } from "./useTodayResult";
import { fractionWords } from "./words";

export const SLICE_TONE = "bg-mat ring-slab-side/30 hover:ring-slab-side/70";

function Slab({ cut, className }: { cut: string; className: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M6 9.5 14 5l12 4.5-1.5 11L17 27 6.5 22.5Z" transform="translate(0 1.6)" fill="var(--color-slab-side)" />
      <path d="M6 9.5 14 5l12 4.5-1.5 11L17 27 6.5 22.5Z" fill="var(--color-slab)" />
      <path d={cut} fill="none" stroke="var(--color-coral)" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 2.6" />
    </svg>
  );
}

export function useNextClassic(): NextUpItem | null {
  const today = useTodayResult(MODES.classic);
  if (!today || today.result) return null;
  return {
    to: "slice",
    href: MODES.classic.path,
    fullLoad: true,
    tone: SLICE_TONE,
    title: "Next: today's Slice",
    description: "One straight line to split a country's population in half. Harder than it looks.",
    icon: <Slab cut="M3.5 19.5 28.5 10" className="size-8" />,
  };
}

/** For the quiet rows, where a paper slab would vanish on the white. */
function SlabOutline({ cut }: { cut: string }) {
  return (
    <svg viewBox="0 0 32 32" className="size-6" aria-hidden="true">
      <path d="M6 9.5 14 5l12 4.5-1.5 11L17 27 6.5 22.5Z" fill="var(--color-mat)" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" className="text-ink-faint" />
      <path d={cut} fill="none" stroke="var(--color-coral)" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="3 2.6" />
    </svg>
  );
}

/** Today's Slice once it's played: the way back to its results, from practice. */
export function useClassicResult(): NextUpItem | null {
  const result = useTodayResult(MODES.classic)?.result;
  if (!result) return null;
  return {
    to: "slice_results",
    href: MODES.classic.path,
    fullLoad: true,
    title: "Today's Slice results",
    description: `You scored ${result.points}/${4 * MAX_SCORE}. See how you compare.`,
    icon: <SlabOutline cut="M3.5 19.5 28.5 10" />,
  };
}

const FRACTION_CUT = "M17.5 28 28.5 12";

/** `card`: it's the big card, not one of the rows under it. */
export function useNextFraction(card: boolean): NextUpItem | null {
  const today = useTodayResult(MODES.fraction);
  if (!today || today.number < 1 || today.result) return null;
  return {
    to: "slice_fraction",
    href: MODES.fraction.path,
    fullLoad: true,
    tone: SLICE_TONE,
    title: "Slice Fraction",
    isNew: today.stats.played === 0,
    description: `Today: cut off ${fractionWords(fractionTarget(today.number))} of each country's population.`,
    icon: card ? <Slab cut={FRACTION_CUT} className="size-8" /> : <SlabOutline cut={FRACTION_CUT} />,
  };
}

function Ring({ card }: { card: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={card ? "size-8" : "size-6"} aria-hidden="true">
      {card && <path d="M6 9.5 14 5l12 4.5-1.5 11L17 27 6.5 22.5Z" transform="translate(0 1.6)" fill="var(--color-slab-side)" />}
      <path d="M6 9.5 14 5l12 4.5-1.5 11L17 27 6.5 22.5Z" fill={card ? "var(--color-slab)" : "var(--color-mat)"} stroke={card ? "none" : "currentColor"} strokeWidth="2" strokeLinejoin="round" className="text-ink-faint" />
      <circle cx="18.5" cy="14.5" r="7.5" fill="var(--color-coral)" fillOpacity="0.18" stroke="var(--color-coral)" strokeWidth="2.2" />
      <circle cx="18.5" cy="14.5" r="1.8" fill="var(--color-coral)" />
    </svg>
  );
}

/** Ripple, once it has started and until today's is played. */
export function useNextCircle(card: boolean): NextUpItem | null {
  const today = useTodayResult(MODES.circle);
  if (!today || today.number < 1 || today.result) return null;
  return {
    to: "slice_circle",
    href: MODES.circle.path,
    fullLoad: true,
    tone: SLICE_TONE,
    title: "Ripple",
    isNew: today.stats.played === 0,
    description: "Two countries. How small a circle can hold half the population?",
    icon: <Ring card={card} />,
  };
}
