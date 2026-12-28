import type { Article } from "../types";

export const coverScratches: Article = {
  slug: "does-car-cover-scratch-paint",
  topic: "covers",
  title: "Does a car cover scratch paint? How to avoid it",
  metaTitle: "Does a Car Cover Scratch Paint? How to Avoid It",
  description: "A car cover does not scratch clean paint on its own. Dust under it, a loose fit and wind do. How to cover a car every day without leaving swirl marks.",
  date: "2026-12-28",
  image: { src: "/media/covers/car-black.webp", alt: "Black Riderzpro car body cover with blue piping", width: 1200, height: 641, cut: true },
  blocks: [
    { p: "A car cover can leave fine scratches, but the fabric is rarely the reason. The usual cause is dust. Grains of sand sit on the paint, the cover presses on them, and every pull or gust of wind moves them about like very fine sandpaper." },
    { p: "That is good news, because it means you can prevent most of it with two minutes of care." },
    { h2: "Where the scratches come from" },
    {
      table: {
        caption: "Causes of scratches under a car cover and what to do",
        head: ["Cause", "What happens", "What helps"],
        rows: [
          ["Dust on the paint", "Grit is dragged as you pull the cover on or off", "Dust or rinse and dry the car first"],
          ["Dirt inside the cover", "Yesterday's dust goes back on the paint", "Fold it inside to inside. Never drop it on the ground"],
          ["Wind", "A loose cover rubs the same edges for hours", "A cover made for your model, held down with straps or elastic"],
          ["Pulling it across the roof", "One long scrape from bumper to bumper", "Unroll it from the middle, lift, do not drag"],
          ["Thick plastic sheet or tarpaulin", "A stiff, heavy sheet rubs hard as it moves", "A light fabric cover instead"],
        ],
      },
    },
    { h2: "How to cover the car without marks" },
    {
      ol: [
        "Let the car cool. The bonnet and silencer should not be hot to the touch.",
        "Take the dust off. A [soft duster or microfibre cloth](/shop/utilities) is enough for a light film. Use almost no pressure. After a muddy drive, wash and dry the car first.",
        "Put the folded cover on the roof and unroll it to the front and to the back.",
        "Lower the sides. Seat the mirror pockets first, then pull the hem under both bumpers.",
        "Fasten the straps if your cover has them.",
        "To remove it, fold both sides up on the roof, then roll from the front and the back to the middle. The outside dust stays rolled up outside.",
      ],
    },
    { h2: "Should you cover the car every day?" },
    { p: "If you drive daily, look at your parking. In a clean basement, a daily cover saves you little, and every time you put it on is one more chance to rub dust into the paint. In open parking under a tree or in hard sun it is worth the effort." },
    { p: "If you cannot dust the car on most days, use the cover only when the car will stand for two days or more. That one habit removes most of the risk." },
    { h2: "What about rain and damp?" },
    { p: "Do not cover a wet car. Water trapped between the cover and the body mixes with dust and can mark the clear coat as it dries. If it rains on the covered car, take the cover off when the rain stops and let both dry." },
    { p: "Leaving a damp cover on for a week is worse than leaving the car bare." },
    { h2: "What a cover does protect you from" },
    { p: "Sun, dust, leaves, tree sap, bird droppings, a cat on the bonnet. It gives almost no help against dents, stone chips or a scooter handle. If somebody offers you a cover as protection from knocks, ask how." },
    { products: { shelf: "covers-guards/car-covers", title: "Covers made for your model" } },
    { p: "Not sure which one to get? Read [how to choose a car cover for Indian weather](/blog/how-to-choose-car-cover-india)." },
  ],
  faq: [
    { q: "Is a car cover bad for paint?", a: "Not on a clean, dry car with a cover that fits. Dust under the cover, wind and trapped water are what harm the paint." },
    { q: "Do I need a car cover with cotton lining?", a: "A soft inside is kinder to the paint, but it also holds dust and dries more slowly. A clean, unlined cover on a clean car is safer than a lined cover full of grit." },
    { q: "Can I remove swirl marks left by a cover?", a: "Light marks in the clear coat can often be polished out by a detailer. Ask for the least aggressive polish first, because polishing removes a little clear coat each time." },
  ],
  sources: [{ name: "ZigWheels: Choosing a car cover", url: "https://www.zigwheels.com/guide/car-care-guide/choosing-a-car-cover/18937/" }],
  related: ["how-to-choose-car-cover-india", "how-to-use-and-wash-vehicle-cover"],
  shop: [{ label: "Car covers", href: "/shop/covers-guards/car-covers" }, { label: "Dusters and cloths", href: "/shop/utilities" }],
};
