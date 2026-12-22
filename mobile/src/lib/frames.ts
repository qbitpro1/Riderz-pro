/** What a scrolling test found, from the time between drawn frames (milliseconds). */
export type FrameReport = { fps: number; slow: number; worst: number; frames: number };

/** `slow` counts frames that took over two 60 Hz frames, the ones a person notices. */
export function summarise(gaps: number[]): FrameReport | null {
  if (gaps.length === 0) return null;
  const total = gaps.reduce((n, g) => n + g, 0);
  return { fps: Math.round((gaps.length / total) * 1000), slow: gaps.filter((g) => g > 34).length, worst: Math.round(Math.max(...gaps)), frames: gaps.length };
}

/** The target in plan.md: at least 55 frames a second, with under 1% slow frames. */
export const smoothEnough = (r: FrameReport) => r.fps >= 55 && r.slow <= r.frames * 0.01;
