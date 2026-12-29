# Store listing

Copy each block into the store as it is. `node scripts/check-app-release.mjs --texts` checks the lengths.
Everything here must stay true: don't add "fastest", "No. 1", delivery times or product types that can't be
ordered yet.

Checked against the live shop on 28 December 2026: car accessories and bike covers, cash on delivery up to ₹1,000 and UPI for any amount. Change the
texts in the stores and here when that changes:

- **Online payment is on** (`/api/app/v1/config` says `payments.online: true`): the payment line becomes "Pay by UPI,
  card or netbanking through Razorpay, or in cash on delivery for orders up to ₹1,000".
- **Bike covers are no longer on sale:** take the bike out of the name, descriptions and keywords again.

## Google Play

### App name (30)
```
Riderzpro: Car & Bike Parts
```

### Short description (80)
```
Car accessories and bike covers for your model. UPI, cash on delivery, tracking.
```

### Full description (4000)
```
Tell Riderzpro what you drive, and see what fits.

Riderzpro sells car accessories and bike covers in India: our own range, known brands and approved sellers. Pick your make, model and year once. From then on, parts that fit come first, each product tells you which cars it is made for, and searches like "Swift seat cover" find what is listed for a Swift.

WHAT YOU CAN DO
• Browse by category or search by your car's name
• See price, MRP, photos, details and customer reviews
• Add to your cart in one tap; the cart is shared with riderzpro.com
• Pay by UPI from any UPI app, or in cash on delivery for orders up to ₹1,000, after signing in
• Add installation where a product offers it, at the price shown
• Follow your order step by step, and see your rider on the map where a Riderzpro rider delivers
• See the bill of every order, order again, and write reviews
• Save products for later

GOOD TO KNOW
• Orders are dispatched within 24 hours
• Delivery is free for orders over ₹2,000
• If a part we confirmed for your car doesn't fit, we collect it and refund you in full
• Some products are marked "Coming soon". You can look at them and save them; they can't be ordered yet
• We deliver in India. Prices are in rupees, with nothing extra at checkout beyond delivery

YOUR PRIVACY
No advertising and no tracking. Your location is used only when you ask the app to fill in your address. You can delete your account inside the app.

Questions? Open Help in the app, or write to admin@riderzpro.com.
```

### Other fields
- Category: Shopping. Tags: shopping, auto parts
- Contact email: admin@riderzpro.com · Website: https://riderzpro.com
- Privacy policy: https://riderzpro.com/legal/privacy
- Account deletion link: https://riderzpro.com/legal/delete-account
- Icon: `graphics/play-icon-512.png` · Feature graphic: `graphics/play-feature-1024x500.png`
- Phone screenshots: see "Screenshots" below

## App Store

### Name (30)
```
Riderzpro: Car & Bike Parts
```

### Subtitle (30)
```
Accessories that fit your car
```

### Promotional text (170)
```
Pick your car once and see what fits: covers, mats, lighting and audio, and covers for your bike, with UPI, cash on delivery and step-by-step order tracking.
```

### Keywords (100 bytes, no spaces after commas)
```
car cover,bike cover,car accessories,seat cover,floor mats,thar,swift,creta,auto parts,led light
```

### Description (4000)
Use the Google Play full description. Apple doesn't allow other app stores to be named; it names none.

### Other fields
- Primary category: Shopping · Age rating: 4+ (answer "none" to every content question)
- Support URL: https://riderzpro.com/contact · Privacy policy: https://riderzpro.com/legal/privacy
- Encryption: only standard HTTPS, already declared in the build (`usesNonExemptEncryption: false`)

## Screenshots

Take them on the release build, connected to the live site, once there are real products and our own photos.
Screens, in this order: home with a car chosen, categories, search "swift car cover", a product, cart,
order with the map, account.

| Store | Size | How many |
|---|---|---|
| Google Play | each side 320 to 3,840 px, shape 9:16; best 1080 × 1920 | 2 to 8, better 4 or more |
| App Store, medium iPhone (required) | 1179 × 2556 or 1206 × 2622 | 1 to 10 |
| App Store, large iPhone | 1284 × 2778 or 1242 × 2688 | 1 to 10 |

No customer names, numbers or addresses in them: use the review account below.
