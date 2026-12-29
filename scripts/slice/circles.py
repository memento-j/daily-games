"""Ripple's puzzles: two countries a day, and the smallest circle that holds half its people.

python circles.py screen            build and test every well-known and recognisable country (out/circle_pool.json)
python circles.py generate --days N  write the next N puzzles to public/data/slice-circle/ (run after generate.py's);
                                    days already written with one country get their second (--days 0: only that)

The player taps one point and a circle grows from it until it holds half the country's people (nobody
outside the country counts, and it may spill over borders and the sea). The score is the smallest
circle's width over theirs (developer's call, 2026-12-28: by width, which is kinder than by area).

DISTANCES. The board is an equal-area azimuthal map, so a board point turns straight back into a
direction from the Earth's centre: `geo` in the puzzle file is where the map's own centre sits on the
board and how many km one board unit is. games/slice/circle.ts does the same sums, on the same rounded
points, so the best circle here is the best in the game too (a test compares the two).

THE SMALLEST CIRCLE is certain, not just the best of a grid: moving the centre by d km can't change the
radius by more than d, so a square whose centre needs r km can't hold anything better than r minus its
half diagonal. Squares that can't win are dropped and the rest split, down to about 1 km.

WHICH COUNTRIES. Not the ones where an obvious tap (the capital, one of the three biggest cities, the
middle) already scores OBVIOUS or more, nor those where a finger's slip off the perfect spot costs too
much (Chile: half the people live around Santiago, a few pixels wide).
"""

from __future__ import annotations

import argparse
import json
import os
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import rasterio
import shapely
from pyproj import Transformer
from shapely.geometry import Point, Polygon
from shapely.ops import nearest_points

from config import (
    CIRCLE_DIR, CIRCLE_FIRST_DAY, CIRCLE_OBVIOUS, CIRCLE_OTHER_GAP, CIRCLE_REUSE_DAYS, CIRCLE_ROUNDS, CIRCLE_SLIP, CIRCLE_TILE, FRACTION_DIR, FRACTION_FIRST_DAY,
    OUT_DIR, POPULATION_TIF, PUZZLE_DIR, RECOGNISABLE, WELL_KNOWN,
)
from countries import find, load_countries, parts
from generate import board, build, classic_rounds, pool, practice_ids, round_json, tier, urban_centres
from population import cells

EARTH_KM = 6371.0072  # the sphere with the Earth's surface area, which the map is drawn from
FINEST_KM = 1.0
PHONE_PX = 320  # the board's longer side on a phone, about
SLIP_PX = 10  # a finger's error
POOL_FILE = OUT_DIR / "circle_pool.json"


class Board:
    """The people of a round as the browser has them: directions on a sphere, and weights."""

    def __init__(self, points, geo):
        p = np.asarray(points, float)
        self.geo, self.w = geo, p[:, 2]
        self.half = self.w.sum() / 2
        self.xyz = self.place(p[:, 0], p[:, 1])

    def place(self, x, y) -> np.ndarray:
        """Board points as unit vectors, the map's own centre being (0, 0, 1)."""
        e, n = (np.asarray(x) - self.geo["x"]) * self.geo["km"], (self.geo["y"] - np.asarray(y)) * self.geo["km"]
        s2 = (e**2 + n**2) / (4 * EARTH_KM**2)  # sin2 of half the angle from the centre
        k = np.sqrt(1 - s2) / EARTH_KM
        return np.column_stack([e * k, n * k, 1 - 2 * s2])

    def radius(self, x, y) -> np.ndarray:
        """Km to the person who makes it half, for each centre."""
        out = np.empty(len(x))
        for i, c in enumerate(self.place(x, y)):
            chord2 = ((self.xyz - c) ** 2).sum(axis=1)
            order = np.argsort(chord2)
            k = min(np.searchsorted(np.cumsum(self.w[order]), self.half), len(order) - 1)
            out[i] = arc(chord2[order[k]])
        return out


def arc(chord2):
    return 2 * EARTH_KM * np.arcsin(np.sqrt(chord2) / 2)


def smallest(b: Board, land) -> tuple[float, float, float]:
    """(x, y, km) of the best centre on the land, in board units."""
    minx, miny, maxx, maxy = land.bounds
    size = max(maxx - minx, maxy - miny) / 24
    gx, gy = np.meshgrid(np.arange(minx + size / 2, maxx + size, size), np.arange(miny + size / 2, maxy + size, size))
    x, y = gx.ravel(), gy.ravel()
    best = (0.0, 0.0, np.inf)
    while True:
        h = size / 2
        on = shapely.intersects(land, shapely.box(x - h, y - h, x + h, y + h))
        x, y = x[on], y[on]
        r = b.radius(x, y)
        inside = shapely.contains_xy(land, x, y)
        if inside.any():
            i = np.flatnonzero(inside)[np.argmin(r[inside])]
            if r[i] < best[2]:
                best = (float(x[i]), float(y[i]), float(r[i]))
        here = b.place(x, y)
        reach = np.max([arc(((b.place(x + s * h, y + t * h) - here) ** 2).sum(axis=1)) for s in (-1, 1) for t in (-1, 1)], axis=0)
        keep = r - reach < best[2]
        x, y = x[keep], y[keep]
        if size * b.geo["km"] <= FINEST_KM or not len(x):
            return best
        q = size / 4
        x, y = np.concatenate([x - q, x + q, x - q, x + q]), np.concatenate([y - q, y - q, y + q, y + q])
        size /= 2


def outline_of(round_: dict):
    """The outline as the browser fills it (even-odd: lakes are holes)."""
    land = Polygon()
    for ring in round_["outline"]:
        land = land.symmetric_difference(Polygon(ring).buffer(0))
    return land


_countries = None


def make(name: str) -> dict:
    """A country's round, with its best circle, and how it does on the two tests."""
    global _countries
    countries = _countries = load_countries() if _countries is None else _countries  # once per worker
    row = find(countries, name)
    with rasterio.open(POPULATION_TIF) as src:
        m, to_box, outline = board(row, src)
        raw_cells = cells(src, m.lonlat, m.crs)
        # Classic's own round if it has one and the outline is still the same (gathering the people is slow).
        r = classic_rounds()[1].get(row.ADMIN)
        rings = [[[round(x, 1), round(y, 1)] for x, y in ring.coords[:-1]] for p in parts(outline) for ring in [p.exterior, *p.interiors]]
        if not r or r["outline"] != rings:
            r = round_json(build(countries, src, row.ADMIN), "population", 0.5)
    (x0, y0), (x1, _) = to_box(np.array([[0.0, 0.0], [1e6, 0.0]]))
    geo = {"x": round(float(x0), 3), "y": round(float(y0), 3), "km": round(1000 / float(x1 - x0), 6)}
    b, land = Board(r["points"], geo), outline_of(r)
    shapely.prepare(land)
    x, y, _ = smallest(b, land)
    x, y = round(x, 1), round(y, 1)
    km = float(b.radius([x], [y])[0])
    score = lambda px, py: 100 * km / b.radius(np.atleast_1d(px), np.atleast_1d(py))

    centres = urban_centres()
    own = centres[centres.within(m.lonlat.buffer(5 / 111))]
    own = own[own.GC_CNT_GAD_2025 == own.GC_CNT_GAD_2025.mode()[0]].sort_values("GC_POP_TOT_2025", ascending=False)
    fwd = Transformer.from_crs("EPSG:4326", m.crs, always_xy=True)
    taps = {}
    for c in list(own.head(3).itertuples()) + [c for c in own.itertuples() if str(c.GC_UCM_CAP) in ("1", "1.0", "True", "Y", "yes")]:
        (cx, cy), = to_box(np.array([fwd.transform(c.geometry.x, c.geometry.y)]))
        taps[str(c.GC_UCN_MAI_2025).split(" [")[0]] = float(score(cx, cy)[0])
    mid = land.centroid if land.contains(land.centroid) else nearest_points(land, land.centroid)[0]
    taps["the middle"] = float(score(mid.x, mid.y)[0])
    a = np.radians(np.arange(0, 360, 45))
    slip = 1000 / PHONE_PX * SLIP_PX
    # The same circle over the raw 1 km cells, before they were gathered into points.
    raw = float(Board(np.column_stack([to_box(raw_cells[:, :2]), raw_cells[:, 2]]), geo).radius([x], [y])[0])
    return {
        "round": {**r, "geo": geo, "best": {"x": x, "y": y, "km": round(km, 2)}},
        "taps": taps, "slip": float(score(x + slip * np.cos(a), y + slip * np.sin(a)).mean()), "raw_off": raw / km - 1, "continent": row.CONTINENT,
    }


def fine(t: dict) -> bool:
    return max(t["taps"].values()) < CIRCLE_OBVIOUS and t["slip"] >= CIRCLE_SLIP


def screen() -> None:
    names = [c.ADMIN for c in pool(load_countries()) if tier(c.ADMIN) < 3]
    with ProcessPoolExecutor(min(10, os.cpu_count() or 4)) as workers:
        tested = dict(zip(names, workers.map(make, names, chunksize=2)))
    OUT_DIR.mkdir(exist_ok=True)
    POOL_FILE.write_text(json.dumps(tested, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for name, t in sorted(tested.items(), key=lambda kv: (not fine(kv[1]), tier(kv[0]), kv[0])):
        top = max(t["taps"], key=t["taps"].get)
        print(f"{'ok  ' if fine(t) else 'DROP'} {tier(name)} {name[:26]:<27}{t['round']['best']['km']:7.0f} km  best obvious tap {t['taps'][top]:4.0f} ({top[:16]})"
              f"  after a slip {t['slip']:4.0f}  against raw cells {t['raw_off']:+.1%}")
    print(f"{sum(map(fine, tested.values()))} of {len(tested)} countries pass")


def site_days(folder, first: int) -> dict[str, list[int]]:
    out = {}
    for f in folder.glob("[0-9][0-9][0-9][0-9].json"):
        puzzle = json.loads(f.read_text(encoding="utf-8"))
        for r in puzzle["rounds"]:
            out.setdefault(r["id"], []).append(puzzle["puzzle"] + first - 1)
    return out


def generate(days: int, seed: int | None) -> None:
    """The next `days` puzzles. Existing files short of a round get one too; what they have stays."""
    tested = json.loads(POOL_FILE.read_text(encoding="utf-8"))
    good = [n for n, t in tested.items() if fine(t)]
    others = [site_days(PUZZLE_DIR, 1), site_days(FRACTION_DIR, FRACTION_FIRST_DAY)]
    used = site_days(CIRCLE_DIR, CIRCLE_FIRST_DAY)
    CIRCLE_DIR.mkdir(parents=True, exist_ok=True)
    last = max((int(f.stem) for f in CIRCLE_DIR.glob("[0-9][0-9][0-9][0-9].json")), default=0)
    rng = np.random.default_rng(2000 + last if seed is None else seed)
    practice = practice_ids()
    for number in range(1, last + days + 1):
        day = number + CIRCLE_FIRST_DAY - 1
        path = CIRCLE_DIR / f"{number:04d}.json"
        rounds = json.loads(path.read_text(encoding="utf-8"))["rounds"] if path.exists() else []
        if len(rounds) >= CIRCLE_ROUNDS:
            continue
        while len(rounds) < CIRCLE_ROUNDS:
            # A well-known country opens the day, two days in three; one or the other is always well known.
            known = any(tier(r["id"]) == 1 for r in rounds)
            want = (1 if number <= 3 or number % 3 else 2) if not rounds else (2 if known else 1)
            rest = lambda n: min((abs(day - d) for d in used.get(n, [])), default=999)
            near = {tested[r["id"]]["continent"] for r in rounds if r["id"] in tested}
            free = [n for n in good if n != CIRCLE_TILE and rest(n) > CIRCLE_REUSE_DAYS
                    and all(abs(day - d) > CIRCLE_OTHER_GAP for o in others for d in o.get(n, []))]
            if not free:
                raise SystemExit(f"Day {day}: no country is free; shorten CIRCLE_REUSE_DAYS or CIRCLE_OTHER_GAP")
            options = [n for n in free if tier(n) == want] or free
            options = [n for n in options if tested[n]["continent"] not in near] or options
            options = sorted(options, key=lambda n: (-min(rest(n), 60), n))[:6]  # the longest rested
            name = options[rng.integers(len(options))]
            used.setdefault(name, []).append(day)
            rounds.append(tested[name]["round"])
        path.write_text(json.dumps({"puzzle": number, "rounds": rounds}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        names = ", ".join(r["id"] + (" (practice)" if r["id"] in practice else "") for r in rounds)
        print(f"#{number:04d} (day {day}) {path.stat().st_size // 1024:4d} KB  {names}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("screen")
    g = sub.add_parser("generate")
    g.add_argument("--days", type=int, default=10)
    g.add_argument("--seed", type=int, default=None)
    args = parser.parse_args()
    screen() if args.cmd == "screen" else generate(args.days, args.seed)
