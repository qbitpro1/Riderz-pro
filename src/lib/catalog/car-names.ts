const parts = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * The cars whose name has what was typed, from the start of a word on: "XUV 700", "xuv700" and "Alto K-10" find
 * theirs, and "i20" doesn't find "Type III (2022)".
 */
export function findCars<T extends { car: string }>(cars: T[], typed: string): T[] {
  const words = parts(typed);
  if (words.length === 0) return cars;
  return cars.filter((c) => {
    const name = parts(c.car);
    const has = (w: string) => name.some((_, i) => name.slice(i).join("").startsWith(w));
    return has(words.join("")) || words.every(has);
  });
}
