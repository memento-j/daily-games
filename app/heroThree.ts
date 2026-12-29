// The hero tiles' live 3D pictures (developer's pick, 2026-12-07; HeroTiles.tsx), in the games' own world:
// objects on a table. Each plays a few seconds of its game when its turn comes (heroTurns.ts), and
// rests on the finished picture in between:
//   slice:      Australia's paper slab on the cutting mat; a cut line draws across it at the
//               half-the-population cut, the slab splits along it (two solids cut from the
//               outline with polygon-clipping, as the game does) and the people rise as columns,
//               coral on the counted piece, grey on the other; then it all settles back.
//   downstream: south-east Australia as a land slab on the sea; a coral raindrop falls on the
//               pin, the river grows from it to the Great Australian Bight with the drop at its
//               head, and the sea washes blue where it arrives.
// Data: public/home/hero-scenes.json (scripts/marketing/hero_scenes.py). Colours: the site's
// tokens, read off the tile, so dark mode follows (`setTheme`). Only the tile whose turn it is
// draws, and none in a hidden tab; under reduced motion each shows its finished picture.

import polygonClipping from "polygon-clipping";
import * as THREE from "three";
import { turns, type Player } from "./heroTurns";

export type SliceData = {
  outline: [number, number][][];
  points: [number, number, number][];
  normal: [number, number];
  peopleCut: number;
  cities: [number, number][] | null;
  countedLow?: boolean; // which side is the slice; else the one with the biggest city
};
/** Ripple's tile: `tap` and `best` are circles, [x, y, radius] in board units. */
export type CircleData = { outline: [number, number][][]; points: [number, number, number][]; tap: [number, number, number]; best: [number, number, number] };

export type DownstreamData = {
  frame: [number, number, number, number];
  land: [number, number][][];
  route: [number, number][];
  pin: [number, number];
  answerLabel: [number, number];
};

export type HeroScene = { setTheme(): void; destroy(): void };

const PERIOD = 7.5; // seconds a loop
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3));
const span = (t: number, a: number, b: number) => ease((t - a) / (b - a));

function token(el: HTMLElement, name: string, fallback: string) {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  return new THREE.Color(v || fallback);
}

const hosts = new WeakMap<Player, HTMLElement>();

/** The shared frame: renderer, camera, lights, and the tile's turn (heroTurns.ts). `rest`: when in
 *  the loop the picture is finished, which is what shows between turns; `back`: when it starts to
 *  clear again. */
function stage(host: HTMLElement, [rest, back]: [number, number], draw: (t: number) => void, frameIt: (camera: THREE.PerspectiveCamera, aspect: number) => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  // Hidden until its first frame is drawn, then faded in over the tile's ground colour (it used
  // to pop in). Reduced motion: shown at once.
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block", opacity: "0" });
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const hemi = new THREE.HemisphereLight(0xfff6ea, 0xb9c4b3, 1.6);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-4, 9, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
  scene.add(hemi, sun);

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0;
  let t = rest;
  let last = 0;
  let done: (() => void) | null = null;

  function size() {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    frameIt(camera, w / h);
    camera.updateProjectionMatrix();
  }
  let shown = false;
  function render() {
    draw(t);
    renderer.render(scene, camera);
    if (shown) return;
    shown = true;
    canvas.style.transition = still ? "none" : "opacity 700ms cubic-bezier(0.22, 1, 0.36, 1)";
    requestAnimationFrame(() => (canvas.style.opacity = "1"));
  }
  // One turn: quickly back from the finished picture to the bare board, then the game, as far as
  // the finished picture again. The loop is one circle in time, so nothing ever jumps.
  function tick(now: number) {
    frame = 0;
    const dt = Math.min(0.1, (now - last) / 1000); // a hidden tab or a stall doesn't skip ahead
    last = now;
    const rewinding = t >= rest;
    t += dt * (t < rest ? 1 : t < back ? 5 : 1.6);
    if (t >= PERIOD) t -= PERIOD;
    if (!rewinding && t >= rest) {
      t = rest;
      render();
      delete host.dataset.playing;
      const tell = done;
      done = null;
      return tell?.();
    }
    render();
    frame = requestAnimationFrame(tick);
  }
  const player: Player = {
    visible: false,
    play(whenDone) {
      done = whenDone;
      host.dataset.playing = "";
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
  };

  const ro = new ResizeObserver(() => {
    size();
    render();
  });
  ro.observe(host);
  const io = new IntersectionObserver(
    (entries) => {
      player.visible = entries[entries.length - 1].isIntersecting; // the newest: several can come at once
      if (player.visible) turns.seen();
    },
    { threshold: 0.6 },
  );
  if (!still) {
    hosts.set(player, host);
    turns.join(player, (other) => !!(host.compareDocumentPosition(hosts.get(other)!) & Node.DOCUMENT_POSITION_FOLLOWING));
    io.observe(host);
  }
  size();

  return {
    renderer,
    scene,
    camera,
    hemi,
    redraw: render,
    destroy() {
      if (frame) cancelAnimationFrame(frame);
      done = null;
      ro.disconnect();
      io.disconnect();
      turns.leave(player);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/** A flat slab from polygons (each an outer ring then its holes, points in x/z), its top at y = 0. */
function slab(polys: [number, number][][][], depth: number, mats: THREE.Material[]) {
  const v = (r: [number, number][]) => r.map(([x, z]) => new THREE.Vector2(x, z));
  const shapes = polys.map(([outer, ...holes]) => {
    const shape = new THREE.Shape(v(outer));
    shape.holes = holes.map((h) => new THREE.Path(v(h)));
    return shape;
  });
  const geo = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: false, curveSegments: 1 });
  geo.rotateX(Math.PI / 2); // shape y -> world z, extrusion goes down
  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function ground(color: THREE.Color) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}

/* ------------------------------------------------------------------ Slice */

export function sliceScene(host: HTMLElement, data: SliceData): HeroScene {
  const S = 6 / 1000; // board units to world
  const P = (x: number, y: number): [number, number] => [(x - 500) * S, (y - 500) * S];
  const [nx, ny] = data.normal;
  const cut = data.peopleCut;
  // The counted piece is the one holding the biggest city (the south-east coast).
  const big = data.cities?.[0] ?? [900, 700];
  const countedLow = data.countedLow ?? big[0] * nx + big[1] * ny < cut;

  const paper = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const paperCounted = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const side = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const coral = new THREE.MeshStandardMaterial({ roughness: 0.55 });
  const grey = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const lineMat = new THREE.LineDashedMaterial({ dashSize: 0.09, gapSize: 0.06, transparent: true });
  const floorMat = new THREE.MeshStandardMaterial({ roughness: 1 });

  // The two pieces, cut from the outline itself (as the game does), so each is a closed
  // solid with its own cut wall: no clipping planes, and each casts only its own shadow.
  const n3 = new THREE.Vector3(nx, 0, ny);
  const c3 = (cut - (500 * nx + 500 * ny)) * S;
  const F = 5000;
  const half = (s: 1 | -1): [number, number][] => {
    const ox = nx * cut, oy = ny * cut, dx = -ny, dy = nx;
    return [
      [ox - dx * F, oy - dy * F],
      [ox + dx * F, oy + dy * F],
      [ox + dx * F + s * nx * F, oy + dy * F + s * ny * F],
      [ox - dx * F + s * nx * F, oy - dy * F + s * ny * F],
    ];
  };
  const country = data.outline.map((r) => [r]);
  const depth = 0.12;
  const make = (s: 1 | -1, counted: boolean) => {
    const parts = polygonClipping.intersection(country as polygonClipping.MultiPolygon, [half(s)]);
    const polys = parts.map((poly) => poly.map((ring) => ring.slice(0, -1).map(([x, y]) => P(x, y))));
    const top = counted ? paperCounted : paper;
    const g = new THREE.Group();
    g.add(slab(polys, depth, [top, side]));
    return { g };
  };
  const low = make(-1, countedLow);
  const high = make(1, !countedLow);

  // People: one column per square, height by people.
  const max = Math.max(...data.points.map((p) => p[2]));
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  const cols = (keep: (d: number) => boolean, mat: THREE.Material) => {
    const pts = data.points.filter((p) => keep(p[0] * nx + p[1] * ny));
    const mesh = new THREE.InstancedMesh(box, mat, pts.length);
    mesh.castShadow = true;
    return { mesh, pts };
  };
  const lowCols = cols((d) => d < cut, countedLow ? coral : grey);
  const highCols = cols((d) => d >= cut, countedLow ? grey : coral);
  low.g.add(lowCols.mesh);
  high.g.add(highCols.mesh);
  const w = 0.1;
  const m4 = new THREE.Matrix4();
  const place = (c: { mesh: THREE.InstancedMesh; pts: number[][] }, grow: number) => {
    c.pts.forEach((p, i) => {
      const [x, z] = P(p[0], p[1]);
      // Columns near the cut rise first.
      const d = Math.abs(p[0] * nx + p[1] * ny - cut) / 700;
      const k = ease((grow * 2.2 - d) / 0.6);
      const h = Math.pow(p[2] / max, 0.45) * 1.7 * k;
      // A flat column is hidden outright: a near-zero box on the paper flickers against it.
      if (h < 0.004) m4.makeScale(0, 0, 0);
      else m4.makeScale(w, h, w).setPosition(x, 0.001, z);
      c.mesh.setMatrixAt(i, m4);
    });
    c.mesh.instanceMatrix.needsUpdate = true;
  };

  // The cut line across the slab: from edge to edge of the board along the line.
  const d0 = new THREE.Vector3(-ny, 0, nx);
  const base = n3.clone().multiplyScalar(c3);
  // Only across the land: from the first to the last outline point near the line.
  const along = data.outline
    .flat()
    .filter(([x, y]) => Math.abs(x * nx + y * ny - cut) < 14)
    .map(([x, y]) => ((x - 500) * -ny + (y - 500) * nx) * S);
  const [t0, t1] = along.length ? [Math.min(...along), Math.max(...along)] : [-3, 3];
  const linePts = [base.clone().addScaledVector(d0, t0 - 0.1), base.clone().addScaledVector(d0, t1 + 0.1)].map((v) => v.setY(0.006));
  const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  const line = new THREE.Line(lineGeo, lineMat);
  line.computeLineDistances();

  const floor = ground(new THREE.Color());
  floor.material = floorMat;
  floor.position.y = -depth;

  const st = stage(
    host,
    [3.5, 5.9],
    (t) => {
      // 0.2-1.1 the line draws, 1.1-2 the slab parts, 1.4-3 the people rise, 5.9-6.8 back.
      const back = span(t, 5.9, 6.8);
      const draw = span(t, 0.2, 1.1) * (1 - back);
      lineGeo.setDrawRange(0, 2);
      line.scale.setScalar(1);
      lineMat.opacity = draw;
      const partT = span(t, 1.1, 2.0) * (1 - back);
      const gap = 0.5 * partT;
      low.g.position.copy(n3).multiplyScalar(-gap / 2);
      high.g.position.copy(n3).multiplyScalar(gap / 2);
      const grow = span(t, 1.4, 3.2) * (1 - back);
      place(lowCols, grow);
      place(highCols, grow);
      // A slow turn, so the columns read as 3D.
      const a = 0.3 + Math.sin((t / PERIOD) * Math.PI * 2) * 0.12;
      st.camera.position.set(Math.sin(a) * 8.4, 8.2, Math.cos(a) * 8.4);
      st.camera.lookAt(0, 0.2, 0.15);
    },
    (camera, aspect) => {
      camera.fov = aspect < 1.2 ? 44 : 31;
    },
  );
  st.scene.add(floor, low.g, high.g, line);

  function setTheme() {
    floorMat.color = token(host, "--color-mat", "#bccdbd");
    paper.color = token(host, "--color-slab", "#fffaf3");
    paperCounted.color = token(host, "--color-slab-counted", "#ffdcd2");
    side.color = token(host, "--color-slab-side", "#e9a68c");
    coral.color = token(host, "--color-coral", "#f2545b");
    grey.color = token(host, "--color-people-other", "#7b8597");
    lineMat.color = token(host, "--color-ink", "#121a2b");
    st.hemi.intensity = document.documentElement.dataset.theme === "dark" ? 1.2 : 1.6;
    st.redraw();
  }
  setTheme();
  return { setTheme, destroy: st.destroy };
}

/* ------------------------------------------------------------------ Downstream */

export function downstreamScene(host: HTMLElement, data: DownstreamData): HeroScene {
  const [x0, y0, x1, y1] = data.frame;
  const lat0 = ((y0 + y1) / 2) * (Math.PI / 180);
  const k = 7 / (x1 - x0); // world units per degree of longitude
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const P = (lon: number, lat: number): [number, number] => [(lon - cx) * k * Math.cos(lat0) * 1.18, -(lat - cy) * k];

  const landMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const coastMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const seaMat = new THREE.MeshStandardMaterial({ roughness: 1 });
  const riverMat = new THREE.MeshStandardMaterial({ roughness: 0.4, emissiveIntensity: 0.35 });
  const glowMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.28, depthWrite: false });
  const dropMat = new THREE.MeshStandardMaterial({ roughness: 0.35 });
  const ringMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  // A soft disc: strongest at the mouth, fading out (a radial alpha texture).
  const fade = document.createElement("canvas");
  fade.width = fade.height = 128;
  const g2 = fade.getContext("2d")!;
  const rg = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, "rgba(255,255,255,1)");
  rg.addColorStop(1, "rgba(255,255,255,0)");
  g2.fillStyle = rg;
  g2.fillRect(0, 0, 128, 128);
  const washMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, alphaMap: new THREE.CanvasTexture(fade) });

  const depth = 0.05;
  const land = slab(data.land.map((r) => [r.map(([lon, lat]) => P(lon, lat))]), depth, [landMat, coastMat]);
  const sea = ground(new THREE.Color());
  sea.material = seaMat;
  sea.position.y = -depth;

  // The river: a tube along the route, revealed by its draw range.
  const pts = data.route.map(([lon, lat]) => {
    const [x, z] = P(lon, lat);
    return new THREE.Vector3(x, 0.03, z);
  });
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const SEG = 400;
  const tube = new THREE.TubeGeometry(curve, SEG, 0.026, 6, false);
  const glow = new THREE.TubeGeometry(curve, SEG, 0.075, 6, false);
  const river = new THREE.Mesh(tube, riverMat);
  const halo = new THREE.Mesh(glow, glowMat);
  // The last stretch runs into the sea, below the land's top: lift it onto the water.
  river.castShadow = true;

  // The raindrop: a lathe of a drop profile, tip up.
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI;
    const r = Math.sin(a) * (1 - 0.55 * (i / 16)) * 0.13;
    const y = -Math.cos(a) * 0.13 + (i / 16) * 0.14;
    profile.push(new THREE.Vector2(Math.max(0, r), y));
  }
  profile.push(new THREE.Vector2(0, 0.32));
  const drop = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), dropMat);
  drop.castShadow = true;

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), ringMat);
  ring.rotation.x = -Math.PI / 2;
  const mouth = pts[pts.length - 1];
  const wash = new THREE.Mesh(new THREE.CircleGeometry(1, 48), washMat);
  wash.rotation.x = -Math.PI / 2;
  wash.position.set(mouth.x, -depth + 0.004, mouth.z);
  const [px, pz] = P(data.pin[0], data.pin[1]);
  const focus = new THREE.Vector3((px + mouth.x) / 2, 0, (pz + mouth.z) / 2 + 0.25);
  const reach = Math.hypot(px - mouth.x, pz - mouth.z) * 1.15 + 1.2;

  const st = stage(
    host,
    [5.9, 6.4],
    (t) => {
      // 0-0.8 the drop falls, 0.8-1.4 its ripple, 1-4.4 the river runs, 4.4-5.6 the sea
      // washes, 6.4-7.2 everything fades back.
      const back = span(t, 6.4, 7.2);
      const fall = span(t, 0, 0.8);
      const run = span(t, 1.0, 4.4) * (1 - back);
      const shown = Math.floor(run * SEG) * 6 * 6;
      tube.setDrawRange(0, shown);
      glow.setDrawRange(0, shown);
      riverMat.opacity = glowMat.opacity = 1;
      halo.visible = river.visible = run > 0.002;
      const head = run > 0 ? curve.getPointAt(Math.min(0.999, run)) : new THREE.Vector3(px, 0.03, pz);
      const landed = t >= 0.8;
      drop.visible = back < 0.95;
      drop.position.set(head.x, landed ? 0.16 : 0.16 + (1 - fall) * 2.6, head.z);
      drop.scale.setScalar(1 - back);
      const rip = span(t, 0.8, 1.6);
      ring.visible = rip > 0 && rip < 1;
      ring.position.set(px, 0.012, pz);
      ring.scale.setScalar(0.1 + rip * 0.55);
      ringMat.opacity = 0.7 * (1 - rip);
      const w = span(t, 4.3, 5.8) * (1 - back);
      wash.visible = w > 0;
      wash.scale.setScalar(0.2 + w * 1.6);
      washMat.opacity = 0.45 * (1 - w * 0.4);
      // Framed on the stretch between the pin and the mouth, turning slowly around it.
      const a = 0.25 + Math.sin((t / PERIOD) * Math.PI * 2) * 0.1;
      st.camera.position.set(focus.x + Math.sin(a) * reach, reach * 1.05, focus.z + Math.cos(a) * reach);
      st.camera.lookAt(focus.x, 0, focus.z);
    },
    (camera, aspect) => {
      camera.fov = aspect < 1.2 ? 44 : 30;
    },
  );
  st.scene.add(sea, land, halo, river, drop, ring, wash);

  function setTheme() {
    seaMat.color = token(host, "--color-sea", "#d3e4f3");
    landMat.color = token(host, "--color-land", "#eef0ec");
    coastMat.color = token(host, "--color-coast", "#8fa7bf");
    const blue = token(host, "--color-drop", "#155eef");
    riverMat.color = blue;
    riverMat.emissive = blue;
    glowMat.color = blue;
    washMat.color = blue;
    const c = token(host, "--color-coral", "#f2545b");
    dropMat.color = c;
    ringMat.color = c;
    st.hemi.intensity = document.documentElement.dataset.theme === "dark" ? 1.1 : 1.6;
    st.redraw();
  }
  setTheme();
  return { setTheme, destroy: st.destroy };
}

/** Ripple: a circle grows from a tap until it holds half the population, then the smallest
 *  one drops in, in gold. */
export function circleScene(host: HTMLElement, data: CircleData): HeroScene {
  const S = 6 / 1000;
  const P = (x: number, y: number): [number, number] => [(x - 500) * S, (y - 500) * S];
  const paper = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const side = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const coral = new THREE.MeshStandardMaterial({ roughness: 0.55 });
  const grey = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const floorMat = new THREE.MeshStandardMaterial({ roughness: 1 });
  const depth = 0.12;
  const country = slab(data.outline.map((r) => [r.map(([x, y]) => P(x, y))]), depth, [paper, side]);

  // A circle lying on the paper: a line and a faint fill, at a radius of 1 and scaled.
  const disc = ([x, y, r]: [number, number, number], lift: number) => {
    const line = new THREE.MeshBasicMaterial({ transparent: true });
    const fill = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
    const g = new THREE.Group();
    const [px, pz] = P(x, y);
    const R = r * S;
    const ring = new THREE.Mesh(new THREE.BufferGeometry(), line);
    const face = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), fill);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 28), line);
    g.add(ring, face, pin);
    let drawn = -1;
    return {
      g,
      line,
      fill,
      R,
      set(k: number, y0: number, seen: number) {
        g.position.set(px, lift + y0, pz);
        g.visible = seen > 0.01;
        line.opacity = seen;
        fill.opacity = 0.16 * seen;
        const now = Math.max(0.02, R * k);
        face.scale.setScalar(now);
        if (Math.abs(now - drawn) < 0.002) return;
        drawn = now;
        // The line keeps its width as the circle grows.
        ring.geometry.dispose();
        ring.geometry = new THREE.RingGeometry(Math.max(0.001, now - 0.035), now + 0.035, 72).rotateX(-Math.PI / 2);
      },
    };
  };
  const mine = disc(data.tap, 0.012);
  const best = disc(data.best, 0.02);

  const max = Math.max(...data.points.map((p) => p[2]));
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  const far = (p: number[]) => Math.hypot(p[0] - data.tap[0], p[1] - data.tap[1]) / data.tap[2];
  const cols = (inside: boolean, mat: THREE.Material) => {
    const pts = data.points.filter((p) => far(p) <= 1 === inside);
    const mesh = new THREE.InstancedMesh(box, mat, pts.length);
    mesh.castShadow = true;
    return { mesh, pts };
  };
  const inside = cols(true, coral);
  const outside = cols(false, grey);
  const m4 = new THREE.Matrix4();
  const place = (c: { mesh: THREE.InstancedMesh; pts: number[][] }, up: (p: number[]) => number) => {
    c.pts.forEach((p, i) => {
      const [x, z] = P(p[0], p[1]);
      const h = Math.pow(p[2] / max, 0.45) * 1.3 * up(p);
      if (h < 0.004) m4.makeScale(0, 0, 0);
      else m4.makeScale(0.1, h, 0.1).setPosition(x, 0.001, z);
      c.mesh.setMatrixAt(i, m4);
    });
    c.mesh.instanceMatrix.needsUpdate = true;
  };

  const floor = ground(new THREE.Color());
  floor.material = floorMat;
  floor.position.y = -depth;

  const st = stage(
    host,
    [4.4, 6.0],
    (t) => {
      // 0.3-2.4 the circle grows and its people rise, 2.2-3 everyone else, 3.3-4.1 the smallest, 6-6.8 back.
      const back = span(t, 6.0, 6.8);
      const k = span(t, 0.3, 2.4);
      mine.set(k, 0, Math.min(1, t / 0.2) * (1 - back));
      // The people go down again before the smallest circle, which they'd hide.
      const down = span(t, 3.0, 3.7);
      place(inside, (p) => ease((k - far(p)) / 0.18 + (k > 0.999 ? 1 : 0)) * (1 - down) * (1 - back));
      const rest = span(t, 2.2, 3.0) * (1 - down) * (1 - back);
      place(outside, () => rest);
      const drop = span(t, 3.4, 4.2);
      best.set(1, (1 - drop) * 2.2, Math.min(1, Math.max(0, (t - 3.4) / 0.25)) * (1 - back));
      const a = -0.2 + Math.sin((t / PERIOD) * Math.PI * 2) * 0.12;
      st.camera.position.set(Math.sin(a) * 7.2, 9.6, Math.cos(a) * 7.2);
      st.camera.lookAt(0, 0.1, 0.1);
    },
    (camera, aspect) => {
      camera.fov = aspect < 1.4 ? 32 : 27;
    },
  );
  st.scene.add(floor, country, inside.mesh, outside.mesh, mine.g, best.g);

  function setTheme() {
    floorMat.color = token(host, "--color-mat", "#bccdbd");
    paper.color = token(host, "--color-slab", "#fffaf3");
    side.color = token(host, "--color-slab-side", "#e9a68c");
    coral.color = token(host, "--color-coral", "#f2545b");
    grey.color = token(host, "--color-people-other", "#7b8597");
    mine.line.color = mine.fill.color = token(host, "--color-coral", "#f2545b");
    best.line.color = best.fill.color = token(host, "--color-gold", "#d99a00");
    st.hemi.intensity = document.documentElement.dataset.theme === "dark" ? 1.2 : 1.6;
    st.redraw();
  }
  setTheme();
  return { setTheme, destroy: st.destroy };
}
