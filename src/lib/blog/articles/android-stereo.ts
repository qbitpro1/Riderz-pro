import type { Article } from "../types";

export const androidStereo: Article = {
  slug: "android-car-stereo-buying-guide",
  topic: "audio",
  title: "Android car stereo buying guide: screen, RAM, frame and wiring",
  metaTitle: "Android Car Stereo Buying Guide for India",
  description: "9 or 10 inch, 2 GB or 4 GB, CarPlay or plain Android: how to choose an Android car stereo that fits your dashboard and keeps your steering buttons.",
  date: "2026-12-28",
  image: { src: "/media/products/blaupunkt-sanjose1000.webp", alt: "Blaupunkt San Jose 1000 Android car stereo with its home screen", width: 1235, height: 740 },
  blocks: [
    { p: "The screen is what you see in the photo. The frame, the wiring and the sound outputs decide whether you will be happy a month later. Check them in this order." },
    { h2: "1. Will it fit your dashboard?" },
    { p: "A 9 or 10 inch stereo sits in a plastic frame (a fascia) made for your car. Some units come with one, and many do not. Blaupunkt, for example, states on some of its models that the car-specific fascia is bought separately. Before you pay, ask:" },
    {
      ul: [
        "Which screen size does the frame for my car take?",
        "Is the frame in the box?",
        "Is there a plug-in harness for my car, or will somebody cut the wires?",
        "Will the AC controls, hazard switch and parking sensors still work?",
      ],
    },
    { p: "Say no to cutting the factory plug. A matching harness costs little and lets you put the old stereo back when you sell the car." },
    { h2: "2. RAM and storage" },
    {
      table: {
        caption: "RAM and storage in Android car stereos",
        head: ["RAM and storage", "What to expect"],
        rows: [
          ["1 to 2 GB, 16 to 32 GB", "Radio, music, calls and one map. Slower when you switch between apps"],
          ["4 GB, 64 GB", "Maps and music together without waiting. A sensible choice for most people"],
          ["6 to 8 GB, 128 GB", "Split screen, cameras and heavy apps. More useful the longer you keep it"],
        ],
      },
    },
    { p: "If you will only use CarPlay or Android Auto, your phone does most of the work and RAM matters less." },
    { h2: "3. Phone connection" },
    { p: "\"Android stereo\" and \"Android Auto\" are two things. An Android stereo runs its own apps. Android Auto and Apple CarPlay show your phone on the screen. Some units have both, some use the maker's own phone link, and wireless is not always included. Look for the words **wireless CarPlay** or **wireless Android Auto** on the product page. If you cannot find them, ask." },
    { h2: "4. Steering buttons and cameras" },
    {
      ul: [
        "**Steering controls:** the unit needs a steering control input, and some cars also need a small CAN bus adapter.",
        "**Reverse camera:** check that it works with your factory camera's signal. AHD and the older CVBS are different.",
        "**360 camera input:** this usually means the stereo can show one. The cameras are sold separately.",
      ],
    },
    { h2: "5. Sound" },
    { p: "Do not read much into \"4 x 50 W\". That is a maximum. What the stereo gives all day is a good deal less. The outputs tell you more:" },
    {
      ul: [
        "**Pre-amp outputs (RCA):** you need them for an amplifier. 4 V gives a stronger, cleaner signal than 2 V.",
        "**Subwoofer output** with its own level control.",
        "**DSP or time alignment:** delays the near speaker a little, so the sound comes together in front of you.",
      ],
    },
    { p: "Changing the speakers too? See [component or coaxial speakers](/blog/component-vs-coaxial-car-speakers)." },
    { products: { shelf: "multimedia/android-stereos", title: "Android stereos in the shop", slugs: ["blaupunkt-san-marcos-370-10-1inch", "blaupunkt-key-largo-1010-9-0inch", "blaupunkt-san-jose-1000-9inch-10-1inch", "12-inch-android-head-unit"] } },
    { from: { shelf: "multimedia/android-stereos", text: "Stereos in our shop start at {price} now. Not every touch screen runs Android, so read the first lines of the product page." } },
    { h2: "6. Use it safely" },
    { p: "Set the map before you drive. Keep video for when you are parked. If the unit asks you to connect the handbrake wire, connect it properly; it is there so that films do not play while the car moves." },
    { h2: "What it does to your warranty" },
    { p: "A plug-in unit with a proper harness is easy to undo. Cut wires give the dealer a reason to refuse an electrical claim. Ask your service centre before you change the stereo in a new car, above all if the screen also controls the AC or the car's settings." },
  ],
  faq: [
    { q: "Is 2 GB RAM enough for a car stereo?", a: "For radio, music, calls and maps one at a time, yes. If you plan to keep the stereo for years or run two apps together, choose 4 GB." },
    { q: "9 inch or 10 inch, which is better?", a: "The one your car's frame takes. The larger screen is easier to read, but it must not block the air vents or the hazard switch." },
    { q: "Can I add an amplifier to an Android stereo later?", a: "Yes, if it has pre-amp outputs. Most units in the 9 inch class do; check the product page for \"pre amp output\"." },
  ],
  related: ["component-vs-coaxial-car-speakers", "match-car-amplifier-to-speakers"],
  shop: [{ label: "Android car stereos", href: "/shop/multimedia/android-stereos" }, { label: "Car amplifiers", href: "/shop/multimedia/amplifiers" }],
};
