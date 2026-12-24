# Riderzpro buyer app: architecture

How the app is built and how it talks to the server. What it does is in [plan.md](plan.md); the order of
work is in [implementation.md](implementation.md).

## The whole picture

```mermaid
flowchart LR
  subgraph Phone
    UI[Screens] --> Q[Server data cache]
    UI --> C[Cart and my car, on the phone]
    Q --> API[API client]
    C --> API
  end
  API -->|HTTPS, token| V1["/api/app/v1 (new)"]
  Web[Website] --> Old[Website pages and APIs]
  V1 --> Lib["Shared server code: catalogue, orders, coupons, payments"]
  Old --> Lib
  Lib --> DB[(Postgres)]
  UI --> RZP[Razorpay checkout]
  RZP -->|webhook| Old
  Lib --> Push[Push service] --> Phone
```

The rule that keeps this simple: **the app never decides a price, a discount, stock or a total.** It names
products and quantities; the server works out the rest, with the same code the website uses.

## Tools

Latest stable versions on 22 December 2026. Pin exact versions when the project is created, and move up on
purpose, not by accident.

| Need | Choice | Note |
|---|---|---|
| Framework | Expo SDK 58, React Native, TypeScript | SDK 59 is in beta; start on 58 |
| Navigation | Expo Router 58 | File-based, native transitions, links open the right screen |
| Long lists | FlashList 2 | Smooth product grids |
| Animation | Reanimated 4, Gesture Handler | Runs off the main JavaScript thread |
| Bottom sheets | @gorhom/bottom-sheet 5 | Options, filters, address picker |
| Server data | TanStack Query 5 | Caching, retries, refresh |
| Cart and settings | Zustand 5, saved with Expo FileSystem | Read at once at start; part of every Expo app, so no extra native library. `lib/storage.ts` is the only file that knows |
| Sign-in token | Expo SecureStore | Kept in the phone's protected storage, never in the saved files |
| Google sign-in | react-native-nitro-google-signin 2, Android only | Android's current sign-in screen (Credential Manager), and the only free library here that carries our one-use code. Left out of iOS builds (`expo.autolinking` in `package.json`) |
| Photos | Expo Image | Disk cache, fade-in, blurred preview |
| Payment | react-native-razorpay 3 | Needs a custom build, not Expo Go. Proved in phase 1 |
| Notifications | Expo Notifications | Uses Google's and Apple's push services |
| Maps | The website's OpenStreetMap squares, drawn by the app | Shows rider, home and route. No key, no billing, no extra native library |
| Builds and updates | EAS Build, Submit and Update | Builds iOS in the cloud, sends small fixes without a store release |
| Icons | Lucide, one by one | The website's icon set. The whole set would add about 2.6 MB |
| Crashes | Our own server (`app/health.ts`) | No names, numbers or addresses in reports, and no other company involved |

## Folders

```
mobile/                    the app, with its own package.json
  src/
    app/                   screens (Expo Router); each file is a page
      (tabs)/              home, categories, search, orders, account
      product/[slug].tsx  cart.tsx  checkout.tsx  orders/[number].tsx  sign-in.tsx
      dev/                 test pages, not in the store version
    api/                   client, one file per area, query keys
    features/              catalog, cart, checkout, orders, account, my-car
    ui/                    design system: Button, Price, ProductCard, Sheet, Skeleton
    theme/                 colours, type, spacing
    lib/                   money, haptics, notifications, payment
    platform/              the few files that differ: name.ios.ts, name.android.ts, name.web.ts
  assets/                  icons and splash, drawn by scripts/make-assets.mjs from the website's logo
  plan.md  architecture.md  implementation.md
shared/app-contract/       request and response shapes (zod), used by the server and the app
src/app/api/app/v1/        the app's APIs, inside the website project
```

Two guards so the app never breaks the website:

- The root `tsconfig.json` includes every `.ts` file, so it must exclude `mobile/`, and so must ESLint and
  Vitest. The website's build must pass with the app folder present.
- `mobile/` is not an npm workspace. The live server never installs the app's packages.

## Server side: what exists and what is missing

**Works today and is reused:** accounts (code or password), addresses, saved car, cart, wishlist, orders,
live tracking, reviews, coupons, cart check, placing orders, Razorpay start and verify, support tickets,
location to address, photos.

**Missing before phase 2** (all built now):

1. **Product APIs.** The website reads the catalogue inside its own pages, so there is no list or product
   API for an app to call.
2. **Token sign-in.** Sessions are browser cookies, and every change must come from the website's own
   address (`guardMutation`). An app has neither.
3. **Push notifications.** Nothing stores a phone's push address or sends to it.
4. **App settings.** Minimum version, maintenance notice and home-screen content.

### The app's API

Everything is under `/api/app/v1`. Each route is thin: check the input, call the existing server function,
return the shape in `shared/app-contract`.

| Route | Gives | Built on |
|---|---|---|
| `GET /config` | Payment methods, delivery fee, limits, minimum app version, notice | `cod.ts`, `payments.ts`, `shipping.ts` |
| `GET /home?car=` | The sections switched on in Admin → App home, in that order | catalogue, marketplace, `site-settings.ts` |
| `GET /categories` | Departments and groups that have products | `taxonomy.ts`, the catalogue |
| `GET /products?category&group&brand&min&max&stock&fits&q&sort&car&cursor` | 24 cards a page, filters with counts | `filters.ts`, `search/match.ts` |
| `GET /products/{slug}` | Full product, options, fit, reviews, similar | `getProductDetail`, `familyOf`, `productReviews` |
| `GET /sellers/{seller}/products/{slug}` | A seller's product | `liveVendorProduct` |
| `GET /vehicles` | Makes and models for "my car" | `vehicles.ts` |
| `POST /auth/code/send`, `/auth/code/verify` | A code, then a token | `otp.ts`, `customers.ts` |
| `POST /auth/password/sign-in`, `/sign-up` | A token | `customers.ts` |
| `POST /auth/google/start`, `/auth/google` | A one-use code for Google, then a token | `google-token.ts`, `customers.ts` |
| `POST /auth/sign-out` | Ends this phone's session and its notifications | `customers.ts` |
| `/me/...` | Profile, addresses, car, cart, wishlist, password, delete | the website's account functions |
| `POST /cart` | The whole cart from product ids and quantities: names, photos, today's prices, what can't be ordered, totals | `orders.ts` |
| `GET /offers`, `POST /coupons/check` | Public coupons; what a code takes off this cart | `coupons.ts` |
| `POST /orders` | Places the order once per `Idempotency-Key`; starts Razorpay when paying online | `placeOrder` |
| `POST /payments/verify` | Confirms a payment | `verifyCheckoutPayment` |
| `GET /me/orders`, `/me/orders/{number}`, `/tracking`, `/invoice` | Orders, live map, order receipt (a tax invoice once registered for GST) | `customers.ts`, `tracking.ts`, `customer-invoice.ts` |
| `PUT /me/push-token`, `DELETE` | Turns this phone's notifications on or off | `app/push.ts` |

Answers keep the website's format: `{ ok: true, ... }` or `{ ok: false, error, message, fields? }`.

**Rules for changing it.** Within v1 we only add fields; we never rename or remove one, because old app
versions stay on phones. A breaking change becomes v2, and v1 stays until almost nobody uses it.

### Signing in

```mermaid
sequenceDiagram
  participant A as App
  participant S as Server
  A->>S: mobile + code (or password)
  S->>S: same checks and limits as the website
  S-->>A: random token (only its hash is stored)
  A->>A: save in SecureStore
  A->>S: every request: Authorization: Bearer token
  Note over S: 401 signs the app out and keeps the cart
```

- Tokens use the existing `customer_sessions` table, with a column that marks app sessions, so "sign out on
  all devices" already covers phones.
- **Continue with Google** (Android). The app asks `/auth/google/start` for a one-use code, opens Android's own
  account screen with it, and sends the ID token to `/auth/google`. The server trusts nothing about it until
  Google's signature, the issuer, our client ID, the expiry, `email_verified` and the code are checked
  (`google-token.ts`); each code works once and for 10 minutes. The website gets its token straight from Google
  instead. Then both join the account with that email, or open one. If that email was only typed at a password
  sign-up and never proved, the old password and sessions are dropped first.
- The button shows when `/config` has `signIn.google` (the website's client ID; the build holds no IDs) **and**
  this build has the native part. An older build simply has no button.
- The cross-site check exists because browsers attach cookies by themselves. App routes accept **only** the
  `Authorization` header and never read the cookie, so they don't need it. The website's routes keep it.
- App routes require an `X-Riderzpro-App` header (platform and version). It helps with support and minimum
  versions; it is not a security check, because anyone can send it.

## On the phone

**Three kinds of data, three homes.** Mixing them is what makes apps slow and buggy.

| Data | Lives in | Example |
|---|---|---|
| Belongs to the server | TanStack Query, saved to disk | products, orders, addresses |
| Belongs to the shopper on this phone | Zustand, saved on the phone | cart, my car, recently viewed |
| Belongs to one screen | React state | open sheet, typed text |

**The cart.** Changes show at once and are saved on the phone. A short pause later the app asks
`/cart`, which brings today's price and stock. Signed in, the cart also syncs with the account, so a
shopper can start on the website and finish in the app. The line ids are the website's own
(`cartLineId` in `src/lib/store/types.ts`) so both read the same cart.

**Placing an order.** The app sends the total it showed as `expectedTotal`; the server refuses with
`price_changed` if its own total differs. A weak connection must
never create two orders, so the app makes one `Idempotency-Key` for each press of "Place order" and sends
the same key on every retry. The same key always answers with the same order (and the same Razorpay
payment, while it is unpaid). A changed cart with an old key is refused with `key_reused`, and a key whose
order was cancelled unpaid with `order_expired`; the app then makes a new key.

**Paying online**

1. `POST /orders` prices the cart, holds the stock and returns a Razorpay order.
2. Razorpay's native screen opens (UPI apps, cards, netbanking).
3. The app posts the result to `/payments/verify`. The signature is checked on the server.
4. If the app closes halfway, Razorpay's webhook still confirms the order, and the app shows it as paid the
   next time it opens.

No Razorpay secret, database address or admin key is ever inside the app.

**Notifications.** The database notes each order event itself, inside the change that caused it (migration
030), so every path is covered: seller, rider, Admin, payment, refund. `app/push.ts` sends them through Expo's
push service, once per event and phone. A phone's address is tied to its sign-in, so signing out ends them.
Tapping one opens that order and can open nothing else. Permission is asked after the first order, with the
reason, never at first launch. The text has the order number and status, not the address or phone number.

**Offline and maintenance.** Seen products, the cart and past orders stay readable. Actions that need the
server say so and offer Try again. A 503 `maintenance` answer shows "Back in a few minutes" and the app
checks again by itself.

**Links.** `https://riderzpro.com/products/...` and `/sellers/<seller>/<product>` open the app when it is installed;
a seller's shop page has no page in the app and stays in the browser. A link the app doesn't know goes home. This needs two small
files on the website and HTTPS.

## Look and motion

Colours come from the website so the brand matches:

| Name | Dark | Light | Use |
|---|---|---|---|
| Background | `#050607` | `#FFFFFF` | screens |
| Card | `#101317` | `#F5F6F8` | cards, sheets |
| Main button | `#F4F5F6` | `#0A0C0F` | most actions |
| Text | `#F4F5F6` | `#0A0C0F` | titles, prices |
| Muted text | `#9AA1AA` | `#262B31` | details |
| Accent | `#FF4D4D` | `#C81E1E` | Add, cart bar, place order |
| Gold | `#D9A760` | `#8A5A12` | savings, notices |

Archivo for headings and prices, Inter for everything else. Spacing in steps of 4. Touch targets at least
44 points on iOS and 48 on Android. Text grows with the phone's font size setting.

Motion is short and has a reason: 150 to 250 ms for most things, springs for sheets and the cart bar. When
the phone asks for reduced motion, movement becomes a simple fade.

**Where the platforms differ,** each follows its own habits: the back gesture on iOS and the back button on
Android, share sheets, date and permission dialogs, haptics.

## Speed rules

- Lists use FlashList. A product card does no maths and no network call while scrolling.
- Photos are asked for at the size shown, through the website's image resizer, never the original.
- A card already has the title, price and photo, so the product page opens with them and loads the rest.
- Home, categories and settings are kept on disk and refreshed quietly.
- Pages of 24 products; the next page loads before the shopper reaches the end.
- The live server is small, so product lists carry a short cache time and answer "not changed" when they can.

## Safety and privacy

- HTTPS only, on both platforms.
- Rate limits and input checks stay on the server; the app's own checks are for convenience.
- Location is asked for only when the shopper taps "Detect my location".
- Crash reports and usage counts carry no personal details.
- Account deletion works inside the app, as both stores expect.
- Signing keys live in EAS and the store accounts, never in this public repository.

## Tests

| Level | Tool | Covers |
|---|---|---|
| Server | the existing e2e script, extended | every `/api/app/v1` route, tokens, repeated orders |
| App logic | Jest | cart maths, line ids, error handling |
| Screens | React Native Testing Library | card, cart, checkout states |
| Whole app | Maestro, on Android and iOS | browse, add, sign in, order, track |
| By hand | a mid-range Android, a small iPhone, a large iPhone | feel, slow network, one-handed use |
