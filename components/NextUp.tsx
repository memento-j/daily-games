"use client";

// What to do after sharing, on both games' results screens (developer's call, 2026-11-03,
// replacing a sideways carousel): the other game as one prominent card, then everything else
// as quieter rows stacked under it. Each game only says what's on offer; how it looks and
// what's counted live here, so the two screens can't drift apart.

import Link from "next/link";
import type { ReactNode } from "react";
import { track } from "@/lib/analytics";

export type NextUpItem = {
  /** Where it goes, for analytics: a game's name, "practice", "yesterday". */
  to: string;
  href: string;
  title: string;
  description?: string;
  icon: ReactNode;
  /** Its colours as the big card: in the look of the game it leads to. */
  tone?: string;
  /** Something this player hasn't tried yet: a small "New" beside the title. */
  isNew?: boolean;
  /** A plain link: a fresh page load, which starts a game's board cleanly. */
  fullLoad?: boolean;
};

const Arrow = ({ className }: { className: string }) => (
  <svg viewBox="0 0 20 20" className={`shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 ${className}`} aria-hidden="true">
    <path d="M4 10h11M11 5.5 15.5 10 11 14.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function ItemLink({ item, className, onClick, children }: { item: NextUpItem; className: string; onClick: () => void; children: ReactNode }) {
  const Tag = item.fullLoad ? "a" : Link;
  return (
    <Tag href={item.href} onClick={onClick} className={className}>
      {children}
    </Tag>
  );
}

/** "New", beside a way to play this player hasn't tried. */
export function NewTag() {
  return <span className="shrink-0 rounded-full bg-coral-soft px-1.5 py-0.5 text-[10px] leading-none font-bold text-coral-deep">New</span>;
}

export default function NextUp({
  from,
  mode,
  next,
  rows = [],
  above = 0,
}: {
  /** The game whose results these are. */
  from: "slice" | "downstream";
  /** Which of Slice's modes. */
  mode?: string;
  /** The other game, while it's still to play today. */
  next?: NextUpItem | null;
  /** The quieter choices under it. */
  rows?: NextUpItem[];
  /** Next steps already shown above this (practice's coral button), so `position` counts them. */
  above?: number;
}) {
  if (!next && rows.length === 0) return null;
  const clicked = (to: string, position: number) => () => track("next_game_clicked", { from, mode, to, position });
  const firstRow = above + (next ? 2 : 1);
  return (
    <div className="flex flex-col gap-2">
      {next && (
        <ItemLink item={next} onClick={clicked(next.to, above + 1)} className={`group flex items-center gap-3 rounded-2xl p-3 ring-1 transition-shadow ${next.tone ?? ""}`}>
          <span className="shrink-0">{next.icon}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              {next.title}
              {next.isNew && <NewTag />}
            </span>
            {next.description && <span className="block text-xs text-ink-soft">{next.description}</span>}
          </span>
          <Arrow className="size-4 text-ink-soft" />
        </ItemLink>
      )}
      {rows.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl ring-1 ring-line">
          {rows.map((row, i) => (
            <li key={row.to}>
              <ItemLink item={row} onClick={clicked(row.to, firstRow + i)} className="group flex min-h-11 items-center gap-2.5 px-3 py-2 transition-colors hover:bg-land">
                <span className="grid size-6 shrink-0 place-items-center [&>svg]:max-h-6 [&>svg]:max-w-6">{row.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[13px] leading-tight font-semibold">
                    <span className="truncate">{row.title.replace("Next: today's", "Today's")}</span>
                    {row.isNew && <NewTag />}
                  </span>
                  {row.description && <span className="block truncate text-xs leading-snug text-ink-faint">{row.description}</span>}
                </span>
                <Arrow className="size-3.5 text-ink-faint" />
              </ItemLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
