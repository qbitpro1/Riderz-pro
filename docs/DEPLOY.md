# Deploying riderzpro.com (runbook)

Written 18 Oct 2026, updated 21 Dec 2026 for the AWS server. Do it on **staging first**, then
production.

**Where it runs today:** AWS in Mumbai (ap-south-1). One EC2 Ubuntu server with an Elastic IP runs
the app with pm2 (process `riderzpro`, folder `/home/ubuntu/riderzpro`, branch `main`) behind nginx,
and the database is Postgres on RDS. Port 3000 is closed to the internet; nginx is the only way in.

## 1. What the app needs

- Node.js 20+, a host that runs Next.js 16 (Vercel recommended: `vercel.json` already schedules the
  hourly job).
- PostgreSQL 14+ (16 recommended), new and empty, with a pooled connection string (`Vamsi_work.md`).
  The connection is encrypted automatically for Neon and Supabase. For any other host (RDS, Render,
  DigitalOcean …) add `?sslmode=require` to the end of `DATABASE_URL`, or it connects without TLS.
  Tables are created and upgraded **automatically** on first start (`src/lib/db/migrations.ts`);
  nothing to run by hand.
- HTTPS on the domain (needed for "Detect my location" and rider tracking).

## 2. Settings (hosting dashboard → environment variables)

| Setting | Required | From |
| --- | --- | --- |
| `DATABASE_URL` | **yes**, the site refuses to start without it | Vamsi |
| `VENDOR_DATA_KEY` (`openssl rand -base64 32`; keep a copy in the password manager, never change it: there is no re-encryption, so a new key makes every seller's saved bank details and PAN unreadable) | **yes** | Vamsi |
| `ADMIN_USER` (an email) + `ADMIN_PASSWORD` (16+ characters) | for /admin | Hema |
| `CRON_SECRET` (long random text) | strongly | Hema |
| `NEXT_PUBLIC_SITE_URL` (`https://riderzpro.com`; staging its own address) | yes | Hema |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | **yes**: online payment is the only way to order | Sathwik |
| `INVOICE_LEGAL_NAME`, `INVOICE_GSTIN`, `INVOICE_ADDRESS` (the registered company, its GSTIN and registered office, exactly as on the GST certificate) | only once registered for GST. Until all three are set (and the GSTIN is valid) customers get an order receipt and nothing mentions GST; orders confirmed after they are set get a tax invoice numbered `RZP/26-27/00001`. Restart after setting them. Customers can open a bill once their goods are delivered, the seller panel and Admin from confirmation on. Marketplace sellers' bills come from each seller's own tax details, never from these | Owner, Sathwik |
| `SHOW_COMPANY_ON_SITE` | optional: `true` also shows the company name, GSTIN and address from `INVOICE_*` on the Contact, Privacy and Terms pages. Empty: they are on tax invoices only, as the owner asked. The Consumer Protection (E-Commerce) Rules, 2020 ask a shopping site to show its legal name and address, so check this with the accountant or a lawyer; build time | Owner |
| `RESEND_API_KEY`, `OTP_EMAIL_FROM`, `ORDERS_EMAIL_FROM` (the sending domain verified in Resend, with its DKIM/SPF records added at GoDaddy) | for email codes and order emails | Amrutha |
| `MSG91_AUTH_KEY`, `MSG91_OTP_TEMPLATE_ID`, `MSG91_TEMPLATE_*` incl. `MSG91_TEMPLATE_STORE_RECEIPT` (or `TWILIO_*`) | for SMS | Amrutha |
| `ANTHROPIC_API_KEY` | optional: Salesman AI Full mode; Ask AI and Basic mode need no key | Owner (`Owner_work.md`) |
| `SALESMAN_FULL_AI_SHOPS` | optional: shop slugs that get Full mode (pilot: `indus-enterprises`), `*` = all; empty = none (paid mode is opt-in) | Owner |
| `WEB_ASSISTANT_ENGINE` | optional: `claude` to answer Ask AI with Claude (needs the key) | Owner |
| `NEXT_PUBLIC_MAP_TILES_URL`, `ROUTING_BASE_URL` | optional (free defaults) | Viswanath |
| `SPEECH_TO_TEXT_PROVIDER`, `SARVAM_API_KEY` | optional: mic on shop screens whose browser has no speech recognition (see `.env.example`) | Owner |
| `CSP_MODE` | optional: `report-only` (default), `enforce` after the week of checking, `off`; build time (section 11) | Sathwik |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional: "Continue with Google" on customer sign-in, on the website and in the Android app (steps: `mobile/store/google-sign-in-setup.md`). A Web OAuth client whose redirect URI is `https://riderzpro.com/api/auth/google/callback` | Owner |
| `UPI_PAYMENTS`, `COD_MAX_TOTAL` | no: customers pay by scanning our UPI code and the team approves each screenshot on Admin → Orders (`src/lib/payments/upi.ts` holds the account). `UPI_PAYMENTS=off` switches it off. Cash on delivery then goes up to ₹10,000, with UPI up to ₹1,000, unless `COD_MAX_TOTAL` says otherwise. Rebuild after a change: the help pages name both | Owner |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | optional: proves to Google Search Console and Bing that the site is ours, when that is done with a meta tag (steps: `docs/SEO_GUIDE.md`). Restart after setting one | Owner |
| `ALERT_EMAIL` | strongly: who is emailed about server errors (one email, then a summary every 15 minutes at most). Needs Resend | Owner |
| `GRIEVANCE_OFFICER_NAME`, `GRIEVANCE_OFFICER_EMAIL`, `GRIEVANCE_OFFICER_PHONE` | **yes** before opening: shown on the Privacy and Terms pages; build time | Owner |
| `GEO_CONTACT_EMAIL` | yes: the contact OpenStreetMap's map services ask for | Owner |
| `NEXT_PUBLIC_STUDIO_SERVICES_LIVE` | `true` only once Riderzpro does workshop work (PPF, audio, interiors, body kits, tuning, builds); until then those pages lead to the shop (307) and nothing links to them; build time | Owner |

`NEXT_PUBLIC_*` values are built into the site: after changing one, run `npm run build` again, a
restart alone isn't enough.

**Sign-in needs email or SMS.** Customers, riders and new sellers sign in with a one-time code. With
neither `RESEND_API_KEY` nor an SMS provider set, those sign-ins answer "not switched on yet" (the
start-up log warns). Set at least one before launch.

Never set on a server: `OTP_SEND_IN_DEV`, `RAZORPAY_API_BASE`, `ANTHROPIC_API_BASE`, `GOOGLE_API_BASE` (local tests only).

Rate limits read the visitor's address from `x-real-ip` (and, only on Vercel, `x-vercel-forwarded-for`),
else the last `x-forwarded-for` entry. On a host that is not Vercel, make sure its proxy sets
`x-real-ip` (section 7), and keep port 3000 closed to the internet so nobody can skip nginx.

## 3. First deploy

1. Create the project from the `main` branch; set the settings above; deploy.
2. The start-up log shows `[config] features on: …` and a line for anything that is off. A missing
   `DATABASE_URL` or bad `VENDOR_DATA_KEY` stops the start with `Riderzpro can't start: …`.
3. Check health:
   ```bash
   curl -s https://STAGING_URL/api/health
   ```
   You should get `{"ok":true,"db":true}`. For the full report (latest migration, features, warnings):
   ```bash
   curl -s -H "Authorization: Bearer $CRON_SECRET" https://STAGING_URL/api/health
   ```
4. **Scheduled job.** Call `GET /api/cron/housekeeping` hourly with
   `Authorization: Bearer <CRON_SECRET>`.
   - On Vercel this is automatic (`vercel.json`), but an **hourly** cron needs the Pro plan; Hobby only
     allows daily jobs and refuses the deploy. On Hobby, change `vercel.json` to `0 3 * * *` and call
     the hourly job from an uptime service instead (the 30-minute release of unpaid online orders and
     the 20:30 IST shop summary depend on it).
   - Elsewhere, use the host's cron or any uptime service that can send a header.
   - It releases unpaid and uncollected orders, deletes rider trails on time, and clears expired
     sessions.
5. **Admin.** Sign in at `/admin/sign-in` with `ADMIN_USER` / `ADMIN_PASSWORD`. Invite the team from
   `/admin/team`.
6. **Razorpay webhook** (Sathwik):
   - URL: `https://riderzpro.com/api/payments/razorpay/webhook`.
   - Events: `payment.captured`, `payment.failed`, `order.paid`, `refund.created`,
     `refund.processed`, `refund.failed`.
   - Secret: `RAZORPAY_WEBHOOK_SECRET`.
7. **Demo store** (optional): `/admin/vendors` → refresh the demo store.

## 4. Smoke test (staging, then production right after the switch)

- [ ] Home, shop, a product page, `/offers`, `/assistant` load.
- [ ] Sign in with a mobile/email code (a real code arrives); the account page opens.
- [ ] Send an enquiry from a product page ("Ask us"); it shows in `/admin/customer-support`.
- [ ] With Razorpay test keys: pay online with a test card / UPI; the order turns "Paid" and shows in
      `/admin/orders` and My orders, the confirmation email/SMS arrives, the bill opens in Admin (for the customer only once the order is delivered); refund ₹1
      from the admin order page.
- [ ] Seller: sign in, open the Offline Store, place a "pay at counter" order, mark it handed over.
- [ ] Rider: sign in on a phone, accept a test delivery, share location; the customer's order page
      shows the map.
- [ ] `/api/health` with the secret shows no unexpected warnings.

## 5. Going live and rolling back

- Switch the domain as in `Hema_work.md` §3. Keep the old site on a spare address for a week.
- To roll back: point the domain back to the old site. The new database stays as it is; switching
  forward again needs nothing more.
- Deploying a fix: branch from `stage`, merge the Pull Request into `stage` and test it, move `main` up to
  `stage`, then follow section 6. The buyer app is built on `mobile-app`. Database changes ship as new migrations and apply themselves on the next start (they never edit an old one).
- Watch the host's logs for `[error]` lines (one per server error, without personal data) and for
  `[config]` warnings after each deploy.

## 6. Redeploying the live server (main)

The server runs the `main` branch. Changes go into `stage` first (pull requests), are tested there,
and `main` is moved up to `stage` when they are ready.

### Without downtime: `deploy/release.sh`

It builds the new version in its own folder, tries it on port 3001, and only then moves port 3000 to it while
nginx sends visitors to 3001. If anything fails the old version stays, or comes back by itself. Changes to it are
rehearsed with `bash scripts/test-release.sh` (on a computer with nginx, never on the server). First used on the live
server on 24 December 2026 (68042b9): one minute, and not one of 170 pages loaded meanwhile failed.

**Build on another computer.** The live server is small, and building there takes 5 to 15 minutes and slows the
site. So make the build on your own computer (the same Node major version as the server) and copy it over; it is
about 6 MB:

```bash
bash deploy/build-for-server.sh user@server -i key.pem
```

It builds a clean copy of `origin/main`, without any `.env`. `release.sh` uses the file only when it was made from
exactly the version being released and for the address in the server's `NEXT_PUBLIC_SITE_URL`. Without the file it
builds on the server, which needs 3 GB of swap.

**Prepare the server once**, at a quiet hour (the live server is prepared since 24 December 2026; it has 1.5 GB of swap, so
always send it a ready build):

1. Only if you build on the server: swap of 3 GB or more, because the build shares its memory with the running site. If `free -m` shows less and there is
   no `/swapfile` yet:
   ```bash
   sudo fallocate -l 3G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```
2. 5 GB or more free on the disk (`df -h ~`): three copies of the build and its packages exist for a while.
3. The nginx files from `deploy/nginx` (section 7), with the line `server 127.0.0.1:3001 backup max_fails=0;`.
   On https install `riderzpro-https.conf`, not `riderzpro.conf`. Then `sudo nginx -t && sudo systemctl reload nginx`.
4. Give the app 20 seconds to finish what it is doing when it is stopped, instead of pm2's 1.6. This restarts the
   site, so it shows the maintenance page for a few seconds:
   ```bash
   cd ~/riderzpro && pm2 delete riderzpro
   pm2 start npm --name riderzpro --kill-timeout 20000 -- start -- -H 127.0.0.1 -p 3000 && pm2 save
   ```
5. The photos the app has resized are kept in `~/riderzpro-photos`, outside the builds, from the first release with
   this script on (up to 700 MB). It starts empty: the ones in the old build are in sizes no longer used.
6. Settings must be in `~/riderzpro/.env`: only that file is copied to the new version.

**Each release**, after a database snapshot:

```bash
nohup bash ~/riderzpro/deploy/release.sh >> ~/deploy-main.log 2>&1 < /dev/null &
tail -f ~/deploy-main.log     # until the RESULT line
```

| RESULT | Meaning |
| --- | --- |
| `ok <commit>` | The new version is live. |
| `… (nothing changed)`, `install-failed`, `fetch-failed` and other reasons before the switch | Visitors noticed nothing. Read the lines above it. |
| `rolled-back` | The new version failed on port 3000; the old one is back. |
| `ROLLBACK-UNHEALTHY` | Port 3001 still serves the new version, and neither copy is healthy on 3000. Look at `pm2 logs riderzpro` at once. |

After a change in `.env` that needs a build, add `--again`. Database changes are applied when the new version is
tried, and stay applied after a rollback.

### The older way

The older script on the server takes the site down for a moment. It keeps the previous build and puts it back by itself
if the new one doesn't start:

```bash
ssh ubuntu@<server address>
pg_dump "$DATABASE_URL" -Fc -f ~/db-backups/before-$(date +%F).dump   # snapshot first
~/deploy-main.sh          # fetches main, builds, restarts, checks /api/health; rolls back on failure
tail -1 ~/deploy-main.log # RESULT ok <commit> or RESULT rolled-back
```

The script doesn't run `npm ci`: when `package-lock.json` changed, run `npm ci --include=dev` in the
app folder first. By hand, step by step:

Settings live in a `.env` file in the app folder (`chmod 600`, never committed).

```bash
cd /home/ubuntu/riderzpro

# Note what is running, for a rollback
git rev-parse --short HEAD | tee ~/riderzpro-last-deploy

git fetch origin
git checkout main
git pull --ff-only origin main

# The build needs the dev packages, even if the shell has NODE_ENV=production
npm ci --include=dev
npm run build

pm2 restart riderzpro            # or: sudo systemctl restart riderzpro

pm2 logs riderzpro --lines 100 --nostream   # or: journalctl -u riderzpro -n 100 --no-pager

curl -s http://127.0.0.1:3000/api/health    # expect {"ok":true,"db":true}
```

Read the log after every deploy:

| Line | Meaning |
| --- | --- |
| `[config] features on: …` | The app started. Any other `[config]` line names a setting that is off or wrong. |
| `Riderzpro can't start: …` | A required setting is missing or wrong. Fix it and restart. |
| `[indus] Indus Enterprises set up: N products, M photos` | Printed **once**, on the start that creates the store. Later starts print nothing, which is fine: check that the Indus login still works. |
| `[indus set-up] failed: …` | The store was not created. Don't assume it exists. |
| `[error] …` | A server error. Look into it before calling the deploy done. |

To roll back, run the same steps with `git checkout <hash from ~/riderzpro-last-deploy>` instead of
the checkout and pull. Migrations only go forward and stay applied, so check a release's new
migrations before rolling back past it. Never reset the live database.

## 7. nginx

In the site's `server` block (`/etc/nginx/sites-available/riderzpro.com`, or see `sudo nginx -T`):

```nginx
# Seller uploads go up to 5 MB and Admin → Products takes photos up to 25 MB (shrunk on upload);
# nginx's default of 1 MB would refuse them.
client_max_body_size 26m;

location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection 'upgrade';
    proxy_cache_bypass $http_upgrade;

    # The app compares the browser's Origin with this; without it every sign-in and order gets a 403.
    proxy_set_header Host $host;

    # The visitor's address, for sign-in and order limits. Without it all visitors share one limit.
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

- **Keep port 3000 private.** Anyone reaching the app directly can fake `X-Real-IP`. Start it with
  `next start -H 127.0.0.1 -p 3000`, or close the port in the firewall.
- **If Cloudflare or another proxy is in front of nginx**, `$remote_addr` is that proxy, not the
  visitor. Set up nginx's `real_ip` module for it first.
- **To check it:** place an order from a phone on mobile data, then in the database run
  `SELECT key FROM rate_limits WHERE key LIKE 'order:%' ORDER BY window_start DESC LIMIT 5;`. It should
  show the phone's public address, not `127.0.0.1`.

### nginx, HTTPS, backups and the hourly job (files in `deploy/`)

Everything the server needs besides the app is in `deploy/`. Set it up once, from the checkout on the server:

```bash
sudo mkdir -p /var/www/riderzpro-maintenance /var/www/letsencrypt /var/cache/nginx
sudo install -m 644 deploy/maintenance/index.html deploy/maintenance/logo.png /var/www/riderzpro-maintenance/
sudo install -m 644 deploy/nginx/proxy.conf /etc/nginx/snippets/riderzpro-proxy.conf
sudo install -m 644 deploy/nginx/locations.conf /etc/nginx/snippets/riderzpro-locations.conf
sudo install -m 644 deploy/nginx/http.conf /etc/nginx/conf.d/riderzpro-http.conf
sudo install -m 644 deploy/nginx/riderzpro.conf /etc/nginx/sites-available/riderzpro   # on https: riderzpro-https.conf
sudo nginx -t && sudo systemctl reload nginx
```

- **To update a server that is already running**, copy what is there first, install `proxy.conf`, `locations.conf`
  and `http.conf` with the lines above (leave the site file alone), and reload only if the test passes:
  ```bash
  sudo cp -a /etc/nginx ~/nginx-before-$(date +%F) && sudo mkdir -p /var/cache/nginx
  # ... the three install lines ...
  sudo nginx -t && sudo systemctl reload nginx
  curl -sI "https://riderzpro.com/_next/image?url=%2Fmedia%2FstudioMonitors.webp&w=640&q=75" | grep -i x-photo-cache   # MISS, then HIT
  ```
  The three belong together: `locations.conf` uses what `http.conf` defines. If `nginx -t` complains, put the copy
  back; nothing has changed for visitors until the reload. `http.conf` needs port 3009, on the server itself only.
  Changes to these files are tried with `bash scripts/test-nginx.sh`, on a computer with nginx.
- **Photos.** nginx keeps every resized photo (up to 700 MB in `/var/cache/nginx/riderzpro-photos`) and passes
  photos it doesn't have to the app 8 a second, so many new photos at once don't slow the pages. To empty the
  store: stop nginx, delete that folder, start nginx (never while it runs).
- **Limits.** Sign-in, passwords and codes: 40 at once per address and one more every second, then a short "wait a
  minute" answer. The app's own limits per number, email and address are stricter and stay.
- **Maintenance page.** While the app is down for an update, visitors get `deploy/maintenance/index.html`
  ("We'll be back in under 15 minutes") with a 503 status, which reloads itself when the site is back; API
  calls get a short JSON answer. To change the wording, edit the file and run the `install` line again.
- **HTTPS.** Sessions use Secure cookies, so **nobody can stay signed in until the site is on https**. Point
  the DNS `A` record of `riderzpro.com` (and `www`) at the server, then run
  `bash deploy/enable-https.sh you@example.com` and the rebuild command it prints. It checks DNS first and
  puts the old nginx settings back if the new ones don't pass their test.
- **Daily backup and hourly clean-up.** Add both with `crontab -e`:

```cron
7 * * * * $HOME/riderzpro/deploy/housekeeping.sh >> $HOME/riderzpro-cron.log 2>&1
0 21 * * * $HOME/riderzpro/deploy/backup-db.sh >> $HOME/riderzpro-backup.log 2>&1
```

  Backups are kept 14 days in `~/db-backups`. They sit on the same server, so also turn on automated
  backups for the database itself (RDS: at least 7 days).

## 8. Hourly cleanup job

We are not on Vercel, so `vercel.json` doesn't schedule this. The job releases unpaid and uncollected
orders, deletes old rider trails, clears expired sessions and sends the 20:30 IST shop summary.

Keep the secret in a private file, so it stays out of the crontab and the process list:

```bash
( umask 077; printf 'Authorization: Bearer %s\n' 'THE_CRON_SECRET' > ~/.riderzpro-cron-header )

# Try it. Expect JSON with "ok":true. 401 = wrong secret; 404 = CRON_SECRET isn't set on the app.
curl -sS -H @"$HOME/.riderzpro-cron-header" https://riderzpro.com/api/cron/housekeeping
```

Then add it with `crontab -e`:

```cron
0 * * * * curl -fsS --max-time 90 -H @"$HOME/.riderzpro-cron-header" https://riderzpro.com/api/cron/housekeeping >> "$HOME/riderzpro-cron.log" 2>&1
```

Check `~/riderzpro-cron.log` after the next hour.

## 9. Turning on online payment

Online payment is the only way to order, so **the Razorpay keys must be on the server before a
release with online-only checkout goes live**. Without them nobody can place an order.

1. Add the test keys and the webhook (section 3, step 6) to `.env`, then restart. A rebuild isn't
   needed for these. The log warns `Razorpay is in TEST mode`.
2. Test keys take no real money, but the checkout is open to the public. Keep the test short, then
   cancel the test orders.
3. At go-live, once KYC is approved, switch to the live keys and the live-mode webhook secret, then
   restart.

## 10. Uptime checks and logs

**Uptime.** Add two checks in any uptime service (UptimeRobot, Better Stack, Uptime Kuma …), every
5 minutes, alerting the owner and the developer by email and SMS/WhatsApp:

| Check | URL | Healthy |
| --- | --- | --- |
| Site and database | `https://riderzpro.com/api/health` | HTTP 200 and body contains `"ok":true` (503 = database down) |
| Home page | `https://riderzpro.com/` | HTTP 200 |

The hourly cleanup job (section 8) appends to `~/riderzpro-cron.log`; if the service supports
heartbeat ("cron") monitors, append `&& curl -fsS <heartbeat URL>` to the crontab line so a missed
hour raises an alert.

**Logs.** The app writes one `[error] …` line per server error (no personal data) and `[config] …`
lines at start-up.

- pm2: keep logs from filling the disk:
  ```bash
  pm2 install pm2-logrotate
  pm2 set pm2-logrotate:max_size 20M
  pm2 set pm2-logrotate:retain 14
  pm2 save
  ```
- systemd: journald rotates by itself; check `SystemMaxUse=` in `/etc/systemd/journald.conf`
  (e.g. `1G`).
- Daily look (or after each deploy):
  ```bash
  pm2 logs riderzpro --lines 2000 --nostream | grep -E '\[error\]|\[config\]|Razorpay'
  # or: journalctl -u riderzpro --since "24 hours ago" | grep -E '\[error\]|\[config\]|Razorpay'
  ```
- Payment problems also show in the Razorpay Dashboard → Webhooks → the webhook → recent deliveries.
  Failed deliveries there usually mean a wrong `RAZORPAY_WEBHOOK_SECRET` or the site being down.

## 11. Content Security Policy (report-only, then enforce)

`next.config.ts` sends a Content Security Policy on every page. It ships as
**`Content-Security-Policy-Report-Only`**: the browser checks every script, image, frame, form post
and connection against it and logs anything outside it, but **blocks nothing**. Once a week of real
use shows no unexpected reports, switch it to enforcing.

What it allows: the site itself; Razorpay Checkout (`checkout.razorpay.com` script, `api.razorpay.com`
and `*.razorpay.com` for its frame, API calls, images and form posts); the map tile server from
`NEXT_PUBLIC_MAP_TILES_URL` (default `tile.openstreetmap.org`); product photos from RECOIL
and Shopify's CDN; the Google Maps embed on `/locations`; Google's website translator (only loaded
when a shopper picks a language other than English: `translate.google.com`,
`translate.googleapis.com`, `translate-pa.googleapis.com`, `www.gstatic.com`). It also sets
`frame-ancestors 'self'`, `base-uri 'self'`, `object-src 'none'` and `form-action 'self'` + Razorpay.
Checked on 12 Dec 2026 with `CSP_MODE=enforce` on a production build: no violations on the home and
product pages, and Hindi translation works; the only thing blocked is Google's own usage ping, which it
sends over plain http (harmless). zod runs `jitless`, so nothing needs `'unsafe-eval'`.

It has no nonces, so it works with Next's statically rendered pages; the cost is
`script-src 'unsafe-inline'` (Next's own inline scripts, the theme script, JSON-LD). It still stops
scripts, frames and form posts from other sites. Moving to nonces later means rendering every page
dynamically in `src/proxy.ts` (see Next's CSP guide in `node_modules/next/dist/docs`).

`CSP_MODE` setting (read **at build time**: rebuild after changing it, a restart is not enough):

| `CSP_MODE` | Header sent |
| --- | --- |
| empty / `report-only` (default) | `Content-Security-Policy-Report-Only` |
| `enforce` | `Content-Security-Policy` |
| `off` | none (emergency only) |

**The week of checking (staging, then production):**

1. In Chrome, open DevTools → Console, tick "Preserve log", and go through the smoke test (section 4):
   home, shop, a product page, cart, **a Razorpay test payment including a UPI/card 3-D Secure step**,
   `/locations` (Google Maps), a rider's live map on an order page, the seller Offline Store screen
   (mic, receipt), and `/admin` (vendor review with a PDF preview).
2. Every miss shows as `[Report Only] Refused to load … because it violates the following Content
   Security Policy directive: "…"`. There is no report endpoint, so the console is the record:
   note each one (page, blocked address, directive).
3. For each report: if the source is something we use on purpose, add it to the right directive in
   `CSP_DIRECTIVES` in `next.config.ts` and redeploy. Reports from browser extensions
   (`chrome-extension://…`, injected ad/translate scripts) can be ignored.
4. Repeat on Safari (iPhone) and Firefox once; they report a little differently.
5. After a week with no new reports from the site's own pages, set `CSP_MODE=enforce`, rebuild and
   redeploy, then run the smoke test again with the console open: anything now says `Refused to …`
   without `[Report Only]` and is actually blocked.

**Rolling back:** set `CSP_MODE=report-only` (or `off`), rebuild and redeploy.

To check which header is live: `curl -sI https://riderzpro.com/ | grep -i content-security`.
