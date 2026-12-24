# Riderzpro buyer app: plan

One app for Android and iOS where shoppers find parts for their car or bike, order, pay and track.
This file says what we build and why. [architecture.md](architecture.md) says how it is put together,
and [implementation.md](implementation.md) is the phase-by-phase work list.

Written 22 December 2026, checked against the website code on `main`.

## Decisions already made

| Question | Decision | Why |
|---|---|---|
| One app or two? | One codebase for Android and iOS, on one branch (`mobile-app`) | Two would mean building every screen and fixing every bug twice |
| Technology | React Native with Expo and TypeScript | Real native screens, and the same language as the website, so rules and types can be shared |
| Website in a frame? | No. No screen of the app is a web page | It would feel like the mobile site, and Apple rejects repackaged websites (guideline 4.2) |
| Release order | Test on both from the first day; release Android first, then iOS | The first release teaches us the most, and fixes reach Android users faster |
| Who it is for | Buyers only | Sellers, shop screens, riders and the team keep using the website |

## What the app should feel like

The bar is the smoothness people know from quick-commerce apps such as Blinkit and Zepto. We take the
lessons, not their look: the app uses Riderzpro's own colours, type and logo.

- **Opens fast.** The last home screen shows at once, then refreshes.
- **One-tap add.** The Add button turns into − 1 + in place. No page change, no waiting.
- **The cart follows you.** A slim bar at the bottom shows items and total on every shopping screen.
- **Categories you can thumb through.** A rail on the left, products on the right.
- **Search that answers while you type,** and knows which car you drive.
- **Nothing jumps.** Loading shows the shape of what is coming; photos fade in.
- **Small touches.** A light tap you can feel when something is added, bottom sheets instead of new
  pages, a clear moment when the order is placed.

**One thing we must not copy is the delivery promise.** Those apps deliver in minutes from local stores.
Riderzpro dispatches within 24 hours, so the app says that everywhere and never shows a countdown.

## What sets it apart: my car

The first question is "What do you drive?". The answer follows the shopper through the app: home,
search and categories put parts that fit first, and each product says whether it fits their car.
General shopping apps can't do this well, and it is the main reason to install ours.

## What is in version 1

| Area | Included |
|---|---|
| Home | Banners, categories, "Fits your car", ready-to-order products, offers, recently viewed |
| Browse | Category rail, product grid, filters, sorting, search with suggestions |
| Product | Photos with zoom, options (colour, size, car), price and MRP, stock, fit check, specs, seller name, reviews, similar products, share |
| Cart | Quantity controls, coupons, price-change and sold-out notes, free-delivery progress |
| Checkout | One screen: address, location detect, payment method, place order |
| Payment | Cash on delivery first, then online payment through Razorpay |
| Account | Sign in (code, password, Google on Android), addresses, my car, wishlist, password, delete account |
| Orders | List, status steps, live rider map where a Riderzpro rider delivers, receipt (tax invoice once registered for GST), reorder, review |
| Notifications | Order confirmed, shipped, rider arriving, delivered, cancelled, refunded |
| Help | FAQ, policies, message to support, call and WhatsApp |

## Not in version 1

- **Never in this app:** seller dashboard, Offline Store screen, bulk upload, rider app, admin panel.
- **Later, if buyers ask:** the AI assistant, customer builds, garage booking, used cars, languages other
  than English, Google and Apple sign-in on iPhones, tablet layouts, returns started inside the app.

"Continue with Google" is on the website and in the Android app only. An iOS app that offers it must also
offer a privacy-friendly option such as Sign in with Apple (guideline 4.8), so on iPhones the two should
arrive together. Until then the iPhone app has no Google button, and Google's native part is left out of it.

## What must be ready before we can launch

The app uses the same server and catalogue as the website, so these block both. None of them stops us
from building.

| # | What | Who | Needed by |
|---|---|---|---|
| 1 | **HTTPS on riderzpro.com.** Phones block plain http by default, and sign-in needs it | Owner (DNS), then us | Phase 2, to test on real phones |
| 2 | **More products that can be bought.** On 22 December the live search listed about 310 products and only 1 was orderable; the rest say "Coming soon" | Owner | Phase 7. An app with one product will not keep buyers and may not pass Apple's review |
| 3 | **Our own product photos,** replacing stock photos | Owner | Phase 7 |
| 4 | **SMS provider with approved templates (DLT)** for sign-in codes | Owner | Phase 4. Until then: mobile number and password |
| 5 | **Razorpay account and keys** | Owner | Phase 4. Until then: cash on delivery only |
| 6 | **Google Play and Apple developer accounts, in the company's name** | Owner | Start in phase 1 |
| 7 | **Company name, GSTIN, address, Grievance Officer** on invoices and policies | Owner | Phase 7 |

**On item 6.** Google asks new *personal* accounts to run a closed test with at least 12 testers for 14
days in a row before publishing. Company accounts are reported to be exempt, which should be confirmed in
Play Console. A company account needs a D-U-N-S number, which can take weeks, so apply early.

## Choices to confirm

Each has a default, so work can start. Say so if you want something else.

1. **App ID: `com.riderzpro.app`.** It can never change after the first release.
2. **Sign-in only at checkout.** Browsing and the cart need no account; placing an order does, whatever
   the payment method. The website still lets guests pay online. In the app an account is what makes
   tracking and notifications work.
3. **Dark look by default,** following the phone's light or dark setting, like the website.
4. **India only,** prices in rupees, English.

## How we will know it is good

Targets, measured on a mid-range Android phone and on an iPhone, not guesses about today:

| What | Target |
|---|---|
| Opening the app to a usable home screen | under 2 seconds |
| Tap on Add to the cart bar changing | under 100 ms |
| Scrolling a long product grid | no visible stutter (at least 55 frames per second) |
| Opening a product from a list | title, price and photo at once, the rest within 1 second on 4G |
| Sessions without a crash | 99.5% or better |
| Add to cart to order placed, returning buyer | 3 taps |

## Main risks

| Risk | What we do about it |
|---|---|
| Razorpay's own pages disagree about Expo: its help page says no, its package guide says yes | The package links into our Android build. A test payment on real phones in phase 1 settles it |
| The website goes offline for about 7 to 10 minutes on each deploy | The app shows a friendly "back in a few minutes" and keeps the cart. Deploys without downtime are planned in phase 6 |
| An old app version stays on phones for months | The server can ask for an update, and app APIs carry a version number |
| Apple rejects the first submission | Native screens, a test account for the reviewer, account deletion inside the app |
| Changes for the app break the website | App APIs are new files next to the old ones; the website's tests must stay green |

## Sources for store rules

- [Google Play target API level](https://support.google.com/googleplay/android-developer/answer/11926878): new apps must target Android 16 (API 36) since 31 August 2026
- [Google Play testing for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/): 3.1.3(e) physical goods, 4.2, 4.8, 5.1.1(v)
- [Apple SDK requirements](https://developer.apple.com/news/upcoming-requirements/): uploads need Xcode 26 or later
