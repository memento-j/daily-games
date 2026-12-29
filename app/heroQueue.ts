// The hero's heavy pictures (the four tiles' 3D scenes and the globe behind them) each start a
// WebGL context and compile shaders, tens of milliseconds of main-thread work apiece. Started all
// at once, during the hero's entrance, they made its words and tiles stutter as they rose. So they
// wait in line: nothing before the page has loaded, then one at a time, each in a moment the
// browser has free (with a short cap, so a busy page doesn't keep them waiting long), and not
// before the entrance has played out (about 1.7 s after the first paint): the tiles show their
// ground colour until then, and each scene fades in over it.

type Task = () => unknown | Promise<unknown>;

const idle = (cap: number) =>
  new Promise<void>((done) => {
    if ("requestIdleCallback" in window) requestIdleCallback(() => done(), { timeout: cap });
    else setTimeout(done, 16);
  });

const loaded = () =>
  new Promise<void>((done) => {
    if (document.readyState === "complete") done();
    else addEventListener("load", () => done(), { once: true });
  });

/** The hero's entrance (its words and tiles rising, globals.css "homepage motion") played out. */
const entrance = () => {
  const hero = document.querySelector(".hero");
  const rising = (hero?.getAnimations({ subtree: true }) ?? []).filter((a) => a instanceof CSSAnimation && /^home-(rise|word)$/.test(a.animationName));
  return Promise.all(rising.map((a) => a.finished.catch(() => undefined)));
};

let line: Promise<void> | null = null;

/** Runs `task` after the ones queued before it, in a free moment once the page has loaded and
 *  the hero's entrance has played. */
export function afterEntrance(task: Task): Promise<void> {
  line = (line ?? loaded().then(entrance).then(() => undefined))
    .then(() => idle(400))
    .then(async () => {
      try {
        await task();
      } catch (err) {
        console.warn("hero:", err);
      }
    });
  return line;
}
