// Slice (/slice): the game itself, straight away (one click less; developer's call,
// 2026-10-18). A Server Component: the how-to-play text below is static HTML; the
// game is a Client Component that takes over in the browser.

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import JsonLd from "@/components/JsonLd";
import Loading from "@/components/Loading";
import SiteFooter from "@/components/SiteFooter";
import { gameJsonLd, pageMetadata } from "@/lib/seo";
import { PRACTICE } from "@/games/slice/practice";
import WhenOpen from "@/components/WhenOpen";
import SliceGame from "./SliceGame";

const DESCRIPTION =
  "A daily geography puzzle: draw one straight line across a real country to split its population exactly in half. Four countries a day, free.";

export const metadata: Metadata = pageMetadata({ title: "Slice: split a country's population in half", description: DESCRIPTION, path: "/slice/" });

export default function SlicePage() {
  return (
    <>
      <JsonLd data={gameJsonLd({ name: "Slice", description: DESCRIPTION, path: "/slice/" })} />
      {/* SliceGame reads ?puzzle=N with useSearchParams, which in a static export must
          sit inside a Suspense boundary. The build can't know the address, so the HTML
          holds this fallback until the browser renders the game: the shared loading
          state, full screen in the board's colour (an empty fallback let the how-to-play
          text below flash up first). */}
      <Suspense fallback={<Loading label="Laying out today's countries…" className="h-svh bg-mat" />}>
        <SliceGame />
      </Suspense>
      <section className="font-sans bg-land px-4 pb-12 text-ink">
        <div className="mx-auto max-w-[560px] pt-8">
          <h2 className="font-display text-xl font-semibold">How to play Slice</h2>
          <p className="mt-2 leading-relaxed text-ink-soft">
            Slice is a free daily geography puzzle about where people really live. It looks like a test of shapes, but most
            countries&apos; populations crowd into a small part of their land, so the obvious cut is often far off.
          </p>
          <p className="mt-2 leading-relaxed text-ink-soft">
            Every day you get four real countries and one goal for each: cut its population exactly in half. You get one straight line to do it, and a second try if you want it.
          </p>
          <ol className="mt-4 flex flex-col gap-3">
            {[
              [
                "Read the goal.",
                "Split the population in half. Think about where the population lives, not how big the country looks: it crowds into cities, coasts and river valleys, so the line that splits the shape in half rarely splits the population in half.",
              ],
              [
                "Draw your line.",
                "Drag across the country, from one side to the other. Drag either end to adjust the angle and position, then press Slice. Only one of the two pieces needs to match the goal: whichever is closer counts. Stuck? Press Hint to mark the country's three biggest cities with dots (urban areas by 2025 population, from the EU's GHSL Urban Centre Database). It costs no points; your shared score just shows a 💡 for that round. Once a round is over, the three cities are named on the board.",
              ],
              [
                "See how close you got.",
                "The country splits along your line and the population rises in columns, so you can see where everyone actually lives. Each cut scores out of 100, halving for every 8 percentage points you're off: 1 point off scores 92, 8 off scores 50, 20 off still scores 18. Cutting off 47.7% instead of 50%, for example, is 2.3 points off, so 82. Not happy? Slice again once: your better cut counts. When you're done with a country, you see a perfect cut at your angle (every angle has one). The chips above the board show or hide it, along with the biggest cities.",
              ],
              [
                "See where others cut.",
                "Once your round is over, thin lines show where other players cut the same country at a similar angle to yours: cut north to south, and you see other north to south cuts. A key above the map says which line is yours, and the result says how many of those cuts yours was closer than. Press Similar cuts by others to see them again: the population columns sink away, so the lines and the cities are easy to see.",
              ],
              ["Share your score.", "After four rounds you have a score out of 400. Share it, with each round's score, to compare with friends. It never gives away the answers."],
            ].map(([title, text], i) => (
              <li key={title} className="flex gap-3">
                <span className="font-display grid size-7 shrink-0 place-items-center rounded-full bg-coral-soft text-sm font-semibold text-coral-deep">
                  {i + 1}
                </span>
                <p className="leading-relaxed text-ink-soft">
                  <span className="font-semibold text-ink">{title}</span> {text}
                </p>
              </li>
            ))}
          </ol>
          <WhenOpen mode="fraction">
            <h2 className="font-display mt-8 text-xl font-semibold">Slice Fraction</h2>
            <p className="mt-2 leading-relaxed text-ink-soft">
              The same game with a different goal each day: cut off a quarter, a third, three quarters or 10% of each country&apos;s population. Pick Fraction above the board to play its four
              countries. It has its own puzzle numbers and scores, and finishing it counts for your daily streak like any other puzzle.
            </p>
            <p className="mt-2 leading-relaxed text-ink-soft">
              Scoring is the same as Classic, except on 10% days, when a cut&apos;s score halves for every 5 points off instead of 8: 1 point off scores 87, 3 off 66 and 8 off 33.
            </p>
          </WhenOpen>
          <WhenOpen mode="circle">
            <h2 className="font-display mt-8 text-xl font-semibold">Ripple</h2>
            <p className="mt-2 leading-relaxed text-ink-soft">
              The goal: fit half of a country&apos;s population in the smallest circle you can. There are two countries a day, and you tap instead of cutting. Lock in a spot and a circle grows from it by itself, then stops once it holds half of the population. Only people in that country
              count, even where the circle crosses a border or the sea. Tap where lots of people live close together and it stays small; tap somewhere empty and it has to grow huge.
            </p>
            <p className="mt-2 leading-relaxed text-ink-soft">
              Your score is how wide the smallest possible circle is next to yours: the same size scores 100, and twice as wide scores 50. Not happy? Tap again once in each country: your better circle counts, for a score out of 200 over the day.
              Then the smallest circle appears in gold, and small dots show where other players tapped.
            </p>
          </WhenOpen>
          <h2 className="font-display mt-8 text-xl font-semibold">Practice on past countries</h2>
          <p className="mt-2 leading-relaxed text-ink-soft">
            Want more than four a day? Practice on a country from an earlier puzzle. It plays just like a daily round, and it never touches your score, streak or stats.
            Curious where everyone lives first? <Link href="/countries/" className="font-semibold text-coral-deep underline decoration-coral/40 underline-offset-[3px]">See the country maps</Link>.
          </p>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {PRACTICE.map((c) => (
              <li key={c.slug}>
                <a
                  href={`/slice/?country=${c.slug}`}
                  className="block rounded-full bg-card px-3 py-1.5 text-sm font-semibold ring-1 ring-ink/15 transition-shadow hover:ring-coral-deep/60"
                >
                  Split {c.name}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs text-ink-faint">
            Population: GHSL GHS-POP 2025 (European Commission, JRC), CC BY 4.0. Cities: GHSL Urban Centre Database 2025 (European Commission, JRC), CC BY 4.0. Borders: Natural Earth. <a href="/about/#credits" className="underline underline-offset-2 hover:text-ink">Full credits</a>
          </p>
          <SiteFooter className="mt-10" game="slice" />
        </div>
      </section>
    </>
  );
}
