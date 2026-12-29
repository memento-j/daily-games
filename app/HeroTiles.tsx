"use client";

// The pictures in the hero's game tiles (developer's pick, 2026-12-07, from four candidates:
// screenshots, full screens, live 3D, live drawings): live 3D, each game's few seconds, one
// tile at a time (heroThree.ts, heroTurns.ts). Real puzzle data from public/home/hero-scenes.json (made by
// scripts/marketing/hero_scenes.py): Australia and Japan from Slice #1, France
// (never a Ripple puzzle) and the Murray drop from
// Downstream #46, both over. three.js loads after the page, only for this. The tile's ground
// colour shows until the scene draws; where WebGL can't run, the game's screenshot does.

import { useEffect, useRef, useState } from "react";
import { useTheme } from "@/lib/useTheme";
import type { CircleData, DownstreamData, HeroScene, SliceData } from "./heroThree";

type Game = "slice" | "downstream" | "fraction" | "circle";
type Scenes = { slice: SliceData; fraction: SliceData; circle: CircleData; downstream: DownstreamData };

let scenes: Promise<Scenes> | null = null;
const loadScenes = () => (scenes ??= fetch("/home/hero-scenes.json").then((r) => r.json()));

const FALLBACK = { slice: "/home/slice-tile.webp", fraction: "/home/fraction-tile.webp", circle: "/home/circle-tile.webp", downstream: "/home/downstream-tile.webp" };

/** The picture area of one tile: fills its box (the tile sets the size and the ground). */
export function TileArt({ game, alt }: { game: Game; alt: string }) {
  const host = useRef<HTMLSpanElement>(null);
  const scene = useRef<HeroScene | null>(null);
  const [failed, setFailed] = useState(false);
  const theme = useTheme();

  useEffect(() => {
    let dead = false;
    Promise.all([loadScenes(), import("./heroThree")])
      .then(([data, m]) => {
        if (dead || !host.current) return;
        scene.current =
          game === "downstream" ? m.downstreamScene(host.current, data.downstream) : game === "circle" ? m.circleScene(host.current, data.circle) : m.sliceScene(host.current, data[game]);
      })
      .catch((err) => {
        // No WebGL (or the data didn't load): the screenshot instead.
        console.warn("hero tile:", err);
        if (!dead) setFailed(true);
      });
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

  if (failed)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="absolute inset-0 size-full object-cover transition-[scale] duration-700 ease-out group-hover:scale-[1.05]"
        src={FALLBACK[game]}
        alt={alt}
        width={960}
        height={720}
      />
    );
  return (
    <span
      ref={host}
      role="img"
      aria-label={alt}
      className="absolute inset-0 block transition-[scale] duration-700 ease-out group-hover:scale-[1.03] data-playing:scale-[1.03] motion-reduce:transition-none"
    />
  );
}
