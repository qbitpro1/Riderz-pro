import { smoothEnough, summarise } from "./frames";

test("a steady 60 frames a second passes", () => {
  const r = summarise(Array(600).fill(1000 / 60))!;
  expect(r).toEqual({ fps: 60, slow: 0, worst: 17, frames: 600 });
  expect(smoothEnough(r)).toBe(true);
});

test("stutter fails even when the average looks fine", () => {
  const r = summarise([...Array(580).fill(16), ...Array(10).fill(60)])!;
  expect(r.fps).toBeGreaterThanOrEqual(55);
  expect(r.slow).toBe(10);
  expect(smoothEnough(r)).toBe(false);
});

test("nothing measured gives no result", () => expect(summarise([])).toBeNull());
