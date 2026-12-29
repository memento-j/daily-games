"""Paths and tunable settings for the Slice puzzle pipeline, all in one place."""

from pathlib import Path

# --- Paths (all next to this file; only the .py files are in git) ---
HERE = Path(__file__).resolve().parent
COUNTRIES_SHP = HERE / "ne_10m_admin_0_countries" / "ne_10m_admin_0_countries.shp"
POPULATION_TIF = (
    HERE / "GHS_POP_E2025_GLOBE_R2023A_54009_1000_V1_0" / "GHS_POP_E2025_GLOBE_R2023A_54009_1000_V1_0.tif"
)
POPULATION_CRS = "ESRI:54009"  # GHSL's Mollweide grid: equal-area, every cell is 1 km x 1 km
# GHSL Urban Centre Database 2025 (GHS-UCDB R2024A V1.2, CC BY 4.0): the hint's cities.
UCDB_GPKG = HERE / "GHS_UCDB_GLOBE_R2024A" / "GHS_UCDB_GLOBE_R2024A.gpkg"
UCDB_LAYER = "GHSL_UCDB_THEME_GENERAL_CHARACTERISTICS_GLOBE_R2024A"
OUT_DIR = HERE / "out"
PUZZLE_DIR = HERE.parent.parent / "public" / "data" / "slice"
FRACTION_DIR = HERE.parent.parent / "public" / "data" / "slice-fraction"
CIRCLE_DIR = HERE.parent.parent / "public" / "data" / "slice-circle"

# --- The hint's cities (top_cities) ---
HINT_CITIES = 3  # by 2025 population of their urban centre (generate.py top_cities)
CITY_COAST_KM = 5  # a coastal centre's point may sit just off Natural Earth's coastline
# Where the database labels a centre with a name players won't know, though it is that
# city: Conakry's metro area is listed as "Coyah; Dubréka", Mbuji-Mayi as its province.
CITY_NAME_FIXES = {"Coyah": "Conakry", "Kasaï-Oriental": "Mbuji-Mayi"}

# --- Outline ---
# Natural Earth draws a country with every territory it owns (France includes French
# Guiana and Reunion). Far-off pieces shrink the main shape and make a cut feel
# arbitrary, so only the mainland and the islands near it are kept: a part stays if it
# is within MAINLAND_GAP_KM of a part already kept (so island chains like Indonesia or
# Japan hold together). Guess-and-check these against the validation previews.
MAINLAND_GAP_KM = 400  # also drops Alaska (~800 km across Canada) and Hawaii (developer's call)
# per-country gap, by Natural Earth ADMIN name. Malaysia: the peninsula (Kuala Lumpur, ~80%
# of the people) is ~600 km across the sea from Borneo, the bigger part, which the 400 km
# gap kept alone: #15's board held 19% of the people (caught 2026-10-31). Keep both.
MAINLAND_GAP_OVERRIDES: dict[str, int] = {"Malaysia": 900}
FAR_KM = 8000  # parts further than this from the main part are dropped before projecting
SPECK_FRACTION = 0.0002  # parts smaller than this share of the country's area are dropped...
SPECK_PEOPLE = 0.001  # ...unless they hold at least this share of its people
BOX = 1000  # outlines and points are scaled to fit a 0..BOX square, y pointing down (SVG)
OUTLINE_SIMPLIFY = 0.8  # box units; ~0.3 px on a phone-sized board
OUTLINE_DECIMALS = 1

# --- Population points ---
# The 1 km cells are summed into a quadtree so a puzzle carries ~1-3k points: small
# squares where people crowd, big ones over empty land (population.aggregate).
POINTS_MIN = 2400
POINTS_MAX = 3000
MIN_SQUARE = 2000  # metres; squares stop splitting once they are this small

# --- Daily pool ---
# Countries whose outline is contested never become puzzles (developer's call,
# 2026-10-18). Natural Earth's default borders are de facto (Crimea in Russia, Western
# Sahara in Morocco, the Golan in Israel), and any outline we draw for these takes a
# side. Natural Earth ADMIN names.
CONTESTED = {
    "Russia", "Ukraine",  # Crimea
    "Morocco", "Western Sahara",
    "Israel", "Palestine", "Syria",  # Golan, West Bank, Gaza
    "India", "Pakistan", "China",  # Kashmir, Aksai Chin, Arunachal Pradesh
    "Taiwan",
    "Cyprus", "Northern Cyprus", "Cyprus No Mans Area",
    "Republic of Serbia", "Kosovo",
    "Somalia", "Somaliland",
    "Georgia", "Azerbaijan", "Armenia", "Moldova",  # Abkhazia, South Ossetia, Karabakh, Transnistria
    "Sudan", "South Sudan",  # Abyei, Hala'ib
}
# Egypt stays in although Natural Earth draws the Hala'ib Triangle (claimed by Sudan)
# inside it: a small corner, and the best population surprise (developer's call).

# Who can be a puzzle at all: big enough to cut by eye, and populous enough that the
# people points mean something. ~125 countries pass.
POOL_MIN_KM2 = 20_000
POOL_MIN_PEOPLE = 1_000_000
# No country twice within this many days. 4 rounds a day from ~125 countries can't
# reach the 60 days first hoped for: the pool runs dry after ~30.
COUNTRY_REUSE_DAYS = 28
# Well-known countries come back sooner: after 3 weeks, so #1's can return from #22
# (developer's call, 2026-10-23). With 28 days for them too, all 36 were used up by #21
# and #22-#29 would have been almost all little-known countries.
WELL_KNOWN_REUSE_DAYS = 20
# Countries open for practice (games/slice/practice.ts, read from there so the list lives
# in one place) stay out of the daily puzzles for longer: someone who practised one
# shouldn't meet it again as a daily a few weeks later (developer's call, 2026-10-23).
PRACTICE_FILE = HERE.parent.parent / "games" / "slice" / "practice.ts"
PRACTICE_REUSE_DAYS = 60

# How familiar a country is, in three tiers: WELL_KNOWN (1), RECOGNISABLE (2), the
# rest of the pool (3). Every day mixes them (DAY_TIERS) and plays them most familiar
# first (developer's call, 2026-10-22: finishes and scores dropped once the first week's
# well-known countries ran out and whole days of little-known ones followed).
WELL_KNOWN = {
    "United States of America", "Canada", "Mexico", "Brazil", "Argentina", "Chile", "Peru", "Colombia",
    "United Kingdom", "France", "Germany", "Italy", "Spain", "Portugal", "Ireland", "Norway", "Sweden",
    "Finland", "Poland", "Greece", "Turkey", "Egypt", "South Africa", "Nigeria", "Kenya", "Ethiopia",
    "Saudi Arabia", "Iran", "Japan", "South Korea", "Thailand", "Vietnam", "Indonesia", "Philippines",
    "Australia", "New Zealand",
}
# Places most players can picture or place on a map, though not the very famous.
RECOGNISABLE = {
    "Netherlands", "Belgium", "Switzerland", "Austria", "Denmark", "Czechia", "Hungary", "Romania", "Bulgaria",
    "Croatia", "Cuba", "Dominican Republic", "Haiti", "Costa Rica", "Panama", "Guatemala", "Venezuela", "Ecuador",
    "Bolivia", "Uruguay", "Paraguay", "Iraq", "Afghanistan", "Malaysia", "North Korea", "Sri Lanka", "Nepal",
    "Mongolia", "Kazakhstan", "Bangladesh", "Myanmar", "Cambodia", "Jordan", "United Arab Emirates", "Algeria",
    "Tunisia", "Libya", "Ghana", "Madagascar", "United Republic of Tanzania", "Uganda", "Zimbabwe",
    "Democratic Republic of the Congo",
}
# The tiers each round may draw from, in play order: a well-known opener, then
# well-known or recognisable, then recognisable, then the day's challenge. A slot with
# nothing left in its tiers takes the nearest tier that has. The first EASY_DAYS
# puzzles keep the lesser-known tier out entirely, for new players' first week.
DAY_TIERS = [(1,), (1, 2), (2,), (2, 3)]
EASY_DAYS = 7

# --- Daily puzzles ---
DEFAULT_DAYS = 10
# One round per entry, in play order: (mode, share to cut off). Countries go easiest
# first: most familiar tier first, then within a tier by how far people and land
# disagree (`cuts.surprise`).
# Every round is half the population (developer's calls, 2026-10-21: population is the
# game's hook, so the half-the-land round went; then players were confused when a day
# switched from halves to a third or a tenth, so every round became a half). The game
# still plays other targets and "area" rounds if a file has them.
DAY_ROUNDS = [("population", 1 / 2)] * 4
# --- Slice Fraction (`generate --fraction`) ---
# Its own daily puzzles, asking for one share all day, in turn. The site works out the day's
# share from the same list (games/slice/modes.ts FRACTION_TARGETS): change both together.
FRACTION_TARGETS = [1 / 4, 1 / 3, 3 / 4, 1 / 10]
# Classic's puzzle number on Fraction's first day (lib/daily.ts FIRST_DAY): 29 December 2026.
FRACTION_FIRST_DAY = 70
# No country twice in Fraction within this many days, nor in both modes within this many days
# of each other. Both modes share one pool, so Fraction's gaps are shorter than Classic's.
FRACTION_REUSE_DAYS = 14
FRACTION_CLASSIC_GAP = 4

# --- Ripple (circles.py) ---
# Classic's puzzle number on Ripple's first day (lib/daily.ts FIRST_DAY): 29 December 2026.
CIRCLE_FIRST_DAY = 70
CIRCLE_TILE = "France"  # on the homepage tile with its smallest circle drawn, so never a puzzle
CIRCLE_ROUNDS = 2  # countries a day (one until 2026-12-29: a second is a fresh chance for a new player)
CIRCLE_REUSE_DAYS = 14  # at least; the generator takes whatever has rested longest
CIRCLE_OTHER_GAP = 1  # days kept clear of the same country in Classic or Fraction
# A country is left out if an obvious tap scores this much or more (95 by width is 90 by area)...
CIRCLE_OBVIOUS = 95
# ...or if a tap SLIP_PX off the perfect spot scores less than this on average.
CIRCLE_SLIP = 80
# Natural Earth's short names, as a sentence says them ("Cut off a third of
# the Philippines' people").
DISPLAY_NAMES = {
    "Bosnia and Herz.": "Bosnia and Herzegovina",
    "Central African Rep.": "the Central African Republic",
    "Congo": "the Republic of the Congo",
    "Dem. Rep. Congo": "DR Congo",
    "Dominican Rep.": "the Dominican Republic",
    "Eq. Guinea": "Equatorial Guinea",
    "Netherlands": "the Netherlands",
    "Philippines": "the Philippines",
    "United Arab Emirates": "the United Arab Emirates",
    "United Kingdom": "the United Kingdom",
    "United States of America": "the United States",
}

# --- Cuts ---
CUT_ANGLES = range(0, 180, 15)  # degrees; the angles at which perfect cuts are compared

# --- Validation ---
# Approximate 2025 populations (UN World Population Prospects 2024 / national
# estimates). GHSL is a model, and the mainland rule drops some islands (Hawaii), so
# a few percent off is expected.
VALIDATION_COUNTRIES = {
    "Canada": 41.5e6,
    "Egypt": 118.4e6,
    "Australia": 27.4e6,
    "Chile": 19.9e6,
    "United States of America": 342e6,
    "Russia": 144e6,
    "Italy": 59.0e6,
    "Brazil": 212.6e6,
    "Japan": 123.4e6,
    "Indonesia": 285.7e6,
}
POPULATION_TOLERANCE = 0.06
