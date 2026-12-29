"use client";

// Today at a glance, on the homepage. TodayProgress sits beside "Today's puzzles": one
// mark per game, filled once it's done, and "1 of 2 done". HomePeeker is the header's
// mark (and the hero's big one): its eyes follow the mouse, and once both games are done for the day its eyes turn
// to happy arcs and it gives one small hop with a burst of dots, once per visit.
// Both read browser storage, so they render their plain state during the build.

import { useEffect, useRef } from "react";
import { PeekerParts } from "@/components/Peeker";
import { useTodayResult as useDownstreamToday } from "@/games/downstream/useTodayResult";
import { useTodayResult as useSliceToday } from "@/games/slice/useTodayResult";

/** Which of today's games are done: null while storage hasn't been read. */
export function useDone(): { slice: boolean; downstream: boolean } | null {
  const slice = useSliceToday();
  const downstream = useDownstreamToday();
  if (!slice || !downstream) return null;
  return { slice: !!slice.result, downstream: !!downstream.result };
}

export function TodayProgress() {
  const done = useDone();
  if (!done) return null;
  const count = Number(done.slice) + Number(done.downstream);
  return (
    <p className="flex items-center gap-2 text-sm font-semibold" aria-label={count === 2 ? "Both of today's puzzles done" : `${count} of 2 done today`}>
      <span className="flex gap-1" aria-hidden="true">
        {/* Slice's mark: a little slab; Downstream's: a drop. Filled once done. */}
        <svg viewBox="0 0 16 16" className="size-4">
          <path d="M3 5.5c2.5-1.8 7-2.2 10 .3l-.8 6.4c-3 1.6-7 1.2-9.6-.4Z" fill={done.slice ? "var(--color-coral)" : "none"} stroke="var(--color-coral)" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
        <svg viewBox="0 0 16 16" className="size-4">
          <path d="M8 1.8c2.2 2.9 4.4 5.6 4.4 8a4.4 4.4 0 0 1-8.8 0c0-2.4 2.2-5.1 4.4-8Z" fill={done.downstream ? "var(--color-coral)" : "none"} stroke="var(--color-coral)" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      </span>
      <span className={count === 2 ? "text-coral-deep" : "text-ink-faint"}>{count === 2 ? "All done today" : `${count} of 2 done`}</span>
    </p>
  );
}

// The burst around the Peeker when both games are done: where each dot flies to.
const BURST: [number, number, string][] = [
  [-14, -12, "var(--color-coral)"],
  [0, -18, "var(--color-drop)"],
  [14, -13, "var(--color-coral)"],
  [-18, 2, "var(--color-drop)"],
  [18, 1, "var(--color-coral)"],
];

// How far the pupils can move, in the Peeker's own 48-unit grid.
const EYE_REACH = 2.2;

/**
 * The Peeker's eyes follow the mouse wherever it is on the page (as on the 404 page): a
 * pointer move sets --peek-x / --peek-y on the drawing, which `.peeker-follow` in globals.css
 * reads, so nothing re-renders. Only with a real mouse and without reduced motion; on a
 * touch screen the eyes rest. `size` draws a bigger one (the hero's); `horizon` keeps its
 * own horizon line under it (the header mark) or leaves it off (the hero's, which peeks
 * over the date pill instead).
 */
export function HomePeeker({ size = "size-8", horizon = true }: { size?: string; horizon?: boolean }) {
  const done = useDone();
  const happy = !!done && done.slice && done.downstream;
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    function onMove(e: PointerEvent) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = svg.current;
        if (!el) return;
        const box = el.getBoundingClientRect();
        // Aim from between the eyes, just over halfway down the drawing.
        const dx = e.clientX - (box.left + box.width / 2);
        const dy = e.clientY - (box.top + box.height * 0.52);
        const len = Math.hypot(dx, dy) || 1;
        const reach = Math.min(1, len / 120) * EYE_REACH;
        // The pupils are drawn looking up and to the right (+1.7, -1.3): aim from the middle of the eye.
        el.style.setProperty("--peek-x", `${(dx / len) * reach - 1.7}px`);
        el.style.setProperty("--peek-y", `${(dy / len) * reach + 1.3}px`);
      });
    }
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <span className={`home-peeker relative inline-block ${happy ? "is-happy" : ""}`}>
      <svg ref={svg} viewBox="0 0 48 48" className={`${size} overflow-visible`} aria-hidden="true">
        <g className="home-peeker-body">
          {happy ? (
            // Happy eyes: two little arcs instead of round eyes.
            <>
              <path d="M5 34a19 19 0 0 1 38 0Z" fill="var(--color-coral)" />
              <path d="M13.5 25.5q4-5 8 0M26.5 25.5q4-5 8 0" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
            </>
          ) : (
            <PeekerParts pupilClass="peeker-follow" eyesClass="home-blink" />
          )}
        </g>
        {horizon && <rect x="1" y="33.5" width="46" height="3.6" rx="1.8" fill="var(--color-ink)" />}
      </svg>
      {happy && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0">
          {BURST.map(([x, y, color], i) => (
            <span
              key={i}
              className="home-burst absolute top-1/2 left-1/2 size-1.5 rounded-full"
              style={{ background: color, "--to-x": `${x}px`, "--to-y": `${y}px`, animationDelay: `calc(var(--burst-after, 0ms) + ${120 + i * 40}ms)` } as React.CSSProperties}
            />
          ))}
        </span>
      )}
    </span>
  );
}
