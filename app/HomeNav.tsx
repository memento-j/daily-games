"use client";

// The homepage's header (developer's pick, 2026-12-07, from four candidates): a floating
// frosted capsule. On a desktop a dark pill glides under the hovered link, or the link of the
// section in view (scrollspy); once the page scrolls the capsule firms up, gains a shadow and
// narrows as "Pondo." folds into the Peeker. Below desktop width the name never folds: the
// capsule holds the Peeker and the name, Play, and a menu button that opens a card under it
// with the three sections (current one marked) and the theme switch (MobileMenu). A clicked link keeps the pill while the page glides to its section. The
// skip link comes first. Reduced motion: nothing glides (globals.css,
// "homepage nav").

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import ThemeToggle from "@/components/ThemeToggle";
import { SITE_NAME } from "@/lib/site";
import { HomePeeker } from "./HomeToday";

const LINKS = [
  ["slice", "Slice"],
  ["downstream", "Downstream"],
  ["questions", "Questions"],
] as const;
// The menu's second line per section (phones and tablets).
const LINES: Record<(typeof LINKS)[number][0], string> = {
  slice: "One line through a real country",
  downstream: "Where does the rain end up?",
  questions: "New puzzles, streaks, yesterday's",
};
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
        className={`nav-fold grid grid-cols-[1fr] opacity-100 transition-[grid-template-columns,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${folded ? "lg:grid-cols-[0fr] lg:opacity-0" : ""}`}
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

/** Open/closed state for the phone menu: Escape, a tap outside and growing to desktop close it. */
function useMenu() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => wide.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);
  return { open, setOpen, button };
}

function MenuButton({ open, controls, onClick, ref }: { open: boolean; controls: string; onClick: () => void; ref: React.Ref<HTMLButtonElement> }) {
  const line = "absolute left-1/2 h-[1.8px] w-[18px] -translate-x-1/2 rounded-full bg-current transition-[top,rotate] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-controls={controls}
      aria-label={open ? "Close menu" : "Open menu"}
      className="btn relative size-11 shrink-0 rounded-full text-ink transition-[background-color,scale] duration-200 hover:bg-ink/[0.06] active:scale-[0.94] lg:hidden"
    >
      <span aria-hidden="true" className={`${line} ${open ? "top-[21px] rotate-45" : "top-[17px]"}`} />
      <span aria-hidden="true" className={`${line} ${open ? "top-[21px] -rotate-45" : "top-[25px]"}`} />
    </button>
  );
}

function MobileMenu({ id, open, current, onPick, onClose }: { id: string; open: boolean; current: Section | null; onPick: (s: Section) => void; onClose: () => void }) {
  return (
    <>
      {/* The page behind dims a little; a tap on it closes the menu. */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 -z-10 bg-ink/15 transition-opacity duration-300 motion-reduce:transition-none lg:hidden ${open ? "pointer-events-auto opacity-100" : "opacity-0"}`}
      />
      <div
        id={id}
        inert={!open}
        className={`absolute inset-x-3 top-full mt-2 origin-top rounded-[28px] border border-line bg-card p-2 shadow-[0_24px_60px_-20px_rgb(18_26_43/0.45)] transition-[opacity,translate,scale,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:hidden ${
          open ? "pointer-events-auto visible translate-y-0 scale-100 opacity-100" : "invisible -translate-y-2 scale-[0.98] opacity-0"
        }`}
      >
        <nav aria-label="Sections">
          <ul>
            {LINKS.map(([sid, label]) => (
              <li key={sid}>
                <a
                  href={`#${sid}`}
                  onClick={() => onPick(sid)}
                  aria-current={current === sid ? "true" : undefined}
                  className="group flex min-h-14 items-center gap-3 rounded-[20px] px-4 py-2.5 transition-colors hover:bg-ink/[0.05] active:bg-ink/[0.08]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="font-display flex items-center gap-2 text-lg font-semibold tracking-[-0.01em] text-ink">
                      {label}
                      {current === sid && <span className="size-1.5 rounded-full bg-coral" aria-hidden="true" />}
                    </span>
                    <span className="block text-sm text-ink-soft">{LINES[sid]}</span>
                  </span>
                  <svg className="size-3.5 shrink-0 text-ink-faint transition-[translate,color] duration-200 group-hover:translate-x-0.5 group-hover:text-ink" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4.5 2.5 8 6l-3.5 3.5" />
                  </svg>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-1 flex items-center justify-between border-t border-line px-4 pt-3 pb-2">
          <span className="text-sm font-medium text-ink-soft">Light or dark</span>
          <ThemeToggle className="size-11 shadow-none ring-1 ring-line" />
        </div>
      </div>
    </>
  );
}

export default function HomeNav() {
  const scroll = useScrollState();
  const [hover, setHover] = useState<Section | null>(null);
  const [clicked, setClicked] = useClicked();
  const current = clicked === "top" ? null : (clicked ?? scroll.active);
  const target = hover ?? current;
  const { row, box } = useIndicator(target);
  const { open: menuOpen, setOpen: setMenuOpen, button: menuButton } = useMenu();
  const menuId = useId();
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
        <Brand
          folded={scroll.scrolled}
          className="lg:mr-3"
          onClick={() => {
            setClicked("top");
            setMenuOpen(false);
          }}
        />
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
        <div className="ml-auto flex items-center gap-1.5 lg:ml-3 lg:gap-2">
          <ThemeToggle className="shadow-none max-lg:hidden" />
          <a className={`${PLAY_BASE} h-11 px-4 text-sm sm:px-5 sm:text-[15px]`} href="/slice/">
            <span className="sm:hidden">Play</span>
            <span className="max-sm:hidden">{PLAY}</span>
            <svg className="size-3 transition-[translate] duration-200 group-hover:translate-x-0.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M1 6h8M4.5 2.5 8 6l-3.5 3.5" />
            </svg>
          </a>
          <MenuButton ref={menuButton} open={menuOpen} controls={menuId} onClick={() => setMenuOpen((o) => !o)} />
        </div>
      </div>
      <MobileMenu
        id={menuId}
        open={menuOpen}
        current={current}
        onPick={(sid) => {
          setClicked(sid);
          setMenuOpen(false);
        }}
        onClose={() => setMenuOpen(false)}
      />
    </header>
  );
}
