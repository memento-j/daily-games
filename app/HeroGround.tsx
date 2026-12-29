"use client";

// The hero's background (developer's pick, 2026-12-07): a dotted globe with the real
// continents rising behind the hero like the Peeker over its horizon, turning slowly, a thin
// arc lifting between two cities now and then. It's the taste-skill kit's `dotted-globe`
// effect (MIT, public/fx/LICENSE.txt), copied into public/fx/ and loaded from there as a plain
// ES module at runtime, so it stays out of the page's JavaScript bundle.
//
// Colours come from the site's tokens, read off this element, so dark mode follows (a theme
// switch repaints it in place). The kit places the globe itself from calmX/calmY: centred
// and low (calmY under 0.5) makes it rise from the bottom, and `calm` keeps it faint behind
// the text. It draws only on screen and in a visible tab, holds one still frame under
// reduced motion, and falls back to a CSS picture without WebGL. The ground fades out at the
// bottom into the page.

import { useEffect, useRef } from "react";
import { useTheme } from "@/lib/useTheme";
import { afterEntrance } from "./heroQueue";

type Fx = {
  mount: (el: HTMLElement, id: string, o: { palette?: object; params?: object; seed?: number }) => Promise<FxApi>;
  readPalette: (el: HTMLElement) => object;
};
type FxApi = { destroy(): void; setPalette(p: object): unknown };

// size: the globe's diameter against the hero's shorter side; speed: degrees a second;
// arcs: seconds between arcs; calm: how faint it is behind the text.
const PARAMS = { size: 1.1, speed: 4, spacing: 7, dot: 1.1, tilt: 18, glow: 0.5, arcs: 5, calm: 0.6, calmX: 0.5, calmY: 0.1 };
// The seed fixes which cities the arcs fly between, so every visit looks the same.
const SEED = 3;

let fxModule: Promise<Fx> | null = null;
function loadFx(): Promise<Fx> {
  // A runtime URL, not a bundled import: the kit's runtime loads the effect from its own folder.
  fxModule ??= import(/* webpackIgnore: true */ /* turbopackIgnore: true */ "/fx/fx.js" as string) as Promise<Fx>;
  return fxModule;
}

export default function HeroGround() {
  const ref = useRef<HTMLDivElement>(null);
  const api = useRef<FxApi | null>(null);
  const theme = useTheme();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    // Loaded and built in its turn with the tiles' scenes (heroQueue.ts), so it never stalls the
    // hero's entrance; the kit fades its canvas in.
    afterEntrance(() => {
      // Not awaited: the kit downloads its effect first, and the tiles needn't wait for that.
      loadFx()
        .then((fx) => (cancelled ? null : fx.mount(el, "dotted-globe", { palette: fx.readPalette(el), params: PARAMS, seed: SEED })))
        .then((a) => {
          if (a && cancelled) a.destroy();
          else if (a) api.current = a;
        })
        .catch((err) => console.warn("hero globe:", err));
    });
    return () => {
      cancelled = true;
      api.current?.destroy();
      api.current = null;
    };
  }, []);

  // A theme switch: read the tokens again (they've just changed on <html>) and repaint.
  useEffect(() => {
    const el = ref.current;
    if (!el || !api.current) return;
    loadFx().then((fx) => api.current?.setPalette(fx.readPalette(el)));
  }, [theme]);

  return (
    <div
      aria-hidden="true"
      className="hero-ground pointer-events-none absolute inset-0 z-0 overflow-hidden [mask-image:linear-gradient(to_bottom,#000_55%,transparent)]"
    >
      <div
        ref={ref}
        data-fx="dotted-globe"
        className="absolute inset-0 isolate"
        style={
          {
            "--fx-bg": "var(--color-land)",
            "--fx-surface": "var(--color-card)",
            "--fx-ink": "var(--color-ink)",
            "--fx-muted": "var(--color-ink-faint)",
            "--fx-accent": "var(--color-coral)",
            "--fx-accent-ink": "#ffffff",
          } as React.CSSProperties
        }
      />
    </div>
  );
}
