# Release checklist

Google Play, step by step and without technical words: [docs/PLAYSTORE_SETUP.md](../../docs/PLAYSTORE_SETUP.md).

"Owner" steps need the company's accounts, money or agreement to terms; nobody else can do them.

## 1. Before anything goes to a store

- [ ] **Owner:** riderzpro.com points to the live server; then HTTPS is switched on (`deploy/enable-https.sh`)
- [ ] **Owner:** agree that `mobile-app` goes to `stage`, then `main`; then a release of the website
- [ ] **Owner:** products people can order, with our own photos. An app full of "Coming soon" may be refused
- [ ] **Owner:** live Razorpay keys on the server (typed there, never sent in chat), or launch with cash on delivery
- [ ] **Owner:** Grievance Officer on the server (`GRIEVANCE_OFFICER_*`). Company name, GSTIN and address (`INVOICE_*`) only once
      registered for GST; until then customers get an order receipt
- [ ] The texts in `listing.md` still match what the shop sells and how it can be paid
- [ ] `node scripts/check-app-release.mjs https://riderzpro.com` says READY
- [ ] Every "(phone)" item in `../implementation.md` phase 6 is done

## 2. Accounts

- [ ] **Owner:** Google Play developer account in the company's name (one-time fee; D-U-N-S number needed)
- [ ] **Owner:** Apple Developer Program in the company's name (yearly fee; the same D-U-N-S number)
- [ ] **Owner:** Firebase project for `com.riderzpro.app`; upload its key with `eas credentials` for notifications
- [ ] **Owner, optional:** Google sign-in, step by step in `google-sign-in-setup.md`. Without it the button stays hidden
- [ ] A review account on the live site: a password account with a made-up name and a test address, one order in it.
      Its sign-in goes only into the store's review form, never into this public repository. The reviewer chooses
      "Use my password instead", so no code is needed

## 3. Android

- [ ] `eas build --platform android --profile production` (makes the store file; EAS keeps the signing key)
- [ ] Create the app in Play Console, fill in `listing.md` and `privacy-answers.md`, upload the first file by hand
- [ ] Copy the SHA-256 of the app signing certificate into `ANDROID_APP_CERT_SHA256` on the server, so links open the app
- [ ] If Google sign-in is on: add the app signing SHA-1 from Play Console to Google (`google-sign-in-setup.md`, step 5), then sign in with Google on a copy installed from Play
- [ ] Internal test on real phones: order with cash, order online, cancel, refund, notifications, links
- [ ] Closed test. A **personal** account created after 13 November 2023 needs at least 12 testers for 14 days in a row
- [ ] Production: 10%, then 50%, then everyone. Before each step look at Admin → App health and the day's orders

## 4. iPhone

- [ ] `eas build --platform ios --profile production` (needs Xcode 26 or later; EAS has it)
- [ ] `APPLE_TEAM_ID` on the server, so links open the app
- [ ] TestFlight with the same testers and the same orders
- [ ] App Review, with the review account and this note: "Riderzpro sells physical car and bike accessories,
      delivered in India. Payments are for physical goods (guideline 3.1.3(e)). Orders on the review account are
      cancelled by our team."
- [ ] Phased release

## 5. Afterwards

- [ ] For two weeks, daily: Admin → App health, unfinished payments, new crash kinds, support messages
- [ ] Small fixes: `eas update --channel production`. Anything with a new native part needs a store release
- [ ] A version that must stop working: raise `APP_MIN_VERSION` on the server, only after the new one is in both stores
