import type { Article } from "../types";

export const coverCare: Article = {
  slug: "how-to-use-and-wash-vehicle-cover",
  topic: "covers",
  title: "How to put on, wash and store a car or bike cover",
  metaTitle: "How to Put On, Wash and Store a Car or Bike Cover",
  description: "Can a car cover go in the washing machine? How long should a bike cool first? Simple steps to fit, clean, dry and fold a vehicle cover so it lasts longer.",
  date: "2026-12-28",
  image: { src: "/media/covers/car-camo.webp", alt: "Jungle camouflage Riderzpro car body cover on a car", width: 1200, height: 680, cut: true },
  blocks: [
    { p: "Most covers do not wear out. They are pulled over a hot silencer, packed away wet, or scrubbed with a hard brush. A few habits will keep one going much longer." },
    { h2: "Putting a cover on a bike or scooter" },
    {
      ol: [
        "**Wait for the heat to go.** Hold your hand near the silencer and engine without touching. If you feel heat, wait. Hot metal can melt or mark cover fabric.",
        "Put the bike on its main stand if it has one. It stands straighter and the cover hangs evenly.",
        "Start at the front. Hook the cover over the headlamp and the mirrors.",
        "Pull it back over the seat and down over the tail.",
        "Tuck the elastic under both wheels, so the wind cannot get in from below.",
        "Keep the cloth off the ground on the silencer side. If the bike may be started by somebody else, take the cover off completely first.",
      ],
    },
    { p: "Charging an electric scooter? Follow the maker's manual. If it does not clearly allow charging under a cover, charge it uncovered and keep the charger in the open air." },
    { h2: "Putting a cover on a car" },
    {
      ol: [
        "Dust the car, or wash it and let it dry.",
        "Fold down or unscrew a long antenna.",
        "Lay the rolled cover on the roof and unroll it to both ends.",
        "Fit the mirror pockets, then the front bumper, then the rear.",
        "Close the straps or pull the elastic hem below the bumpers.",
      ],
    },
    { p: "Two people can do it in about a minute. Alone, it gets easier after the third time. Mark the front edge inside with a small stitch or a bit of coloured thread and you will never put it on backwards." },
    { h2: "How to wash a car or bike cover" },
    { p: "Read the label on the cover first. If it has no washing instructions, this gentle way is safe for most synthetic covers:" },
    {
      ol: [
        "Shake it out, or hang it up and brush off loose dust with a soft brush.",
        "Rinse the outside with a hose. Keep a pressure washer away from the seams.",
        "Wash with cool water, a little mild liquid soap and a sponge. Go easy on the piping and the elastic.",
        "Rinse until no foam comes out. Soap left in the cloth attracts dust.",
        "Hang it in the shade until it is completely dry, seams and elastic too.",
      ],
    },
    { h3: "Can it go in the washing machine?" },
    { p: "Only if the label says so. A car cover is often too large for a home machine, and the drum can tear the hem. Leave out bleach and fabric softener, which can spoil a water-resistant finish. Do not tumble dry or iron it." },
    { h2: "How often?" },
    {
      table: {
        caption: "How often to shake out and wash a cover",
        head: ["Where it is used", "Shake it out", "Wash it"],
        rows: [
          ["Open parking, dusty road", "Every time you take it off", "About once a month"],
          ["Under trees", "Every time, and wipe off droppings the same day", "Every two to four weeks"],
          ["Basement", "Once a week", "Every two to three months"],
        ],
      },
    },
    { p: "Treat these as a starting point. If your palm comes away grey after touching the inside, it is time." },
    { h2: "Drying and storing it" },
    { p: "A cover folded wet smells within days and can grow mould. In the monsoon, hang it on a balcony rail or over two chairs until it is dry. Then fold it with the inside facing in, and keep it in a cloth bag rather than a sealed plastic one. A clean corner of the boot is fine. Next to an oily jack is not." },
    { h2: "When to replace it" },
    {
      ul: [
        "Water soaks straight through where it used to run off.",
        "The fabric tears with a light pull, or leaves powder on your hands. That is sun damage.",
        "The elastic has gone slack and the cover lifts in the wind.",
        "There is grit in the inside that no longer washes out.",
      ],
    },
    { products: { shelf: "covers-guards/bike-covers", title: "Bike and scooter covers", limit: 3 } },
  ],
  faq: [
    { q: "Is a car cover washable?", a: "Yes, nearly all of them, by hand with cool water and mild soap. Check the label before you use a machine." },
    { q: "How long should I wait before covering a bike?", a: "Until you feel no heat with your hand held near the silencer. That can take half an hour or more after a long ride, longer on a hot day." },
    { q: "Can I leave the cover on in the rain?", a: "Yes, if it was put on dry and is held down well. Take it off afterwards and let the vehicle and the cover dry." },
  ],
  related: ["does-car-cover-scratch-paint", "bike-cover-size-guide", "how-to-choose-car-cover-india"],
  shop: [{ label: "Bike covers", href: "/shop/covers-guards/bike-covers" }, { label: "Car covers", href: "/shop/covers-guards/car-covers" }],
};
