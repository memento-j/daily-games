"use client";

// Ripple's state and loading, as useSliceGame is Slice's: today's puzzle (or yesterday's as a
// preview), saving, the score and the events. Browser only.
//
// The result is saved and sent as the day's last country settles, not on "See results": there's
// nothing left to play, and someone who leaves right then has still finished.

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { rememberOwnCuts, type TapPayload } from "@/lib/cuts";
import { getPuzzleNumber, numberOn, padPuzzleNumber } from "@/lib/daily";
import { newScoreId, queueScore } from "@/lib/scores";
import { clearInProgress, getHistory, getInProgress, getResult, saveInProgress, saveResult } from "@/lib/storage";
import { streakAfterFinish } from "@/lib/streakEvents";
import { readStreak } from "@/lib/useStreak";
import type { CirclePuzzle, CircleRound } from "./circle";
import { circleDayStart, circleStart, dayPhase, dayStep, isValidCircleDay, type CircleAction, type CircleDay, type CirclePhase, type SavedTap } from "./circleGame";
import { MODES } from "./modes";
import { puzzleToPlay, storageKeyFor } from "./schedule";
import type { Point } from "./types";

/** `points` feeds the shared streak and stats, like every game's result. `tap`: a day from before there
 *  were two countries. */
export type CircleResult = { taps?: SavedTap[]; tap?: SavedTap; points: number; hints: boolean[]; scoreId?: string };

export type CircleLoad = { status: "loading" } | { status: "comingSoon" } | { status: "missing" } | { status: "ready"; number: number; rounds: CircleRound[]; preview: boolean };

const MODE = MODES.circle;
/** A tap to a tenth of a board unit, which is how it's stored: the score is of the point that's kept. */
const tidy = ([x, y]: Point): Point => [x, y].map((v) => Math.min(1000, Math.max(0, Math.round(v * 10) / 10))) as Point;

export function useCircleGame() {
  const override = useSearchParams().get("puzzle");
  const [load, setLoad] = useState<CircleLoad>({ status: "loading" });
  const [game, setGame] = useState<CircleDay>(() => circleDayStart(1));

  useEffect(() => {
    let cancelled = false;
    async function loadPuzzle() {
      const { number, preview } = puzzleToPlay(override, numberOn(MODE.key, getPuzzleNumber()));
      if (!Number.isInteger(number) || number < 1) return setLoad({ status: "comingSoon" });
      let puzzle: CirclePuzzle | null = null;
      try {
        const res = await fetch(`${MODE.data}/${padPuzzleNumber(number)}.json`);
        if (res.ok) puzzle = (await res.json()) as CirclePuzzle;
      } catch {
        // offline or similar: a missing puzzle, below
      }
      if (cancelled) return;
      if (!puzzle) return setLoad({ status: "missing" });
      const key = storageKeyFor(MODE, preview);
      const finished = getResult<CircleResult>(key, number) ?? (preview ? getResult<CircleResult>(MODE.key, number) : null);
      const saved = getInProgress<unknown>(key, number);
      // A finished day shows as many countries as it was played with.
      const taps = finished ? (finished.taps ?? (finished.tap ? [finished.tap] : [])) : [];
      const rounds = taps.length ? puzzle.rounds.slice(0, taps.length) : puzzle.rounds;
      if (taps.length) setGame({ at: rounds.length - 1, rounds: rounds.map((_, i) => ({ ...circleStart, tries: 1, last: taps[i], best: taps[i], kept: true, hint: !!finished?.hints?.[i], seen: true })) });
      else setGame(isValidCircleDay(saved, rounds.length) ? saved : circleDayStart(rounds.length));
      setLoad({ status: "ready", number, rounds, preview });
    }
    loadPuzzle();
    return () => {
      cancelled = true;
    };
  }, [override]);

  /** Returns the state after it, for the screen to act on at once. */
  function act(action: CircleAction): CircleDay {
    if (load.status !== "ready") return game;
    const { number, rounds, preview } = load;
    const next = dayStep(game, action.type === "tap" ? { ...action, at: tidy(action.at) } : action, rounds);
    if (next === game) return game;
    setGame(next);
    const key = storageKeyFor(MODE, preview);
    const play = { game: "slice", mode: MODE.id, puzzle: number, preview } as const;
    if (action.type === "tap" && game.at === 0 && game.rounds[0].tries === 0) track("puzzle_started", play);
    const now = dayPhase(next);
    const { best, tries, hint } = next.rounds[next.at];
    if (now === "settled" && best) track("round_finished", { ...play, round: next.at + 1, points: best.score, tries, hint });
    const taps = next.rounds.flatMap((r) => (r.best ? [r.best] : []));
    if (now === "settled" && next.at === rounds.length - 1 && taps.length === rounds.length) {
      const scores = taps.map((t) => t.score);
      const points = scores.reduce((a, b) => a + b, 0);
      const hints = next.rounds.map((r) => r.hint);
      const scoreId = newScoreId() ?? undefined;
      const firstToday = !preview && !readStreak(getPuzzleNumber()).playedToday;
      saveResult<CircleResult>(key, number, { taps, points, hints, scoreId });
      clearInProgress(key);
      if (scoreId) {
        const sent = taps.flatMap((t, i): TapPayload[] => (rounds[i].iso ? [{ country: rounds[i].iso, mode: "circle", x: t.at[0], y: t.at[1] }] : []));
        rememberOwnCuts(sent);
        queueScore({ deviceId: scoreId, game: MODE.scores, puzzle: number, totalScore: points, roundScores: scores, hintsUsed: hints, cuts: sent });
      }
      const s = streakAfterFinish(getPuzzleNumber(), firstToday);
      track("puzzle_finished", { ...play, points, maxPoints: 100 * rounds.length, streak: s.current, freezes: s.freezes, hintsUsed: hints.filter(Boolean).length, played: Object.keys(getHistory(MODE.key)).length });
    } else if (now !== "finished") saveInProgress(key, number, next);
    return next;
  }

  return { load, game, phase: (load.status === "ready" ? dayPhase(game) : null) as CirclePhase | null, act };
}
