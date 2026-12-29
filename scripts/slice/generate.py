"""Slice puzzle pipeline.

Turns a country into what a Slice round needs: its outline on an equal-area map,
scaled to a 0..1000 box, and its population as ~1-3k weighted points.

Usage (from the repo root):
    python scripts/slice/generate.py validate              # the 10 test countries, with previews
    python scripts/slice/generate.py country NAME [NAME..]  # any country, with a preview
    python scripts/slice/generate.py generate [--days N]    # add the next 10 daily puzzles
    python scripts/slice/generate.py repopulate             # turn land rounds in existing files into population rounds
    python scripts/slice/generate.py refact                 # re-measure the fact line of every existing round
    python scripts/slice/generate.py recities               # add the hint's cities to every existing round
"""

# How it works, start to finish
# -----------------------------
# Files:
#   generate.py    this file: build a country, validate, previews, CLI
#   config.py      every path and tunable setting
#   countries.py   load Natural Earth, keep the mainland, equal-area projection
#   population.py  mask GHSL cells inside an outline, aggregate them to points
#   cuts.py        share on one side of a line, perfect cuts, how surprising a country is
#
# Folders (next to this file; gitignored):
#   ne_10m_admin_0_countries/                  Natural Earth 1:10m countries (public domain)
#   GHS_POP_E2025_GLOBE_R2023A_54009_1000_V1_0/  GHSL population 2025, 1 km, Mollweide (CC BY 4.0)
#   out/                                       preview PNGs from `validate` / `country`
#
# Writes public/data/slice/0001.json, 0002.json, ...: one file per day, the rounds in
# play order (see games/slice/types.ts for the format).
#
# Per country (build):
#   1. OUTLINE   Natural Earth's shape, minus far-off territories and specks (mainland).
#   2. PROJECT   Lambert Azimuthal Equal-Area centred on what's left: a straight line on
#                the flat outline then splits the real area fairly.
#   3. PEOPLE    Mask GHSL in its own projection (Mollweide) with the outline; every
#                populated 1 km cell becomes [x, y, people] in the country's projection.
#   4. POINTS    Sum the cells into a quadtree (~1-3k points): small squares where people
#                crowd, big ones over empty land; each point at its people's weighted centre.
#   5. BOX       Scale outline and points to fit 0..1000 (y down, as SVG draws), then
#                simplify the outline.
#
# Per batch (generate):
#   1. Read existing puzzle files: the last number, and which countries were used lately.
#   2. Each day, draw countries from the pool (big enough, not contested, not used in
#      the last COUNTRY_REUSE_DAYS), favouring populous ones and one per continent. The
#      each round draws from its familiarity tiers (DAY_TIERS: WELL_KNOWN, RECOGNISABLE,
#      the rest), so every day opens on a country players know.
#   3. Build them, order them by how far people and land disagree (easiest first), and
#      give each a round from DAY_ROUNDS.

from __future__ import annotations

import argparse
import json
import re
import time
from dataclasses import dataclass

import geopandas as gpd
import numpy as np
import rasterio
import shapely
from pyproj import Transformer
from shapely.geometry import MultiPolygon
from shapely.geometry import Point as ShapelyPoint
from shapely.ops import nearest_points

from config import (
    BOX, CITY_COAST_KM, CITY_NAME_FIXES, CONTESTED, HINT_CITIES, POPULATION_CRS, UCDB_GPKG, UCDB_LAYER, COUNTRY_REUSE_DAYS, WELL_KNOWN_REUSE_DAYS, PRACTICE_FILE, PRACTICE_REUSE_DAYS, DAY_ROUNDS, DEFAULT_DAYS, DISPLAY_NAMES, OUT_DIR, OUTLINE_DECIMALS,
    OUTLINE_SIMPLIFY, POOL_MIN_KM2, POOL_MIN_PEOPLE, POPULATION_TIF, POPULATION_TOLERANCE, PUZZLE_DIR,
    FRACTION_CLASSIC_GAP, FRACTION_DIR, FRACTION_FIRST_DAY, FRACTION_REUSE_DAYS, FRACTION_TARGETS,
    DAY_TIERS, EASY_DAYS, RECOGNISABLE, VALIDATION_COUNTRIES, WELL_KNOWN,
)
from countries import find, load_countries, mainland, parts, project
from cuts import people_share, perfect_cut, surprise
from population import aggregate, cells, people


@dataclass
class Country:
    id: str  # Natural Earth's ADMIN name, used to track reuse
    iso: str  # the ISO two-letter code (Natural Earth's ISO_A2_EH): the share text's flag
    name: str
    continent: str
    outline: MultiPolygon  # box units, y down, simplified
    points: np.ndarray  # rows of [x, y, people], box units
    cells: np.ndarray  # the raw 1 km cells, box units (for checking the points)
    population: float
    land_km2: float
    dense_pct: float  # the whole country's land that holds half its people, % (see dense_share)
    cities: list  # the hint: the HINT_CITIES biggest cities, [x, y] in box units (top_cities)
    city_names: list  # their names, labelled on the reveal once the round is settled
    grid_km: float  # the smallest quadtree square
    dropped: int
    dropped_area: float


def board(row, src):
    """A country's board: the kept parts (mainland), the map from its projection to the
    0..BOX box, and the simplified outline in box units. Shared by build and recities."""
    m = mainland(row.ADMIN, row.geometry, lambda part: people(src, part))

    # Fit the box: the longer side spans 0..BOX, the shorter is centred; y flips.
    minx, miny, maxx, maxy = m.projected.bounds
    scale = BOX / max(maxx - minx, maxy - miny)
    ox = (BOX - (maxx - minx) * scale) / 2
    oy = (BOX - (maxy - miny) * scale) / 2

    def to_box(xy: np.ndarray) -> np.ndarray:
        return np.column_stack([(xy[:, 0] - minx) * scale + ox, (maxy - xy[:, 1]) * scale + oy])

    outline = shapely.transform(m.projected, to_box)
    outline = outline.simplify(OUTLINE_SIMPLIFY, preserve_topology=True)
    outline = MultiPolygon([p for p in parts(outline) if not p.is_empty])
    outline = shapely.set_precision(outline, 10**-OUTLINE_DECIMALS)
    outline = MultiPolygon(parts(shapely.orient_polygons(outline)))
    return m, to_box, outline


def cities_of(row, m, to_box, outline) -> tuple[list, list]:
    to_crs = Transformer.from_crs("EPSG:4326", m.crs, always_xy=True)
    return top_cities(m.lonlat, outline, lambda lon, lat: to_box(np.array([to_crs.transform(lon, lat)]))[0])


def iso_of(row) -> str:
    """The country's ISO 3166-1 two-letter code (Natural Earth's ISO_A2_EH), for the share
    text's flag. Every country in the pool has one; -99 means none."""
    code = row.ISO_A2_EH
    if not re.fullmatch(r"[A-Z]{2}", code or ""):
        raise SystemExit(f"{row.ADMIN} has no two-letter country code in Natural Earth")
    return code


def build(countries, src, name: str) -> Country:
    row = find(countries, name)
    m, to_box, outline = board(row, src)
    c = cells(src, m.lonlat, m.crs)
    points, grid = aggregate(c)
    cities, city_names = cities_of(row, m, to_box, outline)
    return Country(
        id=row.ADMIN,
        iso=iso_of(row),
        name=row.NAME,
        continent=row.CONTINENT,
        outline=outline,
        points=np.column_stack([to_box(points[:, :2]), points[:, 2]]),
        cells=np.column_stack([to_box(c[:, :2]), c[:, 2]]),
        population=float(c[:, 2].sum()),
        land_km2=m.projected.area / 1e6,
        dense_pct=dense_share(src, row.geometry),
        cities=cities,
        city_names=city_names,
        grid_km=grid / 1000,
        dropped=m.dropped,
        dropped_area=m.dropped_area,
    )


def points_error(country: Country) -> float:
    """The worst gap, over the test angles, between the people the points put beyond a
    perfect half-cut and the people the raw 1 km cells put there (percentage points)."""
    worst = 0.0
    for angle, _ in surprise(country.outline, country.points):
        o = perfect_cut(country.outline, country.points, angle, 0.5, "people")
        worst = max(worst, abs(people_share(country.cells, angle, o) - 0.5))
    return worst * 100


def preview(country: Country) -> None:
    """out/<name>.png: outline, people, and the perfect half-cuts by people (solid) and
    by area (dashed) at the angle where they differ most."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    from cuts import normal

    fig, ax = plt.subplots(figsize=(8, 8))
    for p in parts(country.outline):
        ax.fill(*p.exterior.xy, facecolor="#f1ece4", zorder=1)
        ax.plot(*p.exterior.xy, color="#333", linewidth=0.6, zorder=3)
        for hole in p.interiors:
            ax.fill(*hole.xy, facecolor="white", zorder=1)
            ax.plot(*hole.xy, color="#333", linewidth=0.6, zorder=3)
    w = country.points[:, 2]
    ax.scatter(country.points[:, 0], country.points[:, 1], s=2 + 200 * w / w.max(), c="#e8505b",
               alpha=0.45, linewidths=0, zorder=2)
    angle, gap = max(surprise(country.outline, country.points), key=lambda s: s[1])
    for by, style in (("people", "-"), ("area", "--")):
        o = perfect_cut(country.outline, country.points, angle, 0.5, by)
        n = normal(angle)
        d = np.array([-n[1], n[0]]) * 1500
        a, b = n * o + d, n * o - d
        ax.plot([a[0], b[0]], [a[1], b[1]], style, color="#1d2a44", linewidth=1.6, label=f"half by {by}", zorder=4)
    ax.set_xlim(-20, BOX + 20)
    ax.set_ylim(BOX + 20, -20)  # y down, as the game draws it
    ax.set_aspect("equal")
    ax.axis("off")
    ax.legend(loc="lower left")
    ax.set_title(f"{country.name}: {country.population / 1e6:.1f}M people, {len(country.points)} points "
                 f"(squares down to {country.grid_km:.0f} km)\nangle {angle}°: an area half-cut leaves "
                 f"{50 + gap * 100:.1f}% of people on one side")
    OUT_DIR.mkdir(exist_ok=True)
    fig.savefig(OUT_DIR / f"{country.name.replace(' ', '_')}.png", dpi=110, bbox_inches="tight")
    plt.close(fig)


def report(country: Country, known: float | None) -> bool:
    s = [g for _, g in surprise(country.outline, country.points)]
    ok = True
    line = f"{country.name:<26} {country.population / 1e6:7.1f}M"
    if known:
        diff = country.population / known - 1
        ok = abs(diff) <= POPULATION_TOLERANCE
        line += f"  known {known / 1e6:6.1f}M {diff:+6.1%} {'ok  ' if ok else 'FAIL'}"
    rings = sum(1 + len(p.interiors) for p in parts(country.outline))
    verts = sum(len(p.exterior.coords) + sum(len(h.coords) for h in p.interiors) for p in parts(country.outline))
    line += (f"  {len(country.points):5d} pts >={country.grid_km:4.1f} km  points err {points_error(country):.2f}pp"
             f"  surprise avg {np.mean(s) * 100:4.1f} max {max(s) * 100:4.1f}pp"
             f"  {rings} rings/{verts} verts  dropped {country.dropped} parts ({country.dropped_area:.1%} area)")
    print(line, flush=True)
    return ok


def run(names: list[str], known: dict[str, float]) -> None:
    countries = load_countries()
    failed = 0
    with rasterio.open(POPULATION_TIF) as src:
        for name in names:
            t = time.time()
            country = build(countries, src, name)
            failed += not report(country, known.get(name))
            preview(country)
            print(f"{'':26} {time.time() - t:.0f} s, preview in {OUT_DIR.name}/", flush=True)
    if known:
        print(f"\n{len(names) - failed}/{len(names)} within {POPULATION_TOLERANCE:.0%} of the known population")


def display_name(country: Country) -> str:
    return DISPLAY_NAMES.get(country.name, country.name)


def possessive(name: str) -> str:
    return f"{name}'" if name.endswith("s") else f"{name}'s"


_centres = None


def urban_centres():
    """Every urban centre in the GHSL Urban Centre Database, with its 2025 population and
    its centre point (lon, lat). Read once."""
    global _centres
    if _centres is None:
        stats = gpd.read_file(UCDB_GPKG, layer=UCDB_LAYER, columns=["ID_UC_G0", "GC_UCN_MAI_2025", "GC_CNT_GAD_2025", "GC_POP_TOT_2025", "GC_UCM_CAP"], ignore_geometry=True)
        # The centres' "LON"/"LAT" fields are Mollweide metres, so use the point geometry.
        points = gpd.read_file(UCDB_GPKG, layer="UC_centroids", columns=["ID_UC_G0"]).to_crs("EPSG:4326")
        _centres = points.merge(stats, on="ID_UC_G0")
    return _centres


def top_cities(lonlat, outline, to_box) -> tuple[list, list]:
    """The hint: the country's HINT_CITIES most populous cities, as [x, y] box points,
    and their names (labelled on the reveal once a round is settled).

    Source: the GHSL Urban Centre Database 2025 (GHS-UCDB R2024A, European Commission
    JRC, CC BY 4.0). One definition of "city" for every country: an urban centre, the
    contiguous built-up cluster of dense 1 km cells (the UN's Degree of Urbanisation),
    with its 2025 population on the same GHSL grid as the puzzle. So a coastal city
    isn't undercounted and a suburb never stands in for its city (both happened with
    Natural Earth's places, tried first). Only centres on the board's own outline count
    (Honolulu isn't on the lower 48). A centre point that falls just off the simplified
    outline is moved onto it, just inside, so every dot sits on the country. Only the
    country's own centres: the database names each centre's country, read from the
    centres inside the outline, since the coastal margin reaches across borders too
    (Goma for Rwanda, N'Djamena for Cameroon). A name like "Colombo [Sri Jayawardenepura
    Kotte]" keeps its first part, for the label."""
    centres = urban_centres()
    inside = centres[centres.within(lonlat)]
    if inside.empty:
        return [], []
    country = inside.GC_CNT_GAD_2025.mode()[0]
    near = centres[(centres.GC_CNT_GAD_2025 == country) & centres.within(lonlat.buffer(CITY_COAST_KM / 111))]
    here = near.sort_values("GC_POP_TOT_2025", ascending=False).head(HINT_CITIES)
    inner = outline.buffer(-3)  # 3 box units inside the coast
    out = []
    for p in here.geometry:
        x, y = to_box(p.x, p.y)
        pt = ShapelyPoint(x, y)
        if not outline.contains(pt):
            pt = nearest_points(inner if not inner.is_empty else outline, pt)[0]
        out.append([round(pt.x, 1), round(pt.y, 1)])
    names = [str(n).split(" [")[0].strip() for n in here.GC_UCN_MAI_2025]
    return out, [CITY_NAME_FIXES.get(n, n) for n in names]


def dense_share(src: rasterio.DatasetReader, lonlat) -> float:
    """How much of a country's land holds half its people, in %: the most crowded 1 km
    cells (each 1 km2: GHSL's grid is equal-area), added up until they hold half the
    people, over the land's area. Measured on the WHOLE country, every island and
    territory (Alaska and Hawaii too), not the board's mainland: the sentence says "its
    land". Checked against a separate measurement on 2026-10-31."""
    c = np.unique(cells(src, lonlat, POPULATION_CRS), axis=0)  # a cell two parts touch counts once
    w = np.sort(c[:, 2])[::-1]
    cells_for_half = int(np.searchsorted(np.cumsum(w), w.sum() / 2)) + 1
    return 100 * cells_for_half / (project(lonlat, "EPSG:4326", POPULATION_CRS).area / 1e6)


def fact_text(name: str, pct: float) -> str:
    """'Half of Egypt's population lives in the most crowded 0.21% of its land.' "The
    most crowded": players read "lives on 0.21% of its land" as a piece one straight cut
    could take, which no line can (developer's call, 2026-10-31). Two significant figures,
    so a small share isn't rounded up to double itself (0.051% read "0.1%"); under 0.01%
    it says 0.01%, still true, as the most crowded 0.01% holds more than half."""
    amount = f"{max(pct, 0.01):.2g}%" if pct < 10 else f"{pct:.0f}%"
    return f"Half of {possessive(name)} population lives in the most crowded {amount} of its land."


def fact(country: Country) -> str:
    return fact_text(display_name(country), country.dense_pct)


def round_json(country: Country, mode: str, target: float) -> dict:
    rings = []
    for p in parts(country.outline):
        for ring in [p.exterior, *p.interiors]:
            rings.append([[round(x, OUTLINE_DECIMALS), round(y, OUTLINE_DECIMALS)] for x, y in ring.coords[:-1]])
    out = {
        "id": country.id,
        "iso": country.iso,
        "country": display_name(country),
        "mode": mode,
        "target": round(target, 6),
        "outline": rings,
        "population": int(round(country.population, -3)),
        "fact": fact(country),
        "cities": country.cities,
        "cityNames": country.city_names,
    }
    if mode == "population":
        out["points"] = [[int(round(x)), int(round(y)), int(round(w))] for x, y, w in country.points if round(w) > 0]
    return out


def pool(countries) -> list:
    """Every country that can be a puzzle (see POOL_* and CONTESTED in config.py)."""
    km2 = countries.to_crs("ESRI:54009").area / 1e6
    ok = (km2 >= POOL_MIN_KM2) & (countries.POP_EST >= POOL_MIN_PEOPLE) & ~countries.ADMIN.isin(CONTESTED)
    return list(countries[ok].itertuples())


def read_existing() -> tuple[int, dict[str, int]]:
    """The last puzzle number, and the last day each country was used."""
    last, used = 0, {}
    for f in sorted(PUZZLE_DIR.glob("[0-9][0-9][0-9][0-9].json")):
        puzzle = json.loads(f.read_text(encoding="utf-8"))
        last = max(last, puzzle["puzzle"])
        for r in puzzle["rounds"]:
            used[r["id"]] = puzzle["puzzle"]
    return last, used


def tier(admin: str) -> int:
    """How familiar a country is: 1 well known, 2 recognisable, 3 the rest (config.py)."""
    return 1 if admin in WELL_KNOWN else 2 if admin in RECOGNISABLE else 3


def practice_ids() -> set[str]:
    """The countries open for practice: the `id`s in games/slice/practice.ts."""
    return set(re.findall(r'id: "([^"]+)"', PRACTICE_FILE.read_text(encoding="utf-8")))


def pick_day(candidates: list, used: dict[str, int], day: int, rng: np.random.Generator) -> list:
    """One country per round, each from its DAY_TIERS (nearest tier if those are used
    up), populous ones more often, a new continent each time where possible."""
    practice = practice_ids()

    def gap(c) -> int:
        if c.ADMIN in practice:
            return PRACTICE_REUSE_DAYS
        return WELL_KNOWN_REUSE_DAYS if tier(c.ADMIN) == 1 else COUNTRY_REUSE_DAYS

    fresh = [c for c in candidates if day - used.get(c.ADMIN, -10**6) > gap(c)]
    if len(fresh) < len(DAY_ROUNDS):
        raise SystemExit(f"Day {day}: only {len(fresh)} countries unused in {COUNTRY_REUSE_DAYS} days; lower "
                         "COUNTRY_REUSE_DAYS or widen the pool")
    chosen, continents = [], set()
    for tiers in DAY_TIERS[: len(DAY_ROUNDS)]:
        if day <= EASY_DAYS:
            tiers = tuple(t for t in tiers if t < 3) or (2,)
        left = [c for c in fresh if c not in chosen]
        # The slot's own tiers, else the nearest ones that still have countries.
        for width in range(3):
            options = [c for c in left if any(abs(tier(c.ADMIN) - t) <= width for t in tiers)]
            if options:
                break
        options = [c for c in options if c.CONTINENT not in continents] or options
        weight = np.sqrt([c.POP_EST for c in options])
        pick = options[rng.choice(len(options), p=weight / weight.sum())]
        chosen.append(pick)
        continents.add(pick.CONTINENT)
    return chosen

def classic_rounds() -> tuple[dict[str, list[int]], dict[str, dict]]:
    """Every day each country is in Classic, and its latest round there."""
    days, rounds = {}, {}
    for f in sorted(PUZZLE_DIR.glob("[0-9][0-9][0-9][0-9].json")):
        puzzle = json.loads(f.read_text(encoding="utf-8"))
        for r in puzzle["rounds"]:
            days.setdefault(r["id"], []).append(puzzle["puzzle"])
            rounds[r["id"]] = r
    return days, rounds


def generate_fraction(days: int, seed: int | None) -> None:
    """The next Slice Fraction puzzles: one share all day (FRACTION_TARGETS in turn). Run it after
    `generate`, so it can keep clear of the countries Classic uses around the same day. A
    country's board is the same on every day, so it's taken from a Classic puzzle if there is one."""
    countries = load_countries()
    candidates = pool(countries)
    classic, boards = classic_rounds()
    FRACTION_DIR.mkdir(parents=True, exist_ok=True)
    last, used = 0, {}
    for f in sorted(FRACTION_DIR.glob("[0-9][0-9][0-9][0-9].json")):
        puzzle = json.loads(f.read_text(encoding="utf-8"))
        last = puzzle["puzzle"]
        used.update({r["id"]: last for r in puzzle["rounds"]})
    rng = np.random.default_rng(1000 + last if seed is None else seed)
    with rasterio.open(POPULATION_TIF) as src:
        for number in range(last + 1, last + days + 1):
            site_day = number + FRACTION_FIRST_DAY - 1
            target = FRACTION_TARGETS[(number - 1) % len(FRACTION_TARGETS)]
            free = [
                c for c in candidates
                if number - used.get(c.ADMIN, -10**6) > FRACTION_REUSE_DAYS
                and all(abs(site_day - d) > FRACTION_CLASSIC_GAP for d in classic.get(c.ADMIN, []))
            ]
            rounds = []
            for c in pick_day(free, {}, number, rng):
                r = boards.get(c.ADMIN) or round_json(build(countries, src, c.ADMIN), "population", target)
                rounds.append({**r, "mode": "population", "target": target})
                used[c.ADMIN] = number
            rounds.sort(key=lambda r: tier(r["id"]))  # most familiar first, as Classic
            path = FRACTION_DIR / f"{number:04d}.json"
            path.write_text(json.dumps({"puzzle": number, "rounds": rounds}, ensure_ascii=False, separators=(",", ":")),
                            encoding="utf-8")
            print(f"#{number:04d} (day {site_day}) {target:.2f}  " + ", ".join(r["country"] for r in rounds), flush=True)


def generate(days: int, seed: int | None) -> None:
    countries = load_countries()
    candidates = pool(countries)
    unknown = (WELL_KNOWN | RECOGNISABLE) - {c.ADMIN for c in candidates}
    if unknown:  # a typo, or a country that left the pool, would silently shrink a tier
        raise SystemExit(f"WELL_KNOWN / RECOGNISABLE names not in the pool: {sorted(unknown)}")
    last, used = read_existing()
    rng = np.random.default_rng(last if seed is None else seed)
    PUZZLE_DIR.mkdir(parents=True, exist_ok=True)
    print(f"{len(candidates)} countries in the pool; continuing after #{last}")
    with rasterio.open(POPULATION_TIF) as src:
        for day in range(last + 1, last + days + 1):
            picked = [build(countries, src, c.ADMIN) for c in pick_day(candidates, used, day, rng)]
            # Easiest first: the most familiar tier first, then how far an area half-cut
            # misses half the people, on average (players' intuition fails more).
            picked.sort(key=lambda c: (tier(c.id), np.mean([g for _, g in surprise(c.outline, c.points)])))
            rounds = []
            for country, (mode, target) in zip(picked, DAY_ROUNDS):
                if target == 0.1 and rng.random() < 0.5:
                    target = 0.9  # the same cut from the other side, worded the other way
                rounds.append(round_json(country, mode, target))
                used[country.id] = day
            path = PUZZLE_DIR / f"{day:04d}.json"
            path.write_text(json.dumps({"puzzle": day, "rounds": rounds}, ensure_ascii=False, separators=(",", ":")),
                            encoding="utf-8")
            summary = ", ".join(f"{r['country']} ({r['mode']} {r['target']:.2f})" for r in rounds)
            print(f"#{day:04d} {path.stat().st_size // 1024:4d} KB  {summary}", flush=True)


def repopulate() -> None:
    """Rewrites every land (area) round in the existing puzzle files as a half-the-
    population round of the same country. Everything else in the files is untouched."""
    countries = load_countries()
    with rasterio.open(POPULATION_TIF) as src:
        for path in sorted(PUZZLE_DIR.glob("[0-9][0-9][0-9][0-9].json")):
            puzzle = json.loads(path.read_text(encoding="utf-8"))
            changed = []
            for i, r in enumerate(puzzle["rounds"]):
                if r["mode"] != "area":
                    continue
                puzzle["rounds"][i] = round_json(build(countries, src, r["id"]), "population", 1 / 2)
                changed.append(r["country"])
            if changed:
                path.write_text(json.dumps(puzzle, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
                print(f"#{puzzle['puzzle']:04d} {path.stat().st_size // 1024:4d} KB  {', '.join(changed)} -> half the population",
                      flush=True)


def recities() -> None:
    """Adds the hint's cities and their names (top_cities) to every round in the existing
    puzzle files; nothing else changes. Remakes each country's board (not its people
    points) for exact positions."""
    countries = load_countries()
    built: dict[str, tuple[list, list]] = {}
    with rasterio.open(POPULATION_TIF) as src:
        for path in sorted(PUZZLE_DIR.glob("[0-9][0-9][0-9][0-9].json")):
            puzzle = json.loads(path.read_text(encoding="utf-8"))
            names = []
            for r in puzzle["rounds"]:
                if r["id"] not in built:
                    row = find(countries, r["id"])
                    built[r["id"]] = cities_of(row, *board(row, src))
                    print(f"  {r['country']}: {', '.join(built[r['id']][1])}", flush=True)
                r["cities"], r["cityNames"] = built[r["id"]]
                names.append(r["country"])
            path.write_text(json.dumps(puzzle, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            print(f"#{puzzle['puzzle']:04d}  {', '.join(names)}", flush=True)


def codes() -> None:
    """Adds `iso`, each round's two-letter country code, to every round in the existing
    puzzle files; nothing else changes."""
    countries = load_countries()
    for path in sorted(PUZZLE_DIR.glob("[0-9][0-9][0-9][0-9].json")):
        puzzle = json.loads(path.read_text(encoding="utf-8"))
        # Rebuilt in order, so `iso` sits after `id` as `round_json` writes it.
        puzzle["rounds"] = [
            {"id": r["id"], "iso": iso_of(find(countries, r["id"])), **{k: v for k, v in r.items() if k not in ("id", "iso")}}
            for r in puzzle["rounds"]
        ]
        path.write_text(json.dumps(puzzle, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"#{puzzle['puzzle']:04d}  " + ", ".join(f"{r['iso']} {r['country']}" for r in puzzle["rounds"]), flush=True)


def refact() -> None:
    """Re-measures the fact line of every round in the existing puzzle files (dense_share);
    everything else in the files is untouched."""
    countries = load_countries()
    measured: dict[str, float] = {}
    with rasterio.open(POPULATION_TIF) as src:
        for path in sorted(PUZZLE_DIR.glob("[0-9][0-9][0-9][0-9].json")):
            puzzle = json.loads(path.read_text(encoding="utf-8"))
            changed = []
            for r in puzzle["rounds"]:
                if r["id"] not in measured:
                    measured[r["id"]] = dense_share(src, find(countries, r["id"]).geometry)
                new = fact_text(r["country"], measured[r["id"]])
                if new != r["fact"]:
                    changed.append(f"{r['country']}: {re.search(r'on (.*) of', r['fact'])[1]} -> {re.search(r'on (.*) of', new)[1]}")
                    r["fact"] = new
            if changed:
                path.write_text(json.dumps(puzzle, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            print(f"#{puzzle['puzzle']:04d}  " + ("; ".join(changed) or "unchanged"), flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("validate", help="build the 10 test countries, check populations, write previews")
    c = sub.add_parser("country", help="build countries by name and write previews")
    c.add_argument("names", nargs="+")
    g = sub.add_parser("generate", help="write the next batch of daily puzzles to public/data/slice/")
    g.add_argument("--days", type=int, default=DEFAULT_DAYS)
    g.add_argument("--seed", type=int, default=None, help="default: the last puzzle number (repeatable runs)")
    g.add_argument("--fraction", action="store_true", help="Slice Fraction puzzles instead (public/data/slice-fraction/); run after Classic's")
    sub.add_parser("repopulate", help="turn the land rounds of existing puzzles into half-the-population rounds")
    sub.add_parser("refact", help="re-measure the fact line of every round in the existing puzzles")
    sub.add_parser("recities", help="add the hint's three biggest cities to every round in the existing puzzles")
    sub.add_parser("codes", help="add each round's two-letter country code (iso) to the existing puzzles")
    args = parser.parse_args()
    if args.cmd == "validate":
        run(list(VALIDATION_COUNTRIES), VALIDATION_COUNTRIES)
    elif args.cmd == "generate":
        (generate_fraction if args.fraction else generate)(args.days, args.seed)
    elif args.cmd == "repopulate":
        repopulate()
    elif args.cmd == "refact":
        refact()
    elif args.cmd == "recities":
        recities()
    elif args.cmd == "codes":
        codes()
    else:
        run(args.names, {})


if __name__ == "__main__":
    main()
