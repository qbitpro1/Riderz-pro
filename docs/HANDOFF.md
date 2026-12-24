# Handover: where Riderzpro stands and what comes next

Written on 24 December 2026 for the next engineer or agent. Read this first, then `README.md`,
`docs/DEPLOY.md`, `mobile/architecture.md` and `mobile/implementation.md`. This file is public: access
details and anything sensitive are in the private notes on the owner's computer (`.data/HANDOFF_PRIVATE.md` in
the main checkout, never committed).

## 1. In one minute

Riderzpro (https://riderzpro.com) sells car and bike accessories in India. One Next.js app serves the website, the
seller, admin and rider panels, and the API of the Android app in `mobile/`.

- **Live:** 68042b9, what `main` holds: the release described in section 4.
- **On `stage`:** the same, plus whatever came after the last release (`git log origin/main..origin/stage`).
- **Android app:** 1.0.0 was built before the audit and its texts are out of date. The code is at 1.0.1 and waits for a
  build (section 5B). Nothing is on Google Play yet. The iPhone app was never built.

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
| Installation | `src/lib/store/install.ts` | Per product: on (with a price), self, or not required. Without a price it is self installation, whatever a maker's price list says (the owner's choice, 24 December 2026) |
| Workshop services | `src/lib/data/studio.ts`, `NEXT_PUBLIC_STUDIO_SERVICES_LIVE` (fixed at build time) | Off: the owner does no workshop work. Pages redirect (307) and nothing links to them. Hidden, not dead: don't delete |
| Search | `src/lib/search/engine.ts` | Shared by shop, search panel and app |
| Shop lists | first 24 products in the page, the rest on demand | Back returns to the same place |
| Photos | `/api/files`, `next.config.ts`, `src/lib/old-image.ts`, `deploy/nginx` | WebP only. Never remove a width installed apps ask for |
| Forgotten password | `password-links.ts` | Owner or support makes a one-use link after ringing the customer |
| Google sign-in | `google-auth.ts`, `google-token.ts`, `deploy/google-keys.sh` | Built for the website and Android. Hidden until the two keys are on the server; the script puts them there. Read at start, so no new build |
| Database limits | `src/lib/db/client.ts` | 5 s to connect, 15 s per statement; `sqlSlow` for long work |

## 4. The release after afc7b87

Migrations 038 (indexes), 039 (password links), 040 (removes workshop promises from the exact old texts of nine own
products).

- **Speed:** lighter pages and scripts, WebP photos with fewer sizes, own copies of the stock photos, shared
  catalogue check, progress bar, steady cart page.
- **Shopping:** new search, true texts, Ask AI no longer covers prices on phones, cash limit after the coupon.
- **Covers:** car body covers (silver, jungle camo, black, grey) and bike covers (2-in-1, silver, black) are one product per vehicle and colour,
  shown as two listings with pickers. SKUs start with `RZP-CAR-COVER-` and `RZP-BIKE-COVER-`; Admin → Bulk import updates them by SKU.
  Silver and black bike covers aren't counted (no stock limit). The home page and the app show them in a row right under the banner, not in
  the banner itself (the owner's wish); the home page also has a section with one cover at a time (`CoverSpotlight`);
  Admin → App home can move or hide the app's row.
- **Product photos:** checked against each product in December 2026. `src/lib/data/product-photos.json` names the corrected ones (brand site,
  brochure or Unsplash) and, with an empty list, the products no right photo was found for: they show "Photo coming soon" until the owner adds one.
- **Panels:** password links, no approval of an edit that changed meanwhile, correct sales reports, seller application
  that could get stuck, readable colours, keyboard use, form errors.
- **Workshop pages hidden,** and since the last crawl also every text that still promised such work.
- **Uploads:** a request that isn't a form gets a clear answer (400); refreshing the demo store has a limit.
- **Releases without building on the server:** `deploy/build-for-server.sh` and `deploy/release.sh`.
- **New nginx files** in `deploy/nginx`.

How it was checked is in section 6, "Last full run".

## 5. The work list

### A. Workshop pages: done
Every page was crawled with the switch off (456 pages) and on (527 pages): no link to a hidden page, no broken page.
The texts that promised fitting, tuning or a quote "after seeing the car" now follow the switch too, also the results
of `/build-audio`, which no link leads to. `studio.test.ts` keeps it so.

### B. The app (`mobile/`): code done, needs a phone
Done for 1.0.1: the cash limit counts after the coupon, as on the server; website and `riderzpro://` links without a
page go home (a seller's shop page stays in the browser); a cart without connection can be tried again; a product that
is gone leads on; new results start at the top; six Expo packages; `store/listing.md` says what the shop sells today.

Still to do, with the owner's OK for each build (few free builds a month):
1. `production-apk` for phones, `production` for the Google Play file. Check name, icon, splash, signature, server
   address and 16 KB alignment of both.
2. Everything under "App on a real phone" in section 6. Look first at typing in the address and message forms on
   Android 15 and later: the keyboard must not cover the field.
3. When online payment or bike products start, change `store/listing.md` as it says at its top.

### C. Second security pass: done
Everything new or changed since 9eedab2 was read, and all 195 API routes and 35 admin pages were tried on a local
production build with Postgres: signed out, with every role, as another customer, with other sites' requests, made-up
values, disguised files, repeated and simultaneous requests. What was wrong is fixed; one suggestion about older code
went to the owner directly.

### D. Small open points: done
The seller page that was too wide at 320 pixels, bare button names, afc7b87 on a database with migrations 038 to 040
(it works, also beside the new version), and the end-to-end flows on Postgres and on the embedded database.

### E. Clean-up: done
30 unused exports, `tooltip`, `label` and `toggle` with their two libraries, and `src/lib/client/leads.ts`.
`framer-motion` stays: a workshop page uses it.

### F. Release: 68042b9 is live since 24 December 2026
Done without downtime. Afterwards every product, listing, seller, order and customer was compared with the backup: only
the descriptions of the nine products of migration 040 had changed. The next one, with the owner's OK:

1. All checks green, `stage` pushed, GitHub's checks green, then `main`.
2. Back up the live database and prove that the backup can be read. Count first: the shop is in use.
3. The server is prepared (nginx, pm2, `docs/DEPLOY.md`, section 6). When `deploy/nginx` changed, install the files again:
   keep copies of the old ones, `nginx -t` before every reload.
4. `npx -y -p node@22 bash deploy/build-for-server.sh ...` on another computer, then `release.sh` on the server. If
   anything looks wrong, the older way in `docs/DEPLOY.md` still works, with some minutes of maintenance page.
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

**Last full run, 24 December 2026, `stage` adceb44, all passed:** types, lint, 194 unit tests; 89 end-to-end flows on
Postgres and again on the embedded database; orders 20 (Postgres) and 18 (embedded), payments 29, payment signatures
18, invoices and messages 23, sign-in codes 18; the release rehearsal (27 scenarios) and the nginx files; the app's types,
lint, 146 tests, `expo-doctor` and both bundles. On the real release file, with Node 22 and Postgres: 1,194 attempts
to misuse routes, the main paths of a shopper and an owner, 20 shoppers at once, the database frozen and stopped,
Google sign-in with and without keys (made-up ones). In the browser: the changed pages, 65 products at 320 pixels, and in the app's
preview an offline cart, a product that is gone, an unknown link, and a coupon that brings a cash order under its limit.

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
- `npm install` and `npm uninstall` can drop the packages of other computers (`@rolldown/binding-linux-...`) from
  `package-lock.json`; GitHub's checks then fail. Look at `git diff package-lock.json` before committing it.
- PGlite accepts some SQL that Postgres refuses, such as `count(*) ... FOR UPDATE`. Test locks and casts on Postgres.
- One process at a time can use the embedded database.
- `mobile/` has its own packages: run `npm ci` there after switching branches.
- The live server is small and slows down after heavy work. Bundle releases and don't build on it.
- Long test runs beside each other cause false timeouts. Repeat a single failure on a calm computer before believing it.
