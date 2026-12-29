"use client";

// Ripple's screen (/slice/?mode=circle), on Slice's board and in its look: two countries
// a day, a tap each (and a second if wanted). The circle's reveal is games/slice/circleScene.ts, the rules are
// circleGame.ts, loading and saving useCircleGame.ts; this decides how it looks.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import NextUp from "@/components/NextUp";
import Loading from "@/components/Loading";
import { ScoreChart, ScoreSummary, useScoreComparison } from "@/components/ScoreComparison";
import ShareButton from "@/components/ShareButton";
import StreakRow, { FreezeNote } from "@/components/StreakRow";
import { SupportLine } from "@/components/SupportLink";
import { useYesterdayItem } from "@/components/YesterdayLink";
import { circleBand, widerThan, widthRatio, widthWords, type CircleRound } from "@/games/slice/circle";
import { drawCircleCard } from "@/games/slice/circleCard";
import { dayPhase, type CircleState, type SavedTap } from "@/games/slice/circleGame";
import type { CircleScene } from "@/games/slice/circleScene";
import { circleShareText } from "@/games/slice/circleShare";
import { MAX_TRIES } from "@/games/slice/game";
import { HintIcon } from "@/games/slice/HintIcon";
import { firstDay, MODES } from "@/games/slice/modes";
import { useNextClassic, useNextFraction } from "@/games/slice/nextSlice";
import { storageKeyFor } from "@/games/slice/schedule";
import { sound } from "@/games/slice/sound";
import type { Point } from "@/games/slice/types";
import { useCircleGame } from "@/games/slice/useCircleGame";
import { useStats } from "@/games/slice/useTodayResult";
import { capitalise, circleInstruction, possessive } from "@/games/slice/words";
import { track } from "@/lib/analytics";
import { loadTaps, type CutsResponse, type Tap } from "@/lib/cuts";
import { canShowFlags } from "@/lib/flags";
import { useShareCard } from "@/lib/shareCard";
import { SITE_URL } from "@/lib/site";
import { getSetting, setSetting } from "@/lib/storage";
import { useStreak } from "@/lib/useStreak";
import { useTheme } from "@/lib/useTheme";
import { useToday } from "@/lib/useToday";
import CircleDemo from "./CircleDemo";
import ModeTabs from "./ModeTabs";
import { AIM_BUTTONS, boardInsets, BUTTON, CARD_BLOCK, CITY_LABEL, HintButton, Instructions, LABEL, Notice, OverlayChip, PuzzleNumber, RoundScores, tooSoon, TOP_BLOCK, TopBar, useNextDownstream } from "./parts";

const MODE = MODES.circle;
const BAND_WORDS = ["Spot on", "Pretty close", "Not bad", "Way off"];
const DOTS_AFTER_MS = 1500; // Keep: the smallest circle lands, then the dots

export default function CircleGame() {
  const g = useCircleGame();
  if (g.load.status !== "ready") return <Notice load={g.load} />;
  return <Board load={g.load} game={g} />;
}

type Game = ReturnType<typeof useCircleGame>;

function Board({ load, game: g }: { load: Extract<Game["load"], { status: "ready" }>; game: Game }) {
  const { number, rounds, preview } = load;
  const holder = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLDivElement>(null);
  const bestLabel = useRef<HTMLDivElement>(null);
  const tapsKey = useRef<HTMLDivElement>(null);
  const cityLabels = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const cityLeaders = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const scene = useRef<CircleScene | null>(null);
  const setUp = useRef(-1); // the country on the board
  const shown = useRef(""); // what the board is showing, so re-renders don't replay it
  const dotsTimer = useRef(0);
  const keptAt = useRef(-Infinity); // when Keep was pressed (tooSoon)
  const [sceneReady, setSceneReady] = useState(false);
  const [boardShown, setBoardShown] = useState(false);
  const [failed, setFailed] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [aiming, setAiming] = useState(false); // a first pin or line is down, and the finger is off it
  const [help, setHelp] = useState(false); // the folded instructions, opened again
  const [missed, setMissed] = useState(false);
  const [revealDone, setRevealDone] = useState(false);
  const [growing, setGrowing] = useState<"no" | "growing" | "half">("no"); // what the line under the board says
  const [citiesOn, setCitiesOn] = useState(() => getSetting<boolean>("slice", "overlayCities", true) !== false);
  const [bestOn, setBestOn] = useState(() => getSetting<boolean>("slice", "overlaySmallest", true) !== false);
  const [tapsOn, setTapsOn] = useState(false);
  const bestTapped = useRef(false);
  const theme = useTheme();

  const [viewing, setViewing] = useState(0); // the results' selected country

  const phase = g.phase ?? "tapping";
  const finished = phase === "finished";
  const index = finished ? viewing : g.game.at;
  const round = rounds[index];
  const state = g.game.rounds[index];
  const isLast = g.game.at === rounds.length - 1;
  const over = finished || phase === "settled"; // nothing left to give away
  const tap = finished ? state.best : state.last;
  const others = useTaps(round);
  const dots = useMemo<Point[] | null>(() => (others?.cuts.length ? others.cuts.map((c): Point => [c.x, c.y]) : null), [others]);
  const overlaysOpen = finished || (phase === "settled" && revealDone);
  const revealing = !finished && phase !== "tapping" && !revealDone;

  useEffect(() => {
    let cancelled = false;
    let made: CircleScene | null = null;
    import("@/games/slice/circleScene")
      .then(({ CircleScene }) => {
        if (cancelled || !holder.current) return;
        made = new CircleScene(
          holder.current,
          counter.current!,
          bestLabel.current!,
          (d) => {
            setPlaced(!!d);
            if (!d) {
              setAiming(false);
              setHelp(false);
            }
            setMissed(false);
          },
          theme,
        );
        scene.current = made;
        made.onMiss = () => setMissed(true);
        made.setCrowdKey(tapsKey.current!);
        made.setCityLabels(
          cityLabels.map((r) => r.current!),
          cityLeaders.map((r) => r.current!),
        );
        made.onShown = () => setBoardShown(true);
        measureInsets();
        setSceneReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      window.clearTimeout(dotsTimer.current);
      made?.dispose();
      scene.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once; the refs are stable and the theme follows below
  }, []);

  useEffect(() => {
    if (sceneReady) scene.current?.setTheme(theme);
  }, [sceneReady, theme]);

  // The country is framed between the text above and the card below (see SliceGame).
  function measureInsets() {
    const insets = boardInsets(holder.current, top.current, bottom.current);
    if (insets) scene.current?.setInsets(insets);
  }
  useEffect(() => {
    const ro = new ResizeObserver(() => measureInsets());
    if (top.current) ro.observe(top.current);
    if (bottom.current) ro.observe(bottom.current);
    window.addEventListener("resize", measureInsets);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measureInsets);
    };
  }, []);

  // Keep the board in step: a clear country to tap, or a tap already made (a resumed game, the
  // better tap on the results), shown finished. A tap just made plays from confirm().
  const key = keyFor(index, phase === "tapping" ? `tapping:${state.tries}` : keyOf(tap));
  useEffect(() => {
    const s = scene.current;
    if (!sceneReady || !s || shown.current === key) return;
    const fresh = setUp.current !== index;
    setUp.current = index;
    shown.current = key;
    if (phase === "tapping") {
      s.setRound(round);
      s.showCities(state.hint ? (round.cities ?? null) : null);
      sound.announce("population");
    } else if (tap) {
      if (fresh) s.setRound(round);
      s.showCities(state.hint ? (round.cities ?? null) : null);
      s.growFrom(tap.at, () => setRevealDone(true), { instant: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the rest is read only as the board changes
  }, [sceneReady, key, phase, round]);

  useEffect(() => {
    if (sceneReady) scene.current?.showCityNames(over && citiesOn ? (round.cityNames ?? null) : null);
  }, [sceneReady, over, citiesOn, round, key]);

  // The smallest circle, once it's over. (The tap that settles the day brings it in itself.)
  useEffect(() => {
    if (!sceneReady || !overlaysOpen) return;
    const tapped = bestTapped.current;
    bestTapped.current = false;
    if (bestOn) scene.current?.showPerfect(finished && !tapped, !tapped);
    else scene.current?.hidePerfect();
  }, [sceneReady, overlaysOpen, bestOn, finished, key]);

  useEffect(() => {
    if (!sceneReady || !overlaysOpen) return;
    scene.current?.setTaps(dots);
    if (tapsOn) scene.current?.showCrowd();
  }, [sceneReady, overlaysOpen, dots, tapsOn, key]);

  /** The end of the reveal: everyone else's taps, left on (their chip takes them off). */
  function bringDots(after: number) {
    if (!dots) return;
    dotsTimer.current = window.setTimeout(() => setTapsOn(true), after);
    track("crowd_lines_shown", { count: dots.length, mode: "circle" });
  }

  function confirm() {
    const at = scene.current?.getDraft()?.[0];
    if (!at) return;
    const next = g.act({ type: "tap", at });
    const made = next.rounds[next.at];
    if (!made.last) return;
    shown.current = keyFor(next.at, keyOf(made.last));
    const settles = dayPhase(next) === "settled";
    setGrowing("growing");
    scene.current?.growFrom(
      made.last.at,
      () => {
        setRevealDone(true);
        setGrowing("no");
        if (settles) bringDots(0);
      },
      { best: settles && bestOn, onHalf: () => setGrowing("half") },
    );
  }

  function again() {
    sound.tap();
    setRevealDone(false);
    g.act({ type: "again" });
  }
  function keep() {
    keptAt.current = performance.now();
    bestTapped.current = bestOn; // with its chime
    g.act({ type: "keep" });
    bringDots(bestOn ? DOTS_AFTER_MS : 0);
  }
  function results() {
    if (tooSoon(keptAt.current)) return;
    sound.tap();
    window.clearTimeout(dotsTimer.current);
    setTapsOn(false);
    if (!isLast) setRevealDone(false); // the next country starts clear
    g.act({ type: "results" });
  }
  function view(i: number) {
    sound.tap();
    setTapsOn(false);
    setViewing(i);
  }
  /** A finger off the map with a pin or line down: on a phone the instructions fold away. */
  function touched() {
    if (!scene.current?.getDraft()) return;
    setAiming(true);
    setHelp(false);
  }
  function openHelp() {
    sound.tap();
    setAiming(false);
    setHelp(true);
    track("instructions_reopened", { mode: MODE.id });
  }
  function takeHint() {
    sound.tap();
    g.act({ type: "hint" });
    scene.current?.showCities(round.cities ?? null);
  }
  function toggle(which: "cities" | "smallest" | "taps") {
    sound.tap();
    window.clearTimeout(dotsTimer.current);
    if (which === "cities") {
      setCitiesOn(!citiesOn);
      setSetting("slice", "overlayCities", !citiesOn);
      track("overlay_toggled", { overlay: "cities", on: !citiesOn });
    } else if (which === "smallest") {
      bestTapped.current = !bestOn;
      setBestOn(!bestOn);
      setSetting("slice", "overlaySmallest", !bestOn);
      track("overlay_toggled", { overlay: "smallest_circle", on: !bestOn });
    } else {
      setTapsOn(!tapsOn);
      if (tapsOn) scene.current?.hideCrowd();
      track("overlay_toggled", { overlay: "taps", on: !tapsOn });
    }
  }

  const cityCount = Math.min(round.cities?.length ?? 0, 3);
  const biggest = cityCount > 1 ? `the ${cityCount} biggest cities` : "the biggest city";
  const { last, best, hint } = state;
  const firstBetter = !!best && !!last && best.score > last.score;
  const othersLine = <OthersLine round={round} others={others} tap={tap} secondBest={!finished && firstBetter} />;

  const goal = (
    <>
      <span className="font-semibold text-ink">Goal: get your 50% circle as small as you can.</span>{" "}
      Tap, and it grows to hold half the population. Gold is the smallest possible.
    </>
  );
  // The tabs show, and every score is still a dash: a phone leaves the round row out.
  const firstLook = g.game.at === 0 && state.tries === 0;

  return (
    <div className="font-sans relative h-svh overflow-hidden bg-mat text-ink">
      <div ref={holder} className="absolute inset-0" onPointerUp={touched} />
      <Loading
        label="Laying out today's country…"
        className={`absolute inset-0 bg-mat transition-opacity duration-500 ${boardShown || failed ? "pointer-events-none opacity-0" : ""}`}
      />
      {failed && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center">
          Slice draws its countries in 3D with WebGL, which this browser has turned off. Try another browser, or turn on hardware acceleration.
        </p>
      )}

      {cityLeaders.map((ref, i) => (
        <div key={i} ref={ref} className="pointer-events-none absolute top-0 left-0 h-px origin-left bg-ink/35 transition-opacity duration-300" style={{ opacity: 0 }} aria-hidden="true">
          <span className="absolute -top-[1.5px] -left-[2px] size-1 rounded-full bg-ink/70" />
        </div>
      ))}
      <div ref={counter} className={LABEL} style={{ opacity: 0 }} aria-hidden="true" />
      <div ref={bestLabel} className={`${LABEL} bg-ink! text-[13px]! whitespace-nowrap text-card`} style={{ opacity: 0 }} aria-hidden="true" />
      {cityLabels.map((ref, i) => (
        <div key={i} ref={ref} className={CITY_LABEL} style={{ opacity: 0 }} aria-hidden="true">
          <span className="size-1 shrink-0 rounded-full bg-ink" />
          <span data-name />
        </div>
      ))}

      <div ref={top} className={`${TOP_BLOCK} ${phase === "tapping" ? "max-sm:pb-1" : ""}`}>
        <TopBar>
          <PuzzleNumber number={number} preview={preview} />
        </TopBar>
        {(finished || firstLook) && <ModeTabs current={MODE} />}
        {finished ? (
          <p className="font-display mt-3 text-[17px] leading-snug font-semibold lg:mt-4 lg:text-[20px]">
            {capitalise(round.country)}, <span className="text-ink-faint">half the population</span>
          </p>
        ) : (
          <>
            <div className={`mt-3 flex items-center justify-between max-sm:mt-2 [@media(max-height:600px)]:mt-1.5 ${firstLook ? "max-sm:hidden" : ""}`}>
              <p className="text-sm font-semibold">
                Round {g.game.at + 1} <span className="text-ink-faint">of {rounds.length}</span>
              </p>
              {/* This country's score waits for the reveal, so it never gives the circle away. */}
              <RoundScores scores={g.game.rounds.map((s, i) => (i === g.game.at && !revealDone ? null : (s.best?.score ?? null)))} hints={g.game.rounds.map((s) => s.hint)} />
            </div>
            <h1
              key={index}
              className={`font-display mt-2 max-sm:mt-1.5 [@media(max-height:600px)]:mt-1 max-w-[24ch] max-sm:max-w-none leading-tight font-semibold tracking-[-0.02em] text-balance transition-[font-size] duration-300 ${
                phase === "tapping" ? "text-[26px] max-sm:text-[min(23px,6.1vw)] lg:text-[34px] side:text-[21px]" : "text-[19px] lg:text-[22px]"
              }`}
            >
              <span className="sr-only">{circleInstruction(round)}</span>
              <span aria-hidden="true">
                Fit <span className="slice-mark">half</span> of {possessive(round.country)} population in the <span className="slice-mark slice-mark-late whitespace-nowrap">smallest circle</span>.
              </span>
            </h1>
          </>
        )}
        {tap && phase !== "tapping" && (
          <div className={`mt-2 flex gap-1.5 ${overlaysOpen ? "pointer-events-auto" : "invisible"}`}>
            <OverlayChip label="Cities" on={citiesOn} onClick={() => toggle("cities")} />
            <OverlayChip label={<span>Smallest<span className="max-[359px]:hidden"> circle</span></span>} on={bestOn} onClick={() => toggle("smallest")} />
            {dots && <OverlayChip label="Taps by others" on={tapsOn} onClick={() => toggle("taps")} />}
          </div>
        )}
        <div
          ref={tapsKey}
          className="absolute top-[calc(100%-0.5rem)] left-4 flex items-center gap-3 rounded-full bg-card px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-ink shadow-card"
          style={{ opacity: 0 }}
          aria-hidden="true"
        >
          <KeyItem mark="you" label="You" />
          <KeyItem mark="others" label="Others" />
          {bestOn && <KeyItem mark="best" label="Smallest" />}
        </div>
      </div>

      {/* While the circle grows the card is away: say that it does so alone, and where it stops. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 grid place-items-center p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] side:right-[min(340px,46vw)]" role="status">
        {revealing && growing !== "no" && (
          <p className="ripple-growing rounded-full bg-card px-4 py-2.5 text-center text-[15px] leading-snug font-semibold text-balance shadow-card">
            {growing === "growing" ? "Growing by itself, until it holds half" : "That\u2019s half. The circle stops here."}
          </p>
        )}
      </div>

      <div className={CARD_BLOCK}>
        <div
          ref={bottom}
          className={`mx-auto max-w-[568px] side:max-h-[calc(100svh-1.5rem)] side:overflow-y-auto rounded-[22px] bg-card/95 p-3 shadow-card ${
            revealing ? "pointer-events-none translate-y-3 opacity-0" : "pointer-events-auto transition-[opacity,translate] duration-500"
          }`}
        >
          {finished && best ? (
            <Summary number={number} preview={preview} rounds={rounds} states={g.game.rounds} viewing={viewing} onView={view} othersLine={othersLine} />
          ) : phase === "tapping" ? (
            <div key="tapping" className="flex flex-col gap-2.5 [@media(max-height:600px)]:gap-2">
              <Instructions folded={aiming} reopened={help} onOpen={openHelp} warn={missed} line={missed ? `That's off the map. Tap somewhere in ${round.country}.` : "Drag to adjust, then lock it in."}>
                <div className={`goal-box -mx-1 -mt-1 flex min-h-[86px] max-[374px]:min-h-[104px] max-[359px]:min-h-[97px] items-center gap-3 rounded-2xl p-1 ${sceneReady && !aiming && (help || !state.again) ? "goal-box-on" : ""}`}>
                  <CircleDemo />
                  <p className={`px-1 text-[14px] leading-snug max-[359px]:text-[13px] ${missed && !help ? "font-semibold text-coral-deep" : "text-ink-soft"}`} aria-live="polite">
                    {help ? goal : missed
                      ? `That's off the map. Tap somewhere in ${round.country}.`
                      : aiming
                        ? <><span className="font-semibold text-ink">Smaller is better.</span> Drag to adjust, then lock it in. The circle grows by itself until it holds half the population.</>
                        : state.again && last
                          ? widthRatio(round.best, last.km)
                            ? `Second try. Your first circle was ${widthRatio(round.best, last.km)} as wide as the smallest and scored ${last.score}. Can you get it smaller?`
                            : "Second try, just for fun: your first circle was already the smallest there is."
                          : hint
                            ? `The ${cityCount > 1 ? "dots mark" : "dot marks"} ${biggest}. Your score isn't affected; your shared result just shows a 💡.`
                            : goal}
                  </p>
                </div>
              </Instructions>
              <div className={AIM_BUTTONS}>
              {cityCount > 0 && (
                <HintButton on={hint} cities={cityCount} biggest={biggest} onClick={takeHint} />
              )}
              <button
                type="button"
                onClick={confirm}
                disabled={!placed}
                className={`${BUTTON} max-sm:flex-1 bg-coral font-bold text-white transition-colors hover:bg-coral-strong disabled:bg-ink/10 disabled:text-ink-faint`}
              >
                Lock in this spot
              </button>
              </div>
            </div>
          ) : last ? (
            <div key="result" className="flex flex-col gap-2">
              <p className="px-1 text-[15px] leading-snug">
                <span className="font-semibold">
                  {BAND_WORDS[circleBand(last.score)]}. {last.score} points.
                </span>{" "}
                {widthRatio(round.best, last.km) ? `Your circle is ${widthWords(round.best, last.km)}.` : "You found the smallest circle there is."}
              </p>
              <p className="px-1 text-[13px] leading-snug text-ink-soft" aria-live="polite">
                {phase === "result"
                  ? "Tap again to try to beat it, or keep it. You'll see the smallest circle once you're done."
                  : firstBetter
                    ? `Your first circle was better: it scored ${best.score}, so that's the one that counts.`
                    : `It took ${kmText(last.km)} from your pin to reach half the population. The smallest takes ${kmText(round.best.km)}.`}
              </p>
              {phase === "settled" && <div className="px-1 empty:hidden">{othersLine}</div>}
              {phase === "result" ? (
                <div className="flex gap-2">
                  <button type="button" onClick={again} disabled={!revealDone} className={`${BUTTON} flex-1 bg-card ring-1 ring-ink/15 transition-shadow hover:ring-ink/35`}>
                    Tap again · {MAX_TRIES - state.tries} left
                  </button>
                  <button type="button" onClick={keep} disabled={!revealDone} className={`${BUTTON} flex-1 bg-ink font-bold text-card`}>
                    Keep this circle
                  </button>
                </div>
              ) : (
                <button type="button" onClick={results} disabled={!revealDone} className={`${BUTTON} bg-ink font-bold text-card`}>
                  {isLast ? "See results" : "Next country"}
                </button>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const keyFor = (index: number, what: string) => `${index}:${what}`;
const keyOf = (tap: SavedTap | null) => (tap ? `tap:${tap.at.join()}` : "");
const kmText = (km: number) => `${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString("en")} km`;

/** Other players' taps on this country, read as its round opens. Null until then, or if they can't be. */
function useTaps(round: CircleRound): CutsResponse<Tap> | null {
  const [taps, setTaps] = useState<{ round: CircleRound; data: CutsResponse<Tap> | null } | null>(null);
  useEffect(() => {
    if (!round.iso) return;
    let cancelled = false;
    loadTaps(round.iso).then((data) => !cancelled && setTaps({ round, data }));
    return () => {
      cancelled = true;
    };
  }, [round]);
  return taps?.round === round ? taps.data : null;
}

/** How this circle compares with the ones other players' taps make. */
function OthersLine({ round, others, tap, secondBest }: { round: CircleRound; others: CutsResponse<Tap> | null; tap: SavedTap | null; secondBest: boolean }) {
  const wider = useMemo(() => (others && tap ? widerThan(round, tap.km, others.cuts.map((c) => [c.x, c.y])) : 0), [round, others, tap]);
  if (!others || !tap) return null;
  const n = others.cuts.length;
  const smaller = secondBest ? "This circle was smaller" : "Smaller";
  const text = !n
    ? `You're one of the first to try ${round.country}.`
    : n === 1
      ? wider
        ? `${smaller} than the only other circle so far.`
        : "The only other circle so far was as small or smaller."
      : !wider
        ? `All ${n} other circles were as small or smaller.`
        : `${smaller} than ${wider === n ? "all" : `${wider} of`} ${n} other circles.`;
  return <p className="text-[13px] leading-snug text-ink-soft">{text}</p>;
}

function Summary({ number, preview, rounds, states, viewing, onView, othersLine }: {
  number: number;
  preview: boolean;
  rounds: CircleRound[];
  states: CircleState[];
  viewing: number;
  onView: (i: number) => void;
  othersLine: ReactNode;
}) {
  const stats = useStats(storageKeyFor(MODE, preview), number);
  const today = useToday();
  const streak = useStreak(today?.number ?? null);
  const played = rounds.flatMap((round, i) => {
    const { best: tap, hint } = states[i];
    return tap ? [{ round, tap, hint }] : [];
  });
  const scores = played.map((p) => p.tap.score);
  const points = scores.reduce((a, b) => a + b, 0);
  const comparison = useScoreComparison(MODE.scores, number, points, scores);
  const classic = useNextClassic();
  const downstream = useNextDownstream();
  const fraction = useNextFraction(!classic && !downstream);
  const [next, ...others] = [classic, downstream, fraction].filter((item) => item !== null);
  const yesterday = useYesterdayItem(MODE.path, [MODE.key, MODE.previewKey], 200, firstDay(MODE));
  const circles = played.map(({ round, tap, hint }) => ({ iso: round.iso, best: round.best, km: tap.km, score: tap.score, hinted: hint }));
  const text = circleShareText({ number, flags: canShowFlags(), circles, streak: preview ? 0 : (streak?.current ?? 0), url: `${SITE_URL}${MODE.path}` });
  const card = useShareCard(JSON.stringify([number, circles]), `${MODE.key}-${number}.png`, (ctx, f) => drawCircleCard(ctx, f, number, circles));
  return (
    <div className="sheet-fade flex max-h-[max(272px,34svh)] flex-col gap-2 overflow-y-auto px-1 pb-5 *:shrink-0 [@media(pointer:fine)_and_(max-width:1023px)]:max-h-[max(292px,34svh)] lg:max-h-[max(350px,38svh)]">
      <div className="flex items-end justify-between gap-3">
        <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em]">{preview ? "Yesterday\u2019s circles" : "Today\u2019s circles"}</h1>
        <p className="shrink-0 text-right">
          <span className="font-display text-[34px] leading-none font-semibold tracking-[-0.03em] tabular-nums">{points}</span>
          <span className="text-sm text-ink-faint tabular-nums">/{100 * played.length}</span>
        </p>
      </div>
      <StreakRow news={!preview} />
      <ScoreSummary game={MODE.scores} comparison={comparison} score={points} today={!preview} />
      <ShareButton game="slice" mode={MODE.id} number={number} preview={preview} text={text} card={card} onTap={sound.tap} />
      <NextUp from="slice" mode={MODE.id} next={next} rows={[...others, ...(yesterday && !preview ? [yesterday] : [])]} />
      <p className="mt-3 -mb-1 text-xs text-ink-faint">Each score is how wide the smallest circle is next to yours. Twice as wide scores 50.</p>
      <ol className="divide-y divide-line overflow-hidden rounded-2xl ring-1 ring-line">
        {played.map(({ round, tap, hint }, i) => (
          <li key={i} className={viewing === i ? "bg-coral-soft" : ""}>
            <button type="button" onClick={() => onView(i)} aria-pressed={viewing === i} className={`flex w-full items-center gap-3 px-3 py-2.5 text-left ${viewing === i ? "" : "hover:bg-land"}`}>
              <span className="font-display w-9 shrink-0 text-lg font-semibold tabular-nums" aria-label={`${tap.score} points`}>
                {tap.score}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                    <span className="truncate">{capitalise(round.country)}</span>
                    {hint && (
                      <span className="flex items-center gap-0.5 text-xs font-medium text-coral-deep">
                        <HintIcon on className="size-3.5" />
                        hint
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-ink-soft tabular-nums">{widthRatio(round.best, tap.km) ? `${widthRatio(round.best, tap.km)} the smallest` : "The smallest"}</span>
                </span>
                <span className="mt-1.5 grid grid-cols-[auto_1fr_auto] items-center gap-x-2.5 gap-y-1 text-xs text-ink-soft tabular-nums">
                  <Width label="Yours" km={tap.km} most={Math.max(tap.km, round.best.km)} colour="bg-coral" />
                  <Width label="Smallest" km={round.best.km} most={Math.max(tap.km, round.best.km)} colour="bg-gold" />
                </span>
              </span>
            </button>
            {viewing === i && (
              <div className="flex flex-col gap-1 pr-3 pb-2.5 pl-15">
                {othersLine}
                <p className="text-[13px] leading-snug text-ink-soft">{round.fact}</p>
              </div>
            )}
          </li>
        ))}
      </ol>
      <ScoreChart game={MODE.scores} comparison={comparison} score={points} roundScores={scores} roundNames={played.map((p) => capitalise(p.round.country))} today={!preview} onTap={sound.tap} />
      {stats && (
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[
            ["Played", stats.played],
            ["Streak", streak?.current ?? " "],
            ["Best", streak?.best ?? " "],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-land py-2">
              <dd className="font-display text-xl font-semibold">{value}</dd>
              <dt className="text-xs text-ink-faint">{label}</dt>
            </div>
          ))}
        </dl>
      )}
      <FreezeNote />
      <SupportLine game="slice" />
    </div>
  );
}

/** One circle's width as a bar, against the wider of the two. */
function Width({ label, km, most, colour }: { label: string; km: number; most: number; colour: string }) {
  return (
    <>
      <span>{label}</span>
      <span aria-hidden="true" className="h-2.5">
        <span className={`block h-full rounded-full ${colour}`} style={{ width: `${(100 * km) / most}%` }} />
      </span>
      <span className="text-right font-semibold text-ink">{kmText(km * 2)} wide</span>
    </>
  );
}

function KeyItem({ mark, label }: { mark: "you" | "others" | "best"; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <svg viewBox="0 0 14 14" className={`size-3.5 shrink-0 ${mark === "you" ? "text-coral" : mark === "best" ? "text-gold" : "text-ink-soft"}`} aria-hidden="true">
        {mark === "others" ? <circle cx="7" cy="7" r="3.4" fill="white" stroke="#1d2a44" strokeWidth="2" /> : <circle cx="7" cy="7" r="5.2" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2.4" />}
      </svg>
      {label}
    </span>
  );
}
