"use client";

// Homepage motion as the page scrolls: a block below the first screen starts hidden and
// eases in (up, out of a slight blur) when a sixth of it comes into view, once. Its
// children marked `reveal-item` follow one after another (style={{ "--i": n }} sets the
// order). CSS: `[data-reveal]` in globals.css.
//
// Hydration-safe: the server's HTML shows everything, and the block is only hidden after
// React has loaded the page, and only if it's still below the screen then; without
// JavaScript, or with reduced motion, nothing is ever hidden.

import { useEffect, useRef, type ComponentProps } from "react";

export default function Reveal({ children, ...rest }: ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Already on screen (or above it): leave it be, so nothing blinks out and back.
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    el.dataset.reveal = "hidden";
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.dataset.reveal = "shown";
          io.disconnect();
        }
      },
      { threshold: 0.16 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} {...rest}>
      {children}
    </div>
  );
}
