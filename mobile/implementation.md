# Riderzpro buyer app: implementation

Seven phases. Each ends with something you can hold and try, and with checks that must pass before the next
begins. Background is in [plan.md](plan.md) and [architecture.md](architecture.md).

**Every task is built and checked on Android and iOS together.** Only the store releases in phase 7 happen
one after the other.

| Phase | Result |
|---|---|
| 1. Foundation | An empty but real Riderzpro app installed on an Android phone and an iPhone |
| 2. App APIs | The server can feed the app |
| 3. Browse | Shoppers can find and look at products |
| 4. Buy | Shoppers can place a real order |
| 5. After the order | Tracking, notifications, account and help |
| 6. Premium polish | Fast, smooth and solid |
| 7. Release | On Google Play, then the App Store |

There are no dates here, because they depend on who works on it and how many hours a week. Waiting on
others (accounts, D-U-N-S, SMS templates, store reviews) is outside our control, so those start in phase 1.

## How we work

- Branch `mobile-app`. The website stays on `stage` and `main`.
- Server changes from phase 2 only add new files and columns. They reach `stage`, then `main`, in small
  pieces when the owner agrees, with the website's own checks passing.
- Database migrations are only ever added. The live database is never reset.
- A phase is done when all its boxes are ticked, on both platforms.

---

## Phase 1: foundation and risky things first

**Goal:** prove the uncertain parts before building on them.

Set up
- [ ] Install full Xcode (version 26 or later) and Android Studio on the Mac. Neither is there today, only
      Apple's command line tools. Until then, cloud builds on real phones work
- [x] Create the Expo project in `mobile/` with exact versions pinned
- [x] Exclude `mobile/` from the website's TypeScript, ESLint and Vitest; prove the website still builds
- [x] App ID `com.riderzpro.app`, name, icon and splash screen
- [ ] Development, preview and production builds in EAS. The project is linked and the profiles are ready
- [x] Automatic checks for `mobile/`: types, lint, tests, and both bundles

Design system
- [x] Colours, type and spacing from the website, dark and light
- [x] Button, IconButton, Text, Price, Chip, Input, Card, Sheet, Skeleton, Toast, EmptyState
- [x] One screen in the development build that shows them all

Prove the risky parts
- [ ] Razorpay test payment inside our build, on Android and iOS. Test page ready; needs a phone and a test key
- [ ] A push notification arrives on both phones. Test page ready; Android also needs a Firebase project
- [ ] A grid of 500 products with photos scrolls smoothly on a mid-range Android phone. Test page ready, with a
      ten-second measurement

Owner, start now
- [ ] D-U-N-S number, then Google Play and Apple developer accounts in the company's name
- [ ] SMS provider and DLT templates
- [ ] Razorpay account, with test keys first

**Done when** the app opens on both phones with the Riderzpro look, and all three risky parts work. If
Razorpay fails in Expo, we decide on another way here, not in phase 4.

---

## Phase 2: APIs for the app

**Goal:** everything the app needs from the server, tested without the app.

**Needs:** HTTPS on riderzpro.com for real phones. Development can start against a local server.

- [x] `shared/app-contract` with request and response shapes
- [x] Token sign-in: a new column on `customer_sessions`, `Authorization` header only, the same limits as the
      website
- [x] `/config`, `/home`, `/categories`, `/vehicles`
- [x] `/products` with search that understands car names, filters, sorting, my car and pages; `/products/{slug}`; seller products
- [x] `/auth/...` and `/me/...` around the existing account functions
- [x] `/cart`, `/offers`, `/coupons/check`, `/orders` with `Idempotency-Key`, `/payments/verify`
- [x] `/me/orders`, order detail, tracking, invoice
- [x] Photo links at the right size, including products that still use stock photos
- [x] Home sections the owner can order and switch from Admin, without an app release
- [x] New steps in the e2e script for every route (11 steps, `scripts/test-e2e-flows.mjs`)

**Done when**
- [x] Prices, stock and "Coming soon" match the website for the same product
- [x] Sending the same order twice with one key creates one order
- [x] A website cookie does not work on app routes, and an app token does not work on admin or seller routes
- [x] All existing website tests still pass

---

## Phase 3: browse

**Goal:** the part people judge the app by.

- [x] Five tabs: Home, Categories, Search, Orders, Account
- [x] Home: my car at the top, search bar that stays, banners, category grid, product rows, offers
- [x] "What do you drive?": make, model, year. It can be skipped
- [x] Categories: rail on the left, products on the right, each scrolling on its own
- [x] Product card: photo, title, price, MRP, saving, fit badge, Add button that becomes − 1 +
- [x] Filters and sorting in a sheet, with counts
- [x] Search: results while typing, recent searches, suggestions, a helpful page when nothing matches
- [x] Product page: swipe and zoom photos, options, fit check, "Dispatched within 24 hours", specs, reviews,
      seller, similar products, Add button fixed at the bottom
- [x] "Coming soon" and "Out of stock" clearly shown, with no Add button
- [x] Cart bar above the tabs
- [x] Wishlist, recently viewed, share
- [x] Loading, empty, error and offline state on every screen

**Still to check on a real phone:** smooth scrolling, pinch to zoom, the share sheet, the keyboard, and the time from
opening to a full cart. So far the screens were tried in the browser preview at phone size, light and dark.
The wishlist and my car stay on the phone until sign-in arrives in phase 4.

**Done when** you can go from opening the app to a full cart in under a minute, one-handed, and scrolling
stays smooth on the test Android phone.

---

## Phase 4: buy

**Goal:** a real order, placed in the app, visible in Admin and to the seller.

- [x] Cart: quantity, remove with undo, coupons, free-delivery progress, notes on price changes and stock
- [x] Continue with Google on Android, hidden until the owner adds the keys (`store/google-sign-in-setup.md`)
- [ ] (phone) Google sign-in on a build that has it: sign in, cancel, no internet
- [x] Sign in and sign up in a sheet over the cart, by code or password. The cart is never lost
- [x] The code fills in by itself where the phone allows it
- [x] Merge the phone's cart with the account's cart
- [x] Addresses: pick, add, edit; detect location; pincode checks
- [x] Checkout on one screen: address, payment, total, one button
- [x] Cash on delivery, with the same limit as the website
- [x] Razorpay: success, failure, cancelled, app closed halfway, try again. Written and unit-tested; the real
      payment screen still has to be tried on a phone with test keys
- [x] Order placed screen with number, amount and what happens next
- [x] A clear message for every refusal: sold out, price changed, limit, coupon, maintenance

**Done when**
- [ ] COD and test-mode Razorpay orders work on both platforms and match in Admin, to the rupee (COD: done in
      the browser preview; Razorpay and phones: not yet)
- [x] Losing the network at each step never creates a second order or a lost payment
- [x] A cart started on the website can be ordered in the app

The sign-in is kept in the phone's protected storage, and "Use my current location" works, from the next
app build on. In the first build a sign-in lasts until the app is closed.

Real payments start only when the owner adds the live Razorpay keys.

---

## Phase 5: after the order

**Goal:** buyers never have to call to ask where their order is.

- [x] Orders list and detail with status steps, items by seller, courier and tracking number
- [x] Amount still to pay on delivery, refunds and invoice
- [x] Live map and delivery code while a Riderzpro rider is on the way
- [x] Push: store the phone's address, send once per event, open the right order when tapped
- [x] Events: confirmed, shipped, rider arriving, delivered, cancelled, refunded
- [x] Ask for notification permission after the first order
- [x] Reorder and review
- [x] Account: name, contacts, password, addresses, my car, wishlist, notification choices
- [x] Delete account inside the app
- [x] Help: FAQ, policies, support messages, call, WhatsApp
- [x] Product links from the website open the app

**Still open.** Notifications reach a real phone only once Firebase (Android) and an Apple key are set up; until then
the server's part is tested against a stand-in. Website links open the app after the first store build, when
`ANDROID_APP_CERT_SHA256` and `APPLE_TEAM_ID` are known. Printing an invoice needs the next app build.
The map uses the website's OpenStreetMap squares, so no Google Maps key is needed.

**Done when** moving an order through every status in Admin and the seller portal shows correctly in the
app, with one notification each.

---

## Phase 6: premium polish

**Goal:** the difference between working and lovely.

Speed
- [ ] (phone) Measure every target in plan.md on real phones and fix what misses
- [ ] (phone, next build) Smaller app download, faster start, no work during scrolling. The JavaScript was looked
      through: nearly all of it is the framework, and location and printing load only when used. The store version
      is now built without the test pages (4,307 → 4,288 KB). Start time still has to be measured on a phone

Feel
- [ ] (phone) Photo grows from card to product page. Today the page opens with the card's photo already in place
- [x] Add-to-cart, cart bar and order-placed moments; light haptics
- [ ] (phone) Review every screen for spacing, wording and one-handed use. Done in the browser preview, dark and
      light, down to 320 points wide

Solid
- [ ] (phone) Large text, TalkBack and VoiceOver, reduced motion. Slow and no network, small screens and names for
      every button are done. In code, and never tried on a phone: room for the largest text, sheets a screen reader
      can enter, errors read out, pages that fade instead of sliding, touch targets of 44 points
- [x] Crash reports and usage counts without personal details, on our own server: Admin → App health
- [x] Maintenance (tries again by itself) and "please update" (`APP_MIN_VERSION`) screens
- [ ] Website deploys without downtime. Written (`deploy/release.sh`) and rehearsed with stand-ins
      (`scripts/test-release.sh`), not yet run on the server, which must be prepared first (docs/DEPLOY.md, section 6)
- [x] Load test of the app APIs (`scripts/load-test-app.mjs`). On a Mac: about 1,000 answers a second, 150 shoppers
      at once, 95% within 0.3 s, none failed. The live server is much smaller; it was not tested
- [ ] (phone) Whole-app tests on both platforms. The Maestro flows are written (`.maestro/`) and have never been run

**Done when** all targets are met and ten people outside the team can order without help.

---

## Phase 7: release, Android then iOS

**Needs:** products people can buy, our own photos, company details on invoices and policies, live HTTPS.

Everything to copy, answer and tick is in [store/](store): `listing.md`, `privacy-answers.md`,
`release-checklist.md` and the graphics. `node scripts/check-app-release.mjs https://riderzpro.com` says what is
still missing on the site.

Both stores
- [x] Name, description, keywords, graphics, privacy policy, account deletion and support pages
- [ ] (phone) Screenshots, on the release build with real products and our own photos
- [x] Privacy answers that match what the app really collects
- [ ] A test account for reviewers that needs no code
- [ ] Real order from placing to delivery to refund, on the release build

Android first
- [x] Target Android 16 (API 36)
- [ ] App signing by Google Play
- [ ] Internal test, then closed test. A new personal account needs 12 testers for 14 days
- [ ] Release to 10%, then 50%, then everyone, watching crashes and orders

Then iOS
- [ ] Built with Xcode 26 or later
- [ ] TestFlight with the same testers
- [ ] App Review, then phased release

After launch
- [ ] Watch crashes, failed payments and drop-offs daily for two weeks
- [ ] Small fixes through EAS Update; anything native through the stores
- [ ] Choose the next features from what buyers ask for

**Done when** a buyer can install Riderzpro from both stores, order, pay and track.

---

## Next

1. Try every screen on the Android phone, and note what feels slow or odd.
2. Second development build: stays signed in, finds the location, saves invoices as PDF.
3. Razorpay with test keys, and notifications with Firebase, on that build.
4. Domain, HTTPS, and the app's server side on the live site.
5. The store checklist, from the top.

The owner can begin the D-U-N-S and developer accounts today, since those have the longest wait.
