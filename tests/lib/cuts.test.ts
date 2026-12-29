import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { loadCuts, loadTaps, rememberOwnCuts } from "../../lib/cuts";

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
});
afterEach(() => vi.unstubAllGlobals());

it("leaves this device's own cuts out of other players'", async () => {
  const mine = { angle: 0.123456789, offset: 512.3456789, share: 0.47 };
  const theirs = { angle: 0.2, offset: 500, share: 0.44 };
  rememberOwnCuts([{ country: "JP", mode: "half", ...mine }]);
  const reply = () => Promise.resolve(new Response(JSON.stringify({ total: 2, cuts: [mine, theirs] }), { headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", vi.fn(reply));
  expect((await loadCuts("JP", "half"))?.cuts).toEqual([theirs]);
  expect((await loadCuts("FR", "half"))?.cuts).toEqual([mine, theirs]); // the same line on another country
});

it("reads Ripple's taps, without this device's own or anything malformed", async () => {
  const mine = { x: 512.3, y: 380.1 };
  const theirs = { x: 500, y: 400.5 };
  rememberOwnCuts([{ country: "ZA", mode: "circle", ...mine }]);
  const reply = () => Promise.resolve(new Response(JSON.stringify({ total: 4, cuts: [mine, theirs, { x: 3 }, null] }), { headers: { "content-type": "application/json" } }));
  const fetched = vi.fn(reply);
  vi.stubGlobal("fetch", fetched);
  expect((await loadTaps("ZA"))?.cuts).toEqual([theirs]);
  expect(String((fetched.mock.calls as unknown[][])[0][0])).toContain("country=ZA&mode=circle");
});
