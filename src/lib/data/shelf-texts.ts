import { shelfHref, type Shelf } from "./shelves";

/**
 * The words on each shelf page (/shop/{department}/{slug}): what Google shows of it, and the help under the
 * products. Only what is true of the products themselves; prices and counts come from the catalogue.
 * {models} is the number of cars or bikes the covers are made for now.
 */
export type ShelfText = {
  title: string;
  description: string;
  heading: string;
  points: { h: string; p: string }[];
  /** Blog articles that help to choose. */
  guides: string[];
  /** Other shelves worth a look. */
  see: { label: string; href: string }[];
};

const TEXTS: Record<string, ShelfText> = {
  "/shop/covers-guards/car-covers": {
    title: "Car Covers for {models} Models: Creta, Swift, Nexon, Thar",
    description: "Car body covers made for your model, with mirror pockets and water-resistant fabric, in silver, black, grey and jungle camouflage. Pick your car and see its price.",
    heading: "Choosing a car cover",
    points: [
      { h: "Pick your exact car", p: "Each cover is listed for one model. Open a colour, then choose your car from the list to see its own price and stock." },
      { h: "Rain and sun", p: "The fabric is water-resistant and protects the paint from UV. It sheds normal rain. In long, heavy rain some water may get through, so let the car and the cover dry afterwards." },
      { h: "Straps or elastic", p: "Some colours close with buckle straps and some have an elastic hem. The product page of each one says which. Straps are the better choice for open, windy parking." },
      { h: "Which colour?", p: "Silver reflects the most sunlight. Black, grey and camouflage hide dust better." },
    ],
    guides: ["how-to-choose-car-cover-india", "does-car-cover-scratch-paint", "how-to-use-and-wash-vehicle-cover"],
    see: [{ label: "Bike covers", href: "/shop/covers-guards/bike-covers" }, { label: "Dusters and car care", href: "/shop/utilities" }],
  },
  "/shop/covers-guards/bike-covers": {
    title: "Bike & Scooty Covers for {models} Models: Activa, Splendor",
    description: "Water-resistant bike and scooty covers by model: Activa, Splendor, Classic 350, Pulsar, Jupiter, Ola and more. 2-in-1 reversible, silver or black, elastic all round.",
    heading: "Choosing a bike or scooty cover",
    points: [
      { h: "Buy by model, not by letter", p: "There is no common M, L or XL for bike covers. Ours are listed by bike, so choose your model from the list on the product page." },
      { h: "2-in-1, silver or black", p: "The 2-in-1 is black on one side and silver on the other. Wear it silver side out in the sun. The single-colour covers cost less and do the same job in one fixed parking place." },
      { h: "Rain, sun and wind", p: "The fabric is water-resistant with UV protection, and elastic all round the bottom holds it in the wind. Let the silencer cool before you put it on." },
      { h: "Scooters and electric scooters", p: "There are covers for petrol scooters such as the Activa, Jupiter, Access and Ntorq, and for electric ones such as the Ola S1, Ather and TVS iQube." },
    ],
    guides: ["bike-cover-size-guide", "2-in-1-bike-cover-vs-single-colour", "how-to-use-and-wash-vehicle-cover"],
    see: [{ label: "Car covers", href: "/shop/covers-guards/car-covers" }],
  },
  "/shop/interior/seat-covers": {
    title: "Car Seat Covers: Autoform Designs & Custom-Fit Leatherette",
    description: "Leatherette car seat covers cut to your car: 20 Autoform designs in the Eco and Signature series and our own custom-fit covers, for two-row and three-row cars.",
    heading: "Choosing seat covers",
    points: [
      { h: "Made to order for your car", p: "Custom sets are cut after you order. We check your model, year and number of rows with you first. Made-to-order sets can't be returned unless they are faulty or don't fit as specified." },
      { h: "Side airbags", p: "Look for an AIRBAG tag on the outer side of your front seats. If there is one, choose only a cover whose page says it suits side airbags, and follow your owner's manual." },
      { h: "Two rows or three", p: "Autoform sets have one price for two rows and another for three. Choose the rows on the product page." },
    ],
    guides: ["car-seat-cover-materials", "seat-covers-side-airbags"],
    see: [{ label: "Autoform designs and prices", href: "/autoform" }, { label: "Floor mats", href: "/shop/interior/floor-mats" }],
  },
  "/shop/interior/floor-mats": {
    title: "Car Floor Mats: 7D, TPE, Carpet & Spike Mats Online",
    description: "Car floor mats for daily use and monsoon: padded 7D mats, TPE trays with a raised edge, carpet, spike and universal mats, by Riderzpro, Accufit and Autoform.",
    heading: "Choosing floor mats",
    points: [
      { h: "Tray or padded 7D", p: "A TPE tray with a raised edge holds water and can be hosed clean. A padded 7D mat covers more of the floor and feels softer, and is wiped with a damp cloth." },
      { h: "Don't buy by the number", p: "5D, 7D and 9D are names given by sellers, not a standard. Look at the material, the photos and the cars it is listed for." },
      { h: "Keep the pedals free", p: "Take the old mats out first and fasten the driver's mat on the car's own clips. Two mats on top of each other can slide." },
    ],
    guides: ["3d-5d-7d-9d-car-mats-difference", "how-to-clean-7d-car-mats"],
    see: [{ label: "Seat covers", href: "/shop/interior/seat-covers" }, { label: "Boot organisers and car care", href: "/shop/utilities" }],
  },
  "/shop/multimedia/speakers": {
    title: "Car Speakers: 6.5 Inch, 6x9, Component & Coaxial",
    description: "Car speakers from RECOIL and Riderzpro: component and coaxial sets, tweeters and midrange in 4, 5.25, 6.5 inch and 6x9, with RMS power on the product page.",
    heading: "Choosing car speakers",
    points: [
      { h: "Component or coaxial", p: "Coaxial speakers are one piece and go in the factory opening. Component sets have a separate tweeter and sound clearer when it is placed well." },
      { h: "Check the size and the depth", p: "Use the speaker size filter, then compare the mounting depth with your door. The window glass has to clear the magnet." },
      { h: "Read RMS, not peak", p: "RMS is what a speaker takes all day. Match it to your stereo or amplifier." },
    ],
    guides: ["component-vs-coaxial-car-speakers", "match-car-amplifier-to-speakers"],
    see: [{ label: "Car amplifiers", href: "/shop/multimedia/amplifiers" }, { label: "Damping sheets", href: "/recoil/damping" }, { label: "RECOIL speakers", href: "/recoil/speakers" }],
  },
  "/shop/multimedia/subwoofers": {
    title: "Car Subwoofers: Under-Seat, Shallow & Component",
    description: "Car subwoofers by RECOIL and Riderzpro: active under-seat boxes with a built-in amplifier, shallow drivers, spare-wheel units and drivers of up to 15 inches.",
    heading: "Choosing a subwoofer",
    points: [
      { h: "Active or passive", p: "An active subwoofer has its amplifier inside, so it needs only power and a signal. A passive one needs an amplifier of its own." },
      { h: "Space first", p: "Under-seat and spare-wheel models save the boot. A 10 or 12 inch driver in a box plays deeper but takes luggage space." },
      { h: "Mind the ohms", p: "A driver with two voice coils can be wired in two ways. Check that the result suits your amplifier before you buy." },
    ],
    guides: ["match-car-amplifier-to-speakers"],
    see: [{ label: "Car amplifiers", href: "/shop/multimedia/amplifiers" }, { label: "Build an audio system", href: "/build-audio" }],
  },
  "/shop/multimedia/amplifiers": {
    title: "Car Amplifiers: 4-Channel, 5-Channel & Mono",
    description: "Car amplifiers by Blaupunkt and RECOIL: 2, 4, 5 and 8 channel and mono models for door speakers and subwoofers, with RMS power per channel on the product page.",
    heading: "Choosing a car amplifier",
    points: [
      { h: "How many channels", p: "Four door speakers need a 4-channel. Four speakers and a subwoofer need a 5-channel, or a 4-channel and a mono." },
      { h: "Compare RMS at the same ohms", p: "Look for watts RMS per channel at 4 ohm and match it to your speakers. Ignore the MAX figure." },
      { h: "Buy the wiring with it", p: "Use a power cable from the battery with a fuse close to it. The amplifier's manual gives the size." },
    ],
    guides: ["match-car-amplifier-to-speakers", "component-vs-coaxial-car-speakers"],
    see: [{ label: "Amplifier wiring", href: "/recoil/wiring" }, { label: "Car speakers", href: "/shop/multimedia/speakers" }],
  },
  "/shop/multimedia/android-stereos": {
    title: "Android Car Stereos & Touch Screens: 9 to 12 Inch",
    description: "Car touch screens and Android stereos by Blaupunkt and Riderzpro, 9 to 12 inch, with Bluetooth, camera input and pre-amp outputs. RAM and screen size on every page.",
    heading: "Choosing a car stereo",
    points: [
      { h: "Ask about the frame", p: "Most screens need a frame made for your dashboard. On several models it is bought separately. Send us your car and we'll check." },
      { h: "Android is not Android Auto", p: "An Android stereo runs its own apps. CarPlay and Android Auto show your phone. Look for the words on the product page." },
      { h: "Outputs for later", p: "If you may add an amplifier one day, choose a stereo with pre-amp and subwoofer outputs." },
    ],
    guides: ["android-car-stereo-buying-guide", "match-car-amplifier-to-speakers"],
    see: [{ label: "Car speakers", href: "/shop/multimedia/speakers" }, { label: "Dash cams", href: "/shop/multimedia/dash-cams" }],
  },
  "/shop/multimedia/dash-cams": {
    title: "Dash Cams for Cars: Front and Rear, 2K, 4K & 4G",
    description: "Dash cams for cars by Qubo and Blaupunkt: front only or front and rear, 2K to 4K, with GPS or 4G on some models. Each page says who sells it and if it is in stock.",
    heading: "Choosing a dash cam",
    points: [
      { h: "Front only or front and rear", p: "A front camera records what you drive into. A second one covers the car behind you, and needs a cable to the rear glass." },
      { h: "Power when parked", p: "Recording while the car is off needs a hardwire kit or a constant supply. Plugged into the lighter socket, most cameras stop with the engine." },
      { h: "Coming soon", p: "Products marked Coming soon can't be ordered yet. Save them to your wishlist." },
    ],
    guides: ["android-car-stereo-buying-guide"],
    see: [{ label: "Android car stereos", href: "/shop/multimedia/android-stereos" }],
  },
};

export const shelfText = (s: Shelf): ShelfText => TEXTS[shelfHref(s)];
