"use client";

// Puts the player's theme back on <html> once React has loaded the page.
//
// THEME_SCRIPT (lib/theme.ts) sets <html data-theme> before the first paint. But if the
// page in the browser doesn't match the HTML React expects when it loads, React gives
// up on the server's page and rebuilds it, <html> included, and the rebuilt <html> has
// only the attributes app/layout.tsx renders: data-theme is gone (or "light"). Browser
// extensions cause that all the time (Grammarly, Dark Reader and password managers add
// elements before React loads). The page then showed light while the toggle, which
// reads the stored choice, showed dark (found 2026-12-06). A layout effect runs after
// any such rebuild and before the browser paints it, so the player never sees it.

import { useLayoutEffect } from "react";
import { applyTheme } from "@/lib/theme";

export default function ThemeSync() {
  useLayoutEffect(() => {
    applyTheme();
  }, []);
  return null;
}
