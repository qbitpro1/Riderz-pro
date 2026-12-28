import type { Article } from "../types";

export const matsExplained: Article = {
  slug: "3d-5d-7d-9d-car-mats-difference",
  topic: "interior",
  title: "3D, 5D, 7D and 9D car mats: what is the difference?",
  metaTitle: "3D, 5D, 7D & 9D Car Mats: What Is the Difference?",
  description: "The D in 7D mats is a shop name, not a measurement. What sellers in India usually mean by 3D, 5D, 7D and 9D, and the four things that matter more than the number.",
  date: "2026-12-28",
  image: { src: "/media/products/autoform-mat-emboss.webp", alt: "Embossed 7D car floor mat by Autoform", width: 869, height: 869 },
  blocks: [
    { p: "The D does not stand for anything you can measure. We found no standard that says what makes a mat 5D, 7D or 9D. Each maker picks a number, and one shop's 7D can be another's 9D." },
    { p: "The names still tell you something about the style of mat. Here is what sellers in India usually mean, and what to check instead of the number." },
    { h2: "What the names usually mean" },
    {
      table: {
        caption: "How 3D, 5D, 7D and 9D car mats are usually described in India",
        head: ["Name", "Usual style", "Suits you if"],
        rows: [
          ["Flat carpet or rubber", "Separate pieces, no raised edge", "You want something cheap that lifts out in seconds"],
          ["3D", "Moulded tray with a raised edge, separate pieces", "You bring in mud and water and want to hose it off"],
          ["5D", "Covers more of the floor and some of the sides, often with a leather-like top", "You want a neater look without covering everything"],
          ["7D", "Near wall-to-wall cover with a padded, stitched, leather-like top", "Looks and foot comfort matter most"],
          ["9D and above", "7D style with extra layers or a loose top mat over it", "You want the same look with one more layer to clean"],
        ],
      },
    },
    { p: "You will also see 7D used for a moulded TPE mat with a high lip, which is closer to a 3D tray. That is why the material and the photos tell you more than the name." },
    { h2: "Four things that matter more than the number" },
    { h3: "1. Is it cut for your car?" },
    { p: "A mat has to follow your floor, your centre tunnel and your seat rails. \"Fits most SUVs\" means somebody trims it with a knife. Check for your model, the number of rows, and automatic or manual, because the pedal area can differ." },
    { h3: "2. Can the driver's mat move?" },
    { p: "This is about safety, not comfort. A driver's mat that slides forward can get under or over a pedal. Use the car's own hooks or clips, never lay a new mat on top of an old one, and press all the pedals fully with the car switched off after you fit it." },
    { h3: "3. What is the top made of?" },
    {
      ul: [
        "**TPE** (thermoplastic elastomer): rubbery, washable with a hose, holds water in its lip. Good for monsoon shoes, children and dogs.",
        "**PU or PVC leatherette over foam:** soft and rich-looking, wiped with a cloth. Water that gets under it dries slowly.",
        "**Carpet:** quiet and warm, hardest to dry.",
        "**Coil or spike mats:** dirt falls through the loops and your shoes stay on top. Take them out and shake them.",
      ],
    },
    { h3: "4. Can you get it out to clean under it?" },
    { p: "Wall-to-wall mats look best on day one. After a monsoon you will want to lift them and dry the carpet below. Ask how many pieces there are and whether a seat has to come out." },
    { h2: "7D leatherette or TPE for the monsoon?" },
    { p: "If you often get in with dripping shoes, choose a tray with a raised lip. It holds the water until you empty it. A padded 7D mat stays dry on top after a wipe, but water that runs over its edge sits on the carpet below." },
    { p: "If you mostly drive in the dry and want the cabin to look finished, padded 7D is the nicer thing to put your feet on." },
    { products: { shelf: "interior/floor-mats", title: "Floor mats in the shop", slugs: ["riderzpro-9d-floor-mats", "7d-luxury-floor-mats"] } },
    { from: { shelf: "interior/floor-mats", text: "Floor mats in our shop start at {price} now. The product page tells you the material, the rows it covers and the cars it is listed for." } },
    { h2: "Before you order" },
    {
      ol: [
        "Check your model, year, gearbox and number of seat rows.",
        "Look for the material by name. \"Premium quality\" is not a material.",
        "Ask how the driver's mat is held.",
        "See whether the boot mat is part of the set or sold separately.",
        "Feel the price difference between 7D and 9D against what you really get for it.",
      ],
    },
  ],
  faq: [
    { q: "Is 9D better than 7D?", a: "Not by itself. The number has no fixed meaning. A 7D mat cut for your car is better than a 9D mat that is not." },
    { q: "Are 7D mats good for an automatic car?", a: "Yes, if the set is made for the automatic version. The driver's side can be shaped differently because there is no clutch pedal." },
    { q: "Can I put 7D mats over the original carpet mats?", a: "No. Take the old ones out first. Two mats on top of each other can slide towards the pedals." },
  ],
  sources: [{ name: "Kia owner's manual: floor mat anchors and warnings", url: "https://ownersmanual.kia.com/full_webhelp/MV1/2024/en_RG/topics/id202K9H00HUI.html" }],
  related: ["how-to-clean-7d-car-mats", "car-seat-cover-materials"],
  shop: [{ label: "Floor mats", href: "/shop/interior/floor-mats" }, { label: "Seat covers", href: "/shop/interior/seat-covers" }],
};
