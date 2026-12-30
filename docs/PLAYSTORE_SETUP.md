# Putting the Riderzpro app on Google Play

For the owner. No programming needed. Google's rules below were checked on 28 December 2026; Google changes them now
and then, so follow the Play Console where it says something else.

The app: name **Riderzpro**, package `com.riderzpro.app`, version **1.0.4** (version code 10). The package name can never
be changed after the first upload.

## What you need first

| Thing | Where it is |
| --- | --- |
| The app file for Google Play, `riderzpro-1.0.4-10.aab` | The release folder on the owner's computer, or https://expo.dev → project `riderzpro` → **Builds** |
| The same app for your own phone, `Riderzpro-1.0.4.apk` | The same places. Not for Google Play |
| Name, descriptions, contact details | [mobile/store/listing.md](../mobile/store/listing.md) |
| Icon and banner | [mobile/store/graphics](../mobile/store/graphics) |
| Answers about customer data | [mobile/store/privacy-answers.md](../mobile/store/privacy-answers.md) |
| 2 to 8 phone screenshots | You take them in step 1 |

Don't upload an older file, such as 1.0.0. Its texts are out of date.

## Step 1. Try the app on your own phone

1. Send `Riderzpro-1.0.4.apk` to an Android phone and open it. Allow "Install unknown apps" when Android asks. If an
   older Riderzpro is installed, this one replaces it.
2. The app talks to the real shop: an order you place is a real order. Cancel your test order in Admin afterwards.
3. Go through this list:

   - [ ] The icon and opening screen look right, and the app opens within a few seconds
   - [ ] Search "bike cover" and "car cover", pick a colour and a model; the price follows
   - [ ] Add to the cart, change the number, take it out, press Undo
   - [ ] Create an account, close the app, open it again: you are still signed in
   - [ ] Add an address. **The keyboard must not cover the field you type in.** Also in Help → Send us a message
   - [ ] "Use my current location" fills in the address; also try refusing the permission
   - [ ] An order above ₹1,000 by UPI: "Open a UPI app" opens yours with the exact amount and INDUS ENTERPRISES. Pay, choose
         the screenshot and send it. Approve it in Admin → Orders; the app then says "Paid by UPI"
   - [ ] Coupon NEW100, then a small cash order. It shows under Orders and in Admin, once
   - [ ] Switch on flight mode: the app says there is no connection, and works again afterwards
   - [ ] The phone's Back button and back swipe go one page back, and don't close the app halfway
   - [ ] Dark and light mode, and large letters in the phone's settings: everything can be read
4. Take screenshots: home, a category, a search, a cover, the cart, an order, the account page. No real customer's
   name, number or address in them. Each side 320 to 3,840 pixels, PNG or JPEG, up to 8 MB. Google prefers the shape
   9:16, such as 1080 × 1920; crop taller ones. Send at least four of that size, or Google won't recommend the app.

## Step 2. Open a Play Console account

1. Go to https://play.google.com/console and sign in with the company's Google account, not a personal one.
2. Pick the kind of account. It costs **US$25, once**, by credit or debit card.

| | Organisation | Personal |
| --- | --- | --- |
| Needs | A **D-U-N-S number** (free from Dun & Bradstreet, up to 30 days), company papers, your ID, a website | Your ID, and an Android phone to confirm |
| People see on Google Play | Company name and address, D-U-N-S number, phone, email | Your legal name, country and email |
| Before the app can go public | Google's normal review | First a **closed test: at least 12 people for 14 days in a row** |

   **Our advice:** Organisation, if the business is registered and has papers in its own name. Otherwise Personal, and
   start collecting the 12 testers now. Use the same legal name everywhere.
3. Finish **every** check Google asks for (ID, phone, email, website). An app can't be sent in before that.

## Step 3. Create the app

**Create app**, then:

- App name: copy it from `listing.md`
- Default language: English (India)
- **App**, not Game. **Free**. (A free app can't become a paid one later. People pay for products, not for the app.)
- Tick Google's declarations after reading them. Only the owner can accept these.

## Step 4. Fill in the store page

**Grow users → Store presence → Main store listing**

1. Short and full description from `listing.md`, copied as they are.
2. App icon: `play-icon-512.png` (512 × 512). Feature graphic: `play-feature-1024x500.png` (1024 × 500).
3. Your screenshots under **Phone**.
4. In **Store settings**: category **Shopping**, contact email and website from `listing.md`.

## Step 5. Answer Google's questions

**Policy and programs → App content.** Every item needs an answer before the app can be sent in.

| Question | Answer |
| --- | --- |
| Privacy policy | `https://riderzpro.com/legal/privacy` |
| Ads | No, the app has no ads |
| Sign-in details | "Some parts need sign-in", with the review account from below |
| Target audience | 18 and over |
| Content rating | Fill in the form truthfully. A shop; no violence, gambling, adult content or drugs. Customers can write product reviews, which we check before they appear. It sells physical goods only |
| Data safety | Row by row from `privacy-answers.md` |
| Data deletion (inside Data safety) | Yes, in the app and at `https://riderzpro.com/legal/delete-account` |
| Government, news, health app | No |
| Financial features | None |

**The review account.** Google's tester must be able to sign in. On riderzpro.com create a customer account with a
**password**, a made-up name and a test address. Write its sign-in only in the Play Console, never in this project (it
is public). Add this note:

> Tap Account, enter the email, and sign in with the password (if a code is asked for, press
> "Use my password instead"). Orders are for physical goods, delivered in India,
> and paid in cash on delivery. Please don't confirm a delivery; our team cancels orders from this account.

A wrong answer in Data safety can get the app removed. When the app changes what it collects, change the answers.

## Step 6. Upload the app for a first test

1. **Test and release → Testing → Internal testing → Create new release**.
2. **Play App Signing**: accept the suggested choice. Google then keeps the key that signs the app on people's phones.
   Our build service, Expo, keeps the upload key.
3. Upload `riderzpro-1.0.4-10.aab`. Release notes: "First version."
4. Add your own email and a few others as testers, **Save** and **Publish**. Open the test link on your phone.
5. **Remove the version from step 1 from the phone first.** Google signs its copy with another key, so one can't
   replace the other. Signing in again brings your cart and orders back.
6. Go through the list of step 1 once more, with this copy.

## Step 7. Connect the app with the website

Once the first file is uploaded, open **Test and release → App integrity → App signing** and look at the **App signing
key certificate** (not the upload key).

1. **SHA-256**: goes on the server as `ANDROID_APP_CERT_SHA256`, then the site restarts. Now links to products on
   riderzpro.com open in the app. Whoever looks after the server does this; the value isn't secret. To check:
   https://riderzpro.com/.well-known/assetlinks.json shows it instead of an error page.
2. **SHA-1**: only if "Continue with Google" is used. See step 5 of
   [google-sign-in-setup.md](../mobile/store/google-sign-in-setup.md). Without it Google sign-in fails for everyone
   who installed the app from Google Play.

## Step 8. The closed test (new personal accounts)

1. **Testing → Closed testing**: make a list with the email addresses of **at least 12 people with Android phones**.
   Ask 15 to 20, because some will drop out.
2. Upload the same release and send them the link. Each one must press **Become a tester** and install the app.
3. They must stay testers for **14 days in a row**. Who leaves and comes back starts again.
4. Ask them to really use it, and write down what they tell you. Google asks about it.
5. Then **Dashboard → Apply for production**. Google usually answers within seven days.

An organisation account can skip this step, but a week with a few testers is still worth it.

## Step 9. Go public

1. **Production → Countries**: India.
2. **Create new release**, add the tested file, **Send for review**. A first review can take several days.
3. If Google offers a staged rollout, start small. Before each step look at Admin → App health and the day's orders.
4. For the first two weeks, look every day at Admin → App health, new orders, messages and reviews on Google Play.

## Not needed to start

| Extra | What it takes |
| --- | --- |
| Online payment | Razorpay's live keys on the server. No new app file. Change the payment line in `listing.md` |
| Notifications on the phone | A Firebase project for `com.riderzpro.app`, its key at Expo, and **a new app file** |
| "Continue with Google" | [google-sign-in-setup.md](../mobile/store/google-sign-in-setup.md), and the SHA-1 of step 7 |
| iPhone app | An Apple developer account and its own build. Never built so far |

## The next versions

1. Every upload needs a higher version code. Expo counts it up by itself.
2. Make the file: in `mobile/`, `npx eas-cli build --platform android --profile production`. There are only a few free
   builds a month.
3. Test it under Internal testing, then **Production → Create new release**.
4. New apps and updates must target Android 16 (API 36). Version 1.0.4 does. Google raises this every August.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "Version code already used" | That file was uploaded before. Make a new build |
| "Signed with the wrong key" | The file isn't from our Expo project. Download it from Expo again |
| "App not installed" on the phone | Remove the other copy first (step 6.5) |
| Refused: "can't sign in" | Try the review account yourself, in a fresh installation, and correct the note |
| Refused: Data safety | Compare the form with `privacy-answers.md`, row by row |
| "Production" is locked | Step 8 isn't finished, or an identity check is open |
| Product links open in the browser | Step 7.1 is missing, or the app was installed before it. Install it again |

Never share the Play Console password, a verification code, or a file that ends in `.jks` or `.json` with a key in it.

## Google's own pages

[Account and fee](https://support.google.com/googleplay/android-developer/answer/6112435) ·
[What each account needs](https://support.google.com/googleplay/android-developer/answer/13628312) ·
[Testing rule for personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465) ·
[Pictures](https://support.google.com/googleplay/android-developer/answer/9866151) ·
[App content](https://support.google.com/googleplay/android-developer/answer/9859455) ·
[Account deletion](https://support.google.com/googleplay/android-developer/answer/13327111) ·
[App signing](https://support.google.com/googleplay/android-developer/answer/9842756) ·
[Android version needed](https://support.google.com/googleplay/android-developer/answer/11926878)
