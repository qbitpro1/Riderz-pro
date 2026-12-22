import type { CardProduct } from "@/features/catalog/ProductCard";

const NAMES = ["All-Weather Body Cover", "Leatherette Seat Cover Set", "7D Floor Mats, Full Set", "Projector Headlamp Pair", "Tyre Inflator, 150 PSI", "Dash Camera with GPS", "Roof Rails, Matte Black", "Bike Body Cover"];

/** Made-up products for the design page and the scrolling test. Never shown to shoppers. */
export function sampleProducts(count: number): CardProduct[] {
  return Array.from({ length: count }, (_, i) => {
    const price = 499 + ((i * 737) % 9000);
    const kind = i % 12;
    return {
      slug: `sample-${i}`,
      title: NAMES[i % NAMES.length]!,
      brand: i % 3 === 0 ? "Riderzpro" : "Autoform",
      price,
      mrp: i % 4 === 0 ? price : Math.round(price * 1.4),
      image: { uri: `https://picsum.photos/seed/riderzpro-${i}/360/360` },
      buyable: kind !== 5,
      note: kind === 5 ? "Coming soon" : null,
      fits: i % 5 === 1,
      hasOptions: kind === 7,
    };
  });
}
