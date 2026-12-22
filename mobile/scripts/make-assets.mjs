// Draws the app icon, Android icon layers, splash logos and notification icon from the website's own
// logo. Run from the repository root after `npm ci` there (it borrows the website's sharp):
//   node mobile/scripts/make-assets.mjs
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sharp = createRequire(process.env.SHARP_FROM || path.join(root, "package.json"))("sharp");
const out = path.join(root, "mobile/assets");
mkdirSync(out, { recursive: true });

// The car emblem (website icon) and the full logo with the wordmark.
const icon = readFileSync(path.join(root, "src/app/icon.svg"), "utf8");
const [ink, red] = [...icon.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
const paths = readFileSync(path.join(root, "src/components/brand/logo-paths.ts"), "utf8");
const logo = Object.fromEntries([...paths.matchAll(/export const (\w+)\s*=\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]));
const RED = "#f03030";

/** The emblem centred on a square; `width` is its share of the square's side. */
const emblem = ({ width, bg, inkColour, redColour }) => {
  const box = { x: 29.5, y: 4.1, w: 103.8, h: 37.9 }; // where the emblem sits in its own drawing
  const s = (width * 1024) / box.w;
  const x = (1024 - box.w * s) / 2 - box.x * s;
  const y = (1024 - box.h * s) / 2 - box.y * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ""}<g transform="translate(${x} ${y}) scale(${s})"><path fill="${inkColour}" fill-rule="evenodd" d="${ink}"/><path fill="${redColour}" fill-rule="evenodd" d="${red}"/></g></svg>`;
};
const wordmark = (inkColour) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${logo.LOGO_VIEWBOX}"><path fill="${inkColour}" fill-rule="evenodd" d="${logo.LOGO_INK}"/><path fill="${RED}" fill-rule="evenodd" d="${logo.LOGO_RED}"/></svg>`;

const save = (svg, name, width, opts = {}) => {
  let img = sharp(Buffer.from(svg), { density: 300 }).resize({ width });
  if (opts.flat) img = img.flatten({ background: "#ffffff" });
  return img.png({ compressionLevel: 9 }).toFile(path.join(out, name));
};

await Promise.all([
  save(emblem({ width: 0.8, bg: "#ffffff", inkColour: "#111417", redColour: RED }), "icon.png", 1024, { flat: true }),
  // Android cuts its icons to a circle or squircle: only the middle 61% is always visible.
  save(emblem({ width: 0.56, inkColour: "#111417", redColour: RED }), "android-foreground.png", 1024),
  save(emblem({ width: 0.56, inkColour: "#ffffff", redColour: "#ffffff" }), "android-monochrome.png", 1024),
  save(emblem({ width: 0.92, inkColour: "#ffffff", redColour: "#ffffff" }), "notification.png", 96),
  save(wordmark("#0a0c0f"), "splash-light.png", 900),
  save(wordmark("#f4f5f6"), "splash-dark.png", 900),
  save(emblem({ width: 0.84, bg: "#ffffff", inkColour: "#111417", redColour: RED }), "favicon.png", 96, { flat: true }),
]);
console.log("assets written to mobile/assets");
