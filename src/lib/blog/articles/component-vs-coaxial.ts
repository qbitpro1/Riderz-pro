import type { Article } from "../types";

export const speakerTypes: Article = {
  slug: "component-vs-coaxial-car-speakers",
  topic: "audio",
  title: "Component or coaxial car speakers: which should you buy?",
  metaTitle: "Component vs Coaxial Car Speakers: Which to Buy?",
  description: "Coaxial speakers are one piece and easy to fit. Component speakers split the tweeter for clearer sound. Which suits your car, your stereo and your budget.",
  date: "2026-12-28",
  image: { src: "/media/studioMonitors.webp", alt: "Studio reference monitors on a desk", width: 1600, height: 1067 },
  blocks: [
    { p: "Buy coaxial if you want better sound from the factory stereo with little work. Buy component if you will add an amplifier and care about where the singer seems to stand. Many people do both: component in the front doors, coaxial at the back." },
    { h2: "What is the difference?" },
    { p: "A **coaxial** speaker, also called 2-way, has the small tweeter mounted in the middle of the larger cone. One round unit goes into the door and you are done." },
    { p: "A **component** set comes in parts: a woofer for the door, a separate tweeter for the dashboard, mirror corner or pillar, and a small box called a crossover that sends the high notes to one and the low notes to the other." },
    {
      table: {
        caption: "Coaxial and component car speakers compared",
        head: ["", "Coaxial", "Component"],
        rows: [
          ["Parts", "One unit per side", "Woofer, tweeter and crossover per side"],
          ["Fitting", "Usually goes in the factory opening", "Needs a place and wiring for the tweeter"],
          ["Sound", "Good all-round. Voices come from the door, near your knees", "Voices can come from dashboard height"],
          ["Power", "Smaller ones play well on a stereo's own power", "Most show their worth with an amplifier"],
          ["Best place", "Rear doors, or a simple front upgrade", "Front doors"],
        ],
      },
    },
    { h2: "Why the tweeter's place matters" },
    { p: "High notes travel in a straight line, more or less. When the tweeter sits low in the door, your leg and the seat are in the way. Put it higher and turn it towards you, and voices and cymbals become clear without turning the volume up." },
    { p: "This is also where component sets go wrong. A tweeter aimed badly or set too loud sounds sharp. If nobody will take the time to place it, a good coaxial is the better buy." },
    { h2: "How to read the numbers" },
    {
      ul: [
        "**RMS power** is what the speaker can take all day. Use this number.",
        "**Peak or max power** is a short burst. It is often twice the RMS and tells you little.",
        "**Sensitivity (dB)** is how loud it plays for the same power. A higher number suits a stereo without an amplifier. Going up by 3 dB is like doubling the power.",
        "**Impedance (ohm)** is usually 4 in cars. Check that your stereo or amplifier allows it.",
        "**Size** is the frame: 4, 5.25, 6.5 inch or 6x9. Check the hole and the depth in your door. The window glass has to pass behind the magnet.",
      ],
    },
    { p: "Is a listed figure for one speaker or for the pair? Shops mix the two. If a page says \"50 watts RMS each\" and \"100 watts pair\", it is the same speaker." },
    { products: { shelf: "multimedia/speakers", title: "Speakers in the shop", slugs: ["rcx65", "rd65", "riderzpro-signature-component-set"] } },
    { from: { shelf: "multimedia/speakers", text: "Car speakers in our shop start at {price} now. Use the size filter on the [speakers page](/shop/multimedia/speakers) to see only those for your door." } },
    { h2: "What else changes the sound" },
    { p: "The door itself. A thin metal door buzzes along with the bass. [Damping sheet](/recoil/damping) on the inner and outer skin and a firm mounting ring often do more for a mid-priced speaker than moving to a dearer one." },
    { h2: "A simple plan by budget" },
    {
      ol: [
        "**Small:** coaxials in the front doors, on the factory stereo.",
        "**Medium:** a component set in front, damping in the front doors, a 4-channel amplifier.",
        "**Larger:** the same plus a subwoofer. The door speakers no longer have to do the deep bass, so they sound cleaner too.",
      ],
    },
    { p: "Planning an amplifier? Read [how to match an amplifier to your speakers](/blog/match-car-amplifier-to-speakers). You can also put a matched set together with our [audio system builder](/build-audio)." },
  ],
  faq: [
    { q: "Are component speakers better than coaxial?", a: "They can sound clearer because the tweeter sits higher and the crossover is separate. Fitted badly, or without enough power, they may sound worse than a good coaxial." },
    { q: "Can component speakers work without an amplifier?", a: "Yes, but many need more power than a stereo gives, so they play softly and strain when turned up. Look for high sensitivity if you will not add an amplifier." },
    { q: "Should the front and rear speakers be the same?", a: "No need. Spend more on the front, since that is where you listen from. The rear can be simple coaxials." },
  ],
  sources: [
    { name: "ELAC: how much amplifier power do your speakers need?", url: "https://resources.elac.com/how-much-amplifier-power-do-your-speakers-need" },
    { name: "DALI: matching speakers to an amplifier", url: "https://dali-speakers.com/en/sound-academy/articles/matching-speakers-to-an-amplifier/" },
    { name: "Wikipedia: component speaker", url: "https://en.wikipedia.org/wiki/Component_speaker" },
  ],
  related: ["match-car-amplifier-to-speakers", "android-car-stereo-buying-guide"],
  shop: [{ label: "Car speakers", href: "/shop/multimedia/speakers" }, { label: "RECOIL car audio", href: "/recoil" }],
};
