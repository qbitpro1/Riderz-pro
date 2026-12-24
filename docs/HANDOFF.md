# Handover: where Riderzpro stands and what comes next

Written on 24 December 2026 for the next engineer or agent. Read this first, then `README.md`,
`docs/DEPLOY.md`, `mobile/architecture.md` and `mobile/implementation.md`. This file is public: access
details and anything sensitive are in the private notes on the owner's computer (`.data/HANDOFF_PRIVATE.md` in
the main checkout, never committed).

## 1. In one minute

Riderzpro (https://riderzpro.com) sells car and bike accessories in India. One Next.js app serves the website, the
seller, admin and rider panels, and the API of the Android app in `mobile/`.

- **Live (`main`, afc7b87):** website, panels, group 1 of the audit fixes.
- **On `stage`, not live:** everything below under "Waiting for release".
- **Android app:** 1.0.0 was built before the audit. Its texts are out of date, so a new build is needed after the
  release. Nothing is on Google Play yet. The iPhone app was never built.

The goal is a shop as fast, clear and dependable as the big ones, without known serious bugs.

## 2. Rules that always apply

1. The live database holds real customers, orders and sellers. Never wipe or reseed it. No bulk change without the
   owner's OK and a backup taken first. Migrations are append-only, and the previous version must run on the new schema.
2. Push, merge, deploy and app builds happen only when the owner says so. `stage` first, then `main`. Never force-push.
3. This repository is public: no secrets, passwords, server address, customer data or list of open weaknesses. Never
   commit `.env`, `AGENTS.md` or `CLAUDE.md`.
4. On the live site only look around like a visitor. Orders, sign-ups, load and attack tests belong on a local copy.
5. `shared/app-contract` and `/api/app/v1`: only add optional fields. Installed apps never go away.
6. Keep on purpose: the local development login and the open local admin (impossible in production), cash on delivery
   for signed-in customers up to its limit, admin approval for other sellers' listings, the "Covers only" switch for
   other sellers, the Offline Store without approval.
7. Don't invent facts (reviews, stock, certificates, legal details). Ask the owner, in plain words.

## 3. How the important parts work

| Part | Where | Remember |
| --- | --- | --- |
| Riderzpro as a seller | `src/lib/server/house-store.ts`, `/vendor/dashboard`, `/api/vendor/house/*` | Its products are `catalog_products`, not `vendor_products`. `sale` is `on` or `off`; one without a price can't be sold |
| Other sellers | `vendor_products`, `LIVE_PRODUCT_WHERE` | Seen on the website only after approval |
| Orders | `src/lib/server/orders.ts`, `order-once.ts` | One press is one order (`Idempotency-Key`), also for guests. The server decides every amount |
| Own shipping and returns | `moveOwnPart` in `orders.ts`, `src/lib/orders/own-part.ts` | New, to ship, shipped, delivered, returned (stock back) |
| Payments | `payments.ts`, `payments-razorpay.ts` | Only captured money counts. Money to give back is on Admin → Refunds, never automatic |
| Receipt or tax invoice | `src/lib/invoice/supplier.ts` | The single place that decides. Without `INVOICE_*` settings customers get an order receipt and the site doesn't mention GST |
| Installation | `src/lib/store/install.ts` | Per product: on (with a price), self, or not required |
| Workshop services | `src/lib/data/studio.ts`, `NEXT_PUBLIC_STUDIO_SERVICES_LIVE` (fixed at build time) | Off: the owner does no workshop work. Pages redirect (307) and nothing links to them. Hidden, not dead: don't delete |
| Search | `src/lib/search/engine.ts` | Shared by shop, search panel and app |
| Shop lists | first 24 products in the page, the rest on demand | Back returns to the same place |
| Photos | `/api/files`, `next.config.ts`, `src/lib/old-image.ts`, `deploy/nginx` | WebP only. Never remove a width installed apps ask for |
| Forgotten password | `password-links.ts` | Owner or support makes a one-use link after ringing the customer |
| Database limits | `src/lib/db/client.ts` | 5 s to connect, 15 s per statement; `sqlSlow` for long work |

## 4. Waiting for release (on `stage`, not live)

Migrations 038 (indexes), 039 (password links), 040 (removes workshop promises from the exact old texts of nine own
products).

- **Speed:** lighter pages and scripts, WebP photos with fewer sizes, own copies of the stock photos, shared
  catalogue check, progress bar, steady cart page.
- **Shopping:** new search, true texts, Ask AI no longer covers prices on phones, cash limit after the coupon.
- **Panels:** password links, no approval of an edit that changed meanwhile, correct sales reports, seller application
  that could get stuck, readable colours, keyboard use, form errors.
- **Workshop pages hidden.**
- **Releases without building on the server:** `deploy/build-for-server.sh` and `deploy/release.sh`, rehearsed with
  `scripts/test-release.sh` (27 scenarios). Never run on the real server yet.
- **New nginx files** in `deploy/nginx`. Not installed yet.

Checked on 24 December on the embedded database: types, lint, 194 unit tests, production build, 89 end-to-end flows; app:
types, lint, 143 tests. The Node check and the passing on of build settings in `build-for-server.sh` came after its
last real build: make one test build with `--only-build` before the release.

## 5. Remaining work, in this order

### A. Finish the hidden workshop pages
The commit is reviewed and has tests. Its last step was cut off: crawl the whole site with the switch off, look at the
visible text of every page, menu, assistant answer, FAQ, policy, sitemap and the app's texts for promises that
Riderzpro fits, tunes, builds or modifies cars, or asks for a 40% advance. Then build once with the switch on and see
the pages return. Off-Roading and other products stay.

### B. The app (`mobile/`)
1. Read the rest of its code. Try offline start, slow and failing answers, an expired session, a product that is gone,
   empty lists, the back button, rotation, very large text, light and dark.
2. Work at start-up; deep links (`https://riderzpro.com/products/...`, `/sellers/...`, `riderzpro://`).
3. Texts: receipts instead of GST invoices, forgotten password, installation, no workshop promises.
   `mobile/store/listing.md` and `privacy-answers.md` must be true.
4. Six Expo packages are one patch behind (`expo-doctor` names them). Update if every check still passes.
5. Set version 1.0.1. Build only after the release and with the owner's OK (few free builds a month):
   `production-apk` for phones, `production` for the Google Play file. Check name, icon, splash, signature, server
   address and 16 KB alignment of both.

### C. Second security pass over everything new since 9eedab2
List every new or changed route and server function: who may call it, whose data it touches, limits, what it returns.
Then try to break it on a local copy (section 6, "Security").

### D. Small open points
- One seller page is 2 pixels too wide at 320; a few very short button labels.
- Run the previous version (afc7b87) once against a database with migrations 038 to 040.
- Run the end-to-end flows once more on Postgres as well as on the embedded database.

### E. Clean-up, last, in separate commits
Unused: `tooltip`, `label` and `toggle` in `src/components/ui` and their libraries, `src/lib/client/leads.ts`, about 27 exports,
a possible single use of `framer-motion`. Prove each one unused (dynamic imports, routes, scripts, settings, older
apps). Refresh old documents. Workshop pages are not dead code.

### F. Release, with the owner's OK
1. All checks green, `stage` pushed, GitHub's checks green, then `main`.
2. Back up the live database and prove that the backup can be read.
3. Prepare the server once: `docs/DEPLOY.md`, "Without downtime" and section 7 (nginx: `proxy.conf`,
   `locations.conf`, `http.conf` together, and the `backup max_fails=0` line). Keep copies of the old files,
   `nginx -t` before every reload.
4. Build on another computer with **the server's Node version (22)**, copy, and run the new `release.sh`. The server's
   own copy of the script is the old one until this version is live. If anything looks wrong, the older way in
   `docs/DEPLOY.md` still works, with some minutes of maintenance page.
5. Check: health, main pages, prices, cart, coupon, both seller panels, admin, app API with an installed app's
   requests, old photo sizes, workshop addresses, logs. Compare counts of products, sellers, orders and customers
   with the numbers from before.

### G. Afterwards
- Enforce the Content-Security-Policy after one real Razorpay payment was tested (`CSP_MODE=enforce`; it is fixed
  at build time, so set it on the server and in the shell that runs `build-for-server.sh`).
- A database user with fewer rights for the app; alerts and an uptime check once email works.
- Ideas, only if the owner wants them: cancelling by customers before dispatch, cancelling single items, installation
  for other sellers' products (needs commission, payout and bill changes), a search bar that is always visible on
  phones, the iPhone app.

## 6. Test scenarios

Automatic checks: `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`,
`node scripts/test-e2e-flows.mjs`, `scripts/test-orders.mjs`, `test-invoice.mjs`, `test-payments.mjs`,
`bash scripts/test-release.sh`, `bash scripts/test-nginx.sh`; in `mobile/`: `npx tsc --noEmit`, `npm run lint`,
`npx jest`, `npx expo export --platform all`, `npx expo-doctor`. The end-to-end test uses ports 3103 and 4601 and the
local database alone: stop other local servers of the same folder first.

Then by hand on a local copy, on a phone and a desktop size, light and dark. Expected results in brackets.

**Shopper**
1. Search "floormat", "seat covr creta", "xuv 700", a model number, "under 5000", nonsense [right products first; nearest
   products or "Ask us"]. "bike cover" while none is sold [honest empty result, no suggestion for it].
2. Filter, sort, "Show more" twice, open a product, go back [same filters, products and place], also after a reload.
3. Product with installation on, self and not required [choice and price; line of text; line of text]. The cart and the
   order carry the chosen price.
4. Product with options, one with several cars, one sold out, one marked Coming soon, one without a price.
5. Cart: more than the stock, price changed meanwhile, product hidden meanwhile, coupon NEW100 signed out [asks to sign
   in], signed in, a second time, with another mobile number [refused].
6. Cash order below, at and above the limit, and one that a coupon brings under it. Signed out [asks to sign in].
7. Press Place order twice quickly; cut the connection after pressing and press again; open two tabs [one order].
8. Online payment with test keys: pay, close the window and pay again, close and choose cash, let it expire, pay after it
   was cancelled, pay twice [one order; stock right; money to return shows in Admin → Refunds].
9. My orders: receipt, shipped with courier, number and link, delivered, returned, a review after delivery.
10. Forgotten password with a link from the team; the same link twice, after 30 minutes, after a newer link [refused].
11. Workshop addresses such as `/performance`, `/body-kits`, `/build` [lead to the shop].
12. Slow connection [progress bar, no jumping]; missing photo [clean placeholder]; unknown address [404 page].

**Riderzpro's seller panel**
1. Change name, price, stock, photos, options, installation; the website and the app follow within about 2 seconds.
2. Stock changed by an order while the form is open [refused with the new number].
3. Sell now, Coming soon, hidden, no price. Add a product. Bulk import with errors in some rows.
4. Order: confirm, ship, correct the courier, deliver, return [stock back], cancel before shipping.
   An order shared with another seller closes only when both parts are done.

**Other sellers, riders, admin**
1. Sign up, KYC, sent back, sent again, approved, declined, frozen.
2. Listing sent, approved, edited while the admin looks at it [old edit can't be approved].
3. "Covers only" on and off. Offline Store without approval. Counter sale. Payout after the return time.
4. Rider: apply, approve, accept, wrong and right delivery code, cash, payout.
5. Admin roles: every role opens only its pages; a manager can't make password links; an owner can be demoted, the last
   way in can't be closed. Coupons add, pause, remove. Refunds, reports, App home, App health.

**Security (local copy only)**
Another customer's order, receipt, address and order key; another seller's product, order and files; every admin route
signed out and with each role; prices, stock and discounts sent by the browser; password links guessed, reused and used
twice at once; ship, return and refund calls by the wrong person; tracking links that aren't http(s); odd values for lists, files
and photo sizes; very large uploads and disguised files; requests from another site; floods of sign-ins; error answers
that say too much; the development login and open admin in a production build [impossible].

**Load and failure (local copy only)**
20 shoppers at once on shop and product pages; many new photos at once; 10 buyers for the last 3 pieces [3 orders]; database
stopped and frozen [health 503 quickly, pages give up]; Razorpay, email and SMS away; a restart in the middle of an order.

**App on a real phone** (nobody has done this for the new version)
Icon and opening screen, start time, offline start, browsing 300 products, sign-in, cart shared with the website,
installation choice, cash order, tracking, receipt, links from WhatsApp, notifications (need Firebase), TalkBack.

**Never tested so far:** Safari and Firefox, a real screen reader, a real Razorpay payment, real email and SMS, Google
sign-in with real keys, an iPhone.

## 7. What only the owner can do
Razorpay keys (own products above the cash limit can't be bought until then), email and SMS accounts, Google sign-in
keys, Firebase, store accounts, own product photos (several own-brand products and two RECOIL subwoofers), prices for
products without one, real stock numbers, the courier.

## 8. Good to know
- Next.js here differs from what you may remember: read `node_modules/next/dist/docs/` first.
- PGlite accepts some SQL that Postgres refuses, such as `count(*) ... FOR UPDATE`. Test locks and casts on Postgres.
- One process at a time can use the embedded database.
- `mobile/` has its own packages: run `npm ci` there after switching branches.
- The live server is small and slows down after heavy work. Bundle releases and don't build on it.
- Long test runs beside each other cause false timeouts. Repeat a single failure on a calm computer before believing it.
