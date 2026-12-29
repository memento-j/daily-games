// Slice's 3D board (plain three.js, no React; app/slice/SliceGame.tsx drives it). The country is a
// thick paper-white slab on a sage cutting mat. While drawing, the camera looks down
// at a gentle tilt and holds still (it used to drift and lean towards the mouse;
// players found it distracting, 2026-10-21); a drag on the slab draws a dashed "cut here" line
// (raycast onto the slab's top, so it's exact at any tilt). On the reveal: a pair of
// scissors snips along the line, the slab splits into its two pieces, which slide
// apart; the people rise as columns; then the player can orbit and zoom. The Perfect cut
// chip (showPerfect, hidePerfect) slides the perfect cut at the player's angle in from their line,
// as an ink dashed line (a tester preferred it to a glass pane),
// with a "Perfect cut for your angle · 50%" label.
//
// Other players' cuts at a similar angle (crowd.ts) appear once a round settles, never before,
// as they'd help a second try, and only once the reveal has finished (after a second cut, or on
// "Keep this cut"; the screen calls playCrowd), over the pieces laid flat. A second cut shows
// the perfect cut before the split (reveal's `before`); the screen never passes a crowd there
// now (2026-12-29: playing it before the split looked random to players). Then they go, so the board stays readable; the "Similar cuts
// by others" chip brings them back. A key says whose line is whose (the screen's; faded here).
//
// Ripple's board (circleScene.ts) is this one with a circle instead of a cut, so its pieces are
// `protected`, not private.
//
// Scoring never happens here: the board maths (games/slice) stays 2D and decides
// everything. This only shows it.

import polygonClipping, { type MultiPolygon, type Polygon as PcPolygon } from "polygon-clipping";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Crowd } from "./crowd";
import { centroid, dot, landSegments, segmentInBox, signedArea } from "./geometry";
import { formatShare } from "./scoring";
import { sound } from "./sound";
import type { Theme } from "../../lib/theme";
import type { Line, PeoplePoint, Point, Ring, Round } from "./types";

export type Draft = [Point, Point];

export const WORLD = 10; // the country's longest side, in world units
const THICK = 0.42; // slab thickness
const BEVEL = 0.035;
export const TOP = THICK + BEVEL; // the slab's top surface
const SPLIT = 0.6; // how far the pieces slide apart
export const COLUMN_MAX = 2.2; // height of the most crowded column
const WIDE_ASPECT = 1.2; // a board at least this wide frames its reveal by height (fitViews)
const PERFECT_SECONDS = 1.1; // the perfect cut's slide from the player's line
const PERFECT_LABEL_LONG_PX = 480; // a board at least this wide has room for the long label
export const HANDLE_PX = 30; // touch radius around a handle
const MIN_CUT_PX = 24;
const SCISSORS_SIZE = 1.8; // big enough to read on a phone
const DASH = 0.16; // the "cut here" line: dash and gap lengths (world units)
const GAP = 0.11;

// The hint's city dots: one size for all three, big enough to see on a phone, small
// enough to leave the coastline readable. A dark dot in a paper-white ring. Two cities
// closer than CITY_APART (Khujand and Ghafurov, 0.15 apart on Tajikistan's board) are
// nudged apart along the line between them, so they always read as two dots.
const CITY_DOT = 0.11;
const CITY_RING = 0.15;
const CITY_APART = CITY_RING * 2 + 0.03;
const CITY_REACH = 90; // px: how far from its city a name may move to find room, with a leader line
const LABEL_GAP = 8; // px kept clear between any two labels on the board

// The reveal's timing, in seconds after Cut. sound.reveal plays to the same clock.
const SNIP_EVERY = 0.2; // one snip per scissor close
const SNIPS = 6;
const T = {
  travel: SNIPS * SNIP_EVERY, // scissors cross the country
  split: SNIPS * SNIP_EVERY + 0.05, // the pieces part
  camera: [0.8, 1.7] as const, // start, duration
  rise: 1.9, // people start rising (each column ~0.8 s, staggered over ~1.2 s)
  count: 3.1, // shares count up (0.9 s)
  done: 4.0, // the camera is the player's
};

// The crowd's moment, in seconds from its start (played once the reveal has finished; reveal's
// `before` can still hold it ahead of the split, with the perfect cut at `perfect`).
const CROWD = {
  lines: 0.8, // the other players' cuts come in, one after another
  perfect: 1.3, // the perfect cut sets off from the player's line (PERFECT_SECONDS)
  end: 3.2,
  fade: 0.35,
};
// Looking at the crowd once the people are up (the chip, or Keep): their columns hid the
// lines, so the country lies flat again, seen from above, until the crowd goes.
const FLAT_SECONDS = 0.7;
const PERFECT_LEAD = 1.5; // no crowd to show: the perfect cut alone, before the reveal
// One player's cut: from the first number with a handful of them to the second with CROWD_LINES.
const CROWD_OPACITY = [0.75, 0.42] as const;
const CROWD_WIDTH = [0.05, 0.024] as const; // likewise: a few lines alone need more weight to be seen
export const CROWD_LINES = 40; // more than this turns to hatching, so only a spread of them is drawn

// The table in each theme (the same values as the --color-mat / --color-slab tokens in
// app/globals.css). At night the mat goes deep green-black, the slab stays paper, a
// lit object on it, and a cooler sky light stands in for the warm room.
type Palette = {
  mat: number;
  grid: [string, string]; // the mat's minor and major grid lines
  top: number;
  side: number;
  countedTop: number;
  coral: number;
  otherPeople: number;
  ink: number; // the perfect cut
  inkEdge: number; // a dark edge under them, so a light line reads on the paper too
  inkEdged: boolean; // draw that edge (dark mode, where the line itself is light)
  gold: number; // Ripple's smallest circle
  crowd: number; // other players' cuts, always on the paper slab
  slit: number;
  steel: number;
  city: number; // the hint's city dots (on the paper slab, which stays light at night)
  cityRing: number;
  sky: number;
  ground: number;
  skyLight: number; // hemisphere intensity
  sunLight: number;
};
const PALETTES: Record<Theme, Palette> = {
  light: {
    mat: 0xbccdbd,
    grid: ["rgba(255,255,255,0.22)", "rgba(255,255,255,0.5)"],
    top: 0xfffaf3,
    side: 0xe9a68c,
    countedTop: 0xffdcd2,
    coral: 0xf2545b,
    otherPeople: 0x7b8597,
    ink: 0x1d2a44,
    inkEdge: 0x1d2a44,
    inkEdged: false,
    gold: 0xe5a000,
    crowd: 0x3f495c,
    slit: 0x5b463c,
    steel: 0xe3e7ec,
    city: 0x1d2a44,
    cityRing: 0xffffff,
    sky: 0xfff6ea,
    ground: 0xb9c4b3,
    skyLight: 1.5,
    sunLight: 2.4,
  },
  // At night the mat takes the site's own ink (blue-black, a step below the cards so
  // they still lift off it), not a green: green-black fought the cool UI (2026-10-19).
  // A warm sky light keeps the paper cream instead of grey against it.
  dark: {
    mat: 0x121a24,
    grid: ["rgba(255,255,255,0.055)", "rgba(255,255,255,0.12)"],
    top: 0xebe4d8,
    side: 0xc98a72,
    countedTop: 0xf4c9bd,
    coral: 0xf2545b,
    otherPeople: 0x9aa4b6,
    // The perfect cut turns light at night (dark ink vanished on the dark mat, 2026-10-19),
    // with a dark edge so it still reads on the paper.
    ink: 0xf6f2ea,
    inkEdge: 0x0d131b,
    inkEdged: true,
    gold: 0xf5b82e,
    crowd: 0x3f495c,
    slit: 0x5b463c,
    steel: 0xd0d5dc,
    city: 0x1d2a44,
    cityRing: 0xfffaf3,
    sky: 0xf1e6d6,
    ground: 0x18212c,
    skyLight: 1.0,
    sunLight: 2.3,
  },
};
// The palette colours a material can take; it keeps its role so setTheme can recolour it.
export type Role = "top" | "side" | "countedTop" | "coral" | "otherPeople" | "ink" | "inkEdge" | "gold" | "crowd" | "slit" | "steel" | "city" | "cityRing";

export type Piece = { holds: (p: Point) => boolean; group: THREE.Group; dir: THREE.Vector3; columns: THREE.InstancedMesh | null; heights: number[]; delays: number[]; centre: THREE.Vector3; positions: THREE.Vector3[] };

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const ease = (t: number) => 1 - Math.pow(1 - clamp01(t), 3); // ease-out cubic
export const easeInOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const window01 = (t: number, start: number, length: number) => (t - start) / length;

/** Group flat rings into polygons (outer ring + its holes): rings wound like the
 *  biggest one are outer rings, the others holes of the outer ring they sit in. */
function toPolygons(rings: Ring[]): PcPolygon[] {
  const sign = Math.sign(signedArea(rings.reduce((a, b) => (Math.abs(signedArea(b)) > Math.abs(signedArea(a)) ? b : a))));
  const outers = rings.filter((r) => Math.sign(signedArea(r)) === sign);
  const polys: PcPolygon[] = outers.map((r) => [r]);
  for (const hole of rings.filter((r) => Math.sign(signedArea(r)) !== sign)) {
    const i = outers.findIndex((o) => inside(hole[0], o));
    if (i >= 0) polys[i].push(hole);
  }
  return polys;
}

function inside([x, y]: Point, ring: Ring): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** The half-plane on the line's positive side, as a huge quad. */
function halfPlane(line: Line): PcPolygon {
  const [nx, ny] = line.normal;
  const o = line.offset;
  const B = 1e5;
  const p: Point = [nx * o, ny * o];
  const d: Point = [-ny, nx];
  return [
    [
      [p[0] + d[0] * B, p[1] + d[1] * B],
      [p[0] + d[0] * B + nx * B, p[1] + d[1] * B + ny * B],
      [p[0] - d[0] * B + nx * B, p[1] - d[1] * B + ny * B],
      [p[0] - d[0] * B, p[1] - d[1] * B],
      [p[0] + d[0] * B, p[1] + d[1] * B],
    ],
  ];
}

/** A self-healing cutting mat: sage with a faint white grid, every fifth line stronger. */
function matTexture(p: Palette, anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  g.fillStyle = `#${p.mat.toString(16).padStart(6, "0")}`;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i <= 10; i++) {
    const at = (i / 10) * size;
    const major = i % 5 === 0;
    g.strokeStyle = major ? p.grid[1] : p.grid[0];
    g.lineWidth = major ? 3 : 1.5;
    g.beginPath();
    g.moveTo(at, 0);
    g.lineTo(at, size);
    g.moveTo(0, at);
    g.lineTo(size, at);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(40, 40); // 200-unit mat, a 5-unit tile with lines every half unit
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export class SliceScene {
  protected renderer: THREE.WebGLRenderer;
  protected scene = new THREE.Scene();
  protected camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
  protected controls: OrbitControls;
  protected raf = 0;
  protected container: HTMLElement;
  protected onDraft: (draft: Draft | null) => void;
  protected labels: HTMLElement[];
  protected reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  protected disposables: { dispose(): void }[] = [];
  protected palette: Palette;
  protected sky: THREE.HemisphereLight;
  protected sun: THREE.DirectionalLight;
  protected mat: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  protected cities: Point[] | null = null; // the hint's city dots, while shown (showCities)
  protected cityDot: { dot: THREE.CylinderGeometry; ring: THREE.CylinderGeometry; dotMat: THREE.MeshStandardMaterial; ringMat: THREE.MeshStandardMaterial } | null = null;

  // The current round, and how its board coordinates map onto the table.
  protected round: Round | null = null;
  protected s = 1;
  protected c: Point = [500, 500];
  protected min: Point = [0, 0]; // the board's frame (outline + margin)
  protected max: Point = [1000, 1000];
  protected bmin: Point = [0, 0]; // the outline's own bounds
  protected bmax: Point = [1000, 1000];
  protected polygons: PcPolygon[] = [];
  protected slab: THREE.Group | null = null;

  // Drawing
  protected phase: "draw" | "reveal" = "draw";
  protected draft: Draft | null = null;
  protected dragging: 0 | 1 | null = null;
  protected draftGroup = new THREE.Group();
  protected dashes: THREE.InstancedMesh; // the drawn part of the line
  protected trail: THREE.InstancedMesh; // the line carried on across the board
  protected drawnDashes = 0;
  protected lastTick = 0;
  protected handles: THREE.Group[] = [];
  protected topPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP);
  protected raycaster = new THREE.Raycaster();

  // Camera: a still drawing view, then the reveal's three-quarter view.
  protected drawView = { radius: 20, polar: 0.42, azimuth: 0 };
  protected revealView = { radius: 22, polar: 0.95, azimuth: 0.55 };
  protected cameraFrom = { radius: 20, polar: 0.42, azimuth: 0 };
  protected insets = { top: 0, bottom: 0, right: 0 };

  // Reveal
  // When the reveal / perfect cut started (performance.now() ms), or null before. Not -1:
  // an instant start is now - 10 s, which is negative right after a page load.
  protected revealStart: number | null = null;
  protected pieces: Piece[] = [];
  protected scissors: THREE.Group;
  protected scissorHalves: THREE.Group[] = [];
  protected slit: THREE.Mesh;
  protected cutFrom = new THREE.Vector3();
  protected cutTo = new THREE.Vector3();
  protected cutSpan: [Point, Point] | null = null;
  // The perfect cut, shown on request: a dashed line and a label.
  protected perfect: THREE.Group | null = null;
  protected perfectFrom = 0; // world offsets along the cut's normal
  protected perfectTo = 0;
  protected perfectDir = new THREE.Vector3();
  protected perfectAlong = new THREE.Vector3();
  protected perfectStart: number | null = null;
  protected perfectLabel: HTMLElement;
  protected perfectLen = 0;
  protected perfectSide = 1; // which way along the normal the perfect cut lies from the player's
  protected perfectAt: number | null = null; // when it sets off by itself, before the reveal (ms)
  protected apart = 0; // how far the pieces have parted, 0..1
  // Other players' cuts: one group per piece, so the lines ride the split.
  protected crowd: { data: object; opacity: number; groups: THREE.Group[]; lines: THREE.InstancedMesh[]; own: { dispose(): void }[] } | null = null;
  // Laid flat to show the crowd: 0 standing, 1 flat (layFlat).
  protected flat = 0;
  protected flatOn = false;
  protected flatAtOnce = false; // no movement: a board shown finished
  protected flatFrom = 0;
  protected flatAt = 0;
  protected standView = { radius: 22, polar: 0.95, azimuth: 0.55 }; // where the camera was, to go back to
  protected flatView = { radius: 20, polar: 0.42, azimuth: 0 };
  protected standTurning = false;
  protected crowdStart: number | null = null; // when it came on, or null while it's off
  protected crowdEnd: number | null = null; // when it starts to go, or null to stay
  protected crowdKey: HTMLElement | null = null;
  protected crowdShown = 0; // 0..1, as the lines and their key fade
  protected target = 0.5;
  protected shares: [number, number] = [0, 0];
  protected onRevealDone: (() => void) | null = null;
  protected revealDone = false;
  // The cities' names, labelled once a round is settled (showCityNames): the label
  // elements, the names, and where each sits (worked out once per reveal).
  protected cityLabels: HTMLElement[] = [];
  protected cityLeaders: HTMLElement[] = []; // thin lines from a city to a name placed further out
  protected citySpots: ([number, number] | null)[] = []; // each name's offset from its city last frame (placeCityLabels)
  protected cityNames: string[] | null = null;
  protected cityAnchors: { piece: number; rest: THREE.Vector3; tall: number }[] | null = null;
  protected revealLine: Line | null = null;

  constructor(container: HTMLElement, labels: HTMLElement[], perfectLabel: HTMLElement, onDraft: (draft: Draft | null) => void, theme: Theme = "light") {
    this.palette = PALETTES[theme];
    this.container = container;
    this.labels = labels;
    this.perfectLabel = perfectLabel;
    this.onDraft = onDraft;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // r186 dropped PCFSoftShadowMap; radius softens instead
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(this.palette.mat);
    this.renderer.domElement.style.touchAction = "none";
    this.renderer.domElement.style.display = "block";
    container.appendChild(this.renderer.domElement);
    this.scene.fog = new THREE.Fog(this.palette.mat, 40, 110); // the mat fades out at the horizon

    // A warm room: soft sky light and one sun with a soft shadow on the mat.
    this.sky = new THREE.HemisphereLight(this.palette.sky, this.palette.ground, this.palette.skyLight);
    this.scene.add(this.sky);
    const sun = new THREE.DirectionalLight(0xffffff, this.palette.sunLight);
    this.sun = sun;
    sun.position.set(-7, 16, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 4;
    this.scene.add(sun);
    this.mat = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ map: matTexture(this.palette, this.renderer.capabilities.getMaxAnisotropy()), roughness: 0.95 }),
    );
    this.mat.rotation.x = -Math.PI / 2;
    this.mat.receiveShadow = true;
    this.scene.add(this.mat);

    // The "cut here" line: coral dashes between the handles, fainter ones across the board.
    const dashGeo = new THREE.BoxGeometry(1, 0.025, 1);
    this.dashes = new THREE.InstancedMesh(dashGeo, this.tint(new THREE.MeshBasicMaterial(), "coral"), 400);
    this.trail = new THREE.InstancedMesh(dashGeo, this.tint(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4 }), "coral"), 400);
    this.dashes.count = this.trail.count = 0;
    this.draftGroup.add(this.trail, this.dashes);
    for (let i = 0; i < 2; i++) {
      const handle = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 32), this.tint(new THREE.MeshBasicMaterial(), "coral"));
      const dotMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      handle.add(ring, dotMesh);
      this.handles.push(handle);
      this.draftGroup.add(handle);
    }
    this.draftGroup.visible = false;
    this.scene.add(this.draftGroup);

    this.slit = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 1), this.tint(new THREE.MeshBasicMaterial(), "slit"));
    this.slit.visible = false;
    this.scene.add(this.slit);
    this.scissors = this.makeScissors();
    this.scene.add(this.scissors);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minPolarAngle = 0.15;
    this.controls.maxPolarAngle = 1.35;
    this.controls.autoRotateSpeed = 0.6;
    this.controls.addEventListener("start", () => (this.controls.autoRotate = false));

    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.down);
    el.addEventListener("pointermove", this.move);
    el.addEventListener("pointerup", this.up);
    el.addEventListener("pointercancel", this.up);

    this.resize();
    new ResizeObserver(() => this.resize()).observe(container);
    this.loop();
  }

  /** The hint: dots on the country's three biggest cities (board points), all alike, no
   *  names. They sit on the slab under the "cut here" line and stay for the round:
   *  setRound clears them (a new round, or a second try, which the screen re-hints);
   *  the reveal gives each piece the dots that fall on it, so they ride the split. */
  showCities(points: Point[] | null) {
    this.cities = points && points.length ? points : null;
    if (this.slab) this.placeCityDots(this.slab, () => true);
  }

  /** The dots on the two pieces: the hint's, and on the flat country the named cities too. */
  protected layDots() {
    const cities = this.flat > 0 && this.cityNames ? (this.round?.cities ?? null) : this.cities;
    for (const piece of this.pieces) this.placeCityDots(piece.group, piece.holds, cities);
  }

  /** (Re)lay the city dots on one slab or piece: the ones `keep` accepts. */
  protected placeCityDots(group: THREE.Group, keep: (p: Point) => boolean, cities = this.cities) {
    for (const old of group.children.filter((c) => c.userData.city)) group.remove(old);
    if (!cities) return;
    if (!this.cityDot) {
      this.cityDot = {
        dot: new THREE.CylinderGeometry(CITY_DOT, CITY_DOT, 0.012, 24),
        ring: new THREE.CylinderGeometry(CITY_RING, CITY_RING, 0.008, 32),
        dotMat: this.tint(new THREE.MeshStandardMaterial({ roughness: 0.6 }), "city"),
        ringMat: this.tint(new THREE.MeshStandardMaterial({ roughness: 0.8 }), "cityRing"),
      };
      this.disposables.push(this.cityDot.dot, this.cityDot.ring, this.cityDot.dotMat, this.cityDot.ringMat);
    }
    // Where each dot goes on the table: at its city, nudged clear of close neighbours.
    const spots = cities.map((p) => this.toWorld(p, TOP));
    for (let pass = 0; pass < 4; pass++)
      for (let i = 0; i < spots.length; i++)
        for (let j = i + 1; j < spots.length; j++) {
          const d = spots[j].clone().sub(spots[i]);
          const len = d.length();
          if (len >= CITY_APART) continue;
          const push = d.lengthSq() > 1e-9 ? d.normalize() : new THREE.Vector3(1, 0, 0);
          push.multiplyScalar((CITY_APART - len) / 2);
          spots[i].sub(push);
          spots[j].add(push);
        }
    const look = this.cityDot;
    cities.forEach((p, i) => {
      if (!keep(p)) return;
      const marker = new THREE.Group();
      marker.userData.city = true;
      const ring = new THREE.Mesh(look.ring, look.ringMat);
      ring.position.y = 0.004;
      const dot = new THREE.Mesh(look.dot, look.dotMat);
      dot.position.y = 0.009; // both under the dashed line (TOP + 0.02)
      marker.add(ring, dot);
      marker.position.copy(spots[i]);
      group.add(marker);
    });
  }

  /** The two pieces' share labels, over each piece's middle. They come first: if the two
   *  would touch (a cut close to the crowded part, Japan), each slides further into its
   *  own piece, along the way the pieces parted on screen, until they're clear. */
  protected placeShareLabels(count: number) {
    const box = this.renderer.domElement.getBoundingClientRect();
    const toScreen = (v: THREE.Vector3) => {
      const p = v.clone().project(this.camera);
      return new THREE.Vector2(((p.x + 1) / 2) * box.width, ((1 - p.y) / 2) * box.height);
    };
    const spots = this.labels.map((el, i) => {
      const piece = this.pieces[i];
      if (!piece) return null;
      el.textContent = `${(this.shares[i] * 100 * count).toFixed(1)}%`;
      const centre = piece.centre.clone().add(piece.group.position).setY(TOP + 0.5);
      const at = toScreen(centre);
      const away = toScreen(centre.clone().addScaledVector(piece.dir, 1)).sub(at);
      return { el, at, dir: away.lengthSq() > 1e-6 ? away.normalize() : new THREE.Vector2(i ? -1 : 1, 0), w: el.offsetWidth, h: el.offsetHeight };
    });
    const [a, b] = spots;
    if (a && b) {
      const gap = 10;
      const touching = () => Math.abs(a.at.x - b.at.x) < (a.w + b.w) / 2 + gap && Math.abs(a.at.y - b.at.y) < (a.h + b.h) / 2 + gap;
      for (let k = 0; k < 40 && touching(); k++) {
        a.at.addScaledVector(a.dir, 3);
        b.at.addScaledVector(b.dir, 3);
      }
    }
    for (const spot of spots) {
      if (!spot) continue;
      spot.el.style.transform = `translate(-50%, -50%) translate(${spot.at.x}px, ${spot.at.y}px)`;
      spot.el.style.opacity = String(count * (1 - this.flat)); // gone while the crowd is on: they covered its lines
    }
  }

  /** The DOM elements for the cities' names (three, like the cities), and their leader lines. */
  setCityLabels(els: HTMLElement[], leaders: HTMLElement[] = []) {
    this.cityLabels = els;
    this.cityLeaders = leaders;
    for (const el of [...els, ...leaders]) el.style.opacity = "0";
  }

  /** Label the round's biggest cities by name (or stop, with null). Only once a round is
   *  settled: the screen decides when; the names show once the reveal has finished. */
  showCityNames(names: string[] | null) {
    this.cityNames = names && names.length ? names : null;
    // The name goes in the label's [data-name] part (the rest is its dot).
    this.cityLabels.forEach((el, i) => ((el.querySelector("[data-name]") ?? el).textContent = this.cityNames?.[i] ?? ""));
    if (this.flat > 0) this.layDots();
  }

  /** Where each city's name hangs: on whichever piece holds the city, just above the
   *  tallest column near it, so the name reads as labelling that tower of people. */
  protected anchorCities() {
    const cities = this.round?.cities ?? [];
    const line = this.revealLine;
    if (!line || !this.pieces.length) return [];
    return cities.map((p) => {
      const piece = p[0] * line.normal[0] + p[1] * line.normal[1] > line.offset ? 0 : 1;
      const rest = this.toWorld(p, TOP);
      let tallest = 0;
      const { positions, heights } = this.pieces[piece] ?? { positions: [], heights: [] };
      positions.forEach((q, k) => {
        if (Math.hypot(q.x - rest.x, q.z - rest.z) < 0.3) tallest = Math.max(tallest, heights[k]);
      });
      return { piece, rest, tall: tallest + 0.12 };
    });
  }

  /** Each frame: place every name near its city without touching anything that matters:
   *  the share labels (placed first, the priority), the perfect cut's label, the names
   *  already placed, the other cities, the interface above and below the board and the
   *  screen edge, keeping LABEL_GAP from every label. Biggest city first, so the smallest
   *  gives way first. Spots are tried nearest first, and in each ring only upwards or away
   *  from the country's middle, so names fan out around the country instead of piling into
   *  its centre where the share labels sit. A spot away from the city gets a leader line,
   *  and only counts if that line crosses no label and no other leader. A name keeps last
   *  frame's spot while it's still clear, so it doesn't hop as the view turns; with no clear
   *  spot within CITY_REACH, the name goes and a dot stays on the city. The share labels and
   *  the perfect cut's label never move for a name. */
  /** Points on the board no name may cover: none here, Ripple's pins. */
  protected keepClear(): { at: THREE.Vector3; px: number }[] {
    return [];
  }

  protected placeCityLabels() {
    const show = !!this.cityNames && this.revealDone && this.phase === "reveal";
    const hide = (i: number) => {
      this.cityLabels[i].style.opacity = "0";
      if (this.cityLeaders[i]) this.cityLeaders[i].style.opacity = "0";
      this.citySpots[i] = null;
    };
    if (!show) {
      this.cityLabels.forEach((_, i) => hide(i));
      return;
    }
    this.cityAnchors ??= this.anchorCities();
    const box = this.renderer.domElement.getBoundingClientRect();
    type Rect = { x0: number; y0: number; x1: number; y1: number };
    type Seg = [number, number, number, number];
    const pad = LABEL_GAP / 2; // on every rectangle, so two of them keep the whole gap
    const rectOf = (el: HTMLElement): Rect => {
      const r = el.getBoundingClientRect();
      return { x0: r.left - box.left - pad, y0: r.top - box.top - pad, x1: r.right - box.left + pad, y1: r.bottom - box.top + pad };
    };
    const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
    const inRect = (x: number, y: number, r: Rect) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1;
    // A segment hits a box if any point along it (every 3 px) falls inside.
    const segHitsRect = ([x0, y0, x1, y1]: Seg, r: Rect) => {
      const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3));
      for (let k = 1; k < n; k++) if (inRect(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, r)) return true;
      return false;
    };
    const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
    const cross = (p: Seg, q: Seg) =>
      side(p[0], p[1], p[2], p[3], q[0], q[1]) !== side(p[0], p[1], p[2], p[3], q[2], q[3]) &&
      side(q[0], q[1], q[2], q[3], p[0], p[1]) !== side(q[0], q[1], q[2], q[3], p[2], p[3]);
    const project = (v: THREE.Vector3) => {
      const p = v.clone().project(this.camera);
      return { x: ((p.x + 1) / 2) * box.width, y: ((1 - p.y) / 2) * box.height, z: p.z };
    };
    const middle = project(new THREE.Vector3(0, TOP, 0));
    const anchors = (this.cityAnchors ?? []).map((a) => (this.pieces[a.piece] ? project(a.rest.clone().add(this.pieces[a.piece].group.position).setY(TOP + a.tall * (1 - this.flat))) : null));
    // The perfect cut's label counts from the moment it's asked for, before it has faded in.
    const taken: Rect[] = [...this.labels.filter((el) => Number(el.style.opacity || 0) > 0.05), ...(this.perfectStart !== null && !this.crowdShown ? [this.perfectLabel] : []), ...(this.crowdKey && this.crowdShown ? [this.crowdKey] : [])].map(rectOf);
    for (const { at, px } of this.keepClear()) {
      const p = project(at);
      taken.push({ x0: p.x - px, y0: p.y - px, x1: p.x + px, y1: p.y + px });
    }
    const leaders: Seg[] = [];
    // No room for the name: the dot stays, unless it would sit on a label (the leader's own dot,
    // on a line of no length).
    const dotOnly = (i: number, a: { x: number; y: number }) => {
      hide(i);
      const leader = this.cityLeaders[i];
      if (!leader || taken.some((t) => inRect(a.x, a.y, t))) return;
      leader.style.width = "0px";
      leader.style.transform = `translate(${a.x}px, ${a.y}px)`;
      leader.style.opacity = "1";
      taken.push({ x0: a.x - 3, y0: a.y - 3, x1: a.x + 3, y1: a.y + 3 });
    };
    this.cityLabels.forEach((el, i) => {
      const a = anchors[i];
      if (!a || !this.cityNames?.[i]) return hide(i);
      if (a.z >= 1 || a.x < 0 || a.x > box.width - this.insets.right || a.y < this.insets.top || a.y > box.height - this.insets.bottom) return hide(i);
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      // Other cities' towers stay uncovered too.
      const others = anchors.flatMap((b, k) => (b && k !== i ? [{ x0: b.x - 5, y0: b.y - 5, x1: b.x + 5, y1: b.y + 5 }] : []));
      const outward = Math.atan2(a.y - middle.y, a.x - middle.x);
      // Candidate offsets of the label's centre from the city: nearest ring first, and in
      // each ring only upwards or outwards, the directions closest to either first.
      const offsets: [number, number][] = [];
      for (const r of [0, 30, 46, 64, CITY_REACH]) {
        const ring: [number, number, number][] = [];
        for (let k = 0; k < 16; k++) {
          const ang = (k * Math.PI) / 8;
          const from = (dir: number) => Math.abs(Math.atan2(Math.sin(ang - dir), Math.cos(ang - dir)));
          const diff = Math.min(from(outward), from(-Math.PI / 2));
          if (diff <= Math.PI / 2 + 0.01) ring.push([Math.cos(ang) * (r + w / 2 + 6), Math.sin(ang) * (r + h / 2 + 6), diff]);
        }
        ring.sort((p, q) => p[2] - q[2]);
        for (const [dx, dy] of ring) offsets.push([dx, dy]);
      }
      const rectAt = ([dx, dy]: [number, number]): Rect => ({ x0: a.x + dx - w / 2 - pad, y0: a.y + dy - h / 2 - pad, x1: a.x + dx + w / 2 + pad, y1: a.y + dy + h / 2 + pad });
      const leaderTo = (off: [number, number]): Seg => {
        const r = rectAt(off);
        return [a.x, a.y, Math.min(Math.max(a.x, r.x0 + pad), r.x1 - pad), Math.min(Math.max(a.y, r.y0 + pad), r.y1 - pad)];
      };
      const clear = (off: [number, number], overTowers = false) => {
        const r = rectAt(off);
        if (r.x0 < 4 || r.x1 > box.width - this.insets.right - 4 || r.y0 < this.insets.top || r.y1 > box.height - this.insets.bottom) return false;
        if (taken.some((t) => overlaps(r, t)) || leaders.some((l) => segHitsRect(l, r))) return false;
        if (!overTowers && others.some((t) => overlaps(r, t))) return false;
        const seg = leaderTo(off);
        if (Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) < 8) return true; // right beside the city: no leader
        // A city under a share label can't be helped (those don't move): its line runs out from
        // behind that label, which is drawn over the lines. Any other label blocks the way.
        return !taken.some((t) => !inRect(a.x, a.y, t) && segHitsRect(seg, t)) && !leaders.some((l) => cross(seg, l));
      };
      const last = this.citySpots[i];
      // A bigger city's name may cover a smaller city's tower rather than go altogether.
      const off = last && clear(last) ? last : (offsets.find((o) => clear(o)) ?? offsets.find((o) => clear(o, true)));
      if (!off) return dotOnly(i, a);
      this.citySpots[i] = off;
      const r = rectAt(off);
      taken.push(r);
      el.style.transform = `translate(${r.x0 + pad}px, ${r.y0 + pad}px)`;
      el.style.opacity = "1";
      const leader = this.cityLeaders[i];
      if (!leader) return;
      const seg = leaderTo(off);
      const len = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]);
      if (len < 8) {
        leader.style.opacity = "0";
        return;
      }
      leaders.push(seg);
      leader.style.width = `${len}px`;
      leader.style.transform = `translate(${seg[0]}px, ${seg[1]}px) rotate(${Math.atan2(seg[3] - seg[1], seg[2] - seg[0])}rad)`;
      leader.style.opacity = "1";
    });
  }

  /** Give a material its palette colour, and remember the role for setTheme. */
  protected tint<M extends THREE.MeshBasicMaterial | THREE.MeshStandardMaterial>(material: M, role: Role): M {
    material.userData.role = role;
    material.color.set(this.palette[role]);
    return material;
  }

  /** Marks a part of the perfect cut's dark edge: shown only when the palette asks for
   *  it (setTheme flips it). */
  protected edged<T extends THREE.Object3D>(object: T): T {
    object.userData.inkEdge = true;
    object.visible = this.palette.inkEdged;
    // Drawn first and without writing depth, so the light line on top always shows in
    // full (the wider edge would otherwise cover it).
    const material = (object as unknown as THREE.Mesh).material as THREE.Material;
    material.depthWrite = false;
    object.renderOrder = 1;
    return object;
  }

  /** Light or dark: recolour the mat, the lights and every tinted material in place, so
   *  a round in progress (or a reveal on screen) just changes its lighting. */
  setTheme(theme: Theme) {
    const p = PALETTES[theme];
    if (p === this.palette) return;
    this.palette = p;
    this.renderer.setClearColor(p.mat);
    (this.scene.fog as THREE.Fog).color.set(p.mat);
    this.mat.material.map?.dispose();
    this.mat.material.map = matTexture(p, this.renderer.capabilities.getMaxAnisotropy());
    this.mat.material.needsUpdate = true;
    this.sky.color.set(p.sky);
    this.sky.groundColor.set(p.ground);
    this.sky.intensity = p.skyLight;
    this.sun.intensity = p.sunLight;
    this.scene.traverse((object) => {
      const material = (object as THREE.Mesh).material;
      for (const m of Array.isArray(material) ? material : material ? [material] : []) {
        const role = m.userData.role as Role | undefined;
        if (role) (m as THREE.MeshBasicMaterial).color.set(p[role]);
      }
      if (object.userData.inkEdge) object.visible = p.inkEdged;
    });
  }

  /** Paper scissors: two steel blades on a pivot with coral handles. Local +x is
   *  where the tips point; each half opens around the pivot (y axis). */
  protected makeScissors(): THREE.Group {
    const steel = this.tint(new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.25 }), "steel");
    const grip = this.tint(new THREE.MeshStandardMaterial({ roughness: 0.45 }), "coral");
    const blade = new THREE.Shape([new THREE.Vector2(0, -0.06), new THREE.Vector2(1.05, 0), new THREE.Vector2(0, 0.06)]);
    const bladeGeo = new THREE.ExtrudeGeometry(blade, { depth: 0.025, bevelEnabled: false });
    bladeGeo.rotateX(-Math.PI / 2);
    const shankGeo = new THREE.BoxGeometry(0.28, 0.025, 0.05);
    const ringGeo = new THREE.TorusGeometry(0.13, 0.035, 10, 28);
    ringGeo.rotateX(Math.PI / 2);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 16), steel);
    const scissors = new THREE.Group();
    for (const side of [1, -1]) {
      const half = new THREE.Group();
      const b = new THREE.Mesh(bladeGeo, steel);
      b.position.y = side > 0 ? 0.0 : 0.026;
      const shank = new THREE.Mesh(shankGeo, steel);
      shank.position.set(-0.14, b.position.y, side * 0.04);
      shank.rotation.y = side * 0.35;
      const ring = new THREE.Mesh(ringGeo, grip);
      ring.position.set(-0.36, b.position.y, side * 0.14);
      for (const m of [b, shank, ring]) m.castShadow = true;
      half.add(b, shank, ring);
      this.scissorHalves.push(half);
      scissors.add(half);
    }
    scissors.add(screw);
    scissors.visible = false;
    this.disposables.push(steel, grip, bladeGeo, shankGeo, ringGeo);
    return scissors;
  }

  // --- Mapping between the board (0..1000, y down) and the table (x, z) ---

  protected toWorld([bx, by]: Point, y = TOP): THREE.Vector3 {
    return new THREE.Vector3((bx - this.c[0]) * this.s, y, (by - this.c[1]) * this.s);
  }

  protected toBoard(v: THREE.Vector3): Point {
    return [v.x / this.s + this.c[0], v.z / this.s + this.c[1]];
  }

  /** A line's offset measured on the table (world units, from the table's centre). */
  protected worldOffset(line: Line): number {
    return this.s * (line.offset - dot(this.c, line.normal));
  }

  // --- Building the country ---

  setRound(round: Round) {
    this.clearReveal();
    if (this.slab) this.scene.remove(this.slab);
    this.round = round;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const r of round.outline)
      for (const [x, y] of r) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    this.c = [(x0 + x1) / 2, (y0 + y1) / 2];
    this.s = WORLD / Math.max(x1 - x0, y1 - y0);
    const pad = Math.max(x1 - x0, y1 - y0) * 0.08;
    this.bmin = [x0, y0];
    this.bmax = [x1, y1];
    this.min = [x0 - pad, y0 - pad];
    this.max = [x1 + pad, y1 + pad];
    this.cities = null;
    this.polygons = toPolygons(round.outline);
    this.slab = this.extrude(this.polygons, "top");
    this.scene.add(this.slab);
    this.fitViews();
    this.phase = "draw";
    this.setDraft(null);
  }

  protected extrude(polys: PcPolygon[], topRole: Role): THREE.Group {
    const shapes: THREE.Shape[] = [];
    for (const poly of polys) {
      const ring = (r: Point[]) => {
        const pts = r.map(([bx, by]) => new THREE.Vector2((bx - this.c[0]) * this.s, -(by - this.c[1]) * this.s));
        if (pts.length > 1 && pts[0].equals(pts[pts.length - 1])) pts.pop();
        return pts;
      };
      const shape = new THREE.Shape(ring(poly[0] as Point[]));
      for (const hole of poly.slice(1)) shape.holes.push(new THREE.Path(ring(hole as Point[])));
      shapes.push(shape);
    }
    const geo = new THREE.ExtrudeGeometry(shapes, {
      depth: THICK - BEVEL,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: 0.025,
      bevelSegments: 2,
      curveSegments: 1,
    });
    geo.rotateX(-Math.PI / 2); // shape (x, y) lies flat as table (x, -z); extrusion points up
    geo.translate(0, BEVEL, 0);
    geo.computeVertexNormals();
    const top = this.tint(new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0 }), topRole);
    const side = this.tint(new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0 }), "side");
    this.disposables.push(geo, top, side);
    const mesh = new THREE.Mesh(geo, [top, side]);
    mesh.renderOrder = -2; // first, so Ripple can tint its top before anything stands on it
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const group = new THREE.Group();
    group.add(mesh);
    return group;
  }

  /** Width against height, leaving out what a card beside the board covers. */
  protected freeAspect() {
    const w = this.container.clientWidth || 1;
    return (this.camera.aspect || 1) * Math.max(0.3, (w - this.insets.right) / w);
  }

  /** Camera distances that fit the country into the free band between the interface
   *  at the top and the card at the bottom (`insets`), for the drawing view and the reveal. */
  protected fitViews() {
    const w = (this.max[0] - this.min[0]) * this.s;
    const h = (this.max[1] - this.min[1]) * this.s;
    const aspect = this.freeAspect();
    const screenH = this.container.clientHeight || 1;
    const free = Math.max(0.3, (screenH - this.insets.top - this.insets.bottom) / screenH);
    const v = Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * free); // the band's half-angle
    const hor = Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * aspect);
    // Drawing: seen from the south at a gentle tilt, the board's depth looks shorter by cos(tilt).
    // A phone has no width to waste, but keeps about 24 px clear: a line begun right at the edge
    // would be the browser's back swipe.
    const across = (w / 2 / Math.tan(hor)) * (this.container.clientWidth < 640 ? 1 : 1.08);
    this.drawView.radius = Math.max(across, ((h * Math.cos(this.drawView.polar)) / 2 / Math.tan(v) + TOP) * 1.08);
    // The reveal swings round to any side, so fit the country's whole diagonal (a
    // circle around it) rather than its width or depth.
    const r = Math.hypot(w, h) / 2;
    // 0.8: let the circle's corners crop a little; the country itself still fits.
    this.revealView.radius = ((r + SPLIT / 2) / Math.sin(Math.min(v, hor))) * 0.8 + COLUMN_MAX * 0.25; // + the pieces' spread
    // Wide screens have width to spare, and from the reveal's tilt the circle looks squashed
    // to an ellipse (cos(polar) tall), so fitting a full circle into the band left the country
    // small with empty space all round. Fit what actually shows: that ellipse and the columns.
    if (aspect >= WIDE_ASPECT) {
      const polar = this.revealView.polar;
      const tall = (r + SPLIT / 2) * Math.cos(polar) + COLUMN_MAX * Math.sin(polar) * 0.6;
      this.revealView.radius = Math.max(tall / Math.tan(v), (r + SPLIT / 2) / Math.tan(hor)) * 0.92;
    }
    // Orbiting after the reveal: zoom in close enough to read a city's column, out far
    // enough to see the whole country with room around it, never further either way.
    this.controls.minDistance = this.revealView.radius * 0.3;
    this.controls.maxDistance = this.revealView.radius * 1.3;
    // The mat fades into the distance, but never the country, even fully zoomed out.
    const fog = this.scene.fog as THREE.Fog;
    fog.near = this.controls.maxDistance + WORLD;
    fog.far = fog.near + 70;
  }

  protected setCamera(view: { radius: number; polar: number; azimuth: number }) {
    const p = new THREE.Vector3().setFromSphericalCoords(view.radius, view.polar, view.azimuth);
    this.camera.position.copy(p);
    this.camera.lookAt(0, TOP * 0.5, 0);
    this.controls.target.set(0, TOP * 0.5, 0);
  }

  /** The drawing view, held still. */
  protected holdCamera() {
    this.setCamera(this.drawView);
  }

  /** Screen space covered by the interface (px): the country is framed between them. */
  setInsets(insets: { top: number; bottom: number; right: number }) {
    if (insets.top === this.insets.top && insets.bottom === this.insets.bottom && insets.right === this.insets.right) return;
    this.insets = insets;
    this.resize();
  }

  protected resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    // Only when it changed: it clears the canvas, and the insets can move every frame (a folding card).
    const now = this.renderer.getSize(new THREE.Vector2());
    if (now.x !== w || now.y !== h) this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // Centre the picture in the free band rather than the screen: shift the view so the
    // camera's centre lands halfway between the top interface and the bottom card (and left of
    // a card at the side).
    const shift = (this.insets.top - this.insets.bottom) / 2;
    const aside = this.insets.right / 2;
    if (shift || aside) this.camera.setViewOffset(w, h, aside, -shift, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    if (this.round) this.fitViews();
  }

  // --- Drawing the cut ---

  protected boardPoint(e: PointerEvent): Point | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.topPlane, hit)) return null;
    const [bx, by] = this.toBoard(hit);
    return [Math.min(this.max[0], Math.max(this.min[0], bx)), Math.min(this.max[1], Math.max(this.min[1], by))];
  }

  protected screenOf(p: Point): THREE.Vector2 {
    const v = this.toWorld(p).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((v.x + 1) / 2) * r.width, ((1 - v.y) / 2) * r.height);
  }

  protected down = (e: PointerEvent) => {
    sound.wake();
    if (this.phase === "draw") this.press(e);
  };

  protected press(e: PointerEvent) {
    const p = this.boardPoint(e);
    if (!p) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    const at = new THREE.Vector2(e.clientX - r.left, e.clientY - r.top);
    const near = this.draft?.findIndex((h) => this.screenOf(h).distanceTo(at) < HANDLE_PX) ?? -1;
    if (this.draft && near >= 0) {
      this.dragging = near as 0 | 1;
      sound.grab();
    } else {
      this.dragging = 1;
      this.drawnDashes = 0;
      this.setDraft([p, p]);
    }
    this.renderer.domElement.setPointerCapture(e.pointerId);
  }

  protected move = (e: PointerEvent) => {
    if (this.phase === "draw" && this.dragging !== null && this.draft) this.drag(e);
  };

  protected drag(e: PointerEvent) {
    if (!this.draft) return;
    const p = this.boardPoint(e);
    if (!p) return;
    this.setDraft(this.dragging === 0 ? [p, this.draft[1]] : [this.draft[0], p]);
  }

  protected up = () => {
    if (this.dragging === null) return;
    this.dragging = null;
    this.release();
  };

  protected release() {
    if (this.draft && this.screenOf(this.draft[0]).distanceTo(this.screenOf(this.draft[1])) < MIN_CUT_PX) this.setDraft(null);
  }

  protected setDraft(draft: Draft | null) {
    this.draft = draft;
    this.onDraft(draft);
    const long = draft && Math.hypot(draft[1][0] - draft[0][0], draft[1][1] - draft[0][1]) > 1e-6;
    this.draftGroup.visible = !!long;
    for (const h of this.handles) h.visible = true;
    if (!draft || !long) {
      this.dashes.count = this.trail.count = 0;
      return;
    }
    const [a, b] = draft;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    const normal: Point = [-dy / len, dx / len];
    const span = segmentInBox({ normal, offset: dot(a, normal) }, this.min, this.max);
    const wa = this.toWorld(a, TOP + 0.02);
    const n = this.layDashes(this.dashes, wa, this.toWorld(b, TOP + 0.02), wa, 0.075);
    if (span) this.layDashes(this.trail, this.toWorld(span[0], TOP + 0.012), this.toWorld(span[1], TOP + 0.012), wa, 0.05);
    this.handles[0].position.copy(this.toWorld(a, TOP + 0.04));
    this.handles[1].position.copy(this.toWorld(b, TOP + 0.04));
    // A ratchet tick for each new dash while drawing, like paper being scored.
    const now = performance.now();
    if (this.dragging !== null && n !== this.drawnDashes && now - this.lastTick > 28) {
      sound.tick();
      this.lastTick = now;
    }
    this.drawnDashes = n;
  }

  /** Dashes from `a` to `b`, the pattern anchored at `anchor` so it never crawls while
   *  an end is dragged. Returns how many were laid. */
  protected layDashes(mesh: THREE.InstancedMesh, a: THREE.Vector3, b: THREE.Vector3, anchor: THREE.Vector3, width: number): number {
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 1e-6) {
      mesh.count = 0;
      return 0;
    }
    dir.divideScalar(len);
    const period = DASH + GAP;
    const phase = anchor.clone().sub(a).dot(dir);
    let start = phase - Math.ceil(phase / period) * period;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(dir.z, dir.x));
    let n = 0;
    for (; start < len && n < mesh.instanceMatrix.count; start += period) {
      const s0 = Math.max(start, 0);
      const s1 = Math.min(start + DASH, len);
      if (s1 - s0 < 0.01) continue;
      const mid = a.clone().addScaledVector(dir, (s0 + s1) / 2);
      m.compose(mid, q, new THREE.Vector3(s1 - s0, 1, width));
      mesh.setMatrixAt(n++, m);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    return n;
  }

  getDraft(): Draft | null {
    return this.draft;
  }

  // --- The reveal ---

  /** Play the cut. `instant` jumps to the finished state in silence (a round seen again
   *  from the day's summary, or a resumed game). `before`: what to show on the whole country
   *  first, on the cut that settles the round: the crowd (if any) and the perfect cut. */
  reveal(
    line: Line,
    perfect: Line,
    positiveShare: number,
    positiveCounts: boolean,
    band: number,
    onDone: () => void,
    { instant = false, before = null }: { instant?: boolean; before?: { crowd: Crowd | null; perfect: boolean } | null } = {},
  ) {
    if (!this.round) return;
    this.dropCrowd();
    this.phase = "reveal";
    this.dragging = null;
    this.onRevealDone = onDone;
    this.revealDone = false;
    this.shares = [positiveShare, 1 - positiveShare];
    this.revealLine = line;
    this.cityAnchors = null;
    // Swing from where the camera is; a board shown straight into a reveal
    // (a resumed game) has never placed it, so start from the drawing view.
    const placed = this.camera.position.lengthSq() > 1e-6;
    this.cameraFrom = placed
      ? {
          radius: this.drawView.radius,
          polar: Math.acos(this.camera.position.y / this.camera.position.length()),
          azimuth: Math.atan2(this.camera.position.x, this.camera.position.z),
        }
      : { ...this.drawView };
    // Swing round to look along the cut (a little to one side), so the gap between the
    // pieces faces the camera; of the cut's two ends, the one nearer the current view.
    let az = Math.atan2(-line.normal[1], line.normal[0]) + 0.8;
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(wrap(az - this.cameraFrom.azimuth)) > Math.PI / 2) az += Math.PI;
    this.revealView.azimuth = this.cameraFrom.azimuth + wrap(az - this.cameraFrom.azimuth);
    this.revealView.polar = 0.95;

    // The scissors cross the country along the line (its chord through the outline's box).
    this.cutSpan = segmentInBox(line, this.bmin, this.bmax);
    if (this.cutSpan) {
      this.cutFrom = this.toWorld(this.cutSpan[0], TOP);
      this.cutTo = this.toWorld(this.cutSpan[1], TOP);
      this.scissors.rotation.set(0, -Math.atan2(this.cutTo.z - this.cutFrom.z, this.cutTo.x - this.cutFrom.x), 0);
    }
    this.dashes.count = 0;
    for (const h of this.handles) h.visible = false;

    // The two pieces, each its own slab, with the people standing on it.
    const n = new THREE.Vector3(line.normal[0], 0, line.normal[1]);
    const sides = [line, { normal: [-line.normal[0], -line.normal[1]] as Point, offset: -line.offset }];
    const points = this.round.mode === "population" ? (this.round.points ?? []) : [];
    const heaviest = points.reduce((m, p) => Math.max(m, p[2]), 1);
    const footprint = Math.min(0.12, Math.max(0.04, (WORLD / Math.sqrt(Math.max(points.length, 1))) * 0.4));
    this.pieces = sides.map((side, i) => {
      let polys: MultiPolygon = [];
      try {
        polys = polygonClipping.intersection(this.polygons, halfPlane(side));
      } catch {
        polys = [];
      }
      const counted = (i === 0) === positiveCounts;
      const group = this.extrude(polys, counted ? "countedTop" : "top");
      const holds = (p: Point) => p[0] * side.normal[0] + p[1] * side.normal[1] > side.offset;
      const mine = points.filter((p) => holds([p[0], p[1]]));
      const piece: Piece = { holds, group, dir: i === 0 ? n.clone() : n.clone().negate(), columns: null, heights: [], delays: [], centre: new THREE.Vector3(), positions: [] };
      if (mine.length) piece.columns = this.columns(mine, heaviest, footprint, counted ? "coral" : "otherPeople", piece);
      this.placeCityDots(group, holds);
      const rings = polys.flatMap((poly) => poly) as Ring[];
      const c = centroid(rings) ?? [this.c[0], this.c[1]];
      piece.centre = this.toWorld(c, TOP);
      this.scene.add(group);
      group.visible = false;
      return piece;
    });

    this.target = this.round.target;
    this.buildPerfect(line, perfect, n);

    // Instant (already seen) and reduced motion both start at the finished state; instant
    // is silent, reduced motion plays only the closing sound.
    const now = performance.now();
    let lead = 0;
    if (before && !instant && !this.reduced) {
      if (before.crowd) {
        this.setCrowd(before.crowd);
        this.playCrowd();
        lead = CROWD.end;
      } else if (before.perfect) lead = PERFECT_LEAD;
      if (before.perfect) this.perfectAt = now + (before.crowd ? CROWD.perfect * 1000 : 0);
    }
    this.apart = 0;
    this.revealStart = now + lead * 1000 - (instant || this.reduced ? 10_000 : 0);
    if (this.reduced && !instant) {
      sound.reveal({ after: 0, snips: 0, snipEvery: 0, split: 0, rise: 0, riseFor: 0, people: false, done: 0.1, tier: band });
    } else if (!instant) {
      sound.reveal({ after: lead, snips: SNIPS, snipEvery: SNIP_EVERY, split: T.split, rise: T.rise, riseFor: 1.6, people: points.length > 0, done: T.done - 0.3, tier: band });
    }
  }

  /** The perfect cut at the player's angle, hidden until showPerfect: ink dashes on the
   *  slab like the player's "cut here" line. It
   *  rides with whichever piece it falls in, as far as the pieces have parted. */
  protected buildPerfect(line: Line, perfect: Line, n: THREE.Vector3) {
    const span = segmentInBox(perfect, this.bmin, this.bmax);
    if (!span) return;
    const len = this.toWorld(span[0]).distanceTo(this.toWorld(span[1]));
    this.perfectLen = len;
    const group = new THREE.Group();
    group.rotation.y = -Math.atan2(span[1][1] - span[0][1], span[1][0] - span[0][0]);
    const dashGeo = new THREE.BoxGeometry(1, 0.025, 1);
    const dashMat = this.tint(new THREE.MeshBasicMaterial(), "ink");
    const dashes = new THREE.InstancedMesh(dashGeo, dashMat, 400);
    const a = new THREE.Vector3(-len / 2, TOP + 0.015, 0);
    this.layDashes(dashes, a, new THREE.Vector3(len / 2, TOP + 0.015, 0), a, 0.07);
    // The dark edge: the same dashes, wider and just beneath (dark mode only).
    const edgeMat = this.tint(new THREE.MeshBasicMaterial(), "inkEdge");
    const edges = new THREE.InstancedMesh(dashGeo, edgeMat, 400);
    const e = new THREE.Vector3(-len / 2, TOP + 0.012, 0);
    this.layDashes(edges, e, new THREE.Vector3(len / 2, TOP + 0.012, 0), a, 0.12);
    this.edged(edges);
    dashes.renderOrder = 2;
    group.add(edges, dashes);
    this.disposables.push(dashGeo, dashMat, edgeMat);

    // Its path: from the player's line to the perfect one, along the cut's normal. Its
    // position is a point along the line (the middle of its span) plus an offset along n.
    this.perfectDir = n.clone();
    const mid = this.toWorld([(span[0][0] + span[1][0]) / 2, (span[0][1] + span[1][1]) / 2], 0);
    this.perfectAlong = mid.clone().sub(n.clone().multiplyScalar(mid.dot(n)));
    this.perfectFrom = this.worldOffset(line);
    const pw = this.worldOffset(perfect);
    const side = pw > this.perfectFrom ? 1 : -1;
    this.perfectSide = side;
    this.perfectTo = pw;

    group.visible = false;
    this.perfect = group;
    this.scene.add(group);
  }

  /** Slide it in from the player's line, with its label. `instant` puts it in place
   *  (the day's summary); `quiet` leaves out the chime (only a tap on the chip earns one). */
  showPerfect(instant = false, quiet = false) {
    if (!this.perfect || this.perfectStart !== null) return;
    const now = performance.now();
    // While the crowd is having its moment, the perfect cut waits its turn.
    const turn = this.crowdStart !== null && this.crowdEnd !== null && !instant && !this.reduced ? this.crowdStart + CROWD.perfect * 1000 : now;
    this.perfectStart = Math.max(now, turn) - (this.reduced || instant ? 10_000 : 0);
    if (!instant && !quiet) sound.perfect();
  }

  /** Takes it away again, line and label. */
  hidePerfect() {
    if (!this.perfect) return;
    this.perfectStart = null;
    this.perfect.visible = false;
    this.perfectLabel.style.opacity = "0";
  }

  protected animatePerfect(now: number) {
    if (this.perfectAt !== null && now >= this.perfectAt) {
      this.perfectAt = null;
      this.showPerfect();
    }
    if (!this.perfect || this.perfectStart === null || now < this.perfectStart) return;
    const started = this.perfectStart;
    const k = easeInOut((now - started) / 1000 / PERFECT_SECONDS);
    const ride = (this.perfectSide * SPLIT * this.apart) / 2; // with its piece
    const off = THREE.MathUtils.lerp(this.perfectFrom, this.perfectTo + ride, k);
    this.perfect.visible = true;
    this.perfect.position.copy(this.perfectAlong).addScaledVector(this.perfectDir, off);
    // While other players' cuts are up, their key names this line instead.
    this.perfectLabel.style.opacity = String(ease((now - started) / 1000 / PERFECT_SECONDS - 0.4) * (1 - this.crowdShown));
    // There's a perfect cut for every angle: this is the one for the player's. Short on phones.
    this.perfectLabel.textContent = `${this.container.clientWidth < PERFECT_LABEL_LONG_PX ? "A perfect cut" : "Perfect cut for your angle"} · ${formatShare(this.target)}`;
    const along = new THREE.Vector3(1, 0, 0).applyQuaternion(this.perfect.quaternion);
    this.placeLineLabel(this.perfectLabel, this.perfect.position, along, this.perfectLen, this.labels);
  }

  /** The perfect cut's label floats above its line, at whichever spot along it
   *  (middle or towards either end) sits furthest from the `clearOf` labels now showing. */
  protected placeLineLabel(label: HTMLElement, centre: THREE.Vector3, along: THREE.Vector3, len: number, clearOf: HTMLElement[]) {
    const y = TOP + 0.45;
    const others = clearOf.filter((el) => Number(el.style.opacity || 0) > 0.05).map((el) => el.getBoundingClientRect());
    const box = this.renderer.domElement.getBoundingClientRect();
    let best: THREE.Vector2 | null = null;
    let fallback: THREE.Vector2 | null = null;
    let bestGap = -1;
    for (const f of [0, -0.35, 0.35]) {
      const v = centre.clone().addScaledVector(along, f * len).setY(y).project(this.camera);
      const at = new THREE.Vector2(((v.x + 1) / 2) * box.width, ((1 - v.y) / 2) * box.height);
      fallback ??= at;
      if (at.x < 60 || at.x > box.width - this.insets.right - 60 || at.y < this.insets.top || at.y > box.height - this.insets.bottom) continue; // keep it clear of the interface
      const gap = Math.min(...others.map((o) => Math.hypot(at.x - (o.left + o.width / 2 - box.left), at.y - (o.top + o.height / 2 - box.top))));
      if (gap > bestGap) {
        bestGap = gap;
        best = at;
      }
    }
    best ??= fallback;
    if (best) {
      // A short line (narrow Chile) can leave every spot near a piece's label:
      // step upwards until the two no longer overlap.
      const w = label.offsetWidth / 2 + 6;
      const h = label.offsetHeight / 2 + 6;
      const hits = () =>
        others.some((o) => {
          const cx = o.left + o.width / 2 - box.left;
          const cy = o.top + o.height / 2 - box.top;
          return Math.abs(best!.x - cx) < w + o.width / 2 && Math.abs(best!.y - cy) < h + o.height / 2;
        });
      for (let i = 0; i < 30 && hits(); i++) best.y -= 4;
      // Never over the chips, the card or the screen's edge.
      best.x = Math.min(Math.max(best.x, w), box.width - this.insets.right - w);
      best.y = Math.min(Math.max(best.y, this.insets.top + h), box.height - this.insets.bottom - h);
      label.style.transform = `translate(-50%, -50%) translate(${best.x}px, ${best.y}px)`;
    }
  }

  // --- The crowd ---

  /** The key to the lines, shown exactly while other players' cuts are. */
  setCrowdKey(el: HTMLElement) {
    this.crowdKey = el;
    el.style.opacity = "0";
  }

  /** Lays out other players' cuts for the cut on the board, hidden until playCrowd or
   *  showCrowd. Each line is drawn over land only and cut where the player's cut falls, so
   *  its two parts ride the two pieces. */
  setCrowd(data: Crowd | null) {
    if (this.crowd?.data === data) return;
    this.dropCrowd();
    const line = this.revealLine;
    if (!data || !line || !this.round) return;
    const rings = this.round.outline;
    // [which piece, from, to] for every stretch of a line.
    const stretches = (l: Line): [number, Point, Point][] =>
      landSegments(l, rings).flatMap(([a, b]) => {
        const da = dot(a, line.normal) - line.offset;
        const db = dot(b, line.normal) - line.offset;
        const side = (d: number) => (d > 0 ? 0 : 1);
        if (side(da) === side(db)) return [[side(da), a, b] as [number, Point, Point]];
        const t = da / (da - db);
        const m: Point = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
        return [[side(da), a, m] as [number, Point, Point], [side(db), m, b] as [number, Point, Point]];
      });
    const geo = new THREE.BoxGeometry(1, 0.012, 1);
    const see = { transparent: true, opacity: 0, depthWrite: false };
    const thin = this.tint(new THREE.MeshBasicMaterial(see), "crowd");
    const groups = [new THREE.Group(), new THREE.Group()];
    const put = (o: THREE.Object3D, a: Point, b: Point, y: number, width: number) => {
      const p = this.toWorld(a, y);
      const q = this.toWorld(b, y);
      o.position.copy(p).add(q).multiplyScalar(0.5);
      o.rotation.set(0, -Math.atan2(q.z - p.z, q.x - p.x), 0);
      o.scale.set(Math.max(p.distanceTo(q), 1e-4), 1, width);
      o.updateMatrix();
    };
    const every = Math.max(1, data.cuts.length / CROWD_LINES);
    const all = data.cuts.filter((_, i) => Math.floor(i / every) !== Math.floor((i - 1) / every)).flatMap(stretches);
    const width = THREE.MathUtils.lerp(...CROWD_WIDTH, clamp01(data.cuts.length / CROWD_LINES));
    const spot = new THREE.Object3D();
    const lines = groups.map((group, i) => {
      const mine = all.filter(([piece]) => piece === i);
      const mesh = new THREE.InstancedMesh(geo, thin, Math.max(mine.length, 1));
      mesh.count = mine.length;
      mesh.frustumCulled = false;
      mine.forEach(([, a, b], k) => {
        put(spot, a, b, TOP + 0.008, width);
        mesh.setMatrixAt(k, spot.matrix);
      });
      mesh.userData.total = mine.length;
      group.add(mesh);
      return mesh;
    });
    for (const g of groups) {
      g.visible = false;
      this.scene.add(g);
    }
    this.crowd = {
      data,
      opacity: THREE.MathUtils.lerp(...CROWD_OPACITY, clamp01(data.cuts.length / CROWD_LINES)),
      groups,
      lines,
      own: [geo, thin, ...lines],
    };
  }

  /** The crowd's moment as a round settles: in, a look, and out again. With reduced motion
   *  nothing plays; the screen leaves the chip on instead. */
  playCrowd() {
    if (!this.crowd || this.reduced) return;
    this.crowdStart = performance.now();
    this.crowdEnd = this.crowdStart + CROWD.end * 1000;
  }

  /** The chip: on until it's turned off. */
  showCrowd() {
    if (!this.crowd) return;
    this.crowdStart = performance.now() - CROWD.lines * 1000; // the lines are in; they only fade up
    this.crowdEnd = null;
  }

  hideCrowd() {
    if (this.crowdStart !== null) this.crowdEnd = Math.min(this.crowdEnd ?? Infinity, performance.now());
  }

  /** Lays the country flat while the crowd is on and stands it up again after: the columns sink,
   *  the pieces close up, the player's own cut is drawn across, and the camera looks down from
   *  above, then goes back to where it was. Only once the reveal has played (before it, the
   *  country is flat already). */
  protected wantsFlat(now: number): boolean {
    return this.revealDone && this.crowd !== null && this.crowdStart !== null && (this.crowdEnd === null || now < this.crowdEnd);
  }

  protected layFlat(now: number) {
    const on = this.wantsFlat(now);
    if (on !== this.flatOn) {
      const p = this.camera.position;
      const here = { radius: p.length(), polar: Math.acos(p.y / p.length()), azimuth: Math.atan2(p.x, p.z) };
      if (on && this.flat === 0) {
        this.standView = here;
        this.standTurning = this.controls.autoRotate;
        this.flatView = this.flatFrame();
      } else if (!on && this.flat === 1) this.flatView = here; // wherever the player has turned it
      // The short way round.
      const turn = this.standView.azimuth - this.flatView.azimuth;
      this.standView.azimuth = this.flatView.azimuth + Math.atan2(Math.sin(turn), Math.cos(turn));
      this.flatOn = on;
      this.flatFrom = this.flat;
      this.flatAt = now;
    }
    const to = on ? 1 : 0;
    if (this.flat === to) return;
    const k = this.reduced || this.flatAtOnce ? 1 : clamp01((now - this.flatAt) / 1000 / FLAT_SECONDS);
    const was = this.flat;
    this.flat = k >= 1 ? to : THREE.MathUtils.lerp(this.flatFrom, to, easeInOut(k));
    if (was === 0 || this.flat === 0) this.layDots();
    this.apart = 1 - this.flat;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (const piece of this.pieces) {
      piece.group.position.copy(piece.dir).multiplyScalar((SPLIT / 2) * this.apart);
      if (!piece.columns) continue;
      piece.columns.visible = this.flat < 1;
      piece.positions.forEach((pos, i) => {
        m.compose(pos, q, new THREE.Vector3(1, Math.max(0.0001, piece.heights[i] * (1 - this.flat)), 1));
        piece.columns!.setMatrixAt(i, m);
      });
      piece.columns.instanceMatrix.needsUpdate = true;
    }
    // The player's own cut, as it was drawn, once the pieces are nearly closed.
    const own = this.cutSpan !== null && this.flat > 0.6;
    this.draftGroup.visible = own;
    this.trail.count = 0;
    if (own) this.layDashes(this.dashes, this.cutFrom.clone().setY(TOP + 0.02), this.cutTo.clone().setY(TOP + 0.02), this.cutFrom, 0.075);
    // The camera is ours on the way, the player's at either end.
    const { standView: a, flatView: b } = this;
    this.setCamera({
      radius: THREE.MathUtils.lerp(a.radius, b.radius, this.flat),
      polar: THREE.MathUtils.lerp(a.polar, b.polar, this.flat),
      azimuth: THREE.MathUtils.lerp(a.azimuth, b.azimuth, this.flat),
    });
    this.controls.enabled = this.flat === to;
    this.controls.autoRotate = this.flat === 0 && this.standTurning;
  }

  /** Where the camera looks down from while the country lies flat. */
  protected flatFrame() {
    return { ...this.drawView };
  }

  protected dropCrowd() {
    for (const g of this.crowd?.groups ?? []) this.scene.remove(g);
    for (const d of this.crowd?.own ?? []) d.dispose();
    this.crowd = null;
    this.crowdStart = this.crowdEnd = null;
    this.fadeKey(0);
  }

  protected fadeKey(shown: number) {
    this.crowdShown = shown;
    if (this.crowdKey) this.crowdKey.style.opacity = String(shown);
  }

  protected animateCrowd(now: number) {
    const crowd = this.crowd;
    if (!crowd || this.crowdStart === null) return;
    const t = (now - this.crowdStart) / 1000;
    const out = this.crowdEnd === null ? 0 : clamp01((now - this.crowdEnd) / 1000 / CROWD.fade);
    const shown = 1 - out;
    if (out >= 1) {
      this.crowdStart = this.crowdEnd = null;
      for (const g of crowd.groups) g.visible = false;
      this.fadeKey(0);
      return;
    }
    crowd.groups.forEach((g, i) => {
      g.visible = true;
      if (this.pieces[i]) g.position.copy(this.pieces[i].dir).multiplyScalar((SPLIT / 2) * this.apart);
    });
    for (const mesh of crowd.lines) {
      mesh.count = Math.ceil(mesh.userData.total * ease(t / CROWD.lines));
      (mesh.material as THREE.MeshBasicMaterial).opacity = crowd.opacity * shown;
    }
    this.fadeKey(clamp01(t / 0.3) * shown);
  }

  protected columns(points: PeoplePoint[], heaviest: number, footprint: number, role: Role, piece: Piece): THREE.InstancedMesh {
    const geo = new THREE.BoxGeometry(footprint, 1, footprint);
    geo.translate(0, 0.5, 0);
    const mat = this.tint(new THREE.MeshStandardMaterial({ roughness: 0.55 }), role);
    this.disposables.push(geo, mat);
    const mesh = new THREE.InstancedMesh(geo, mat, points.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const m = new THREE.Matrix4();
    points.forEach((p, i) => {
      const pos = this.toWorld([p[0], p[1]], TOP);
      piece.positions.push(pos);
      piece.heights.push(Math.max(0.015, (p[2] / heaviest) * COLUMN_MAX));
      // Columns rise from the busiest outwards: big ones first.
      piece.delays.push((1 - Math.sqrt(p[2] / heaviest)) * 0.9 + Math.random() * 0.3);
      m.compose(pos, new THREE.Quaternion(), new THREE.Vector3(1, 0.0001, 1));
      mesh.setMatrixAt(i, m);
    });
    piece.group.add(mesh);
    return mesh;
  }

  protected animateReveal(now: number) {
    if (this.revealStart === null) return;
    const t = (now - this.revealStart) / 1000;
    if (t < 0) {
      // The crowd and the perfect cut come first: the country whole, the player's cut across it.
      if (this.cutSpan) this.layDashes(this.dashes, this.cutFrom.clone().setY(TOP + 0.02), this.cutTo.clone().setY(TOP + 0.02), this.cutFrom, 0.075);
      this.trail.count = 0;
      this.setCamera(this.cameraFrom);
      return;
    }

    // Once the reveal has played, the camera is the player's: stop placing it (and
    // re-posing every column) each frame. Only the labels keep following the view.
    if (!this.revealDone) {
      this.dashes.count = 0;
      // 0 - 1.2 s: the scissors snip along the line, leaving a slit; the dashes ahead remain.
      const travel = clamp01(t / T.travel);
      const at = this.cutFrom.clone().lerp(this.cutTo, travel);
      const lift = ease(window01(t, T.travel, 0.35));
      this.scissors.visible = !!this.cutSpan && t < T.travel + 0.35;
      this.scissors.position.copy(at).setY(TOP + 0.12 + lift * 1.4);
      this.scissors.scale.setScalar(SCISSORS_SIZE * (1 - lift * 0.6));
      const open = 0.5 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / SNIP_EVERY)) * (1 - lift);
      this.scissorHalves[0].rotation.y = open / 2;
      this.scissorHalves[1].rotation.y = -open / 2;
      if (this.cutSpan && t < T.split) {
        this.slit.visible = travel > 0.01;
        const a = this.cutFrom.clone().setY(TOP + 0.006);
        const b = at.clone().setY(TOP + 0.006);
        this.slit.position.copy(a).add(b).multiplyScalar(0.5);
        this.slit.rotation.set(0, -Math.atan2(b.z - a.z, b.x - a.x), 0);
        this.slit.scale.set(Math.max(a.distanceTo(b), 1e-4), 1, 0.03);
        this.layDashes(this.trail, at.clone().setY(TOP + 0.012), this.cutTo.clone().setY(TOP + 0.012), this.cutFrom, 0.05);
      } else {
        this.slit.visible = false;
        this.draftGroup.visible = false;
      }

      // 1.25 s: the slab becomes two pieces, which slide apart.
      const split = t >= T.split;
      if (this.slab) this.slab.visible = !split;
      const apart = ease(window01(t, T.split, 0.8));
      this.apart = apart;
      for (const piece of this.pieces) {
        piece.group.visible = split;
        piece.group.position.copy(piece.dir).multiplyScalar((SPLIT / 2) * apart);
      }
      // The camera swings round to a three-quarter view.
      const cam = easeInOut(window01(t, T.camera[0], T.camera[1]));
      this.setCamera({
        radius: THREE.MathUtils.lerp(this.cameraFrom.radius, this.revealView.radius, cam),
        polar: THREE.MathUtils.lerp(this.cameraFrom.polar, this.revealView.polar, cam),
        azimuth: THREE.MathUtils.lerp(this.cameraFrom.azimuth, this.revealView.azimuth, cam),
      });
      // The people rise.
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      for (const piece of this.pieces) {
        if (!piece.columns) continue;
        piece.positions.forEach((pos, i) => {
          const k = ease(window01(t, T.rise + piece.delays[i], 0.8));
          m.compose(pos, q, new THREE.Vector3(1, Math.max(0.0001, piece.heights[i] * k), 1));
          piece.columns!.setMatrixAt(i, m);
        });
        piece.columns.instanceMatrix.needsUpdate = true;
      }
    }
    // Each piece's share counts up above it.
    const count = ease(window01(t, T.count, 0.9));
    this.placeShareLabels(count);
    // Hand the camera to the player.
    if (t >= T.done && !this.revealDone) {
      this.revealDone = true;
      this.controls.enabled = true;
      this.controls.autoRotate = !this.reduced;
      this.onRevealDone?.();
    }
  }

  protected clearReveal() {
    this.dropCrowd();
    this.flat = 0;
    this.flatOn = false;
    this.apart = 0;
    this.perfectAt = null;
    this.revealLine = null;
    for (const piece of this.pieces) this.scene.remove(piece.group);
    this.pieces = [];
    if (this.perfect) this.scene.remove(this.perfect);
    this.perfect = null;
    this.perfectStart = null;
    this.perfectLabel.style.opacity = "0";
    this.scissors.visible = false;
    this.slit.visible = false;
    this.revealStart = null;
    this.controls.enabled = false;
    this.controls.autoRotate = false;
    for (const el of this.labels) el.style.opacity = "0";
    if (this.slab) this.slab.visible = true;
  }

  /** Called once, after the first frame that shows a country (the page then drops its
   *  loading state: the scene being created isn't the same as something on screen). */
  onShown: (() => void) | null = null;

  protected loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    if (document.hidden) return;
    const now = performance.now();
    if (this.phase === "draw" && this.round) this.holdCamera();
    this.animateReveal(now);
    this.layFlat(now);
    this.animatePerfect(now);
    this.animateCrowd(now);
    if (this.controls.enabled) this.controls.update();
    this.placeCityLabels();
    this.renderer.render(this.scene, this.camera);
    if (this.round && this.onShown) {
      const shown = this.onShown;
      this.onShown = null;
      shown();
    }
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.controls.dispose();
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // browsers allow ~16 WebGL contexts; don't leak this one
    this.renderer.domElement.remove();
  }
}
