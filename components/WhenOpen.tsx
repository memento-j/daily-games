"use client";

// Shows its children only once a Slice mode has started (games/slice/modes.ts), so a page built
// before that day doesn't announce it early.

import type { ReactNode } from "react";
import { useToday } from "@/lib/useToday";
import { isOpen, MODES, type SliceModeId } from "@/games/slice/modes";

export default function WhenOpen({ mode, children }: { mode: SliceModeId; children: ReactNode }) {
  const today = useToday();
  return today && isOpen(MODES[mode], today.number) ? children : null;
}
