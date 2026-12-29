# Being found on Google

What the website already does by itself, what has to be done by hand once, and how to keep going. No technical
knowledge needed, except for the part on adding an article.

Nobody can promise the first place on Google. It depends on how useful a page is, how well known the shop is
(other sites and people linking to it), reviews, prices and what the competitors do. A new shop is found first for exact
searches such as "bike cover for Hunter 350", and much later, if ever, for "car accessories".

## 1. What the website does by itself

- `https://riderzpro.com/sitemap.xml` lists every page Google should know: products, shelves, cars, sellers, guides.
- `https://riderzpro.com/robots.txt` tells search engines what to leave alone.
- Each product page tells Google its price, stock, colours, returns and delivery in a form it can read.
- Each cover has one main page per car or bike. Its other colours point to that page, so they don't compete with it.
- The pages for a product type (for example `/shop/covers-guards/bike-covers`) list every model we have a cover for.
- The guides are at `/blog`, with a feed at `/blog/feed.xml`.

## 2. Google Search Console (do this first, free)

It shows which searches people found the site with, and tells you about errors.

1. Open https://search.google.com/search-console and sign in with the shop's Google account.
2. Click **Add property**, choose **Domain** and type `riderzpro.com`.
3. Google shows a line that starts with `google-site-verification=`. Copy it.
4. Sign in where the domain is managed (its DNS settings), add a **TXT** record, name `@`, and paste the line as the value. Save.
5. Go back and click **Verify**. If it fails, wait a few hours and try again. Leave the record there for good.
6. Open **Sitemaps**, type `sitemap.xml` and click **Submit**. "Success" means Google can read it.
7. Open **URL inspection**, paste each of these and click **Request indexing**:
   - `https://riderzpro.com/`
   - `https://riderzpro.com/shop/covers-guards/bike-covers`
   - `https://riderzpro.com/shop/covers-guards/car-covers`
   - `https://riderzpro.com/blog`

No access to the DNS settings? Choose **URL prefix** instead of Domain, type `https://riderzpro.com`, choose **HTML tag**, and copy only
the part inside `content="…"`. Set it on the server as `GOOGLE_SITE_VERIFICATION`, restart, then click **Verify**.

Afterwards look in once a week:

- **Performance**: which searches show the site, and on which place. Searches between place 8 and 20 are the ones worth improving.
- **Pages**: "Alternate page with proper canonical tag" is normal here. Those are the other colours of a cover.
- **Merchant listings** and **Product snippets**: errors in products. Missing photos are the usual reason.

## 3. Google Merchant Center (free listings with photo and price)

This puts products in the Shopping tab and among the pictures in normal search. The listings are free; ads are something else.

1. Open https://merchants.google.com, sign in with the same Google account and enter the business details.
2. Verify and claim `riderzpro.com`. With Search Console done, it is one click.
3. Fill in **Shipping** (the amounts on Admin → Delivery charge, India; change them here whenever they change there) and **Returns** (same day: 1 day). They must match the website's pages on
   shipping and returns.
4. Under **Data sources**, choose **Add products from a file** and enter `https://riderzpro.com/google-products.xml`. The website makes
   this file itself, with today's prices and stock, and Google fetches it every day.
5. Products without a photo or price, "Coming soon" and made-to-order products are left out of the file by themselves.
6. Check **Needs attention** after a few days.

Google also wants a clear way to contact the shop, a return policy, and prices on the page equal to those in the listing. The website has these.

## 4. Google Business Profile (the box with the map)

Only for a business that customers can visit, or that travels to its customers. A shop that is only online doesn't qualify, and a rented
or virtual address can get the profile suspended.

If there is a real shop or office where customers are served during opening hours, open https://business.google.com, add it with exactly the
same name, phone and website, and verify it. If not, skip this step.

## 5. Bing (ten minutes)

1. Open https://www.bing.com/webmasters and sign in.
2. Choose **Import from Google Search Console**. That is all if it works.
3. Otherwise add the site by hand. For the meta tag way, set the code as `BING_SITE_VERIFICATION` on the server and restart. Then submit
   `https://riderzpro.com/sitemap.xml`.

## 6. What helps most from here

1. **Photos.** Products that show "Photo coming soon" can't appear with a picture on Google. Real photos of covers on real cars and bikes
   are worth more than any text, because nobody else has them.
2. **Reviews.** Ask every customer for one after delivery. Only real ones. The stars then show on Google.
3. **Facts on covers.** Fabric, thickness (GSM), weight and pack size on each cover page. Buyers search for them, and the competitors
   show them.
4. **Links.** The shop's own Instagram, YouTube and Facebook profiles, owners' clubs, brands that list their dealers. Never buy links.
5. **Guides.** One good one every two or three weeks beats ten thin ones. Write what customers really ask on the phone.

Good next guides, once somebody can answer them properly:

- Putting a cover on a bike with a top box or saddle bags
- Which cover for an electric scooter that charges outside
- Car boot mats: sizes for popular cars
- Dash cams: what a hardwire kit is and when you need one
- Damping sheets: which part of the car to do first
- Autoform Eco or Signature series: what is different

What not to do: many near-equal pages for every town or model, copied texts, "No. 1" claims, or invented reviews. Google calls this spam and can
remove the whole site for it.

## 7. Adding a guide

A guide is one file. Copy one from `src/lib/blog/articles/`, change it, and add it to the list in `src/lib/blog/index.ts`. The page, the
feed, the sitemap and the picture for sharing are made from it. What each field means is in `src/lib/blog/types.ts`.

Rules the tests check (`npx vitest run src/lib/blog`):

- Title and description of the right length, and not used twice.
- Links only to pages that exist, and a picture that is already ours.
- No typed prices. Use the `from` and `products` blocks; they read today's price from the shop.
- No ranks, ratings, certificates or test results. Our covers are water-resistant, so never write "waterproof" about them.

And one no test can check: a person who knows the products reads it before it goes live.

When you really change a guide, set `updated` to that day. Don't change the date only to look fresh.
