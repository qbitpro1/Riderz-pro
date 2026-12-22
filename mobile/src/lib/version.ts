/** Is this app older than the oldest one the server still works with? "1.9.0" is older than "1.10.0". */
export function isTooOld(mine: string, oldest: string): boolean {
  const n = (v: string) => v.split(".").map((x) => Number.parseInt(x, 10) || 0);
  const [a, b] = [n(mine), n(oldest)];
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  return false;
}
