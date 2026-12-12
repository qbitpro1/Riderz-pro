import { inflateRawSync } from "node:zlib";

/**
 * A SMALL .XLSX READER (no third-party code)
 *
 * An .xlsx file is a ZIP of XML files. The bulk product import only needs the text of every cell of
 * one sheet, so this reads the ZIP with Node's own zlib and the few XML parts it needs: the workbook
 * (sheet order), its relationships (which file each sheet is), the shared strings and the sheets.
 * Formatting, formulas and dates are not interpreted: a cell gives its stored value as text.
 *
 * Limits keep a hostile file harmless: at most 400 entries, 60 MB unpacked in all.
 */

const MAX_ENTRIES = 400;
const MAX_UNPACKED = 60 * 1024 * 1024;

export class XlsxError extends Error {}

/** The files of a ZIP archive whose names `want` accepts, unpacked. */
export function unzip(buf: Buffer, want: (name: string) => boolean): Map<string, Buffer> {
  // End of central directory: the last 22+ bytes, found by its signature.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new XlsxError("Not a ZIP file.");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  if (count > MAX_ENTRIES) throw new XlsxError("Too many parts in the file.");
  const out = new Map<string, Buffer>();
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new XlsxError("Damaged ZIP directory.");
    const method = buf.readUInt16LE(p + 10);
    const packed = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (!want(name)) continue;
    total += size;
    if (total > MAX_UNPACKED) throw new XlsxError("The file is too large once unpacked.");
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) throw new XlsxError("Damaged ZIP entry.");
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + packed);
    if (method === 0) out.set(name, Buffer.from(data));
    else if (method === 8) out.set(name, inflateRawSync(data, { maxOutputLength: Math.max(size, 1) + 1024 }));
    else throw new XlsxError("Unsupported compression in the file.");
  }
  return out;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()],
  );

/** The text of every <t> inside a fragment (a shared string can be split into styled runs). */
const runs = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join("");

const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** "AB" → 27 (0-based column index). */
function column(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, "")) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function sheetRows(xml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  for (const rm of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b([^>]*)\/>/g)) {
    const rowAttrs = rm[1] ?? rm[3] ?? "";
    const r = Number(attr(` ${rowAttrs}`, "r") ?? rows.length + 1) - 1;
    const cells: string[] = [];
    let next = 0;
    for (const cm of (rm[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tag = ` ${cm[1]}`;
      const ref = attr(tag, "r");
      const at = ref ? column(ref) : next;
      next = at + 1;
      const body = cm[2] ?? "";
      const type = attr(tag, "t");
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let text = "";
      if (type === "s") text = v !== undefined ? (shared[Number(v)] ?? "") : "";
      else if (type === "inlineStr") text = runs(body);
      else if (type === "b") text = v === "1" ? "TRUE" : v === "0" ? "FALSE" : "";
      // Numbers: Google Sheets stores 981 as "981.0"; a whole number reads as written.
      else text = v !== undefined ? decode(v).replace(/^(-?\d+)\.0+$/, "$1") : "";
      cells[at] = text;
    }
    rows[r] = Array.from(cells, (c) => c ?? "");
  }
  return Array.from(rows, (r) => r ?? []);
}

/** Every sheet of an .xlsx file, in workbook order, as rows of cell text. */
export function readXlsx(buf: Buffer): { name: string; rows: string[][] }[] {
  const parts = unzip(buf, (n) => n === "xl/workbook.xml" || n === "xl/_rels/workbook.xml.rels" || n === "xl/sharedStrings.xml" || /^xl\/worksheets\/[^/]+\.xml$/.test(n));
  const workbook = parts.get("xl/workbook.xml")?.toString("utf8");
  if (!workbook) throw new XlsxError("Not an Excel workbook.");
  const rels = new Map(
    [...(parts.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "").matchAll(/<Relationship\b([^>]*)\/?>/g)].map((m) => {
      const target = attr(` ${m[1]}`, "Target") ?? "";
      return [attr(` ${m[1]}`, "Id") ?? "", target.startsWith("/") ? target.slice(1) : `xl/${target}`];
    }),
  );
  const sharedXml = parts.get("xl/sharedStrings.xml")?.toString("utf8") ?? "";
  const shared = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => runs(m[1]));
  const sheets: { name: string; rows: string[][] }[] = [];
  for (const m of workbook.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const tag = ` ${m[1]}`;
    const file = rels.get(attr(tag, "r:id") ?? "");
    const xml = file ? parts.get(file)?.toString("utf8") : undefined;
    if (xml) sheets.push({ name: decode(attr(tag, "name") ?? ""), rows: sheetRows(xml, shared) });
  }
  return sheets;
}
