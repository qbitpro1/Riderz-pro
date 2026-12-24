# Riderzpro

Riderzpro sells car and bike accessories online in India: our own range, plus RECOIL, Blaupunkt and
Autoform. Pick your car and the shop shows you what fits it.

Other sellers can join too. They list products on the website once we've approved them, and they get
an Offline Store: a screen for their own shop where walk-in customers browse, ask the Salesman AI and
place an order. The Offline Store works from the day a seller signs up. Until their KYC is approved,
customers pay at the counter.

Our own products can be ordered with cash on delivery; online payment starts once the Razorpay keys are set.
Other sellers' products follow the "Covers only" switch in Admin.

What is finished, what comes next and how to test it: [docs/HANDOFF.md](docs/HANDOFF.md).

## What's in here

| Part of the site | Where |
| --- | --- |
| Shop and product pages | `/shop`, `/products/[slug]`, `/sellers/[slug]` |
| Cart and checkout (Razorpay) | `/cart` |
| Customer accounts, orders and invoices | `/account` |
| Seller portal | `/vendor` |
| Offline Store screen | `/store/[slug]` |
| Delivery riders (Delhi NCR) | `/rider` |
| Admin | `/admin` |
| Ask AI, our shopping helper | `/assistant` |

It's a Next.js 16 app with a PostgreSQL database, hosted on AWS in Mumbai.

## Running it

You need Node 20 or newer. There's nothing to configure for local work.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. The app creates its own small database in `.data/pglite`, and sign-in
codes are printed in the terminal. Each sign-in page also shows a development login that works for
customers, sellers and admin. It doesn't work on the live site.

If you want to turn on payments, email or anything else, copy `.env.example` to `.env.local`. Every
setting is explained in that file.

## Testing

```bash
npm run lint
npm run typecheck
npm test
node scripts/test-e2e-flows.mjs
node scripts/test-payments.mjs
npm run build
```

The two `scripts/` tests go through real orders, refunds and seller approvals using a pretend Razorpay, so
no money moves. Stop `npm run dev` before running them because they share its database. If you've just
run a build, delete `.next` before starting the dev server again.

## Adding products

For our own products, go to Admin → Products. You can add one at a time, or use Bulk import with the
same Excel or CSV listing sheet we use for Amazon and Flipkart. You can add the photos folder as well.
Photos are matched by SKU, or by car and colour folder, such as `Black Cover/Hyundai Creta/1.png`.

Sellers do the same from Products → Bulk upload, where there's a template to download.

Both show a preview of every row before saving. For our own products, uploading a sheet again updates
the matching SKUs, which is a quick way to change prices and stock.

Riderzpro's own products are put on sale, or shown as coming soon, one by one in its seller panel. Other sellers follow the "Covers only" switch in Admin.

## Before we open

- [ ] Point riderzpro.com at the new server and turn on HTTPS
- [ ] Switch on Razorpay, then make one real payment and refund it
- [ ] Switch on email and SMS codes, and add the Google keys (the sign-in button is built and appears once they're set)
- [ ] Import the covers and check their prices, photos and stock
- [ ] Once registered for GST: set the company's name, GSTIN and address (tax invoices then start), with the right HSN and GST rates
- [ ] Name the grievance officer for the policy pages. The workshop pages (PPF, audio, interiors, body kits, tuning, builds) stay hidden while Riderzpro does no workshop work
- [ ] Set up the hourly job, daily backups, an uptime check and the error-alert email
- [ ] Try a full customer order and a full seller sign-up on the live site

## Working on the code

Branch from `stage` and open a pull request back into it. Once it's tested, `stage` goes into `main`,
and `main` is what we deploy. Please don't force-push or delete `stage`.

A few things to keep in mind:

- Prices, discounts and stock are always worked out on the server. Money is stored in whole rupees.
- Every API route checks who is signed in and what they're allowed to do.
- Add new database migrations at the end of `src/lib/db/migrations.ts`. Never edit an old one.
- The live database has real sellers in it, so never reset it.
- This repo is public. Keep passwords and keys out of it.
- Next.js 16 changed a lot. If something looks odd, check `node_modules/next/dist/docs/`.

Deployment steps are in [docs/DEPLOY.md](docs/DEPLOY.md), and the seller side is explained in
[docs/VENDOR_PORTAL.md](docs/VENDOR_PORTAL.md).
