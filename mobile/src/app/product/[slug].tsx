import type { ProductCard, ProductDetail } from "@contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useConfig, useProduct } from "@/api/queries";
import { Choices } from "@/features/product/Choices";
import { firstChoices, priced, vehicleOf } from "@/features/product/choose";
import { InstallChoice } from "@/features/product/InstallChoice";
import { FitCheck } from "@/features/product/FitCheck";
import { Gallery } from "@/features/product/Gallery";
import { Problem } from "@/features/shop/Problem";
import { ProductRow } from "@/features/shop/ProductRow";
import { tappedCard, useWishToggle } from "@/features/shop/actions";
import { WishSignIn } from "@/features/shop/WishSignIn";
import { rupees } from "@/lib/money";
import { count } from "@/lib/report";
import { countOf, lineFromCard, lineId, MAX_LINES, useCart, useQty } from "@/stores/cart";
import { useMe } from "@/stores/session";
import { useShopper, useWished } from "@/stores/shopper";
import { radius, space, useBigText, useColors } from "@/theme";
import { AddButton, Button, Pressable, Price, Skeleton, Text, useToast, type SheetRef } from "@/ui";
import { ArrowLeft, Heart, Share2, ShieldCheck, Star, Store, Truck, Wrench, type LucideIcon } from "@/ui/icons";

/** Only what a card needs, so a remembered product stays small on the phone. */
const asCard = (p: ProductDetail): ProductCard => ({
  slug: p.slug, seller: p.seller, lineId: p.lineId, title: p.title, brand: p.brand, price: p.price, mrp: p.mrp, from: p.from,
  image: p.image, buyable: p.buyable, note: p.note, hasOptions: p.hasOptions, fits: p.fits, rating: p.rating,
});

export default function Product() {
  const gst = useConfig().data?.gst;
  const c = useColors();
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const params = useLocalSearchParams<{ slug: string; seller?: string }>();
  const seller = params.seller ?? null;
  const car = useShopper((s) => s.car);
  const saw = useShopper((s) => s.saw);
  const query = useProduct(params.slug, seller, car?.modelSlug ?? null);
  const p = query.data;
  // Until the page is here, the card that was tapped fills in the title, price and photo.
  const [card] = useState(() => tappedCard(params.slug, seller));
  const shown = p ?? card;

  const [mine, setMine] = useState<Record<string, string>>({});
  const choices = p ? { ...firstChoices(p.options), ...mine } : {};
  const now = p ? priced(p, choices) : null;
  // Asked for here, or already chosen for the one in the cart.
  const id = p ? lineId(p.lineId, choices) : "";
  const inCart = useCart((s) => s.lines.find((l) => l.id === id));
  const setQty = useCart((s) => s.setQty);
  const [wants, setWants] = useState<boolean | null>(null);
  const install = Boolean(p?.installation?.price) && (wants ?? inCart?.install ?? false);

  useEffect(() => {
    if (p && !query.isPlaceholderData) {
      saw(asCard(p));
      count("product");
    }
  }, [p, query.isPlaceholderData, saw]);

  if (!shown) {
    return (
      <View style={[styles.page, { backgroundColor: c.bg, paddingTop: top + 56 }]}>
        <TopBar top={top} />
        {query.isError ? <Problem error={query.error} onRetry={query.refetch} /> : <Loading />}
      </View>
    );
  }
  const price = now ? now.price : shown.price;
  const mrp = now ? now.mrp : shown.mrp;
  // "From" goes once the options shown are the ones being bought.
  const from = shown.from && (p?.options.length ?? 0) === 0;

  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      {/* First, so that Back is the first thing a screen reader finds. zIndex keeps it above the photos. */}
      <TopBar top={top} card={p ? asCard(p) : card} share={p} />
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }} style={query.isPlaceholderData && styles.waiting}>
        <Gallery
          key={shown.slug}
          images={p?.images.length ? p.images : shown.image ? [shown.image] : []}
          title={shown.title}
          onOpen={(at) => p && router.push({ pathname: "/product/photos", params: { slug: p.slug, at: String(at), ...(seller ? { seller } : {}) } })}
        />
        <View style={styles.body}>
          <View style={styles.names}>
            <Text variant="smallStrong" color="dim">
              {shown.brand}
            </Text>
            <Text variant="title" accessibilityRole="header">
              {shown.title}
            </Text>
            {now?.label && <Text color="muted">{now.label}</Text>}
            {shown.rating && (
              <View style={styles.stars} accessible accessibilityLabel={`Rated ${shown.rating.average} out of 5 by ${shown.rating.count} customers`}>
                <Star size={15} color={c.gold} fill={c.gold} />
                <Text variant="smallStrong">{shown.rating.average.toFixed(1)}</Text>
                <Text variant="small" color="muted">
                  {shown.rating.count === 1 ? "1 review" : `${shown.rating.count} reviews`}
                </Text>
              </View>
            )}
          </View>

          {price !== null && (
            <View style={styles.price}>
              <Price price={price} mrp={mrp} size="lg" from={from} />
              <Text variant="small" color="dim">
                {gst ? "GST included" : "Nothing extra at checkout beyond delivery"}
              </Text>
            </View>
          )}
          {shown.note && (
            <Text variant="strong" color="gold">
              {shown.note === "Coming soon" ? "Coming soon. Save it and check back." : shown.note}
            </Text>
          )}
          {p?.left && (
            <Text variant="strong" color="danger">
              Only {p.left} left
            </Text>
          )}

          {p ? (
            <>
              <Choices
                product={p}
                choices={choices}
                onVariant={(v) => router.setParams({ slug: v.slug })}
                onOption={(option, value) => setMine({ ...mine, [option]: value })}
              />
              {now?.buyable && (
                <InstallChoice
                  product={p}
                  on={install}
                  onPick={(next) => {
                    setWants(next);
                    if (inCart) setQty({ ...inCart, install: next }, inCart.qty);
                  }}
                />
              )}
              {/* A bike cover names its bike above; a car says nothing about it. */}
              {vehicleOf(p) === "car" && <FitCheck fitment={p.fitment} car={car} />}
              <Facts product={p} />
              <About product={p} />
            </>
          ) : query.isError ? (
            <Problem error={query.error} onRetry={query.refetch} />
          ) : (
            <Loading />
          )}
        </View>
        {p && p.reviews.length > 0 && <Reviews reviews={p.reviews} />}
        {p && p.similar.length > 0 && (
          <View style={styles.similar}>
            <ProductRow title="Similar products" products={p.similar} />
          </View>
        )}
      </ScrollView>
      {now?.buyable && p && price !== null && !query.isPlaceholderData && (
        <BuyBar key={id} product={p} id={id} install={install} variant={now.label} price={price} bottom={bottom} />
      )}
    </View>
  );
}

function TopBar({ top, card, share }: { top: number; card?: ProductCard | null; share?: ProductDetail }) {
  const router = useRouter();
  return (
    <View style={[styles.top, { top: top + space.sm }]} pointerEvents="box-none">
      <Round icon={ArrowLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      <View style={styles.right}>
        {share && (
          <Round
            icon={Share2}
            label="Share"
            onPress={() => {
              // iOS shows a link as a card; Android passes on only the text.
              Share.share(Platform.OS === "ios" ? { url: share.shareUrl } : { message: `${share.title}\n${share.shareUrl}` }).catch(() => {});
            }}
          />
        )}
        {card && <WishButton card={card} />}
      </View>
    </View>
  );
}

/** Saving needs an account; taking off what this phone saved earlier does not. */
function WishButton({ card }: { card: ProductCard }) {
  const toggle = useWishToggle();
  const on = useWished(card);
  const me = useMe();
  const ask = useRef<SheetRef>(null);
  return (
    <>
      <Round icon={Heart} label={on ? "Remove from wishlist" : "Save to wishlist"} filled={on} onPress={() => (me || on ? toggle(card) : ask.current?.present())} />
      <WishSignIn ref={ask} card={card} />
    </>
  );
}

function Round({ icon: Icon, label, onPress, filled = false }: { icon: LucideIcon; label: string; onPress: () => void; filled?: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} hitSlop={4} accessibilityLabel={label} accessibilityState={{ selected: filled }} style={[styles.round, { backgroundColor: c.bg, borderColor: c.line }]}>
      <Icon size={20} color={filled ? c.accent : c.text} fill={filled ? c.accent : "none"} />
    </Pressable>
  );
}

/** Said in a line when there is nothing to pick (InstallChoice asks when there is). */
function installFact(p: ProductDetail): string | null {
  if (p.installChoice === "none") return "No installation required";
  if (p.installChoice === "self") return "Self installation: you fit it yourself";
  const price = p.installation?.price;
  if (price === 0) return "Installation included";
  // InstallChoice asks where the product can be bought. A server from before 24 December 2026 may give no price.
  return price && !p.buyable ? `Installation available for ${rupees(price)}` : null;
}

function Facts({ product: p }: { product: ProductDetail }) {
  const config = useConfig().data;
  const free = config && p.price !== null ? (p.price >= config.delivery.freeOver ? "Free delivery" : `Free delivery over ${rupees(config.delivery.freeOver)}`) : null;
  const sent = p.buyable && config ? `Dispatched within ${config.delivery.dispatchHours} hours` : null;
  const lines: { icon: LucideIcon; text: string; more?: string | null }[] = [
    ...(sent || p.delivery ? [{ icon: Truck, text: sent ?? p.delivery!, more: sent && p.delivery && !p.delivery.startsWith("Dispatch") ? `Delivery: ${p.delivery}` : free }] : []),
    ...(p.warranty ? [{ icon: ShieldCheck, text: `Warranty: ${p.warranty}` }] : []),
    ...(installFact(p) ? [{ icon: Wrench, text: installFact(p)! }] : []),
    { icon: Store, text: `Sold by ${p.seller?.name ?? "Riderzpro"}`, more: p.returns },
  ];
  const c = useColors();
  return (
    <View style={styles.facts}>
      {lines.map(({ icon: Icon, text, more }) => (
        <View key={text} style={styles.fact}>
          <Icon size={19} color={c.muted} />
          <View style={styles.grow}>
            <Text variant="strong">{text}</Text>
            {more && (
              <Text variant="small" color="muted">
                {more}
              </Text>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

function About({ product: p }: { product: ProductDetail }) {
  const c = useColors();
  const specs = [...(p.code ? [{ label: "Model no.", value: p.code }] : []), ...p.specs];
  return (
    <>
      {(p.summary || p.highlights.length > 0) && (
        <View style={styles.block}>
          <Text variant="heading" accessibilityRole="header">
            About this product
          </Text>
          {p.summary && <Text color="muted">{p.summary}</Text>}
          {p.highlights.map((h) => (
            <View key={h} style={styles.point}>
              <View style={[styles.dot, { backgroundColor: c.accent }]} />
              <Text color="muted" style={styles.grow}>
                {h}
              </Text>
            </View>
          ))}
        </View>
      )}
      {specs.length > 0 && (
        <View style={styles.block}>
          <Text variant="heading" accessibilityRole="header">
            Details
          </Text>
          <View>
            {specs.map((s, i) => (
              <View key={`${s.label}-${i}`} style={[styles.spec, { borderTopColor: c.line }, i === 0 && styles.first]}>
                <Text variant="small" color="dim" style={styles.specName}>
                  {s.label}
                </Text>
                <Text variant="small" style={styles.grow}>
                  {s.value}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </>
  );
}

function Reviews({ reviews }: { reviews: ProductDetail["reviews"] }) {
  const c = useColors();
  return (
    <View style={[styles.body, styles.similar]}>
      <Text variant="heading" accessibilityRole="header">
        Customer reviews
      </Text>
      {reviews.map((r) => (
        <View key={r.id} style={[styles.review, { borderColor: c.line }]}>
          <View style={styles.stars} accessible accessibilityLabel={`${r.rating} out of 5 stars. ${[r.name, r.city, r.date].filter(Boolean).join(", ")}`}>
            <Star size={14} color={c.gold} fill={c.gold} />
            <Text variant="smallStrong">{r.rating}</Text>
            <Text variant="small" color="dim">
              {[r.name, r.city, r.date].filter(Boolean).join(" · ")}
            </Text>
          </View>
          {r.title && <Text variant="strong">{r.title}</Text>}
          <Text color="muted">{r.body}</Text>
        </View>
      ))}
    </View>
  );
}

/** Always at the thumb: add it, change how many, then go to the cart. */
function BuyBar({ product: p, id, install, variant, price, bottom }: { product: ProductDetail; id: string; install: boolean; variant: string | null; price: number; bottom: number }) {
  const c = useColors();
  const router = useRouter();
  const toast = useToast();
  const setQty = useCart((s) => s.setQty);
  const inCart = useCart((s) => countOf(s.lines));
  const qty = useQty(id);
  // Side by side, or under each other when the words are very large.
  const big = useBigText();
  const cell = big ? undefined : styles.grow;
  return (
    <View style={[styles.buy, big && styles.stacked, { paddingBottom: bottom + space.md, backgroundColor: c.bg, borderTopColor: c.line }]}>
      <View style={cell}>
        <AddButton
          full
          strong
          name={p.title}
          qty={qty}
          max={p.left ?? undefined}
          onChange={(n) => {
            if (!setQty({ ...lineFromCard(p), id, variant, price, install }, n)) toast(`Your cart is full. It holds ${MAX_LINES} different products.`);
          }}
        />
      </View>
      {inCart > 0 && (
        <View style={cell}>
          <Button title={`View cart (${inCart})`} onPress={() => router.push("/cart")} full />
        </View>
      )}
    </View>
  );
}

function Loading() {
  return (
    <View style={styles.loading}>
      <Skeleton height={56} round={radius.lg} />
      <Skeleton width="70%" height={18} />
      <Skeleton height={14} />
      <Skeleton width="85%" height={14} />
      <Skeleton height={120} round={radius.lg} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  waiting: { opacity: 0.55 },
  body: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.lg },
  names: { gap: space.xs },
  stars: { flexDirection: "row", alignItems: "center", gap: space.xs + 2 },
  price: { gap: 2 },
  similar: { marginTop: space.lg },
  facts: { gap: space.lg },
  fact: { flexDirection: "row", gap: space.md },
  grow: { flex: 1 },
  block: { gap: space.md, marginTop: space.sm },
  point: { flexDirection: "row", gap: space.md },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
  spec: { flexDirection: "row", gap: space.md, paddingVertical: space.md, borderTopWidth: StyleSheet.hairlineWidth },
  first: { borderTopWidth: 0, paddingTop: 0 },
  specName: { width: "38%" },
  review: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: space.xs },
  top: { position: "absolute", zIndex: 1, left: space.lg, right: space.lg, flexDirection: "row", justifyContent: "space-between" },
  right: { flexDirection: "row", gap: space.sm },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", justifyContent: "center" },
  buy: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth },
  stacked: { flexDirection: "column", alignItems: "stretch" },
  loading: { gap: space.md },
});
