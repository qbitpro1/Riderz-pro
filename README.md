# Riderzpro

Car accessories online at https://riderzpro.com. Riderzpro is a registered trademark of Motorbotz
Automotive Pvt. Ltd., which makes and sells the house range. The store carries the Riderzpro range plus
RECOIL, Blaupunkt and Autoform across eight departments, with fitment checks per car and installation at
the company's garages.

**Business model (decided 9 Nov 2026):**
- **The website sells Riderzpro's own catalogue.**
- **Sellers can also list products to sell on the website, but only after Riderzpro's admin approves
  them.** Only approved ("live") products of approved sellers reach website users (shop, seller pages,
  search, Ask AI, sitemap, online checkout). Edits to a live product's details wait for review; the
  website keeps the approved version meanwhile.
- **The Offline Store is the seller's own shop screen**, signed in through their seller account. It
  shows all their products straight away, with no Riderzpro review (except products admin rejected).
  It is an add-on that makes in-shop sales easier; Riderzpro will charge sellers a **monthly fee** for
  it in future (billing not built yet).

## Current status (15 Dec 2026)

- **Two branches:** `stage` (what riderzpro.com runs; was `old-deploy`) and `DB-new`
  (development). Every other branch was merged in or kept as an `archive/...` tag on 19 Nov.
  `main` is still on GitHub only because it is the repo's default branch: it holds the same code as
  `stage` and is deleted once a repo admin makes `stage` the default (Settings → Branches).
- **19 Nov team merge:** `DB-new` (catalogue, reviews, builds, car listings and requests in the
  database; JSON product upload; decline-and-resubmit for sellers; Next.js 16.4.6), Sathese's
  customer-site work (no WhatsApp on the shopper site, Google Translate, filter sidebar, phone
  fixes), and the Offline Store quick add (a product needs only a name, price and stock; SKU and MRP
  are optional). Checked before merging into `stage`:
  - typecheck, lint and production build pass; `npm ci` installs from the lock file;
  - unit tests 27/27, payments 29/29, invoices 22/22, payment signatures 18/18, SMS/OTP 18/18;
  - end-to-end flows 33/46 then (13 steps still placed WhatsApp orders); fixed on 12 Dec: the test
    pays online through a mock Razorpay, 45/45.
- **Go-live audit (12 Dec), on `stage` and `DB-new`:** security fixes (rate-limit IP spoofing, photo
  links reaching the server's own network, no vulnerable package at runtime), invoice settings,
  lighter desktop menus, a security policy that can be enforced, and the tests below. Checked:
  typecheck, lint and build; unit tests 46/46; end-to-end 45/45; payments 29/29; invoices 22/22;
  payment signatures 18/18; SMS/OTP 18/18; a production build on a fresh PostgreSQL (all 26
  migrations, catalogue import); 358 pages crawled in a browser, every admin page included, with no
  page errors. What is left is in "Before customers can order" below.
- **Down since late November:** billing is off on the Google Cloud project that runs the server, so
  Google stopped the VM (`riderzpro`, us-central1-a). Only the project owner can turn billing back
  on; after that, redeploy `stage` and move the VM to asia-south1 (Mumbai), closer to customers.
- **Live:** riderzpro.com on the team's Ubuntu server behind nginx (runbook: `docs/DEPLOY.md`). The
  server must now pull `stage` (the old branch name `old-deploy` no longer exists). Data on the live
  site is real: the first sellers, starting with Indus Enterprises, keep what they enter there. Never
  reset that database. New tables (migrations 019-023) are added on start-up; the shop catalogue is
  copied from the price lists into the database on the first start.
- This repo replaces the old riderzpro.com (old repo `Viswanath5177/Riderzpro`, no real customers).

### What's new in December 2026

- **12 Dec, products and go-live check.**
  - **Admin → Products → Add product** (one product, live on save) and **Bulk import** (the
    Amazon/Flipkart listing sheet plus the Drive photos folder; see "Adding products" below).
  - **Car and bike covers as listing families:** one page per car and colour with a car-model grid
    and colour buttons, one shop card per colour; on a car's page or with "Fits my car", the card
    opens that car's cover. Bike covers are on sale too, and lead the home page carousel. 23 more
    car models in the car list.
  - **Security:** rate limits can no longer be dodged with a fake `x-vercel-forwarded-for` header
    off Vercel; photo links in an import can't reach the server's own network or cloud metadata;
    no known vulnerable package runs on the server (`npm audit --omit=dev`: 0).
  - **Invoices:** the issuing company comes from `INVOICE_LEGAL_NAME`, `INVOICE_GSTIN`,
    `INVOICE_ADDRESS`; the server warns at start-up until they are set, and when Razorpay is off.
  - **Speed:** the desktop menus no longer prefetch ~90 pages on every page view (98 → 15 requests).
  - **Tests:** end-to-end flows now pay online through a mock Razorpay (45/45); GitHub checks lint,
    unit tests, build and types on every push.

### What's new in November 2026

- **19 Nov team merge.**
  - **Offline Store quick add:** a seller adds a product with just a name, price and stock; SKU and
    MRP are optional (an SKU is made from the title, MRP defaults to the price). After saving, the
    seller is told whether it is on the shop screen now or needs stock first.
  - **Bulk JSON upload** of products (Products → Upload JSON); only title and price are required, and
    the report flags rows with no stock.
  - **Database instead of files:** the shop catalogue (admin can edit price and stock), customer
    reviews (shown after admin approval), finished builds, car listings and site figures.
  - **Sellers:** a declined seller sees the reason, edits the application and resubmits; admin can
    freeze a seller with a message, and reports per seller; carts are saved to customer accounts.
  - **Customer site:** no WhatsApp anywhere: quote, booking, fitment and "ask us" buttons send a
    help-desk ticket, answered in admin → Customer support. Google Translate in the header, a filter
    sidebar and vehicle bar in the shop, phone fixes and sentence-case headings.
  - **Demo content removed:** the three invented garages and `/locations`, made-up testimonials and
    figures ("12,400+ builds"), the 16 sample cars and 8 sample builds.
  - Next.js 16.4.6 (security update).
- **Later on 19 Nov.** Only car covers are on sale for now (everything else "Coming soon"); car buying
  and selling removed; the Mahindra BE 6 programme removed (`/be-6` redirects to the shop); contact is
  +91 98118 86661 and admin@riderzpro.com; no social media links, GST number, Motorbotz name or garage
  claims on the website; warranty is per product.
- **Free AI, no API key needed.**
  - Ask AI on the website.
  - Salesman AI on the shop screen: Basic mode free; Full mode on Claude when a key is set.
- **Offline Store, run by the shop owner.**
  - Products show on the shop screen within seconds of saving. No Riderzpro review for the shop
    screen; products rejected by admin are hidden from it and can't be bought.
  - Shop categories and sub-categories that the seller makes (e.g. Mats → Autoform, GFX Pro).
    Indus Enterprises gets its 14 categories automatically when approved or set up.
  - "Bestseller" tag per category; "goes well with it" suggestions on the screen and from Salesman AI.
  - Sellers can delete any of their products; past orders keep their details.
  - Search looks in all categories.
- **Salesman AI.**
  - A seller can set a **lowest price** per product; bargaining never goes below it.
  - Basic mode understands Hinglish, vague and price-complaint questions, "what goes with it?" and
    "compare the two".
  - Mic in Salesman AI and search. Without browser speech recognition (e.g. the Jio TV box) it records
    and turns speech into text on the server through Sarvam AI (`SPEECH_TO_TEXT_PROVIDER=sarvam`,
    `SARVAM_API_KEY`); off until a key is set. The mic needs the https address.
- **Screens.**
  - Phones: seller portal and shop screen; the seller's bottom bar has **My shop**.
  - 32-inch shop TVs (browsers reporting 960×540): welcome, browse, product page, order, checkout,
    review, compare and dialogs all fit. The shop screen also works over the shop's Wi-Fi.
- **Checkout and money.**
  - **Online payment only** (Razorpay). WhatsApp ordering is gone from checkout and the server.
  - **No commission on Offline Store screen sales**, including older unpaid ones (migration 019).
  - Order lines keep their own GST rate, HSN and warranty.
- **Sign-in codes, SMS and email.** MSG91, Twilio and Resend are separate modules; MSG91 errors that
  answer "200" are caught; a code that fails to send is cancelled at once; start-up warns about DLT
  templates still missing.
- **Security.** Content-Security-Policy header (report-only for now, `CSP_MODE`), zod 4, rate limits on
  orders, shop-screen unlock and rider codes, admin CSV export locked to admins.

## What the site does

| Area | What | Where |
| --- | --- | --- |
| Shop | House catalogue, marketplace items, fitment by car (My Garage), wishlist, collections, search | `/shop`, `/products/[slug]`, `/sellers/[slug]` |
| Ask AI | Free shopping help over our own catalogue (Claude optional) | `/assistant` |
| Checkout | Server-priced orders; online payment only (Razorpay); coupons; "Detect my location" | `/cart`, `/api/orders` |
| Customer accounts | Sign-in with a mobile/email code, orders with live tracking, GST invoices, addresses, help desk | `/account` |
| Sellers | Sign-up, KYC onboarding, products, stock, pricing, orders, invoices, payouts, notifications; listings go on the website after admin approval, and on their Offline Store straight away | `/vendor` |
| Offline Store | Shop-floor screen per seller: shop categories, Bestseller tags, suggestions, Salesman AI with seller-limited bargaining, pay on the screen or at the counter, receipts by SMS | `/store/[slug]`, set up in `/vendor/dashboard/store-screen` |
| Riders (Delhi NCR) | Apply, accept deliveries, share location, delivery codes, earnings | `/rider` |
| Admin | Team logins with roles; add products one by one or in bulk from a listing sheet; sellers, products, orders, refunds, payouts, dispatch, riders, coupons, customers, reports, audit log | `/admin` |
| Other | Services (PPF, audio, body kits…), offers | menus |

### Offline Store in short

- The seller opens their screen from the portal (**Offline Store → Open the screen**) on a tablet
  or TV in the shop.
- A product the seller adds (by hand or by JSON upload) shows on the screen within seconds if it has
  stock; a name, price and stock are enough.
- Customers browse by the seller's own categories, compare products and add them to an order.
- They pay by UPI on the screen or at the counter.
- Salesman AI answers questions in English or Hinglish, suggests products that go well together and
  can bargain within the limit the seller sets, never below a product's lowest price.
- The seller manages everything from the portal, on a phone too:
  - products and stock;
  - categories (Bestseller, suggestions);
  - shop details and today's offer;
  - payment options;
  - the unlock code.

## Before customers can order on riderzpro.com

The task list per person is kept with the team (latest: task update of 9 Nov 2026). Deploy steps:
[`docs/DEPLOY.md`](docs/DEPLOY.md). The server prints a `[config]` warning at start-up for every
missing or test setting below; none should be left before launch.

### First: the server back up (client, Sathwik)

- [ ] Google Cloud billing back on for the project that runs the VM (only the project owner can), then
  start the VM `riderzpro`.
- [ ] Move the VM to asia-south1 (Mumbai), close to customers: disk snapshot, new VM from it, a
  static IP, then the `riderzpro.com` A record at GoDaddy. Check where the database lives first
  (`grep -o '@[^/:]*' .env` on the server): if it is a hosted service, it moves to India too.

### Sign-in codes (OTP), SMS and email (Amrutha)

- [x] Code: MSG91/Resend/Twilio modules, error handling, cancel undelivered codes, test suite.
- [ ] Rotate the Resend API key and the Twilio auth token (both were shared in a chat).
- [ ] MSG91 account and `MSG91_AUTH_KEY`.
- [ ] DLT registration (TRAI): company, sender ID, one template each for OTP, order confirmed, rider
  offer, rider arriving, rider arrived and shop receipt. Waiting for approval.
- [ ] Resend: verify riderzpro.com and add its DKIM and SPF records at GoDaddy, then set
  `OTP_EMAIL_FROM` and `ORDERS_EMAIL_FROM`. Today the domain's SPF allows only GoDaddy's mail servers
  and DMARC says quarantine, so sign-in and order emails sent through Resend would land in spam.
- [ ] Keys and template IDs to Sathwik for the server (password manager only).
- [x] Support contact on the site, emails and invoices: admin@riderzpro.com, +91 98118 86661 (19 Nov).

### Payments and GST (Sathwik)

- [x] Online-only checkout and zero commission on shop-screen sales (on `stage`).
- [ ] Razorpay: test keys and webhook on the server, account activation (KYC), live keys at go-live.
- [ ] Real payment test: card and UPI, order turns Paid, invoice opens, refund ₹1.
- [ ] **Invoice seller details** on the server: `INVOICE_LEGAL_NAME`, `INVOICE_GSTIN`, `INVOICE_ADDRESS`,
  exactly as on the GST certificate. Until they are set, invoices print placeholders (the GSTIN in
  the code is Motorbotz's, not Riderzpro's).
- [ ] HSN codes and GST rates checked with the accountant (placeholders in `src/lib/invoice/gst.ts`).
- [ ] **Registered office address** for GST invoices and the Contact page: to be shared by the owner.

### Server (Sathwik)

- [ ] Switch the server from `old-deploy` to `stage` (`git fetch origin && git checkout -B stage origin/stage`),
  redeploy, and run the smoke test (after Razorpay test keys work).
- [ ] Settings: keep the current `VENDOR_DATA_KEY` (a new key would make saved bank details unreadable),
  `ADMIN_USER`, `ADMIN_PASSWORD`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL`, `INVOICE_*`, the Razorpay
  keys and webhook secret (without them nobody can order), the keys above; optionally
  `ANTHROPIC_API_KEY`, `SALESMAN_FULL_AI_SHOPS`, `SPEECH_TO_TEXT_PROVIDER` + `SARVAM_API_KEY`.
- [ ] The server must run in production mode (`npm run build` then `npm start`): in development the
  sign-in code is shown in the browser.
- [ ] nginx: real visitor IP (`X-Real-IP`) and `client_max_body_size 26m` (Admin → Products takes
  photos up to 25 MB); hourly cleanup cron; uptime check on
  `/api/health` (runbook sections 7, 8, 10). Keep port 3000 closed to the internet, so only nginx
  reaches the app.
- [ ] After a week of report-only with no reports, set `CSP_MODE=enforce` and rebuild (enforce mode
  was checked locally on 12 Dec, Google Translate included).

### Adding products (Admin → Products)

- **Add product** (`/admin/products/new`): one product with price, MRP, stock, the cars it fits,
  description, specifications and photos. Live as soon as it is saved.
- **Bulk import** (`/admin/products/import`): the listing sheet kept for Amazon/Flipkart (.xlsx or
  .csv, one row per SKU) plus, optionally, the photos folder downloaded from Google Drive. A preview
  shows every row as new or an update before anything is saved. Photos are matched by a folder named
  after the SKU or the car, inside its colour folder (`Black Cover/Hyundai Creta/1.png`); photos
  directly in a colour folder go on every car of that colour. Photo links in the sheet (any public
  image or a Drive file shared as "Anyone with the link") work too.
- A SKU already in the catalogue is updated, so uploading the sheet again changes prices and stock
  in bulk.
- **Listing families**: rows of one product type (e.g. every "Car Body Cover") show on the site as one
  listing with a car-model grid and colour buttons, like a marketplace variation family. Each row is
  still its own product with its own SKU, price, stock and photos. The shop lists one card per
  family and colour.
- Photos are shrunk to WebP (at most 1600 px) on upload and kept in the database.

### Database and catalogue (Muni Shankar, Vamsi)

- [ ] Confirm which PostgreSQL the live site uses; daily backups with point-in-time restore and one
  test restore.
- [ ] Save the current `VENDOR_DATA_KEY` in the password manager.
- [ ] Indus Enterprises' real catalogue in the live database, filed into its shop categories; then
  remove the `DEMO-` sample products once.
- [x] Shop catalogue, reviews, builds and car listings are in the database (copied from the price
  lists on the first start; edit them in admin).
- [ ] Check prices, photos and stock of the house catalogue (Riderzpro, RECOIL, Autoform, Blaupunkt);
  some RECOIL photos no longer exist on recoilaudio.com.
- [ ] Home page photos stored in our own files table instead of loading from Unsplash (the first load
  of a photo can time out while the server fetches it).
- [ ] Cancel or mark test orders before the public launch.

### Code still to do

- [x] End-to-end test pays orders online through a mock Razorpay (12 Dec): 45/45.
- [x] Privacy policy: Google Translate line added (12 Dec).
- [ ] Invoices print placeholder seller details until `INVOICE_LEGAL_NAME`, `INVOICE_GSTIN` and
  `INVOICE_ADDRESS` are set on the server; HSN codes are placeholders until the accountant's list.
- [ ] Demo content: "Motorbotz" is gone and `/garage` is now an installation page. Still to decide: the
  PPF, audio and interiors pages describe a studio and physical inspections. Done on 19 Nov: car
  buying and selling removed (`/cars`, `/sell`, `/used-cars`, `/partners` now redirect), real phone
  and email, social media links and the GST number taken off the website (invoices keep the GSTIN).
- [ ] **Only car and bike covers are on sale** (owner, 19 Nov; bike covers 12 Dec): every other
  product, Riderzpro's and sellers', shows "Coming soon" and can't be bought. When more stock arrives, set `ONLY_CAR_COVERS_ON_SALE` to
  `false` in `src/lib/catalog/on-sale.ts`. Sellers' Offline Store screens are not affected.
- [ ] Customer requests (quotes, bookings, fitment questions) now arrive in admin -> Customer support;
  the admin Requests page (`/admin/leads`) only shows requests saved before 19 Nov.
- [ ] `npm audit` still lists `tar` (high) through Tailwind's build tool. It runs only while building,
  never on the live server; update Tailwind once a fixed version is out.
- [ ] Later: monthly Offline Store subscription for sellers (plans, billing, what happens when unpaid).
- [ ] Not built yet: header "Deliver to" picker, warranty claims, installation bookings, mobile app.
- Not merged on purpose (kept as tags): Vamsi's "marketplace-only" shop, which removes Riderzpro's
  own catalogue (against the business model), and Sathese's "place order, pay later" (checkout is
  online only).

### Owner decisions

- [x] Google Translate on the customer site: **yes**.
- [ ] Registered office address: to be shared.
- [ ] The PPF, audio and interiors pages describe a studio and physical inspections; keep, reword (as
  was done for the garage) or hide them until there is a place to do the work.
- [x] Website = Riderzpro's own catalogue plus seller listings approved by Riderzpro's admin; the
  seller's Offline Store shows their products straight away; the Offline Store becomes a paid monthly
  add-on later.

## Stack

- Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict), Tailwind CSS v4 (tokens in
  `src/app/globals.css`), zod, lucide-react, Leaflet.
- PostgreSQL through `DATABASE_URL` (`pg`). In development without it, an embedded PGlite database in
  `.data/pglite`.
  - Tables are created and upgraded on start (`src/lib/db/migrations.ts`, 001–024).
  - Migrations are append-only.
- External services, each switched on by its settings:
  - Razorpay;
  - Resend (email);
  - MSG91 or Twilio (SMS);
  - Anthropic Claude (optional AI);
  - OpenStreetMap services (maps, routes, addresses).

Next 16 differs from older versions (for example `src/proxy.ts` replaces `middleware`); check
`node_modules/next/dist/docs/` before using an API you are unsure of.

## Run

```bash
npm ci
npm run dev        # http://localhost:3000
npm run lint       # keep at 0 problems
npm run typecheck
npm run build && npm start
npm test                              # unit tests (vitest)
node scripts/test-e2e-flows.mjs       # every main flow, orders paid through a mock Razorpay
node scripts/test-payments.mjs        # payments, refunds, webhooks against a mock Razorpay
```

The two scripts start their own dev server on the same local database, so stop `npm run dev`
first. GitHub runs lint, unit tests, the build and the typecheck on every push to `stage` and
`DB-new` (`.github/workflows/ci.yml`).

No settings are needed in development:
- the embedded database is used;
- `/admin` is open when `ADMIN_USER` is unset;
- sign-in codes are printed in the server console;
- payments show as "not switched on";
- the free AI works.

Copy `.env.example` to `.env.local` to set anything; every setting is described there.

Before `npm run build` (it uses webpack, `next build --webpack`):
- stop the dev server (it locks the embedded database);
- after a build, delete `.next` before `npm run dev` again, or the dev styles can be stale.

Import zod from `@/lib/zod`, not from `"zod"` (zod 4 with the old messages). After merging anything
that changes `package.json`, run `npm install` and commit the updated `package-lock.json`.

Tests (scripted, no real money or messages):
- `node scripts/test-payments-signature.mjs`
- `node scripts/test-invoice.mjs`
- `node scripts/test-payments.mjs` (starts its own dev server on :3102 with a mock Razorpay)
- `node scripts/test-otp-sms-notifications.mjs`

## Architecture rules

- **Server is the source of truth for money.** Prices, totals, discounts and stock are worked out on
  the server; the browser only names products and quantities. Money is integer rupees (Razorpay
  amounts are paise, converted only at that boundary).
- **Identity from the session only.** Every API route checks its session and role:
  - `requireCustomer`, `requireVendor`, `requireRiderSession`;
  - `requireAdmin(perm)` / `adminPage(perm)` with the roles in `src/lib/admin/roles.ts`;
  - browser writes also pass `guardMutation` (Origin check).
- **Parameterised SQL only**, through `sql` / `sqlOne` / `transaction` (`src/lib/db/client.ts`); work in
  a transaction uses its own `q`.
- **Dealer prices and secrets never reach the browser.**
  - `src/lib/catalog`, `src/lib/store/products.ts`, `src/lib/search` and everything in
    `src/lib/server` are server-only.
  - Sellers' bank details and PAN are sealed with `VENDOR_DATA_KEY`.
- **Data in, data out:**
  - navigation, taxonomy, policies and site facts are data in `src/lib/data`;
  - client components use the shared hooks in `src/lib/client` (`useGarage`, `usePoll`,
    `useHydrated`, `useLatest`).
- **Themes:** token classes only (`bg-void`, `text-chalk`, `text-ash`, `text-accent`,
  `border-tint/N`); no raw colours in class names.
- **Housekeeping** (unpaid and uncollected orders, data retention, expired sessions) runs from
  `/api/cron/housekeeping` hourly, and after busy requests.

`docs/VENDOR_PORTAL.md` holds the detailed rules for the seller side (`src/app/vendor`, `src/app/store`,
`src/app/api/vendor`, `src/app/api/admin`, `src/lib/server`); read it before changing them.

## Branches and history

- `DB-new`: development. **Start every task from `DB-new` and open a Pull Request into `DB-new`:**
  `git fetch origin && git checkout -b <your-name>/<task> origin/DB-new`. One teammate reviews it
  before it is merged. Delete your branch after it is merged.
- `stage`: **the live site** (renamed from `old-deploy` on 19 Nov 2026). For each release, `stage` is
  moved up to `DB-new` after testing and Sathwik redeploys. Never delete it, never force-push it.
- `main`: kept only until a repo admin sets `stage` as the default branch, then deleted. Don't
  start work from it.
- Earlier branches are kept as tags (`archive/main`, `archive/vamsi`, `archive/customer-site-updates`,
  `archive/DB`, `archive/sathwik-deploy-and-payments`, `archive/harshitha-seller-portal-tasks`,
  `archive/chore-zod-4`), plus `old-deploy-2026-11-05` where the live branch started.
- Versions are tagged:
  - `v0.2`: Riderzpro rebrand and accessories store;
  - `v0.3`: seller portal, marketplace, Offline Store;
  - `v0.4`: migration from the old riderzpro.com, covering:
    - accounts, riders and live tracking;
    - Razorpay and GST invoices;
    - coupons, admin team and reports;
    - AI and launch readiness.
- Detailed log up to 18 Oct 2026: `docs/WORK_UPDATE.md`.

## Docs

- [`docs/DEPLOY.md`](docs/DEPLOY.md): deployment runbook (settings, first deploy, cron, webhook, smoke
  test, rollback).
- [`docs/team/`](docs/team/README.md): what each team member must provide before launch.
- [`docs/VENDOR_PORTAL.md`](docs/VENDOR_PORTAL.md): the seller-side contract.
- [`docs/SHOPIFY_SETUP.md`](docs/SHOPIFY_SETUP.md): optional Shopify checkout (off; Razorpay is the
  checkout).
- [`docs/WORK_UPDATE.md`](docs/WORK_UPDATE.md): work log up to 18 Oct 2026.
