# Switching on "Continue with Google"

For the owner. No programming needed. Until this is done the button stays hidden, on the website and in the app, and
everyone signs in as today.

- **The website:** steps 1 to 4, about 30 minutes.
- **The Android app as well:** step 5, about 15 minutes. It works only after the website does.

**Two rules**

- The **client secret** (starts `GOCSPX-`) goes only into the server's settings file. Never send it in chat,
  email or a screenshot, and never put it in the project's files, which are public.
- A **client ID** (ends `.apps.googleusercontent.com`) is not secret, but it isn't put in the project either.

Google renames its menus now and then. If a name below has moved, use the search box at the top of the page.

## 1. The Google project

1. Open https://console.cloud.google.com and sign in with the company's Google account, not a personal one.
2. If a Firebase project for app notifications already exists, choose it from the project list at the top. If
   not, press the project list, **New project**, name it `Riderzpro`, **Create**, and use this same project for
   Firebase later. Google allows each app in one project only.

## 2. What shoppers see (the consent screen)

1. Search for **Google Auth Platform** (older menus say **OAuth consent screen**) → **Get started**.
2. App name `Riderzpro`, and the company's support email.
3. Audience: **External**.
4. Contact: an email somebody reads. Accept Google's terms, **Create**.
5. **Branding**: home page `https://riderzpro.com`, privacy policy `https://riderzpro.com/legal/privacy`, terms
   `https://riderzpro.com/legal/terms`, authorised domain `riderzpro.com`. Leave the logo out at first.
   **Save**. Until Google has checked the branding, people see `riderzpro.com` instead of the name on Google's
   screen. Signing in works all the same; the name can come later (step 7).
6. **Data access**: nothing to add. We only ask for name and email, which need no special approval.
7. **Audience** → **Publish app**. While it says "Testing", only people you list can sign in.

## 3. The website's client

1. **Clients** → **Create client** → type **Web application**, name `Riderzpro website`.
2. **Authorised redirect URIs** → **Add URI**, exactly this, with no slash at the end:

   ```
   https://riderzpro.com/api/auth/google/callback
   ```

3. Leave "Authorised JavaScript origins" empty. **Create**.
4. Keep the window open: it shows the client ID and the client secret. Google shows the secret only now. If you
   lose it, open the client later and press **Add secret**: that makes a new one.
5. A new client or address can take from 5 minutes to a few hours to work. Google deletes clients nobody has used for
   six months, and writes to the contact email 30 days before.

## 4. On the server

Whoever looks after the server connects to it and runs one command:

```bash
bash ~/riderzpro/deploy/google-keys.sh
```

It asks for the client ID and the secret (the secret stays hidden while you paste it), checks with Google that the two
belong together, saves them and restarts the site, which takes a few seconds. If anything is wrong it says so and
changes nothing. By hand it is the same as filling in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in
`/home/ubuntu/riderzpro/.env` and `pm2 restart riderzpro`.

`NEXT_PUBLIC_SITE_URL` must be `https://riderzpro.com` (https, no slash at the end). If it had to be changed, the
site must be built again.

**Check:** https://riderzpro.com/account/sign-in shows "Continue with Google". Sign in with it once.

The website is now done. The app also needs step 5.

## 5. The Android app's clients

Google also wants to know each app that may ask. An app is known by its **package name** and the **SHA-1** of the
key that signed it: 20 pairs of letters and numbers, like `A1:B2:...`. Not the SHA-256, which is longer.

Make one client for each row you use, in the same Google project: **Clients** → **Create client** → type **Android** →
package name and SHA-1 → **Create**. For the app file installed by hand (the APK), the second row is enough.

| Name | Package name | Where its SHA-1 is |
|---|---|---|
| Riderzpro Android (Play) | `com.riderzpro.app` | Play Console → the app → **App integrity** (under Test and release) → **App signing** → **App signing key certificate** → SHA-1 |
| Riderzpro Android (EAS) | `com.riderzpro.app` | EAS, as below |
| Riderzpro Test | `com.riderzpro.app.preview` | EAS, as below |
| Riderzpro Dev | `com.riderzpro.app.dev` | EAS, as below |

The first row matters most: Google Play signs the store app again with its own key, so without it Google sign-in
works in tests and fails for everyone who installs from the store. It exists after the first upload to Play.

**SHA-1 in EAS:** https://expo.dev → project `riderzpro` → **Credentials** → **Android** → choose the package name →
**Keystore** → **SHA-1 fingerprint**. Each package name has its own, made with its first build. Or in a
terminal: `cd mobile`, then `npx eas-cli credentials --platform android`, and choose development, preview or
production.

**These IDs are not pasted anywhere.** Google only needs them to exist, in the same project as the web client.
The app gets the web client's ID from our server.

## 6. The app on a phone

App 1.0.1 already contains Google sign-in, so step 5 needs **no new build**: the button appears by itself once the keys
are on the server (open the app again after a minute). Builds made before 23 December 2026 don't contain it. They keep
working, without the button, and an update over the air can't add it.

**Check on a phone with a Google account:** sign in; press back on Google's screen (nothing should happen); try
with the internet off (it should say so).

## 7. Later: the name Riderzpro on Google's screen

1. https://search.google.com/search-console → **Add property** → **Domain** → `riderzpro.com`, with the same Google
   account. It shows a line of text to add where the domain is managed (a DNS record of type TXT). Then **Verify**.
2. Google Auth Platform → **Branding** → **Verify branding**. It usually answers in minutes; if a person at Google has
   to look, in 2 to 3 working days.
3. When it says "Ready to publish", press **Publish branding** within 7 days, or the check starts again.

## What customers notice

- Google opens an account for somebody new, and finds the account of somebody whose email is already here.
- An email typed at a password sign-up was never checked. The first time its owner comes in with Google, the account is
  theirs: the old password stops working and other devices are signed out. They can choose a new password in
  Account → Settings.
- An account opened with a mobile number has no email, so Google opens a second one. Orders stay in the first.
- Google gives no mobile number. Checkout asks for it, as it does for everyone.
- Google sign-in is for customers only. It never opens the seller, rider or admin area, whatever the email.

## If something is wrong

| What you see | Usual reason |
|---|---|
| No button on the website | One of the two settings is empty, or the site wasn't restarted |
| No button in the app | The same, or an older app build. The app may take a minute and a reopen to notice. On iPhones it is hidden on purpose |
| Google says `redirect_uri_mismatch` | The address in step 3 differs by a letter, a slash, `http` or `www`; or `NEXT_PUBLIC_SITE_URL` is wrong |
| Google says access is blocked, or only testers may sign in | Step 2.7: publish the app |
| Google says `disallowed_useragent` or "this browser may not be secure" | The page was opened inside another app, such as Instagram or Facebook. Google refuses those: open riderzpro.com in Chrome or Safari |
| In the app you choose an account and nothing happens, or it "didn't work" | The SHA-1 or package name in step 5 is missing or wrong, or in another Google project. New clients can take from minutes to a few hours to work |
| Works in tests, not from the Play Store | The first row of step 5 is missing |

**To switch it off,** run `bash ~/riderzpro/deploy/google-keys.sh --off` on the server. Accounts stay; people sign in with a
code sent to the same email, or a password if they set one. While we can't send codes by email, those without a password
need a link from us (Admin → Customers), so don't leave Google off for long.

## iPhones

Apple says an app that offers Google sign-in must also offer an equally private choice, such as Sign in with Apple
(App Review guideline 4.8). The iPhone app has neither for now, so it needs nothing from this page. Offering both
later is a separate piece of work.
