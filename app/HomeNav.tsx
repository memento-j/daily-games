"use client";

// The homepage's header (developer's pick, 2026-12-07, from four candidates): a floating
// frosted capsule. On a desktop a dark pill glides under the hovered link, or the link of the
// section in view (scrollspy); once the page scrolls the capsule firms up, gains a shadow and
// narrows as "Pondo." folds into the Peeker. Phones get the Peeker, the name, the theme
// toggle and Play. A clicked link keeps the pill while the page glides to its section. The
// skip link comes first. Reduced motion: nothing glides (globals.css,
// "homepage nav").

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import ThemeToggle from "@/components/ThemeToggle";
import { SITE_NAME } from "@/lib/site";
import { HomePeeker } from "./HomeToday";

const LINKS = [
  ["slice", "Slice"],
  ["downstream", "Downstream"],
  ["questions", "Questions"],
] as const;
type Section = (typeof LINKS)[number][0];

const PLAY_BASE =
  "btn group inline-flex items-center justify-center gap-2 rounded-full bg-[var(--action)] font-semibold whitespace-nowrap text-white transition-[translate,scale,filter,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 active:scale-[0.97]";
const PLAY = "Play today's puzzles";

const Dot = () => <span className="text-coral">.</span>;

function SkipLink() {
  return (
    <a
      className="sr-only z-30 rounded-full bg-card px-4 py-2 font-semibold focus:not-sr-only focus:absolute focus:top-2 focus:left-4"
      href="#top"
    >
      Skip to content
    </a>
  );
}

/** Whether the page has scrolled, and which section is in view. */
function useScrollState() {
  const [state, setState] = useState({ scrolled: false, active: null as Section | null });
  useEffect(() => {
    let frame = 0;
    function update() {
      const scrolled = window.scrollY > 12;
      setState((s) => (s.scrolled === scrolled ? s : { ...s, scrolled }));
    }
    function onScroll() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", onScroll, { passive: true });

    // The section crossing the middle of the screen is the current one.
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const active = (LINKS.find(([id]) => seen.get(id))?.[0] ?? null) as Section | null;
        setState((s) => (s.active === active ? s : { ...s, active }));
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const [id] of LINKS) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, []);
  return state;
}

/**
 * Where the target link sits inside its row (left and width, in px), for an indicator that
 * glides to it. The target is the hovered link, else the current section's.
 */
function useIndicator(target: Section | null) {
  const row = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    function measure() {
      const el = target && row.current?.querySelector<HTMLElement>(`[data-link="${target}"]`);
      setBox(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [target]);
  return { row, box };
}

function Brand({ folded = false, className = "", onClick }: { folded?: boolean; className?: string; onClick?: () => void }) {
  return (
    <a className={`font-display flex items-center gap-2 text-xl font-semibold tracking-[-0.02em] ${className}`} href="#top" aria-label={`${SITE_NAME}, back to the top`} onClick={onClick}>
      <HomePeeker />
      <span
        className={`nav-fold grid transition-[grid-template-columns,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${folded ? "grid-cols-[0fr] opacity-0" : "grid-cols-[1fr] opacity-100"}`}
      >
        <span className="overflow-hidden whitespace-nowrap">
          {SITE_NAME}
          <Dot />
        </span>
      </span>
    </a>
  );
}

/**
 * The link just clicked ("top" for the name, which shows no pill), held while the page glides to its section. Without it the pill
 * followed the scrollspy and stopped at every section the glide passed. Released as soon as
 * the visitor scrolls the page themselves (wheel, touch, keys), when the scrollspy takes over.
 */
function useClicked() {
  const [clicked, setClicked] = useState<Section | "top" | null>(null);
  useEffect(() => {
    if (!clicked) return;
    const release = () => setClicked(null);
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) release();
    };
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchmove", release, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchmove", release);
      window.removeEventListener("keydown", onKey);
    };
  }, [clicked]);
  return [clicked, setClicked] as const;
}

export default function HomeNav() {
  const scroll = useScrollState();
  const [hover, setHover] = useState<Section | null>(null);
  const [clicked, setClicked] = useClicked();
  const current = clicked === "top" ? null : (clicked ?? scroll.active);
  const target = hover ?? current;
  const { row, box } = useIndicator(target);
  return (
    <header className="nav pointer-events-none fixed inset-x-0 top-0 z-20 flex justify-center px-3 pt-3 lg:pt-4">
      <SkipLink />
      <div
        className={`nav-island pointer-events-auto flex h-14 w-full max-w-[880px] items-center gap-2 rounded-full border pr-1.5 pl-4 backdrop-blur-xl backdrop-saturate-150 transition-[background-color,box-shadow,border-color,max-width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] lg:w-auto ${
          scroll.scrolled
            ? "border-line bg-card/80 shadow-[0_12px_40px_-16px_rgb(18_26_43/0.35)] lg:max-w-[760px]"
            : "border-line/60 bg-card/55 shadow-[0_4px_20px_-12px_rgb(18_26_43/0.2)]"
        }`}
      >
        <Brand folded={scroll.scrolled} className="lg:mr-3" onClick={() => setClicked("top")} />
        <nav className="relative hidden lg:block" aria-label="Main" onPointerLeave={() => setHover(null)}>
          <div ref={row} className="relative flex items-center">
            <span
              aria-hidden="true"
              className="nav-pill absolute inset-y-0 rounded-full bg-ink"
              style={{ left: box?.left ?? 0, width: box?.width ?? 0, opacity: box ? 1 : 0 }}
            />
            {LINKS.map(([id, label]) => (
              <a
                key={id}
                data-link={id}
                href={`#${id}`}
                onPointerEnter={() => setHover(id)}
                onFocus={() => setHover(id)}
                onBlur={() => setHover(null)}
                onClick={() => setClicked(id)}
                aria-current={current === id ? "true" : undefined}
                className={`relative z-[1] rounded-full px-4 py-2.5 text-[15px] font-medium transition-colors duration-300 ${
                  target === id ? "text-card" : hover ? "text-ink-faint" : "text-ink-soft hover:text-ink"
                }`}
              >
                {label}
              </a>
            ))}
          </div>
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-3">
          <ThemeToggle className="shadow-none" />
          <a className={`${PLAY_BASE} h-11 px-4 text-sm sm:px-5 sm:text-[15px]`} href="/slice/">
            <span className="sm:hidden">Play</span>
            <span className="max-sm:hidden">{PLAY}</span>
            <svg className="size-3 transition-[translate] duration-200 group-hover:translate-x-0.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M1 6h8M4.5 2.5 8 6l-3.5 3.5" />
            </svg>
          </a>
        </div>
      </div>
    </header>
  );
}
