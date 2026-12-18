# Riderzpro

Online store for car and bike accessories at https://riderzpro.com: Riderzpro's own range plus RECOIL,
Blaupunkt and Autoform, with fitment by car.

**Business model**
- The website sells Riderzpro's own catalogue.
- Sellers can list products on the website once Riderzpro's admin approves them.
- The **Offline Store** is a seller's own shop screen. It opens at sign-up with no admin approval and
  shows all their products straight away. Until KYC is approved, customers pay at the counter only.
  It becomes a paid monthly add-on later (billing not built).
- **Only car and bike covers are on sale for now.** Everything else shows "Coming soon".
  - Riderzpro's own products: `ONLY_CAR_COVERS_ON_SALE` in `src/lib/catalog/on-sale.ts`.
  - Sellers' products: the owner's "Covers only" switch in Admin → Product approvals.

## Status (18 Dec 2026)

- **Hosting:** AWS Mumbai (EC2 with nginx and pm2, RDS PostgreSQL). It runs `main`.
- **Not open to customers yet.** riderzpro.com still points to the old server; see "Before launch".
- **Branches:** `stage` and `main` hold the same, latest code.
- Data on the live site is real: the first sellers, starting with Indus Enterprises, keep what they
  enter. Never reset that database.

## What the site does

| Area | Where |
| --- | --- |
| Shop: catalogue, seller items, fitment by car, wishlist, search | `/shop`, `/products/[slug]`, `/sellers/[slug]` |
| Checkout: server-priced orders, online payment only (Razorpay), coupons | `/cart` |
| Customer accounts: sign-in by code, orders, tracking, GST invoices, help desk | `/account` |
| Sellers: KYC, products, stock, orders, invoices, payouts | `/vendor` |
| Offline Store: shop screen with Salesman AI, pay on screen or at the counter | `/store/[slug]` |
| Riders (Delhi NCR): deliveries, live location, earnings | `/rider` |
| Admin: team roles, products, sellers, orders, refunds, payouts, riders, reports, audit log | `/admin` |
| Ask AI: free shopping help (Claude optional) | `/assistant` |

### Seller products (Seller portal → Products)

- **Add product** adds one product. With stock, it is on the shop screen as soon as it is saved; the
  website shows it after admin approval.
- **Bulk upload** takes an Excel/CSV sheet (template on the page) and, optionally, a photos folder
  matched by file name or SKU. Every row is previewed before anything is saved. JSON works too.
- **Options:** products with the same listing name show as one listing with colour, size and car-model
  pickers. Each option has its own SKU, price, stock and photos.

### Adding products (Admin → Products)

- **Add product** (`/admin/products/new`) adds one product, and it is live as soon as it is saved.
- **Bulk import** (`/admin/products/import`) takes two things:
  - the Amazon/Flipkart listing sheet (.xlsx or .csv, one row per SKU);
  - optionally, the photos folder downloaded from Google Drive.
- **Matching photos to rows:**
  - by a folder named after the SKU or the car, inside its colour folder (`Black Cover/Hyundai Creta/1.png`);
  - photos directly in a colour folder go on every car of that colour;
  - photo links in the sheet also work.
- A preview shows every row before anything is saved. Re-uploading a sheet updates matching SKUs, so it
  also changes prices and stock in bulk.
- Rows of one product type (e.g. "Car Body Cover") show as one listing with a car-model grid and
  colour buttons. The shop shows one card per colour.

## Before launch

The server prints a `[config]` warning at start-up for every missing or test setting.
Deploy steps are in [`docs/DEPLOY.md`](docs/DEPLOY.md).

**Server**
- [x] Hosting and database on AWS, in production mode.
- [ ] Point riderzpro.com and www at the new server, with HTTPS.
- [ ] Invoice settings: `INVOICE_LEGAL_NAME`, `INVOICE_GSTIN`, `INVOICE_ADDRESS`.
- [ ] Hourly cron on `/api/cron/housekeeping`, an uptime check on `/api/health`, and error alerts.
- [ ] Daily database backups, with one test restore. Save `VENDOR_DATA_KEY` in the password manager.

**Sign-in, messages and payments**
- [ ] Google sign-in.
- [ ] Email codes (Resend, with DKIM and SPF for riderzpro.com) and SMS codes (MSG91, DLT templates).
- [ ] Razorpay live keys and webhook, then a real payment and refund test. Checkout is online-only, so
  nobody can order without them.

**Catalogue**
- [ ] Import the car and bike covers (Admin → Products → Bulk import); check prices, photos and stock.
- [ ] HSN codes and GST rates from the accountant (placeholders are in `src/lib/invoice/gst.ts`).
- [ ] Our own photos on the home page instead of Unsplash.
- [ ] Sellers: submit many products for review at once; zip upload for photos.

**Offline Store and delivery**
- [ ] Ask for the city at sign-up.
- [ ] Set `SALESMAN_FULL_AI_SHOPS` before adding an AI key: while it is empty, every shop gets the paid
  Salesman AI.
- [ ] Try the shop screen on a tablet, a phone and a TV, and check Indus on the live site.
- [ ] Map tiles provider and a contact email for live tracking.

**Content and final checks**
- [ ] Decide on the PPF, audio and interiors pages, which promise a studio.
- [ ] Company name, office address and a grievance officer on the policy pages.
- [ ] Rehearse a customer order and a new seller from start to finish, then cancel the test orders.
- [ ] A week after opening, set `CSP_MODE=enforce` and rebuild.

**Later**
- Offline Store billing.
- A "Deliver to" picker, warranty claims, installation bookings.

## Run

```bash
npm ci
npm run dev                         # http://localhost:3000, no settings needed
npm run lint && npm run typecheck
npm test                            # unit tests
node scripts/test-e2e-flows.mjs     # all main flows, orders paid through a mock Razorpay
node scripts/test-payments.mjs      # payments, refunds, webhooks (mock Razorpay)
npm run build && npm start
```

- **In development:**
  - the embedded database `.data/pglite` is used;
  - `/admin` is open;
  - sign-in codes print in the console;
  - one login works on the customer, seller and admin panels (shown on each sign-in page). It is refused
    in production.
- To set anything, copy `.env.example` to `.env.local`; every setting is described there.
- The test scripts start their own server on the same database, so stop `npm run dev` first. After
  `npm run build`, delete `.next` before running `npm run dev` again.
- GitHub runs lint, unit tests, the build and the typecheck on every push to `stage` and `DB-new`, and on
  pull requests into them.

## Rules

- The server decides prices, totals, discounts and stock. The browser only sends products and
  quantities. Money is integer rupees.
- Every API route checks its session and role (`requireCustomer`, `requireVendor`,
  `requireAdmin(perm)`). Browser writes also pass `guardMutation`.
- SQL is always parameterised (`sql`, `sqlOne`, `transaction` in `src/lib/db/client.ts`). Migrations are
  append-only (`src/lib/db/migrations.ts`).
- Secrets and dealer prices never reach the browser. Sellers' bank details are sealed with
  `VENDOR_DATA_KEY`.
- Import zod from `@/lib/zod`. Use theme token classes, never raw colours.
- Next.js 16 differs from older versions; check `node_modules/next/dist/docs/` when unsure.

## Branches

- Start every task from the latest `stage` and open a pull request into `stage`, reviewed by one teammate.
- `main` is moved up to `stage` after testing, and the live server is deployed from `main`.
- Never delete or force-push `stage`. Old branches are kept as `archive/*` tags.

## Docs

- [`docs/DEPLOY.md`](docs/DEPLOY.md): deployment runbook.
- [`docs/VENDOR_PORTAL.md`](docs/VENDOR_PORTAL.md): the seller-side rules.
- [`docs/team/`](docs/team/README.md): what each team member must provide.
