"use client";

// The pictures in the hero's game tiles (developer's pick, 2026-12-07, from four candidates:
// screenshots, full screens, live 3D, live drawings): live 3D, each game's few seconds, one
// tile at a time (heroThree.ts, heroTurns.ts). Real puzzle data from public/home/hero-scenes.json (made by
// scripts/marketing/hero_scenes.py): Australia and Japan from Slice #1, France
// (never a Ripple puzzle) and the Murray drop from
// Downstream #46, both over. three.js loads after the page, only for this. The tile's ground
// still (posterVars) shows until the scene draws, and stays where WebGL can't run.

import { useEffect, useRef } from "react";
import { useTheme } from "@/lib/useTheme";
import { afterEntrance } from "./heroQueue";
import type { CircleData, DownstreamData, HeroScene, SliceData } from "./heroThree";

type Game = "slice" | "downstream" | "fraction" | "circle";
type Scenes = { slice: SliceData; fraction: SliceData; circle: CircleData; downstream: DownstreamData };

let scenes: Promise<Scenes> | null = null;
const loadScenes = () => (scenes ??= fetch("/home/hero-scenes.json").then((r) => r.json()));

/** The tile's still (scripts/marketing/hero_posters.py): the scene's own finished frame, per
 *  theme and tile shape, picked in CSS (.hero-poster in globals.css), so only the four the visitor
 *  needs download. It shows from the first paint, stays where WebGL can't run, and the live scene
 *  fades in over it, pixel for pixel. */
function posterVars(game: Game) {
  const vars: Record<string, string> = {};
  for (const theme of ["light", "dark"])
    for (const shape of ["narrow", "medium", "wide"]) vars[`--poster-${theme}-${shape}`] = `url(/home/poster-${game}-${theme}-${shape}.webp)`;
  return vars as React.CSSProperties;
}

/** The picture area of one tile: fills its box (the tile sets the size and the ground). */
export function TileArt({ game, alt }: { game: Game; alt: string }) {
  const host = useRef<HTMLSpanElement>(null);
  const scene = useRef<HeroScene | null>(null);
  const theme = useTheme();

  useEffect(() => {
    let dead = false;
    // No WebGL (or the data didn't load): the still stays.
    const fail = (err: unknown) => console.warn("hero tile:", err);
    // three.js (big to parse), the data and the scene all wait their turn (heroQueue.ts), so none
    // of it stalls the hero's entrance. The scene fades in on its first frame (heroThree.ts).
    afterEntrance(() =>
      Promise.all([loadScenes(), import("./heroThree")])
        .then(([data, m]) => {
          if (dead || !host.current) return;
          scene.current =
            game === "downstream" ? m.downstreamScene(host.current, data.downstream) : game === "circle" ? m.circleScene(host.current, data.circle) : m.sliceScene(host.current, data[game]);
        })
        .catch(fail),
    );
    return () => {
      dead = true;
      scene.current?.destroy();
      scene.current = null;
    };
  }, [game]);

  useEffect(() => {
    // After the theme's tokens have changed on <html>.
    requestAnimationFrame(() => scene.current?.setTheme());
  }, [theme]);

  return (
    <span
      ref={host}
      role="img"
      aria-label={alt}
      style={posterVars(game)}
      className="hero-poster absolute inset-0 block transition-[scale] duration-700 ease-out group-hover:scale-[1.03] data-playing:scale-[1.03] motion-reduce:transition-none"
    />
  );
}
