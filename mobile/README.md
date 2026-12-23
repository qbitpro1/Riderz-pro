# Riderzpro buyer app

Android and iOS app for shoppers, built with Expo. What it is: [plan.md](plan.md). How it works:
[architecture.md](architecture.md). What is next: [implementation.md](implementation.md).

## Run it

```bash
cd mobile
npm install
npm run web        # quick look in a browser: http://localhost:8081
```

The browser is only for checking looks. Payments, notifications and smoothness need a real phone.

**On a phone.** Razorpay is native code, so Expo Go is not enough: install our own development build once,
then code changes appear by themselves.

```bash
npm run android    # needs Android Studio and a phone or emulator
npm run ios        # needs Xcode
npm start          # afterwards: just this, and open "Riderzpro Dev"
```

Without Android Studio or Xcode, Expo builds in the cloud (log in once with `npx eas-cli login`):

```bash
npx eas-cli build --platform android --profile development
```

Open the link it prints on the phone to install the app. Only `mobile/` is uploaded: `.easignore` in the
repository root names what stays behind, so a new top-level folder has to be added there. A new build is
needed only when something native changes (a package with native code, the icon, `app.config.ts`).

## Three versions

| Version | Name on the phone | ID | For |
|---|---|---|---|
| development | Riderzpro Dev | `com.riderzpro.app.dev` | building |
| preview | Riderzpro Test | `com.riderzpro.app.preview` | testers |
| production | Riderzpro | `com.riderzpro.app` | the stores |

They can all be installed together. `APP_VARIANT` picks one (`eas.json` sets it). Test pages do not open in
production. When you switch versions in a local web export, add `--clear`: the old version is cached.

## Check it

```bash
npm run typecheck && npm run lint && npm test && npm run doctor
```

GitHub runs the same on every push, and bundles both apps.

**The whole app, on a phone or emulator.** The flows are in `.maestro/`: browse, search with a car, cart, sign in,
and a cash order up to its page. They need [Maestro](https://docs.maestro.dev), an installed build, and an account
with a password on the website the app talks to. Pass the account on the command line; never write it in a file.

```bash
maestro test --exclude-tags places-order -e APP_ID=com.riderzpro.app.preview -e LOGIN=… -e PASSWORD=… .maestro
```

`cash-order` places a real order. Run it only with the development build and the website on this Mac, and add
`-e ORDERS=yes` and `-e DEV_URL="riderzpro-dev://expo-development-client/?url=http%3A%2F%2F<this Mac>%3A8081"`.

## Rules

- Colours, sizes and fonts come from `src/theme`. Screens never write their own.
- Icons are added to `src/ui/icons.ts` one by one; importing the whole set adds megabytes.
- The app never works out a price, discount or total. The server does.
- No keys or secrets in this folder. It is public.
- Add packages with `npx expo install <name>`, which picks the version that fits.
