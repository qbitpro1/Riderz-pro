import type { Article } from "../types";

export const matchAmplifier: Article = {
  slug: "match-car-amplifier-to-speakers",
  topic: "audio",
  title: "How to match a car amplifier to your speakers and subwoofer",
  metaTitle: "How to Match a Car Amplifier to Speakers & Subwoofer",
  description: "RMS watts, ohms and channels in plain words, with worked examples: which amplifier for 4 door speakers, for a subwoofer, and for both together.",
  date: "2026-12-28",
  image: { src: "/media/products/blaupunkt-tha500.webp", alt: "Blaupunkt THA 500.1 mono car amplifier with its input and gain controls", width: 500, height: 300 },
  blocks: [
    { p: "Three numbers decide it: channels, RMS watts and ohms. Get those from the speaker's page and the amplifier's page, compare them, and ignore the big \"MAX\" figure on the box." },
    { h2: "Step 1: count the channels" },
    {
      table: {
        caption: "How many amplifier channels you need",
        head: ["What you want to run", "Amplifier"],
        rows: [
          ["Two front speakers", "2-channel"],
          ["Four door speakers", "4-channel"],
          ["Two front speakers and one subwoofer", "4-channel, with two channels joined (bridged) for the subwoofer"],
          ["Four door speakers and one subwoofer", "5-channel, or a 4-channel and a mono"],
          ["One or two subwoofers only", "Mono (1-channel)"],
        ],
      },
    },
    { p: "A component set counts as one speaker per side. Its crossover splits the signal between the woofer and the tweeter, so it needs one channel, not two." },
    { h2: "Step 2: match the RMS watts" },
    { p: "Look for the speaker's **RMS** rating and an amplifier that gives about the same RMS per channel at the same ohms. A little more from the amplifier is fine when the gain is set with care. It gives clean headroom for loud moments." },
    { p: "Too little power is not automatically safe. A small amplifier pushed past its limit clips, which means the tops of the sound waves are cut off. That sounds harsh and can burn a tweeter." },
    { p: "Example: door speakers rated 60 W RMS at 4 ohm. An amplifier with 60 to 90 W RMS x 4 at 4 ohm suits them. One marked \"1000 W\" with no RMS line tells you nothing." },
    { h2: "Step 3: check the ohms" },
    { p: "Ohms (impedance) tell you how hard the speaker is to drive. The lower the number, the more current the amplifier has to give. Every amplifier has a lowest safe load, often 2 ohm per channel, and often 4 ohm when bridged. Do not go below it." },
    { p: "Wiring changes the total:" },
    {
      table: {
        caption: "What the amplifier sees with different wiring",
        head: ["Speakers", "Wired in series", "Wired in parallel"],
        rows: [
          ["Two 4 ohm speakers", "8 ohm", "2 ohm"],
          ["One subwoofer with two 4 ohm coils", "8 ohm", "2 ohm"],
          ["One subwoofer with two 2 ohm coils", "4 ohm", "1 ohm"],
        ],
      },
    },
    { p: "So a dual 2 ohm subwoofer can be 4 ohm or 1 ohm. Choose the one your amplifier is made for, then read its RMS power at that number." },
    { products: { shelf: "multimedia/amplifiers", title: "Amplifiers in the shop", slugs: ["blaupunkt-tha-485", "rl680-4", "rl1100-5", "rl680-1"] } },
    { h2: "Step 4: plan the wiring" },
    {
      ul: [
        "**Power cable straight from the battery,** never from the stereo's wire or the lighter socket.",
        "**A fuse close to the battery,** as near as the cable allows. It protects the car if the cable is pinched.",
        "**Short, clean earth** on bare metal.",
        "**Thicker cable for more power or a longer run.** In AWG a smaller number is thicker: 4 AWG is thicker than 8 AWG.",
        "**Pure copper or copper-clad aluminium (CCA)?** CCA carries less current for the same size, so go one size thicker or buy copper.",
      ],
    },
    { p: "How much current? Take an amplifier giving 4 x 95 W RMS. That is 380 W of music. A class A/B design wastes roughly 40% of its power as heat, so it draws about 380 / 0.6 / 13.8, close to 46 amps at full output. A class D amplifier at around 80% efficiency needs about 34 amps. Use the fuse and cable size in the amplifier's manual; the sum only shows why thin wire is a bad idea." },
    { h2: "Step 5: set the gain, not the volume" },
    {
      ol: [
        "Turn the amplifier's gain to minimum and switch bass boost off.",
        "Play music you know, with the stereo at about three quarters.",
        "Raise the gain until you hear the sound turn rough, then bring it back a little.",
        "Set the high-pass filter for door speakers, around 80 Hz, and the low-pass for the subwoofer at about the same point.",
      ],
    },
    { p: "Gain is not a power knob. It matches the amplifier to your stereo's signal." },
    { h2: "Can you keep the factory stereo?" },
    { p: "Yes. Choose an amplifier with high-level (speaker) input, or use a converter that makes a low-level signal from the speaker wires. If you plan to change the stereo as well, look for one with pre-amp outputs. Our [Android stereo guide](/blog/android-car-stereo-buying-guide) covers that." },
    { note: "Car wiring carries enough current to start a fire. If you are not used to working on it, have an auto electrician do the battery side." },
  ],
  faq: [
    { q: "Which amplifier do I need for 4 speakers and a subwoofer?", a: "A 5-channel amplifier does it in one box: four channels for the doors and a stronger one for the subwoofer. A 4-channel plus a mono amplifier also works and is easier to upgrade later." },
    { q: "Can an amplifier be too powerful for my speakers?", a: "Yes, if you turn it up without care. A bit more RMS than the speaker's rating is normal. Several times more is asking for a burnt voice coil." },
    { q: "Do I need a bigger battery?", a: "Not for a modest 4-channel amplifier in a healthy car. If the headlamps dim with the bass, have the battery, alternator and earth points tested first." },
  ],
  sources: [
    { name: "ELAC: how much amplifier power do your speakers need?", url: "https://resources.elac.com/how-much-amplifier-power-do-your-speakers-need" },
    { name: "DALI: matching speakers to an amplifier", url: "https://dali-speakers.com/en/sound-academy/articles/matching-speakers-to-an-amplifier/" },
  ],
  related: ["component-vs-coaxial-car-speakers", "android-car-stereo-buying-guide"],
  shop: [{ label: "Car amplifiers", href: "/shop/multimedia/amplifiers" }, { label: "Subwoofers", href: "/shop/multimedia/subwoofers" }, { label: "Wiring", href: "/recoil/wiring" }],
};
