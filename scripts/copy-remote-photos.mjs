/**
 * Copies product photos that still sit on other websites into our own database, so pages don't wait for
 * those sites. Heavy work runs here, not on the server; nothing is changed until the SQL file is run.
 *
 *   node scripts/copy-remote-photos.mjs fetch <urls.txt> <folder>   download and shrink (run again to retry the missing ones)
 *   node scripts/copy-remote-photos.mjs sql <folder> <out.sql>      write one transaction: the photos, then the products
 *
 * Sizes and quality match src/lib/server/files.ts (saveCatalogPhoto). A photo that can't be fetched keeps
 * its old address. Order, alt text and everything else on the product stay as they are at that moment.
 */
import { createHash, randomBytes } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import path from "node:path";
import sharp from "sharp";

const [mode, a, b] = process.argv.slice(2);
const key = (url) => createHash("sha256").update(url).digest("hex").slice(0, 24);

if (mode === "fetch") {
  const urls = readFileSync(a, "utf8").split("\n").filter(Boolean);
  mkdirSync(b, { recursive: true });
  const end = Date.now() + Number(process.env.SECONDS_MAX ?? 3600) * 1000;
  const todo = urls.filter((u) => !existsSync(path.join(b, `${key(u)}.webp`)));
  let done = 0;
  const failed = [];
  const worker = async () => {
    while (todo.length && Date.now() < end) {
      const url = todo.shift();
      let why = "";
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { "user-agent": "CatalogImport/1.0" } });
          if (!res.ok) {
            why = String(res.status);
            if (res.status === 404 || res.status === 410) break;
            throw new Error(why);
          }
          const input = Buffer.from(await res.arrayBuffer());
          const out = await sharp(input).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
          writeFileSync(path.join(b, `${key(url)}.webp`), out);
          why = "";
          break;
        } catch (e) {
          why = e?.message ?? String(e);
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        }
      }
      if (why) failed.push(`${why}\t${url}`);
      else done++;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  writeFileSync(path.join(b, "map.json"), JSON.stringify(Object.fromEntries(urls.map((u) => [u, key(u)]))));
  writeFileSync(path.join(b, "failed.txt"), failed.join("\n"));
  console.log(`${done} fetched, ${failed.length} failed, ${todo.length} left`);
} else if (mode === "sql") {
  const map = JSON.parse(readFileSync(path.join(a, "map.json"), "utf8"));
  const out = createWriteStream(b);
  const write = async (s) => { if (!out.write(s)) await once(out, "drain"); };
  const q = (s) => `'${s.replaceAll("'", "''")}'`;
  await write("BEGIN;\nCREATE TEMP TABLE photo_map (url text PRIMARY KEY, src text NOT NULL) ON COMMIT DROP;\n");
  // The same picture under two addresses is stored once.
  const ids = new Map();
  let n = 0, bytes = 0;
  for (const [url, k] of Object.entries(map)) {
    const file = path.join(a, `${k}.webp`);
    if (!existsSync(file) || statSync(file).size === 0) continue;
    const data = readFileSync(file);
    const hash = createHash("sha256").update(data).digest("hex");
    if (!ids.has(hash)) {
      ids.set(hash, `fil_${randomBytes(16).toString("base64url")}`);
      await write(`INSERT INTO files (id, vendor_id, kind, mime, size_bytes, data) VALUES (${q(ids.get(hash))}, NULL, 'catalog_photo', 'image/webp', ${data.length}, decode('${data.toString("base64")}', 'base64'));\n`);
      bytes += data.length;
    }
    await write(`INSERT INTO photo_map VALUES (${q(url)}, ${q(`/api/files/${ids.get(hash)}`)});\n`);
    n++;
  }
  await write(`WITH changed AS (
  UPDATE catalog_products c SET
    detail = jsonb_set(c.detail, '{images}', (
      SELECT jsonb_agg(CASE WHEN m.src IS NULL THEN e.x ELSE jsonb_set(e.x, '{src}', to_jsonb(m.src)) END ORDER BY e.n)
        FROM jsonb_array_elements(c.detail->'images') WITH ORDINALITY e(x, n) LEFT JOIN photo_map m ON m.url = e.x->>'src')),
    item = CASE WHEN EXISTS (SELECT 1 FROM photo_map m WHERE m.url = c.item->'image'->>'src')
      THEN jsonb_set(c.item, '{image,src}', (SELECT to_jsonb(m.src) FROM photo_map m WHERE m.url = c.item->'image'->>'src')) ELSE c.item END,
    updated_at = now()
  WHERE jsonb_array_length(c.detail->'images') > 0
    AND EXISTS (SELECT 1 FROM jsonb_array_elements(c.detail->'images') e(x) JOIN photo_map m ON m.url = e.x->>'src')
  RETURNING slug
)
INSERT INTO audit_log (actor_type, actor, action, detail)
SELECT 'system', 'copy-remote-photos', 'catalog.photos_copied', jsonb_build_object('products', count(*), 'photos', (SELECT count(*) FROM photo_map), 'was', (SELECT jsonb_agg(jsonb_build_array(src, url)) FROM photo_map)) FROM changed;
COMMIT;
`);
  out.end();
  await once(out, "finish");
  console.log(`${n} photos (${ids.size} different, ${(bytes / 1e6).toFixed(0)} MB) → ${b}`);
} else {
  console.error("Use: fetch <urls.txt> <folder> | sql <folder> <out.sql>");
  process.exit(1);
}
