/** One cell. A value that a spreadsheet would run as a formula gets a ' in front, so it stays text. */
const cell = (v: string) => (/[",\n\r]/.test(v) || /^[=+\-@]/.test(v) ? `"${(/^[=+\-@]/.test(v) ? "'" : "") + v.replace(/"/g, '""')}"` : v);

/** Rows as a CSV file that Excel opens in the right alphabet. */
export const toCsv = (rows: string[][]): string => "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
