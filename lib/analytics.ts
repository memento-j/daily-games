// Privacy-friendly analytics with PostHog (EU cloud), in cookieless mode: no cookies and
// nothing of PostHog's stored on the player's device, so no consent banner is needed.
// PostHog counts page views by itself; the game events below are sent with `track`.
//
// The launch questions: do players finish, do they share, and do they come back. So the
// events are few on purpose: puzzle_started / puzzle_finished, result_shared, daily_visit.
//
// Cookieless PostHog can't follow a person across days, so each browser sends one
// `daily_visit` a day carrying how many days it has been since its first visit (0 = the
// first day): day-2 returns are the browsers that send day 1, day-7 returns those that
// send day 6, as a share of those that sent day 0.
//
// Plays of a preview puzzle carry `preview: true`; leave them out of launch numbers.

import { getSetting, setSetting } from "./storage";

/** The PostHog project's API key (Settings → Project → General). Not a secret: it's in
 *  every page's JavaScript. Empty = analytics off. */
export const POSTHOG_KEY: string ="phc_oMKn3T9PjE2u8ncHPsvgabnRkeLf7poJ3JYBEFhqyMqS";
/** The project lives in PostHog's EU region (eu.posthog.com); a key only works there. */
const POSTHOG_HOST = "https://eu.i.posthog.com";
const POSTHOG_SCRIPT = "https://eu-assets.i.posthog.com/static/array.js";
/** Only visits to these addresses are counted, so local development and other copies
 *  of the site don't pollute the numbers. */
export const ANALYTICS_HOSTS = ["pondo.games"];

type Game = "slice" | "downstream";
/** As the scores API names them: each Slice mode has its own scores. */
type ScoredGame = Game | "slice_fraction" | "slice_circle";
/** `mode`: Slice only, "classic", "fraction" or "circle"; each numbers its own puzzles. */
type Play = { game: Game; puzzle: number; preview: boolean; mode?: string };

/** Every event the site sends, and what each carries. */
export type Events = {
  /** `day`: days since this browser's first visit (how long they stay); `visits`: how
   *  many different days it has visited, today included (how often they come). */
  daily_visit: { day: number; visits: number };
  puzzle_started: Play;
  /** A tab on the Slice page (Classic, Fraction, Ripple): the mode the player moved to. */
  slice_mode_selected: { mode: string };
  /** `streak`: the player's shared streak (both games, lib/streak.ts) after this puzzle, as the
   *  summary shows it; `freezes`: streak freezes held after it. On yesterday's puzzle (preview)
   *  both are the streak as it stands, as that play doesn't count. `hintsUsed`: Slice only, how
   *  many of the day's rounds took the hint (the three biggest cities as dots). `played`: Slice
   *  only, how many of this mode's daily puzzles this browser has finished, this one included:
   *  1 is a first go, 2 or more came back to it. (Yesterday's puzzle isn't counted.) */
  puzzle_finished: Play & { points: number; maxPoints: number; streak: number; freezes: number; hintsUsed?: number; played?: number };
  /** Slice, every mode: a country is settled, by its second try or by keeping the first. Shows where
   *  people stop, and how hard a mode is. `round`: 1 from the first; `points`: the try that counts. */
  round_finished: Play & { round: number; points: number; tries: number; hint: boolean };
  /** Slice on a phone: the "?" that opens the folded instructions again. Many of these in one mode
   *  means its explanation isn't clear. `mode` as on Play, or "practice". */
  instructions_reopened: { mode: string };
  /** A day's first finished puzzle reached a streak milestone (3, 7, 30, 100 days). */
  streak_milestone: { days: number };
  /** A day's first finished puzzle used freezes to cover missed days; `streak` after it. */
  streak_freeze_used: { streak: number; freezes_left: number };
  /** Copy result copied the text (copied, or failed); Share used the share sheet (shared), or
   *  the player closed it (cancelled); "Save the picture" downloaded the result card (saved). */
  result_shared: Play & { outcome: "shared" | "copied" | "cancelled" | "failed" | "saved" };
  /** Slice's practice mode (games/slice/practice.ts): a past country, saved nowhere.
   *  Kept apart from puzzle_started / puzzle_finished so it never mixes into the daily numbers. */
  practice_started: { country: string };
  practice_finished: { country: string; points: number; hintsUsed: number };
  /** A country page's "Split Japan yourself" button (app/countries/): do readers become players? */
  country_practice_clicked: { country: string };
  /** The "Support Pondo ☕" link to Buy Me a Coffee: in the footer, or under a finished
   *  day's results; `game` when it's on a game's page. */
  tip_clicked: { location: "footer" | "results"; game?: Game };
  /** A finished daily puzzle sent to the scores API (lib/scores.ts), one per attempt. */
  score_submitted: { game: ScoredGame; puzzle: number; success: boolean };
  /** A next step under a finished day's results (components/NextUp.tsx). `from`: this game;
   *  `to`: the other game's name, "slice_fraction", "slice_circle", "yesterday", "practice", or from practice
   *  "slice_results" (today's Slice, already played); `position`: 1 from the top;
   *  `mode`: which of Slice's modes was just finished. */
  next_game_clicked: { from: Game; mode?: string; to: string; position: number };
  /** Slice's chips over the map after a reveal: which one, and what it's now set to. */
  overlay_toggled: { overlay: "cities" | "perfect_cut" | "crowd" | "smallest_circle" | "taps"; on: boolean };
  /** Slice drew other players' cuts as a round settled. `count`: how many (only those at a
   *  similar angle to the player's); `mode`: what the round asked for ("half", "fraction10"), or
   *  "circle" for Ripple's taps. */
  crowd_lines_shown: { count: number; mode: string };
  /** The results chart switched between "total" and "round_1", "round_2"... (Downstream's
   *  drops count as rounds here.) */
  distribution_viewed: { game: ScoredGame; view: string };
};

type PostHog = { __loaded?: boolean; capture: (name: string, data?: object) => void };

// Events sent before PostHog's script has loaded wait here (flushed by loadAnalytics).
const pending: [string, object][] = [];

function posthog(): PostHog | null {
  const p = (window as unknown as { posthog?: PostHog }).posthog;
  return p?.__loaded ? p : null;
}

export function analyticsEnabled(): boolean {
  return typeof window !== "undefined" && POSTHOG_KEY !== "" && ANALYTICS_HOSTS.includes(location.hostname);
}

export function track<K extends keyof Events>(name: K, data: Events[K]): void {
  if (!analyticsEnabled()) return;
  try {
    const p = posthog();
    if (p) p.capture(name, data);
    else pending.push([name, data]);
  } catch {
    // Analytics must never break the game.
  }
}

/** Loads PostHog's script once (components/Analytics.tsx calls it after the page is
 *  interactive), then sends the events that were waiting for it. */
export function loadAnalytics(): void {
  if (!analyticsEnabled() || document.getElementById("posthog-js")) return;
  // PostHog's script looks for this placeholder (what its official snippet sets up),
  // runs the queued `init` with our settings and replaces it with the real library.
  const config = {
    api_host: POSTHOG_HOST,
    defaults: "2026-05-30",
    cookieless_mode: "always", // no cookies, no ids on the device
    persistence: "memory",
    autocapture: false, // only the events below and page views
    capture_pageleave: false,
    disable_session_recording: true,
    disable_surveys: true,
    enable_heatmaps: false,
    advanced_disable_flags: true,
  };
  (window as unknown as { posthog: unknown }).posthog = Object.assign([], { __SV: 1, _i: [[POSTHOG_KEY, config]], people: [] });
  const script = document.createElement("script");
  script.id = "posthog-js";
  script.src = POSTHOG_SCRIPT;
  script.async = true;
  script.crossOrigin = "anonymous";
  script.onload = () => {
    const p = posthog();
    if (!p) return;
    for (const [name, data] of pending.splice(0)) {
      try {
        p.capture(name, data);
      } catch {
        // ignore
      }
    }
  };
  document.head.appendChild(script);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The player's local calendar day as a whole number (days since 1970), the same way
 *  lib/daily.ts counts days, so daylight saving can't shift it. */
export function localDay(now: Date): number {
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS);
}

/** Days since the first visit, 0 on the first day. Capped: past two months the exact
 *  number doesn't matter, and fewer distinct values keep the breakdowns readable. */
export function visitDay(firstDay: number, today: number): number {
  return Math.min(Math.max(0, today - firstDay), 60);
}

/** Days visited, today included, given the stored count. Browsers from before the count
 *  existed (launch day, 21-22 Oct 2026) have none stored: if their first visit was an
 *  earlier day, that day counts too. */
export function visitCount(stored: number | null, firstDay: number, today: number): number {
  if (stored !== null) return stored + 1;
  return today === firstDay ? 1 : 2;
}

/** Once a day per browser: remember the first visit, count the day, then send `daily_visit`. */
export function trackDailyVisit(now = new Date()): void {
  if (!analyticsEnabled()) return;
  const today = localDay(now);
  let first = getSetting<number | null>("site", "firstVisit", null);
  if (first === null) {
    first = today;
    setSetting("site", "firstVisit", today);
  }
  if (getSetting<number | null>("site", "lastVisitSent", null) === today) return;
  setSetting("site", "lastVisitSent", today);
  const visits = visitCount(getSetting<number | null>("site", "visits", null), first, today);
  setSetting("site", "visits", visits);
  track("daily_visit", { day: visitDay(first, today), visits });
}
