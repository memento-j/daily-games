"use client";

// What Slice's two boards share: the cut (SliceGame.tsx, Classic and Fraction) and the circle
// (CircleGame.tsx). Moved out of SliceGame on 2026-12-28 so the two can't drift apart.

import { HintIcon, HintMark } from "@/games/slice/HintIcon";
import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import Countdown from "@/components/Countdown";
import type { NextUpItem } from "@/components/NextUp";
import Loading from "@/components/Loading";
import ThemeToggle from "@/components/ThemeToggle";
import { useTodayResult as useDownstreamToday } from "@/games/downstream/useTodayResult";
import { GAME_NAME } from "@/games/slice/config";
import { isMuted, setMuted, sound } from "@/games/slice/sound";
import type { Load } from "@/games/slice/useSliceGame";
import { SITE_NAME } from "@/lib/site";
import { subscribe } from "@/lib/storage";

export const LABEL = "pointer-events-none absolute top-0 left-0 rounded-full bg-card/90 px-3 py-1 text-[17px] font-bold tabular-nums shadow-card";
// Every button on the board's card: one height, shape and type size, in every phase.
export const BUTTON = "h-12 [@media(max-height:600px)]:h-10 rounded-full px-3 text-[15px] font-semibold whitespace-nowrap sm:px-4 sm:text-[16px] side:px-2 side:text-[14px]"; // one line even at 360 px
// A city's name on the settled board: clearly second to the share labels (smaller,
// lighter type on a fainter pill, a hairline shadow), with a small ink dot like the
// hint's, so it reads as a place rather than a number.
export const CITY_LABEL =
  "pointer-events-none absolute top-0 left-0 flex items-center gap-1 rounded-full bg-card/75 py-px pr-1.5 pl-1 text-[11px] leading-tight font-medium whitespace-nowrap text-ink-soft shadow-[0_1px_3px_rgb(18_26_43/0.14)] transition-opacity duration-300 lg:text-[12px]";

/** Back to the homepage, theme and sound; `children`: the puzzle's number. */
export function TopBar({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-auto flex items-center justify-between gap-2">
      <Link
        href="/"
        aria-label={`${GAME_NAME}: back to ${SITE_NAME}`}
        className="group flex items-center gap-1.5 rounded-full bg-card py-1.5 pr-3.5 pl-2.5 text-xs font-semibold whitespace-nowrap shadow-card transition-colors hover:text-coral-deep"
      >
        <svg viewBox="0 0 20 20" className="size-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" aria-hidden="true">
          <path d="M16 10H5M9 5.5 4.5 10 9 14.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>
          {GAME_NAME}
          <span className="text-coral">.</span>
        </span>
      </Link>
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <SoundButton />
        {children}
      </div>
    </div>
  );
}

export function PuzzleNumber({ number, preview }: { number: number; preview: boolean }) {
  return (
    <span className="rounded-full bg-card px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-ink-soft shadow-card">
      {preview ? "Yesterday · No." : "No."} {number}
    </span>
  );
}

/** What the interface covers of the board: the text above and the card below, or, on a phone held
 *  sideways (`side:` in globals.css), the card on its right. */
export function boardInsets(board: HTMLElement | null, top: HTMLElement | null, card: HTMLElement | null) {
  const [box, t, b] = [board, top, card].map((el) => el?.getBoundingClientRect());
  if (!box || !t || !b) return null;
  const beside = b.left >= t.right;
  return {
    top: Math.round(t.bottom - box.top + 8),
    bottom: beside ? 8 : Math.round(box.bottom - b.top + 8),
    right: beside ? Math.round(box.right - b.left + 8) : 0,
  };
}

/** Where the text and the card sit: one over the other, or side by side on a phone held sideways. */
export const TOP_BLOCK = "pointer-events-none absolute inset-x-0 top-0 mx-auto max-w-[600px] p-4 max-sm:pt-3 lg:pt-6 side:right-[min(340px,46vw)] side:mx-0 side:max-w-none side:py-3";
export const CARD_BLOCK = "pointer-events-none absolute inset-x-0 bottom-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] side:left-auto side:w-[min(340px,46vw)]";
const DOUBLE_TAP_MS = 500;
/** Next takes Keep's place on the card, so the second half of a double tap on Keep would skip the
 *  reveal it brings: true for a tap too soon after it. */
export const tooSoon = (keptAt: number) => performance.now() - keptAt < DOUBLE_TAP_MS;

/** What to do, on the card while aiming: `children`, or on a phone only `line` once the player has
 *  started (`folded`), so the board gets the room. The line, with its "?", opens them again
 *  (`onOpen`; `reopened` while they are) until the next touch of the map. */
export function Instructions({ folded, reopened, onOpen, line, warn, children }: {
  folded: boolean;
  reopened: boolean;
  onOpen: () => void;
  line: ReactNode;
  warn: boolean;
  children: ReactNode;
}) {
  const full = useRef<HTMLDivElement>(null);
  // The button hides as it's pressed: its focus goes to what it opened.
  useEffect(() => {
    if (reopened) full.current?.focus({ preventScroll: true });
  }, [reopened]);
  return (
    <div>
      <div className={`fold ${folded ? "fold-shut" : reopened ? "fold-reopened" : ""}`}>
        <div ref={full} tabIndex={-1} className="outline-none">
          {children}
        </div>
      </div>
      <div className={`fold-line ${folded ? "" : "fold-line-shut"}`}>
        <div className="relative flex items-center justify-center gap-1.5 px-1 pt-0.5">
          <p className={`text-center text-[14px] leading-snug max-[359px]:text-[13px] ${warn ? "font-semibold text-coral-deep" : "text-ink-soft"}`} aria-live="polite">
            {line}
          </p>
          <button
            type="button"
            onClick={onOpen}
            aria-label="Show the instructions again"
            className="grid size-[18px] shrink-0 place-items-center rounded-full text-[11px] leading-none font-bold text-ink-soft ring-[1.5px] ring-ink/30 after:absolute after:inset-x-0 after:-top-3 after:-bottom-2"
          >
            ?
          </button>
        </div>
      </div>
    </div>
  );
}

/** Hint and the main button: a row on a phone, where every line of the card is taken from the board. */
export const AIM_BUTTONS = "flex flex-col gap-2.5 max-sm:flex-row max-sm:gap-2 [@media(max-height:600px)]:gap-2";

export function HintButton({ on, cities, biggest, onClick }: { on: boolean; cities: number; biggest: string; onClick: () => void }) {
  const few = cities > 1 ? `${cities} cities` : "1 city";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={on}
      aria-pressed={on}
      aria-label={on ? `Showing ${biggest}` : `Hint: show ${biggest}`}
      className={`${BUTTON} flex items-center justify-center gap-2 bg-card ring-1 ring-ink/15 transition-shadow hover:ring-ink/35 disabled:text-ink-soft disabled:ring-ink/10 max-sm:shrink-0 max-sm:gap-1.5 max-sm:pr-4`}
    >
      <HintIcon on={on} />
      <span className="max-sm:hidden">{on ? `Showing ${biggest}` : `Hint: show ${biggest}`}</span>
      <span className="sm:hidden">{on ? `${few} shown` : `Hint: ${few}`}</span>
    </button>
  );
}

/** Turns something on the map on or off. Says which by more than colour: a tick when it's on. */
export function OverlayChip({ label, on, onClick }: { label: ReactNode; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`relative flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap shadow-card transition-colors duration-150 after:absolute after:inset-x-0 after:-inset-y-2 ${
        on ? "bg-ink text-card" : "bg-card text-ink-soft hover:text-ink"
      }`}
    >
      {on && (
        <svg viewBox="0 0 20 20" className="-ml-0.5 size-3" aria-hidden="true">
          <path d="M4 10.5 8.2 15 16 5.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {label}
    </button>
  );
}

/** Sound on/off, remembered (storage setting "slice" / "muted"). */
function SoundButton() {
  const muted = useSyncExternalStore(subscribe, isMuted, () => false);
  return (
    <button
      type="button"
      onClick={() => {
        setMuted(!muted);
        if (muted) sound.tap();
      }}
      aria-label={muted ? "Turn sound on" : "Turn sound off"}
      aria-pressed={!muted}
      className="grid size-9 shrink-0 place-items-center rounded-full bg-card shadow-card"
    >
      <svg viewBox="0 0 20 20" className="size-[18px]" aria-hidden="true">
        <path d="M3 8h3l4-3.5v11L6 12H3z" fill="currentColor" />
        {muted ? (
          <path d="M13.5 7.5l4 5m0-5l-4 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        ) : (
          <path d="M13 7.2a4 4 0 0 1 0 5.6M15.4 5a7 7 0 0 1 0 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        )}
      </svg>
    </button>
  );
}

export function Notice({ load }: { load: Exclude<Load, { status: "ready" }> }) {
  // Loading is the shared loading state, the same as the page shell before it.
  if (load.status === "loading") return <Loading label="Laying out today's countries…" className="h-svh bg-mat" />;
  return (
    <div className="font-sans grid h-svh place-items-center bg-mat p-6 text-ink">
      <div className="max-w-[420px] rounded-[26px] bg-card p-7 shadow-card">
        <p className="font-display text-2xl font-semibold">
          {load.status === "missing"
            ? "Today's countries are still being cut. Check back soon."
            : load.status === "noPractice"
              ? "That country isn't open for practice yet."
              : "That puzzle isn't available. Only today's and yesterday's puzzles can be played."}
        </p>
        {/* The countdown is the daily puzzles': practice countries don't change with the day. */}
        {load.status !== "noPractice" && <Countdown prefix="New countries in" className="mt-3 block text-ink-soft" />}
        {/* A plain link: ?puzzle= is gone after a fresh load of /slice/. */}
        <a href="/slice/" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-coral-deep">
          Play today&apos;s puzzle
          <svg viewBox="0 0 20 20" className="size-3.5" aria-hidden="true">
            <path d="M4 10h11M11 5.5 15.5 10 11 14.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </div>
    </div>
  );
}

/** Done with Slice: point to today's Downstream, unless it's already been played today. */
const DOWNSTREAM_TONE = "bg-sea ring-drop/15 hover:ring-drop/40";

/** Today's Downstream as the results screen's next step, or null once it's done. */
export function useNextDownstream(): NextUpItem | null {
  const today = useDownstreamToday();
  if (!today || today.result) return null; // still reading storage, or Downstream is done
  return {
    to: "downstream",
    href: "/downstream/",
    tone: DOWNSTREAM_TONE,
    title: "Next: today's Downstream",
    description: "A raindrop lands somewhere on Earth. Which sea does it reach?",
    icon: (
      <svg viewBox="0 0 24 24" className="size-8 text-drop" aria-hidden="true">
        <path d="M12 2.5c3.2 4.3 6.5 8.4 6.5 12a6.5 6.5 0 0 1-13 0c0-3.6 3.3-7.7 6.5-12Z" fill="currentColor" />
        <path d="M9 15.5a3 3 0 0 0 2.5 2.8" fill="none" stroke="white" strokeOpacity="0.7" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    ),
  };
}

/** The day so far in the top bar: each finished round's score, a dash for the rest, and a
 *  bulb on any round that used the hint (the current one as soon as it's taken). */
export function RoundScores({ scores, hints }: { scores: (number | null)[]; hints: boolean[] }) {
  const done = scores.filter((s) => s !== null).length;
  return (
    <p className="flex gap-1" aria-label={`${done} of ${scores.length} rounds done`}>
      {scores.map((s, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`flex h-6 min-w-8 items-center justify-center gap-0.5 rounded-full px-1.5 text-xs font-bold tabular-nums ${
            s === null ? "bg-card/60 text-ink-faint" : "bg-card text-ink shadow-card"
          }`}
        >
          {s ?? "–"}
          {hints[i] && <HintMark />}
        </span>
      ))}
    </p>
  );
}
