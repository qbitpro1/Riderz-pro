import "server-only";

import { ApiError } from "./http";
import { readXlsx, XlsxError } from "./xlsx";

/**
 * SPREADSHEETS: the first sheet of an uploaded .xlsx or .csv as a header row plus rows of text.
 * Used by Admin → Products → Bulk import and the seller catalogue upload.
 */

/** Reads the first sheet of an .xlsx or .csv file: its header row and every row as header → text. */
export async function readSheet(file: File): Promise<{ headers: string[]; rows: Record<string, string>[] }> {
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  if (name.endsWith(".csv") || name.endsWith(".tsv") || name.endsWith(".txt")) return fromTable(parseDelimited(buf.toString("utf8").replace(/^﻿/, "")));
  if (!name.endsWith(".xlsx")) throw new ApiError(415, "file_type", "Upload the sheet as .xlsx or .csv (in Google Sheets: File → Download).");
  let sheets: { name: string; rows: string[][] }[];
  try {
    sheets = readXlsx(buf);
  } catch (e) {
    throw new ApiError(400, "bad_sheet", e instanceof XlsxError ? `That .xlsx file could not be read: ${e.message}` : "That .xlsx file could not be read.");
  }
  // The first sheet that has a header row with at least two filled cells (templates often start with an instructions tab).
  for (const ws of sheets) {
    const start = ws.rows.findIndex((r) => r.filter((c) => c.trim()).length >= 2);
    if (start >= 0) return fromTable(ws.rows.slice(start));
  }
  throw new ApiError(400, "empty_sheet", "The sheet has no header row.");
}

function fromTable(table: string[][]): { headers: string[]; rows: Record<string, string>[] } {
  const [head = [], ...body] = table;
  const headers = head.map((h, i) => h.trim() || `Column ${i + 1}`);
  const rows = body.slice(0, 2000).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { headers, rows };
}

/** A CSV (or tab-separated) text as rows of cells, quotes handled. */
function parseDelimited(src: string): string[][] {
  const delim = (src.split("\n")[0].match(/\t/g)?.length ?? 0) > (src.split("\n")[0].match(/,/g)?.length ?? 0) ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(cur);
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}
