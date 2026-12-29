import type { Article } from "../types";

export const bikeCoverSize: Article = {
  slug: "bike-cover-size-guide",
  topic: "covers",
  title: "Bike cover size guide: Activa, Splendor, Classic 350 and more",
  metaTitle: "Bike Cover Size Guide: Activa, Splendor, Classic 350",
  description: "Why XL from one shop is L from another, how to measure your bike or scooty in two minutes, and the sizes of popular Indian models in millimetres.",
  date: "2026-12-28",
  image: { src: "/media/covers/bike-silver.webp", alt: "Silver Riderzpro bike cover with black piping", width: 1200, height: 871, cut: true },
  blocks: [
    { p: "There is no common size chart for bike covers in India. One brand puts a Pulsar 150 under M, another under L. So do not start with the letter. Start with your model's name, and if a shop does not list it, use a measuring tape." },
    { h2: "The easy way: buy by model" },
    { p: "If the cover is sold for your exact model, you can skip the chart. We list our [bike covers by model](/shop/covers-guards/bike-covers), from the Splendor Plus and the Activa to the Himalayan 450, and electric scooters such as the Ola S1 and Ather Rizta." },
    { p: "Take care with names that look alike. A Splendor Plus is not a Super Splendor, a Jupiter 110 is not a Jupiter 125, and a Himalayan 450 has a tall windscreen that a Classic does not." },
    { h2: "How to measure your bike or scooty" },
    {
      ol: [
        "**Length:** put the bike on its main stand. Measure from the front of the front tyre to the end of the tail or number plate, whichever sticks out more.",
        "**Height:** from the ground to the highest point. That is usually the mirrors, a windscreen or a top box.",
        "**Width:** across the widest point, mirror to mirror.",
        "Add what you have fitted: leg guard, saddle stay, carrier, phone holder.",
      ],
    },
    { p: "A cover should be longer than the bike, because the cloth also has to come down over both wheels. When you are between two sizes, take the larger one if it has elastic all round the bottom. A cover that is slightly big can be tucked. One that is short cannot be stretched." },
    { h2: "Sizes of popular models" },
    {
      table: {
        caption: "Length, width and height of popular bikes and scooters, in millimetres",
        head: ["Model", "Length", "Width", "Height"],
        rows: [
          ["Honda Activa 110", "1,833", "677", "1,165"],
          ["TVS Jupiter 110", "1,848", "665", "1,158"],
          ["Suzuki Access 125", "1,835", "680", "1,155"],
          ["Hero Splendor Plus", "2,000", "720", "1,052"],
          ["Royal Enfield Classic 350", "2,145", "785", "1,090"],
          ["Royal Enfield Himalayan 450", "2,245", "852", "1,316"],
        ],
      },
    },
    { note: "These are the makers' figures as listed by Autocar India in December 2026. They can differ by a few millimetres between variants and years, and makers often measure without the mirrors, so check yours with a tape." },
    { p: "Look at the numbers and you see why \"universal\" is a compromise. The Himalayan 450 is about 41 cm longer and 15 cm taller than an Activa 110. A cover that swallows the Himalayan hangs on the Activa like a bedsheet, and one that fits the Activa will not reach the Himalayan's rear wheel." },
    { h2: "What else makes a cover fit" },
    {
      ul: [
        "**Elastic all round the bottom,** not only at the front and back. It keeps the wind out.",
        "**Room for mirrors.** If the cloth is stretched tight over them, it will tear there first.",
        "**Top box or saddle bags.** Take them off, or go up a size.",
        "**A windscreen or tall handlebar.** Compare the height, not only the length.",
      ],
    },
    { products: { shelf: "covers-guards/bike-covers", title: "Covers sold by model" } },
    { from: { shelf: "covers-guards/bike-covers", text: "Bike and scooty covers start at {price} today. Choose your model on the product page; each one is its own listing with its own stock." } },
    { h2: "If the cover does not fit" },
    { p: "Try it on once on the day it arrives, on a clean, dry bike, before you throw the packing away. Returns must be asked for on the day of delivery, in the original packing. The details are on our [returns page](/support/returns)." },
  ],
  faq: [
    { q: "What size cover does an Activa need?", a: "One made for the Activa, or a scooter size for about 1.83 m length and 1.17 m height. The mirrors add to that height on some measurements, so leave some room." },
    { q: "Does a Classic 350 need XL or XXL?", a: "It depends on the brand's own chart, because the letters are not standard. Compare the chart with 2,145 mm length and 1,090 mm height without mirrors, or buy a cover listed for the Classic 350." },
    { q: "Can I use a bike cover on a scooty?", a: "It will go on, but a cover for a motorcycle is longer and the extra cloth catches the wind. A cover made for your scooter sits better." },
  ],
  sources: [
    { name: "Autocar India: Honda Activa 110", url: "https://www.autocarindia.com/bikes/honda-bikes/activa-6g/specifications" },
    { name: "Autocar India: TVS Jupiter", url: "https://www.autocarindia.com/bikes/tvs/jupiter/specifications" },
    { name: "Autocar India: Suzuki Access 125", url: "https://www.autocarindia.com/bikes/suzuki/access-125/specifications" },
    { name: "Autocar India: Hero Splendor Plus", url: "https://www.autocarindia.com/bikes/hero-motocorp/splendor-plus/specifications" },
    { name: "Autocar India: Royal Enfield Classic 350", url: "https://www.autocarindia.com/bikes/royal-enfield/classic-350/specifications" },
    { name: "Autocar India: Royal Enfield Himalayan", url: "https://www.autocarindia.com/bikes/royal-enfield/himalayan/specifications" },
  ],
  related: ["2-in-1-bike-cover-vs-single-colour", "how-to-use-and-wash-vehicle-cover"],
  shop: [{ label: "Bike and scooty covers", href: "/shop/covers-guards/bike-covers" }],
};
