# Riderzpro

Online store for car and bike accessories at https://riderzpro.com: Riderzpro's own range plus RECOIL,
Blaupunkt and Autoform, with fitment by car.

**Business model**
- The website sells Riderzpro's own catalogue.
- Sellers can list products on the website once Riderzpro's admin approves them.
- The **Offline Store** is a seller's own shop screen. It shows all their products straight away, and
  becomes a paid monthly add-on later (billing not built).
- **Only car and bike covers are on sale for now.** Everything else shows "Coming soon". To change
  this, edit `ONLY_CAR_COVERS_ON_SALE` in `src/lib/catalog/on-sale.ts`.

## Status

- **The site is down.** Billing is off on the Google Cloud project that runs the server, so Google
  stopped the VM (`riderzpro`, us-central1-a). Only the project owner can turn billing back on.
- **Branches:** `stage` is the live site and `DB-new` is for development. `main` matches `stage` and is
  deleted once a repo admin makes `stage` the default branch.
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

**Server (client, Sathwik)**
- [ ] Turn Google Cloud billing back on and start the VM.
- [ ] Move the VM to asia-south1 (Mumbai) and update the A record at GoDaddy. Check where the
  database lives first.
- [ ] Switch the server to `stage` (`git fetch origin && git checkout -B stage origin/stage`), then
  run it in production mode (`npm run build`, then `npm start`).
- [ ] Settings:
  - required: `DATABASE_URL`, `VENDOR_DATA_KEY` (keep the current one), `ADMIN_USER`, `ADMIN_PASSWORD`,
    `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL`;
  - payments: Razorpay keys and webhook secret (without them nobody can order);
  - invoices: `INVOICE_LEGAL_NAME`, `INVOICE_GSTIN`, `INVOICE_ADDRESS`.
- [ ] nginx: set `X-Real-IP` and `client_max_body_size 26m`; keep port 3000 closed to the internet.
- [ ] Hourly cron on `/api/cron/housekeeping`, and an uptime check on `/api/health`.
- [ ] After a week with no reports, set `CSP_MODE=enforce` and rebuild.

**Email and SMS (Amrutha)**
- [ ] Verify riderzpro.com in Resend and add its DKIM and SPF records at GoDaddy. Without them,
  emails land in spam (DMARC is set to quarantine).
- [ ] Rotate the Resend and Twilio keys.
- [ ] Set up MSG91 and get the DLT templates approved.

**Payments and GST (Sathwik, owner)**
- [ ] Razorpay account activation and live keys, then a real payment and refund test.
- [ ] The registered company name, its GSTIN and the office address from the owner. Until then,
  invoices print placeholders.
- [ ] HSN codes and GST rates from the accountant (placeholders are in `src/lib/invoice/gst.ts`).

**Database and content (Vamsi, Muni Shankar, owner)**
- [ ] Daily database backups, with one test restore.
- [ ] Save `VENDOR_DATA_KEY` in the password manager.
- [ ] Import the car and bike covers (Admin → Products → Bulk import).
- [ ] Check prices, photos and stock across the catalogue.
- [ ] Cancel test orders before launch.
- [ ] Decide on the PPF, audio and interiors pages, which promise a studio and physical inspections.

**Later**
- Store the home page photos in our own storage instead of loading them from Unsplash.
- Offline Store billing.
- A "Deliver to" picker, warranty claims, installation bookings.
- `npm audit` lists `tar` through Tailwind's build tool. It only runs while building, so update
  Tailwind once a fix is out.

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
  - sign-in codes print in the console.
- To set anything, copy `.env.example` to `.env.local`; every setting is described there.
- The test scripts start their own server on the same database, so stop `npm run dev` first. After
  `npm run build`, delete `.next` before running `npm run dev` again.
- GitHub runs lint, unit tests, the build and the typecheck on every push to `stage` and `DB-new`.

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

- Start every task from `DB-new` and open a pull request into `DB-new`, reviewed by one teammate.
- `stage` is moved up to `DB-new` after testing for each release. Never delete or force-push it.
- Old branches are kept as `archive/*` tags.

## Docs

- [`docs/DEPLOY.md`](docs/DEPLOY.md): deployment runbook.
- [`docs/VENDOR_PORTAL.md`](docs/VENDOR_PORTAL.md): the seller-side rules.
- [`docs/team/`](docs/team/README.md): what each team member must provide.
