// Ripple's board: Slice's own slab on the mat (scene.ts), with a tap instead of a cut. A tap
// puts a pin on the country, which can be dragged. On the reveal a circle ripples out from it,
// the people inside rising as it passes, a counter climbing to 50%, where it locks; the rest of
// the country dims and its people stand in grey. Once it's settled the country lies flat, as the
// columns would hide what comes next: the smallest circle drops in, in gold (showPerfect, as the
// perfect cut), then other players' taps, as dots (setCrowd's machinery). With both chips off it
// stands up again.
//
// The circle is drawn as it is on the globe (circle.ts circleOnBoard), so on a big country it isn't
// quite round on the map.

import polygonClipping, { type Polygon as PcPolygon } from "polygon-clipping";
import * as THREE from "three";
import { circleBand, circleOnBoard, circleScore, grow, shareWithin, toLand, widthRatio, type CircleRound, type Growth } from "./circle";
import { clamp01, COLUMN_MAX, CROWD_LINES, ease, easeInOut, HANDLE_PX, SliceScene, TOP, window01, WORLD, type Draft, type Piece, type Role } from "./scene";
import { sound } from "./sound";
import type { Theme } from "../../lib/theme";
import type { Point } from "./types";

const SIDES = 144; // of the drawn circle
const TAP_PX = 26; // a tap this near the coast still counts: fingers are bigger than islands
const RING = 0.085; // the circle's line, world units
const EDGE = 0.024; // the dark edge either side of the gold
const DOT = 0.085; // another player's tap
const PIN_PX = 10; // the pin is never smaller than this on screen (its radius)
const MOST_OUT = 1.7; // how much further back the camera goes for a circle that spills off the country

// Seconds after the tap is confirmed. With the smallest circle: about 5 s, then the dots.
const T = {
  lock: 2.6, // the circle reaches half
  dim: [2.3, 0.6] as const, // start, length
  rest: 2.7, // everyone outside stands up in grey
  camera: [0.25, 1.7] as const,
  done: 3.5,
  flat: 3.1, // settled: the country lies down...
  best: 3.4, // ...and the smallest circle sets off
};
const DROP = 0.9; // its fall
const PACE = 2.2; // the circle slows as it nears half: radius = 1 - (1 - t) ^ PACE

/** A circle on the table: a line of even width, a dark edge under it, and a faint fill. */
class Disc {
  readonly group = new THREE.Group();
  private parts: { geo: THREE.BufferGeometry; out: number; into: number }[] = [];
  readonly materials: THREE.MeshBasicMaterial[] = [];

  constructor(line: THREE.MeshBasicMaterial, fill: THREE.MeshBasicMaterial, edge: THREE.MeshBasicMaterial | null) {
    this.add(fill, 0, Infinity, 0.006, 1);
    if (edge) this.add(edge, RING / 2 + EDGE, RING / 2 + EDGE, 0.014, 2);
    this.add(line, RING / 2, RING / 2, 0.02, 3);
  }

  private add(material: THREE.MeshBasicMaterial, out: number, into: number, y: number, order: number) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SIDES * 2 * 3), 3));
    const index: number[] = [];
    for (let i = 0; i < SIDES; i++) {
      const [a, b, c, d] = [i * 2, i * 2 + 1, ((i + 1) % SIDES) * 2, ((i + 1) % SIDES) * 2 + 1];
      index.push(a, c, b, b, c, d);
    }
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.y = y;
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.materials.push(material);
    this.parts.push({ geo, out, into });
  }

  /** `width`: 1 is the line's own, more as it locks. */
  shape(centre: THREE.Vector3, points: THREE.Vector3[], width = 1) {
    for (const { geo, out, into } of this.parts) {
      const at = geo.getAttribute("position") as THREE.BufferAttribute;
      points.forEach((p, i) => {
        const dx = p.x - centre.x;
        const dz = p.z - centre.z;
        const r = Math.max(Math.hypot(dx, dz), 1e-6);
        const outer = 1 + (out * width) / r;
        const inner = into === Infinity ? 0 : Math.max(0, 1 - (into * width) / r);
        at.setXYZ(i * 2, centre.x + dx * outer, TOP, centre.z + dz * outer);
        at.setXYZ(i * 2 + 1, centre.x + dx * inner, TOP, centre.z + dz * inner);
      });
      at.needsUpdate = true;
    }
  }

  dispose() {
    for (const p of this.parts) p.geo.dispose();
    for (const m of this.materials) m.dispose();
  }
}

export class CircleScene extends SliceScene {
  private pin: THREE.Group;
  private grab: Point = [0, 0]; // from the finger to the pin while it's dragged
  private tap: { at: Point; growth: Growth } | null = null;
  private mine: Disc | null = null;
  private gold: Disc | null = null;
  private goldPin: THREE.Group;
  private shade: { mesh: THREE.Group; dim: THREE.MeshBasicMaterial; held: THREE.MeshBasicMaterial; geos: THREE.BufferGeometry[] } | null = null;
  private reach: [number, number] | null = null; // how far the circles go from the middle, across and up
  private spill = 1; // so how much further back the camera stands
  private bestDue = false;
  private lieAt = Infinity; // when the country lies down by itself, before the smallest circle (ms)
  /** A tap in the sea, or off the board. */
  onMiss: (() => void) | null = null;

  constructor(container: HTMLElement, counter: HTMLElement, bestLabel: HTMLElement, onDraft: (draft: Draft | null) => void, theme: Theme) {
    super(container, [counter], bestLabel, onDraft, theme);
    this.pin = this.makePin("coral");
    this.goldPin = this.makePin("gold");
  }

  private get circle(): CircleRound {
    return this.round as CircleRound;
  }

  private makePin(role: Role): THREE.Group {
    const g = new THREE.Group();
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.03, 36), this.tint(new THREE.MeshBasicMaterial(), "city"));
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 36), this.tint(new THREE.MeshBasicMaterial(), role));
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 28), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    g.add(edge, ring, dot);
    g.visible = false;
    this.scene.add(g);
    for (const m of [edge, ring, dot]) this.disposables.push(m.geometry, m.material);
    return g;
  }

  // --- Placing the tap ---

  protected override press(e: PointerEvent) {
    const p = this.boardPoint(e);
    if (!p || !this.round) return;
    const box = this.renderer.domElement.getBoundingClientRect();
    const finger = new THREE.Vector2(e.clientX - box.left, e.clientY - box.top);
    const at = this.draft?.[0];
    if (at && this.screenOf(at).distanceTo(finger) < HANDLE_PX) {
      this.grab = [at[0] - p[0], at[1] - p[1]];
      sound.grab();
    } else {
      this.grab = [0, 0];
      const perPx = 100 / Math.max(this.screenOf(p).distanceTo(this.screenOf([p[0] + 100, p[1]])), 1);
      const land = toLand(this.round.outline, p, TAP_PX * perPx);
      if (!land) return this.onMiss?.();
      this.setDraft([land, land]);
      sound.tick();
    }
    this.dragging = 0;
    this.renderer.domElement.setPointerCapture(e.pointerId);
  }

  protected override drag(e: PointerEvent) {
    const p = this.boardPoint(e);
    const land = p && toLand(this.circle.outline, [p[0] + this.grab[0], p[1] + this.grab[1]], Infinity);
    if (land) this.setDraft([land, land]);
  }

  protected override release() {}

  protected override setDraft(draft: Draft | null) {
    this.draft = draft;
    this.onDraft(draft);
    this.draftGroup.visible = false;
    if (!this.pin) return; // the first round can come before the pin is made
    this.pin.visible = !!draft;
    if (draft) this.pin.position.copy(this.toWorld(draft[0], TOP + 0.03));
  }

  // --- The reveal ---

  private around(at: Point, km: number): THREE.Vector3[] {
    return circleOnBoard(this.circle.geo, at, km, SIDES).map((p) => this.toWorld(p, TOP));
  }

  private disc(role: Role, edged: boolean): Disc {
    const see = { transparent: true, depthWrite: false };
    const d = new Disc(
      this.tint(new THREE.MeshBasicMaterial({ transparent: true }), role),
      this.tint(new THREE.MeshBasicMaterial({ ...see, opacity: 0.13, side: THREE.DoubleSide }), role),
      edged ? this.tint(new THREE.MeshBasicMaterial(see), "city") : null,
    );
    this.scene.add(d.group);
    return d;
  }

  private onHalf: (() => void) | null = null;

  /** Grow the circle from a tap. `best`: the smallest circle follows (the tap that settles the day,
   *  or one already settled). `instant`: straight to the end, in silence. `onHalf`: it has just stopped growing. */
  growFrom(at: Point, onDone: () => void, { instant = false, best = false, onHalf }: { instant?: boolean; best?: boolean; onHalf?: () => void } = {}) {
    if (!this.round) return;
    this.clearReveal();
    const round = this.circle;
    const growth = grow(round, at);
    this.tap = { at, growth };
    this.phase = "reveal";
    this.dragging = null;
    this.onRevealDone = onDone;
    this.onHalf = onHalf ?? null;
    this.revealDone = false;
    this.cityAnchors = null;
    this.pin.visible = true;
    this.pin.position.copy(this.toWorld(at, TOP + 0.03));
    this.mine = this.disc("coral", false);
    this.gold = this.disc("gold", true);
    this.gold.group.visible = false;
    this.goldPin.position.copy(this.toWorld([round.best.x, round.best.y], TOP + 0.03));

    // Everyone inside rises in coral as the circle passes them; everyone else, once it has stopped, in grey.
    const points = round.points ?? [];
    const heaviest = points.reduce((m, p) => Math.max(m, p[2]), 1);
    const footprint = Math.min(0.12, Math.max(0.04, (WORLD / Math.sqrt(Math.max(points.length, 1))) * 0.4));
    const inside = growth.distances.map((d) => d <= growth.km);
    this.pieces = [true, false].map((within) => {
      const piece: Piece = { holds: () => within, group: new THREE.Group(), dir: new THREE.Vector3(), columns: null, heights: [], delays: [], centre: new THREE.Vector3(), positions: [] };
      const mine = points.filter((_, i) => inside[i] === within);
      if (mine.length) piece.columns = this.columns(mine, heaviest, footprint, within ? "coral" : "otherPeople", piece);
      const far = growth.distances.filter((_, i) => inside[i] === within);
      piece.delays = far.map((d) => (within ? T.lock * (1 - Math.pow(1 - clamp01(d / Math.max(growth.km, 1e-6)), 1 / PACE)) : T.rest + Math.random() * 0.2));
      this.scene.add(piece.group);
      return piece;
    });
    if (this.cities) this.layDots();
    this.shadeRest(at, growth.km);

    // Step back far enough for a circle that spills over the sea or a border.
    this.reach = [...this.around(at, growth.km), ...this.around([round.best.x, round.best.y], round.best.km)].reduce(
      (m, p) => [Math.max(m[0], Math.abs(p.x)), Math.max(m[1], Math.abs(p.z))],
      [0, 0],
    );
    this.fitViews();
    this.cameraFrom = { ...this.drawView, radius: this.camera.position.lengthSq() > 1e-6 ? this.camera.position.length() : this.drawView.radius };
    this.revealView.azimuth = 0.42;
    this.revealView.polar = 0.88;

    const band = circleBand(circleScore(round.best, growth.km));
    this.bestDue = best && !instant && !this.reduced;
    this.revealStart = performance.now() - (instant || this.reduced ? 10_000 : 0);
    this.lieAt = this.bestDue ? this.revealStart + T.flat * 1000 : Infinity;
    this.flatAtOnce = instant;
    if (!instant) sound.grow(this.reduced ? { lock: 0, done: 0.1, tier: band } : { lock: T.lock, done: T.lock + 0.25, tier: band });
  }

  /** The country outside the circle in shadow, and inside it tinted like a counted piece. */
  private shadeRest(at: Point, km: number) {
    const ring = circleOnBoard(this.circle.geo, at, Math.max(km, 0.5), SIDES);
    const circle: PcPolygon = [[...ring, ring[0]]];
    // Drawn straight after the slab and before everything standing on it, pushed towards the camera so
    // it doesn't flicker with the slab from afar. CustomBlending: see-through without joining the
    // see-through things, which are drawn last and would tint the pins and the city dots. The alpha
    // factor keeps the canvas solid, or the page shows through the tint.
    const look = { blending: THREE.CustomBlending, blendSrcAlpha: THREE.OneFactor, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
    const dim = this.tint(new THREE.MeshBasicMaterial(look), "city");
    const held = this.tint(new THREE.MeshBasicMaterial(look), "countedTop");
    const mesh = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    for (const [polys, material] of [
      [polygonClipping.difference(this.polygons, circle), dim],
      [polygonClipping.intersection(this.polygons, circle), held],
    ] as const) {
      if (!polys.length) continue;
      const path = (r: [number, number][]) => r.slice(0, -1).map(([x, y]) => new THREE.Vector2((x - this.c[0]) * this.s, -(y - this.c[1]) * this.s));
      const shapes = polys.map(([outer, ...holes]) => {
        const shape = new THREE.Shape(path(outer));
        shape.holes = holes.map((h) => new THREE.Path(path(h)));
        return shape;
      });
      const geo = new THREE.ShapeGeometry(shapes, 1);
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, TOP + 0.003, 0);
      geos.push(geo);
      const part = new THREE.Mesh(geo, material);
      part.renderOrder = -1;
      mesh.add(part);
    }
    this.scene.add(mesh);
    this.shade = { mesh, dim, held, geos };
  }

  /** The pins keep a size a finger can find, however far off the camera is. */
  protected override layFlat(now: number) {
    super.layFlat(now);
    if (!this.pin) return;
    const perPx = (2 * this.camera.position.length() * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / (this.container.clientHeight || 1);
    const size = Math.min(2.4, Math.max(1, (PIN_PX * perPx) / 0.23));
    this.pin.scale.set(size, 1, size);
    this.goldPin.scale.set(size, 1, size);
  }

  protected override fitViews() {
    super.fitViews();
    if (this.spill === undefined) return; // called while the base is being built
    this.spill = 1;
    if (this.reach) {
      // As drawView's radius, but with the circles in view too.
      const fov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
      const screenH = this.container.clientHeight || 1;
      const free = Math.max(0.3, (screenH - this.insets.top - this.insets.bottom) / screenH);
      const needed = Math.max(this.reach[0] / (fov * this.freeAspect()), this.reach[1] / (fov * free) + TOP) * 1.06;
      this.spill = Math.min(MOST_OUT, Math.max(1, needed / this.drawView.radius));
    }
    this.controls.maxDistance *= this.spill;
    const fog = this.scene.fog as THREE.Fog;
    fog.near = this.controls.maxDistance + WORLD;
    fog.far = fog.near + 70;
    // Lying flat already: the same view of it, refitted to the room there is now.
    if (this.flatOn) {
      const was = this.flatView.radius;
      this.flatView.radius = this.flatFrame().radius;
      if (this.flat === 1) this.camera.position.multiplyScalar(this.flatView.radius / was);
    }
  }

  protected override flatFrame() {
    return { ...this.drawView, polar: 0.3, radius: this.drawView.radius * this.spill };
  }

  protected override animateReveal(now: number) {
    if (this.revealStart === null || !this.tap || !this.mine) return;
    const t = (now - this.revealStart) / 1000;
    const { at, growth } = this.tap;
    const k = 1 - Math.pow(1 - clamp01(t / T.lock), PACE);
    // Once the country is lying down, layFlat has the columns and the camera.
    if (!this.revealDone && !this.flatOn) {
      const km = growth.km * k;
      // A beat as it locks: the line swells and settles.
      const beat = Math.sin(Math.PI * clamp01(window01(t, T.lock, 0.35)));
      this.mine.shape(this.toWorld(at, TOP), this.around(at, Math.max(km, 0.01)), 1 + beat * 1.1);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      for (const piece of this.pieces) {
        if (!piece.columns) continue;
        piece.positions.forEach((pos, i) => {
          const up = ease(window01(t, piece.delays[i], 0.5));
          m.compose(pos, q, new THREE.Vector3(1, Math.max(0.0001, piece.heights[i] * up), 1));
          piece.columns!.setMatrixAt(i, m);
        });
        piece.columns.instanceMatrix.needsUpdate = true;
      }
      if (this.shade) {
        const dim = ease(window01(t, ...T.dim));
        this.shade.dim.opacity = 0.27 * dim;
        this.shade.held.opacity = 0.75 * dim;
      }
      const cam = easeInOut(window01(t, ...T.camera));
      this.setCamera({
        radius: THREE.MathUtils.lerp(this.cameraFrom.radius, this.revealView.radius * this.spill, cam),
        polar: THREE.MathUtils.lerp(this.cameraFrom.polar, this.revealView.polar, cam),
        azimuth: THREE.MathUtils.lerp(this.cameraFrom.azimuth, this.revealView.azimuth, cam),
      });
    }
    if (this.onHalf && t >= T.lock) {
      const tell = this.onHalf;
      this.onHalf = null;
      tell();
    }
    this.placeCounter(t >= T.lock ? 0.5 : Math.min(0.5, shareWithin(growth, growth.km * k)), clamp01(t / 0.25));
    if (this.bestDue && t >= T.best) {
      this.bestDue = false;
      this.showPerfect();
    }
    const done = this.perfectStart !== null && !this.revealDone && t < 9 ? T.best + DROP + 0.5 : T.done;
    if (t >= done && !this.revealDone && !this.bestDue) {
      this.revealDone = true;
      this.controls.enabled = true;
      this.controls.autoRotate = !this.reduced && !this.flatOn;
      this.onRevealDone?.();
    }
  }

  /** The share so far, over the tap. */
  private placeCounter(share: number, shown: number) {
    const [el] = this.labels;
    if (!this.tap || !el) return;
    const box = this.renderer.domElement.getBoundingClientRect();
    const v = this.toWorld(this.tap.at, TOP).project(this.camera);
    const h = el.offsetHeight / 2 + 4;
    const x = ((v.x + 1) / 2) * box.width;
    // Below the pin: the towers rise above it.
    const y = Math.min(((1 - v.y) / 2) * box.height + 30, box.height - this.insets.bottom - h);
    el.textContent = `${Math.round(share * 100)}%`;
    el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
    el.style.opacity = String(shown * (1 - this.flat));
  }

  // --- The smallest circle ---

  protected override wantsFlat(now: number): boolean {
    return this.perfectStart !== null || now >= this.lieAt || super.wantsFlat(now);
  }

  override showPerfect(instant = false, quiet = false) {
    if (!this.gold || this.perfectStart !== null) return;
    this.perfectStart = performance.now() - (this.reduced || instant ? 10_000 : 0);
    if (!instant && !quiet) sound.perfect();
  }

  override hidePerfect() {
    this.perfectStart = null;
    this.lieAt = Infinity;
    this.flatAtOnce = false;
    this.bestDue = false;
    if (this.gold) this.gold.group.visible = this.goldPin.visible = false;
    this.perfectLabel.style.opacity = "0";
  }

  /** It drops onto the country, and its label says how the player's compares. */
  protected override animatePerfect(now: number) {
    if (!this.gold || !this.tap || this.perfectStart === null) return;
    const t = (now - this.perfectStart) / 1000;
    const { best } = this.circle;
    const at: Point = [best.x, best.y];
    if (!this.gold.group.visible) this.gold.shape(this.toWorld(at, TOP), this.around(at, best.km));
    this.gold.group.visible = this.goldPin.visible = true;
    const fall = 1 - ease(t / DROP);
    this.gold.group.position.y = fall * 3;
    this.goldPin.position.y = TOP + 0.03 + fall * 3;
    const seen = clamp01(t / 0.25);
    const [fill, edge, line] = this.gold.materials;
    fill.opacity = 0.16 * seen;
    edge.opacity = line.opacity = seen;

    const ratio = widthRatio(best, this.tap.growth.km);
    this.perfectLabel.textContent = ratio ? `Yours is ${ratio} as wide` : "You found the smallest";
    this.perfectLabel.style.opacity = String(ease(t / DROP - 0.5) * (1 - this.crowdShown));
    // Over the far side of the gold circle, or the near side if that would cover the player's pin.
    const along = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(this.camera.position.x, this.camera.position.z));
    const back = new THREE.Vector3(-this.camera.position.x, 0, -this.camera.position.z).normalize();
    const radius = this.around(at, best.km)[0].distanceTo(this.toWorld(at, TOP));
    const beyond = (side: number) => this.toWorld(at, TOP).addScaledVector(back, side * (radius + 0.15));
    const box = this.renderer.domElement.getBoundingClientRect();
    const far = beyond(1).project(this.camera);
    const pin = this.toWorld(this.tap.at, TOP).project(this.camera);
    const covers = (Math.abs(far.x - pin.x) * box.width) / 2 < this.perfectLabel.offsetWidth / 2 + 12 && (Math.abs(far.y - pin.y) * box.height) / 2 < 30;
    this.placeLineLabel(this.perfectLabel, beyond(covers ? -1 : 1), along, Math.min(radius * 2, WORLD), this.labels);
  }

  // --- Other players' taps ---

  setTaps(taps: Point[] | null) {
    if (this.crowd?.data === taps) return;
    this.dropCrowd();
    if (!taps?.length || !this.round) return;
    const every = Math.max(1, taps.length / (CROWD_LINES * 2));
    const some = taps.filter((_, i) => Math.floor(i / every) !== Math.floor((i - 1) / every));
    const group = new THREE.Group();
    const layers = ([["city", DOT + 0.035, 0.022, 4], ["cityRing", DOT, 0.026, 5]] as const).map(([role, r, y, order]) => {
      const geo = new THREE.CircleGeometry(r, 24);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.InstancedMesh(geo, this.tint(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), role), some.length);
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      some.forEach((p, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(this.toWorld(p, TOP + y))));
      mesh.userData.total = some.length;
      group.add(mesh);
      return { mesh, geo };
    });
    group.visible = false;
    this.scene.add(group);
    this.crowd = {
      data: taps,
      opacity: 0.9,
      groups: [group],
      lines: layers.map((l) => l.mesh),
      own: layers.flatMap((l) => [l.mesh, l.geo, l.mesh.material as THREE.Material]),
    };
  }

  protected override keepClear() {
    return [this.pin, this.goldPin].filter((p) => p.visible).map((p) => ({ at: p.position, px: PIN_PX + 2 }));
  }

  /** Each city's name hangs over the tallest column near it, whichever side of the circle. */
  protected override anchorCities() {
    return (this.round?.cities ?? []).map((p) => {
      const rest = this.toWorld(p, TOP);
      let tall = 0;
      for (const { positions, heights } of this.pieces)
        positions.forEach((q, k) => {
          if (Math.hypot(q.x - rest.x, q.z - rest.z) < 0.3) tall = Math.max(tall, heights[k]);
        });
      return { piece: 0, rest, tall: Math.min(tall, COLUMN_MAX) + 0.12 };
    });
  }

  protected override clearReveal() {
    super.clearReveal();
    this.tap = null;
    this.bestDue = false;
    this.lieAt = Infinity;
    this.reach = null;
    this.spill = 1;
    if (this.pin) this.pin.visible = this.goldPin.visible = false;
    for (const d of [this.mine, this.gold]) {
      if (!d) continue;
      this.scene.remove(d.group);
      d.dispose();
    }
    this.mine = this.gold = null;
    if (this.shade) {
      this.scene.remove(this.shade.mesh);
      for (const d of [...this.shade.geos, this.shade.dim, this.shade.held]) d.dispose();
    }
    this.shade = null;
  }
}
