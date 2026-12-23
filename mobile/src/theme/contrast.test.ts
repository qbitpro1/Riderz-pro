import { dark, light, type Colors } from "./tokens";

/** WCAG contrast ratio of two #RRGGBB colours. */
function ratio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

const pairs: [keyof Colors, keyof Colors][] = [
  ...(["text", "muted", "dim", "accent", "gold", "danger", "good"] as const).flatMap((t) => [[t, "bg"], [t, "surface"]] as [keyof Colors, keyof Colors][]),
  ["onPrimary", "primary"],
  ["onAccent", "accent"],
  ["good", "goodBg"],
];

describe.each([["dark", dark], ["light", light]] as const)("%s colours can be read", (_name, c) => {
  it.each(pairs)("%s on %s", (fg, bg) => {
    expect(ratio(c[fg], c[bg])).toBeGreaterThanOrEqual(4.5);
  });
  // Icons and the edges that show what is picked or can be pressed: 3 is enough for a shape.
  it.each([["accent", "bg"], ["dim", "surface"], ["good", "surface"], ["danger", "surface"], ["goodBg", "good"]] as [keyof Colors, keyof Colors][])("%s as a shape on %s", (fg, bg) => {
    expect(ratio(c[fg], c[bg])).toBeGreaterThanOrEqual(3);
  });
});
