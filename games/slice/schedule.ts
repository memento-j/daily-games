// Which Slice puzzle a visit plays (the rule is shared: lib/schedule.ts), and where
// its results are stored.

export { puzzleToPlay } from "../../lib/schedule"; // relative: tests run without the @/ alias

// Previews (?puzzle=N, or any play before launch) are kept apart from real results.
import type { SliceMode } from "./modes";

export const storageKeyFor = (mode: SliceMode, preview: boolean) => (preview ? mode.previewKey : mode.key);
