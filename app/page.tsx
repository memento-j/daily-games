import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import SupportLink from "@/components/SupportLink";
import { pageMetadata, siteJsonLd } from "@/lib/seo";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import { countryPages } from "./countries/data";
import DownstreamStatus from "./DownstreamStatus";
import { DownstreamYesterday, SliceYesterday } from "./HomeYesterday";
import { HomePeeker, TodayProgress } from "./HomeToday";
import WhenOpen from "@/components/WhenOpen";
import CircleStatus, { CircleNewTag } from "./CircleStatus";
import FractionStatus, { FractionNewTag } from "./FractionStatus";
import SliceStatus from "./SliceStatus";
import Reveal from "./Reveal";
import HeroGround from "./HeroGround";
import HomeNav from "./HomeNav";
import { TileArt } from "./HeroTiles";
import TodayDate from "./TodayDate";

// The homepage (redesigned 2026-12-06 with the taste-skill's layout rules, in Tailwind):
//   1. Today's games: the headline, then a tile per game with today's status, so a new
//      game is one more tile. 2. Slice and 3. Downstream: the game on a laptop and a phone.
//   4. Questions. 5. The closing footer.
// The header is a floating capsule (HomeNav.tsx), and a dotted globe rises behind the hero
// (HeroGround.tsx); both picked by the developer on 2026-12-07.
//
// Motion (CSS in globals.css, "homepage motion"): the hero arrives once on load
// (.home-rise, the headline word by word), blocks below it ease in as they scroll into
// view (Reveal), cards lift and their pictures zoom under the pointer, the phones float
// and the Peeker blinks and follows the mouse. None of it touches the page before React
// has loaded it, and reduced motion turns it all off.

export const metadata: Metadata = {
  ...pageMetadata({
    title: `${SITE_NAME}: free daily geography puzzles · Slice & Downstream`,
    absoluteTitle: true,
    description: SITE_DESCRIPTION,
    path: "/",
  }),
  // The kit's checker reads the page's kind from these.
  other: { "site-kind": "gaming", "page-type": "software" },
};

// The button's coral (a shade darker in dark mode, so white text on it stays 4.5:1), the
// closing footer's own dark ground, and smooth scrolling for the nav's section links.
const PAGE_CSS = `
:root {
  --action: var(--color-coral-strong);
  --inv-bg: #121a2b; --inv-ink: #eef0ec; --inv-muted: #a3aab6; --inv-line: rgb(238 240 236 / .14);
}
:root[data-theme="dark"] { --action: #cf3640; --inv-bg: #090d12; }
/* The nav's section links glide to their section, stopping just under the fixed header
   (a floating capsule, HomeNav.tsx). In this page's own <style>, so it leaves with the page. */
html { scroll-padding-top: 72px; }
@media (min-width: 1024px) { html { scroll-padding-top: 88px; } }
@media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }
`;

// One column for every section: 1280 wide, 80 px in from the edges on a desktop
// (48 on a tablet, 24 on a phone), the same left and right lines all the way down.
const WRAP = "wrap mx-auto w-[min(100%-3rem,1280px)] sm:w-[min(100%-8rem,1280px)] lg:w-[min(100%-10rem,1280px)]";
// A section is as tall as what it holds (developer's call, 2026-12-06: the skill's one-screen
// sections left too much empty space), with the same padding above and below everywhere.
const SECTION = "relative py-14 sm:py-16 lg:py-20";
const H2 = "font-display text-[clamp(30px,1.72vw+23.3px,48px)] leading-[1.08] font-medium tracking-[-0.035em] text-balance";
const LEAD = "text-lg leading-relaxed text-ink-soft lg:text-xl";
const PRIMARY =
  "btn group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[var(--action)] px-6 text-base font-semibold whitespace-nowrap text-white shadow-[0_10px_24px_-12px_rgb(192_48_58/0.7)] transition-[translate,scale,filter,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:brightness-110 hover:shadow-[0_16px_30px_-12px_rgb(192_48_58/0.75)] active:translate-y-0 active:scale-[0.97] max-sm:w-full";
const LINK = "link group inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline decoration-ink/25 underline-offset-4 transition-[text-decoration-color] hover:decoration-ink";
const FRAME = "relative min-h-0 overflow-hidden rounded-[24px]";

const ARROW = (
  <svg className="size-3 overflow-visible transition-[translate] duration-200 ease-out group-hover:translate-x-1" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path className="m-arrow__stem" d="M1 6h8" />
    <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
  </svg>
);

const Dot = () => <span className="text-coral">.</span>;

const PLAY = "Play today's puzzles";

export default function Home() {
  const countries = countryPages().slice(0, 4);
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PAGE_CSS }} />
      <JsonLd data={siteJsonLd(SITE_DESCRIPTION)} />

      <HomeNav />

      <main id="top">
        {/* 1. TODAY: the hero, centred: the Peeker over today's date, the headline, the line and
            the button, then today's games. It arrives once on load, piece by piece (--d). */}
        <section className="hero relative isolate pt-24 pb-10 sm:pt-28 lg:pt-32 lg:pb-12" aria-labelledby="hero-h">
          <HeroGround />
          <div className={`${WRAP} relative z-[1]`}>
            <div className="hero-text flex flex-col items-center text-center">
              {/* The Peeker looks over today's date at the page, its eyes following the mouse. */}
              <div className="home-rise flex flex-col items-center">
                <span className="relative z-0 -mb-[21px] block" aria-hidden="true">
                  <HomePeeker size="size-14" horizon={false} />
                </span>
                <div className="relative z-10 flex min-h-8 flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-full border border-line bg-card px-4 py-1.5">
                  <TodayDate />
                  <TodayProgress />
                </div>
              </div>
              <h1
                id="hero-h"
                className="font-display mx-auto mt-5 max-w-[13ch] text-[clamp(44px,6.4vw,104px)] leading-none font-medium tracking-[-0.045em] text-balance lg:mt-6"
              >
                {["Free", "daily", "geography", "puzzles"].map((word, i) => (
                  <span key={word}>
                    <span className="home-word">
                      <span style={{ "--d": `${120 + i * 70}ms` } as React.CSSProperties}>
                        {word}
                        {i === 3 && <Dot />}
                      </span>
                    </span>
                    {i < 3 && " "}
                  </span>
                ))}
              </h1>
              <p className={`${LEAD} home-rise mt-4 max-w-[46ch] lg:mt-5`} style={{ "--d": "420ms" } as React.CSSProperties}>
                A new puzzle in each game at midnight, the same for everyone. 2 to 5 minutes a game, no sign-up.
              </p>
              <div className="home-rise mt-6 w-full sm:w-auto lg:mt-7" style={{ "--d": "500ms" } as React.CSSProperties}>
                <a className={PRIMARY} href="/slice/">
                  {PLAY}
                  {ARROW}
                </a>
              </div>

              {/* Two by two everywhere, the newest game first (developer's call, 2026-12-29). */}
              <ul className="mt-10 grid w-full grid-cols-2 gap-3 text-left sm:gap-4 lg:mt-14 lg:gap-6">
                <GameTile
                  href="/slice/?mode=circle"
                  name="Ripple"
                  tag={<CircleNewTag />}
                  game="circle"
                  alt="A Ripple board: France with a coral circle around half its population, and the smallest such circle in gold"
                  ground="bg-mat"
                  status={<CircleStatus />}
                  peek="home-card-slice"
                  delay={600}
                />
                <GameTile
                  href="/slice/"
                  name="Slice"
                  game="slice"
                  alt="A Slice board: Australia cut in two, most of its population on the south-east piece"
                  ground="bg-mat"
                  status={<SliceStatus />}
                  peek="home-card-slice"
                  delay={690}
                />
                <GameTile
                  href="/slice/?mode=fraction"
                  name="Slice Fraction"
                  tag={<FractionNewTag />}
                  game="fraction"
                  alt="A Slice Fraction board: Japan cut so its south-west holds a quarter of the population"
                  ground="bg-mat"
                  status={<FractionStatus />}
                  peek="home-card-slice"
                  delay={780}
                />
                <GameTile
                  href="/downstream/"
                  name="Downstream"
                  game="downstream"
                  alt="A Downstream map: rain in eastern Australia flows 2,039 km to the Great Australian Bight"
                  ground="bg-sea"
                  status={<DownstreamStatus />}
                  peek="home-card-downstream"
                  delay={870}
                />
              </ul>
            </div>
          </div>
        </section>

        {/* 2. SLICE: a heading row, then the game on a laptop and a phone, side by side. */}
        <GameSection
          id="slice"
          name="Slice"
          tagline="One line through a real country."
          lead="Cut it so each side holds half the population. People crowd along coasts and rivers, so the cut you'd make by eye is often far off."
          facts={[
            ["Each day", "4 countries"],
            ["Each country", "2 tries"],
            ["Best day", "400 points"],
          ]}
          href="/slice/"
          yesterday={
            <>
              <WhenOpen mode="fraction">
                <a className={LINK} href="/slice/?mode=fraction">
                  Play Slice Fraction
                  {ARROW}
                </a>
              </WhenOpen>
              <WhenOpen mode="circle">
                <a className={LINK} href="/slice/?mode=circle">
                  Play Ripple
                  {ARROW}
                </a>
              </WhenOpen>
              <SliceYesterday />
            </>
          }
          ground="bg-mat"
          desktop="/home/slice-desktop.webp"
          phone="/home/slice-phone.webp"
          label="Slice on a laptop and a phone: Australia split by population, with a perfect cut shown"
        />

        {/* 3. DOWNSTREAM: the same layout as Slice. */}
        <GameSection
          id="downstream"
          name="Downstream"
          tagline="Where does the rain end up?"
          lead="Watch the water flow and call the sea as early as you dare. The nearest sea is often the wrong answer."
          facts={[
            ["Each day", "5 drops"],
            ["Each drop", "4 seas"],
            ["Best day", "20 points"],
          ]}
          href="/downstream/"
          yesterday={<DownstreamYesterday />}
          ground="bg-sea"
          desktop="/home/downstream-desktop.webp"
          phone="/home/downstream-phone.webp"
          label="Downstream on a laptop and a phone: a raindrop's route across eastern Australia to the Great Australian Bight"
        />

        {/* 4. QUESTIONS: centred, every answer open. */}
        <section className={SECTION} id="questions" aria-labelledby="questions-h">
          <div className={`${WRAP} flex flex-col items-center`}>
            <h2 id="questions-h" className={`${H2} text-center`}>
              Questions
            </h2>
            <p className={`${LEAD} mt-4 text-center`}>
              Something else?{" "}
              <a className={LINK} href="/contact/">
                Write to us
              </a>
            </p>
            <Reveal className="mt-6 w-full max-w-[760px] sm:mt-10 lg:mt-12">
            <dl>
              {[
                ["When do new puzzles come out?", "At midnight where you are. Everyone gets the same puzzle, so you can compare scores."],
                ["Does it cost anything?", "No. Both games are free and need no account."],
                ["How does the streak work?", "Finish any of the day's puzzles to count the day. Every 7 days played earns a freeze, up to 2, which covers a missed day."],
                ["Missed yesterday?", "Yesterday's puzzle stays open for one more day. Playing it late doesn't change your streak."],
                ["Do I need an app?", "No. Both games run in the browser on a phone, a tablet or a computer."],
              ].map(([q, a], i) => (
                <div key={q} style={{ "--i": i } as React.CSSProperties} className={`reveal-item border-b border-line py-3.5 first:pt-0 sm:py-7 lg:py-5 ${i === 4 ? "sm:[@media(max-height:820px)]:hidden" : ""}`}>
                  <dt className="text-lg font-semibold lg:text-xl">{q}</dt>
                  <dd className="mt-2 text-base leading-relaxed text-ink-soft lg:text-lg">{a}</dd>
                </div>
              ))}
            </dl>
            </Reveal>
          </div>
        </section>
      </main>

      {/* 5. THE CLOSE AND THE FOOTER, one screen on a dark ground; the close centred. */}
      <footer
        className="closing relative bg-[var(--inv-bg)] pt-16 pb-10 text-[var(--inv-ink)] sm:pt-20 lg:pt-24 lg:pb-12"
        id="contact"
        aria-labelledby="close-h"
      >
        <div className={WRAP}>
          {/* Row 1: the close, the call to play and the name set large. */}
          {/* The close eases in as it scrolls into view, then the name rises letter by letter. */}
          <Reveal className="closing__cta flex flex-col items-center text-center">
            <h2 id="close-h" className={`${H2} reveal-item`} style={{ "--i": 0 } as React.CSSProperties}>
              Today&apos;s puzzles are ready
            </h2>
            <p className="reveal-item mt-4 text-lg text-[var(--inv-muted)] lg:text-xl" style={{ "--i": 1 } as React.CSSProperties}>
              New ones every midnight, your time.
            </p>
            <div className="reveal-item mt-7 w-full sm:w-auto" style={{ "--i": 2 } as React.CSSProperties}>
              <a className={PRIMARY} href="/slice/">
                {PLAY}
                {ARROW}
              </a>
            </div>
            <p
              className="font-display mt-10 mb-8 text-[clamp(72px,22vw,240px)] leading-[0.86] font-medium tracking-[-0.05em] sm:mt-14 sm:mb-10 sm:text-[clamp(96px,14vw,240px)] lg:text-[clamp(120px,15vw,240px)]"
              aria-hidden="true"
            >
              {[...SITE_NAME, "."].map((ch, i) => (
                <span key={i} className={`reveal-item inline-block ${ch === "." ? "text-coral" : ""}`} style={{ "--i": 3 + i * 0.6 } as React.CSSProperties}>
                  {ch}
                </span>
              ))}
            </p>
          </Reveal>
          {/* Row 2: the links and the legal line, on the same twelve columns. */}
          <div className="closing__links border-t border-[var(--inv-line)] pt-6 text-[15px] lg:pt-8">
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 lg:grid-cols-12 lg:gap-x-6">
              <p className="text-[var(--inv-muted)] max-lg:hidden lg:col-span-4">Small daily geography puzzles, free to play.</p>
              <FooterCol title="Games" links={[["/slice/", "Slice"], ["/downstream/", "Downstream"]]} />
              <FooterCol title="Countries" links={[...countries.slice(0, 3).map((c) => [c.path, c.country.name] as [string, string]), ["/countries/", "All countries"]]} />
              <FooterCol title="Pondo" links={[["/about/", "About"], ["/contact/", "Contact"], ["/privacy/", "Privacy"]]} />
              <div className="flex flex-col gap-3 lg:col-span-2">
                <h3 className="text-sm text-[var(--inv-muted)]">Support</h3>
                <SupportLink location="footer" />
              </div>
            </div>
            <div className="mt-6 grid gap-2 text-sm text-[var(--inv-muted)] lg:mt-8 lg:grid-cols-12 lg:gap-6">
              <span className="lg:col-span-4">&copy; 2026 {SITE_NAME}</span>
              <a className="underline-offset-4 hover:text-[var(--inv-ink)] hover:underline lg:col-span-8" href="/about/#credits">
                Map data: OpenStreetMap, OpenFreeMap. Population data: GHSL.
              </a>
            </div>
          </div>
        </div>
      </footer>

    </>
  );
}

/** One of today's games: its picture, its name and line, and today's status. A linked card (it lifts on hover). */
function GameTile(props: { href: string; name: string; tag?: React.ReactNode; game: "slice" | "downstream" | "fraction" | "circle"; alt: string; ground: string; status: React.ReactNode; peek: string; delay: number }) {
  return (
    <li className="home-rise" style={{ "--d": `${props.delay}ms` } as React.CSSProperties}>
      <a
        href={props.href}
        className={`card home-card ${props.peek} group relative flex h-full flex-col overflow-hidden rounded-[24px] border border-line bg-card transition-[translate,box-shadow] duration-300 ease-out hover:-translate-y-1.5 hover:shadow-card`}
      >
        <span className={`relative block aspect-[4/3] overflow-hidden ${props.ground} sm:aspect-[16/9] lg:aspect-[2/1]`}>
          <TileArt game={props.game} alt={props.alt} />
        </span>
        <span className="flex flex-col gap-1 px-4 py-3 max-[359px]:px-3 sm:gap-1.5 sm:px-5 sm:py-4">
          <span className="font-display text-xl leading-none font-medium tracking-[-0.03em] max-[359px]:text-lg sm:text-2xl">
            {props.name}
            <Dot />
            {props.tag}
          </span>
          {props.status}
        </span>
      </a>
    </li>
  );
}

/** Three short facts in a row. */
function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-3 gap-4 pt-2">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-col gap-1">
          <dt className="text-sm text-ink-faint">{label}</dt>
          <dd className="font-display text-xl font-medium tracking-[-0.02em] whitespace-nowrap lg:text-lg xl:text-2xl">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One game's screen: a heading row (the name, its line and what a day holds on the left, three
 * facts and the way in on the right), then the game on a laptop and a phone, side by side and
 * overlapping, in a landscape frame of the game's own colour. Every game uses the same one.
 */
function GameSection(props: {
  id: string;
  name: string;
  tagline: string;
  lead: string;
  facts: [string, string][];
  href: string;
  yesterday: React.ReactNode;
  ground: string;
  desktop: string;
  phone: string;
  label: string;
}) {
  const shadow = "shadow-[0_24px_60px_-24px_rgb(18_26_43/0.45)]";
  const order = (i: number) => ({ "--i": i }) as React.CSSProperties;
  return (
    <section className={SECTION} id={props.id} aria-labelledby={`${props.id}-h`}>
      <div className={`${WRAP} flex flex-col gap-8 lg:gap-12`}>
        <Reveal className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div className="reveal-item flex flex-col gap-5 lg:col-span-7" style={order(0)}>
            <h2 id={`${props.id}-h`} className={H2}>
              {props.name}
              <Dot /> <span className="text-ink-faint">{props.tagline}</span>
            </h2>
            <p className={`${LEAD} max-w-[52ch]`}>{props.lead}</p>
          </div>
          <div className="reveal-item flex flex-col gap-4 lg:col-span-5" style={order(1)}>
            <Facts items={props.facts} />
            <div className="flex flex-col items-start gap-1">
              <a className={LINK} href={props.href}>
                Play {props.name}
                {ARROW}
              </a>
              {props.yesterday}
            </div>
          </div>
        </Reveal>
        {/* The frame eases in, then the laptop slides in from the left and the phone rises after it (and then floats). */}
        <Reveal
          className={`${FRAME} ${props.ground} reveal-item group flex aspect-[4/3] items-center justify-center px-[4%] sm:aspect-[16/10] lg:aspect-[2/1]`}
          style={order(0)}
          role="img"
          aria-label={props.label}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={props.desktop}
            alt=""
            width={1600}
            height={1000}
            loading="lazy"
            style={order(2)}
            className={`reveal-item reveal-from-left aspect-[16/10] shrink-0 rounded-xl object-cover ring-1 ring-ink/10 max-sm:h-auto max-sm:w-[70%] sm:h-[78%] sm:w-auto lg:h-[82%] ${shadow}`}
          />
          <span className="reveal-item reveal-from-below relative -ml-[6%] block h-[78%] shrink-0 sm:h-[86%] lg:h-[90%]" style={order(4)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={props.phone}
              alt=""
              width={600}
              height={1298}
              loading="lazy"
              className={`home-float aspect-[600/1298] h-full w-auto rounded-[22px] border-[5px] border-[#121a2b] object-cover ${shadow}`}
            />
          </span>
        </Reveal>
      </div>
    </section>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div className="flex flex-col gap-3 lg:col-span-2">
      <h3 className="text-sm text-[var(--inv-muted)]">{title}</h3>
      <ul className="flex flex-col gap-2">
        {links.map(([href, label]) => (
          <li key={href}>
            <a className="underline-offset-4 hover:underline" href={href}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
