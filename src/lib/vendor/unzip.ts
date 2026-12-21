/**
 * Reads the photos out of a .zip in the browser, so a seller can upload one zip instead of a
 * folder. No library: it reads the zip's central directory and inflates each entry with the
 * browser's own DecompressionStream ("deflate-raw"). Stored (0) and deflated (8) entries are
 * supported, which is what Windows, macOS and phone zip tools write. ZIP64 and encrypted zips are not.
 */

export type ZipEntry = { path: string; data: Blob };

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

export class ZipError extends Error {}

async function inflate(raw: Blob): Promise<Blob> {
  const stream = raw.stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).blob();
}

/** Every file in the zip whose name passes `keep`, with its path inside the zip. */
export async function unzip(file: Blob, keep: (path: string) => boolean = () => true): Promise<ZipEntry[]> {
  // The end-of-central-directory record sits in the last 22 bytes plus up to 64 KB of comment.
  const tailStart = Math.max(0, file.size - 22 - 0xffff);
  const tail = new DataView(await file.slice(tailStart).arrayBuffer());
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError("This file is not a zip.");
  const count = tail.getUint16(eocd + 10, true);
  const dirSize = tail.getUint32(eocd + 12, true);
  const dirOffset = tail.getUint32(eocd + 16, true);
  if (dirOffset === 0xffffffff || count === 0xffff) throw new ZipError("This zip is too large. Split it into zips under 4 GB.");

  const dir = new DataView(await file.slice(dirOffset, dirOffset + dirSize).arrayBuffer());
  const utf8 = new TextDecoder();
  const out: ZipEntry[] = [];
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (dir.getUint32(p, true) !== CENTRAL) throw new ZipError("This zip is damaged.");
    const flags = dir.getUint16(p + 8, true);
    const method = dir.getUint16(p + 10, true);
    const compressed = dir.getUint32(p + 20, true);
    const nameLen = dir.getUint16(p + 28, true);
    const extraLen = dir.getUint16(p + 30, true);
    const commentLen = dir.getUint16(p + 32, true);
    const localOffset = dir.getUint32(p + 42, true);
    const path = utf8.decode(new Uint8Array(dir.buffer, dir.byteOffset + p + 46, nameLen));
    p += 46 + nameLen + extraLen + commentLen;

    if (path.endsWith("/") || path.startsWith("__MACOSX/") || /(^|\/)\._/.test(path) || !keep(path)) continue;
    if (flags & 1) throw new ZipError("This zip has a password. Zip the photos again without one.");
    if (method !== 0 && method !== 8) throw new ZipError(`"${path}" uses a kind of zip compression we can't read. Zip the photos again with your computer's own zip tool.`);

    const local = new DataView(await file.slice(localOffset, localOffset + 30).arrayBuffer());
    if (local.getUint32(0, true) !== LOCAL) throw new ZipError("This zip is damaged.");
    const start = localOffset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
    const raw = file.slice(start, start + compressed);
    out.push({ path, data: method === 0 ? raw : await inflate(raw) });
  }
  return out;
}
