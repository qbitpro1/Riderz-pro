# Privacy answers for both stores

These match what the app and server do today. **If a feature changes what is collected, change this file, the
privacy policy (`src/lib/data/policies.ts`) and both store forms together.** A wrong answer can get the app
removed.

## Google Play: Data safety

- Does the app collect or share user data? **Yes**
- Is it encrypted in transit? **Yes**
- Can users ask for deletion? **Yes**, in the app and at https://riderzpro.com/legal/delete-account

| Data | Collected | Shared | Why | Optional? |
|---|---|---|---|---|
| Name | Yes: typed in, or from Google | Yes: seller and courier of the order | App functionality, account | Needed to order |
| Email address | Yes: typed in, or from Google with "Continue with Google" | No (service providers only) | Account, order messages | Optional |
| Phone number | Yes | Yes: seller and courier | Account, delivery | Needed to order |
| Address | Yes | Yes: seller and courier | Delivery | Needed to order |
| Purchase history | Yes | Yes: the seller, for their own items | Orders and their receipts | Needed to order |
| Other financial info | Yes: the UPI transaction ID, if the customer types it | Yes: the sellers of the order, once the payment is approved | Checking that an order is paid | Optional |
| Photos | Yes: only the payment screenshot the customer chooses and sends | Yes: the sellers of the order, once the payment is approved | Checking that an order is paid | Needed to pay by UPI |
| User payment info (card, bank account) | **No**. Customers pay in their own UPI app | | | |
| Precise location | Yes, only when "Use my current location" is tapped; turned into an address, then not stored | No (OpenStreetMap turns it into an address for us) | Filling in an address | Optional |
| Product reviews, messages to support | Yes | Reviews are public after approval | App functionality | Optional |
| Crash logs | Yes, not linked to a person | No | Fixing faults | No |
| App interactions (daily counts) | Yes, not linked to a person | No | Analytics | No |
| Device or other IDs (notification address) | Yes, if notifications are allowed | No (Expo and Google deliver them for us) | Order updates | Optional |

"Continue with Google" (Android) gives us the name and email of the chosen Google account and nothing new to
declare: no contacts, no Google password. The photo and Google ID inside Google's answer are not kept. Google
learns that the person signed in to Riderzpro. In "Account creation", tick **Username and password**, **OAuth**
(Google) and **Other** (one-time code).

Service providers who only work for us (Expo, SMS and email providers) don't count as "sharing" in
Google's form.

## App Store: App Privacy

- The iPhone app has no Google sign-in, so nothing here comes from Google.
- Used to track you: **none**. The app doesn't ask for tracking permission.
- Linked to the person: name, email, phone, address, purchase history, customer support messages, product
  reviews (other user content), the payment screenshot (photos), the UPI transaction ID (other financial info), device ID (notification address), precise location (only for filling in the
  address)
- Not linked: crash data, product interaction
- Purpose: App functionality for all; Analytics for product interaction

## Other forms

- Ads: **no ads**
- Target audience: 18 and over. Not made for children
- Government, financial, health app: no. News app: no
- Google "Financial features": none (customers pay for physical goods in their own UPI app)
- Photo and video permissions: the app asks for none. The screenshot is chosen in Android's own photo picker
- In-app purchases: none. Physical goods are paid outside the stores' own systems (Apple guideline 3.1.3(e))
