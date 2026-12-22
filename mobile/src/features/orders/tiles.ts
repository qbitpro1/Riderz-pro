export type Point = { lat: number; lng: number };

const TILE = 256;
const MAX_ZOOM = 17;

/** Where a point lies on the flat world map at this zoom, in pixels (the usual web map projection). */
export function project({ lat, lng }: Point, zoom: number): { x: number; y: number } {
  const size = TILE * 2 ** zoom;
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * size, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size };
}

/** The closest view that shows every point with room around it. */
export function fit(points: Point[], width: number, height: number, room = 48): { zoom: number; left: number; top: number } {
  let zoom = MAX_ZOOM;
  for (; zoom > 3; zoom--) {
    const p = points.map((x) => project(x, zoom));
    const w = Math.max(...p.map((a) => a.x)) - Math.min(...p.map((a) => a.x));
    const h = Math.max(...p.map((a) => a.y)) - Math.min(...p.map((a) => a.y));
    if (w <= width - room * 2 && h <= height - room * 2) break;
  }
  const p = points.map((x) => project(x, zoom));
  const midX = (Math.max(...p.map((a) => a.x)) + Math.min(...p.map((a) => a.x))) / 2;
  const midY = (Math.max(...p.map((a) => a.y)) + Math.min(...p.map((a) => a.y))) / 2;
  return { zoom, left: midX - width / 2, top: midY - height / 2 };
}

/** The map squares that cover the view, and where each goes. */
export function tilesFor(view: { zoom: number; left: number; top: number }, width: number, height: number): { key: string; url: string; x: number; y: number }[] {
  const n = 2 ** view.zoom;
  const out = [];
  for (let ty = Math.floor(view.top / TILE); ty * TILE < view.top + height; ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = Math.floor(view.left / TILE); tx * TILE < view.left + width; tx++) {
      const wrapped = ((tx % n) + n) % n;
      out.push({ key: `${view.zoom}/${tx}/${ty}`, url: `https://tile.openstreetmap.org/${view.zoom}/${wrapped}/${ty}.png`, x: tx * TILE - view.left, y: ty * TILE - view.top });
    }
  }
  return out;
}
