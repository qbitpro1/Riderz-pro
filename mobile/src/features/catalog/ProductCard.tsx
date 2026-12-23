import type { ProductCard as Product } from "@contract";
import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { AddButton, Photo, Pressable, Price, Text } from "@/ui";
import { radius, space, TOUCH_MIN, useColors } from "@/theme";

type Props = {
  product: Product;
  qty: number;
  /** Width of the photo on screen, so the right size is downloaded. */
  width: number;
  onOpen: (p: Product) => void;
  onQty: (p: Product, qty: number) => void;
  /** A finger landed on it: a good moment to start loading its page. */
  onTouch?: (p: Product) => void;
  /** What the badge says when `fits`: names the car when it isn't the shopper's own. */
  fitsText?: string;
};

/**
 * One product in a grid. Everything it needs arrives ready: no maths and no network call here, so a
 * long list keeps scrolling smoothly. `memo` keeps other cards still when one quantity changes.
 */
export const ProductCard = memo(function ProductCard({ product: p, qty, width, onOpen, onQty, onTouch, fitsText = "Fits your car" }: Props) {
  const c = useColors();
  return (
    <View style={styles.card}>
      <Pressable onPress={() => onOpen(p)} onPressIn={() => onTouch?.(p)} accessibilityLabel={[p.title, p.seller ? `sold by ${p.seller.name}` : p.brand, p.fits ? fitsText : null].filter(Boolean).join(", ")} accessibilityHint="Opens the product">
        <View style={[styles.photo, { borderColor: c.line }]}>
          {p.image !== null && <Photo image={p.image} width={width} recyclingKey={p.lineId} style={styles.image} />}
          {p.fits && (
            <View style={[styles.badge, { backgroundColor: c.goodBg }]}>
              <Text variant="tiny" color="good">
                {fitsText}
              </Text>
            </View>
          )}
        </View>
      </Pressable>
      {/* Said already by the photo above. */}
      <View style={styles.text} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text variant="tiny" color="dim" numberOfLines={1}>
          {p.seller ? p.seller.name : p.brand}
        </Text>
        <Text variant="smallStrong" numberOfLines={2} style={styles.title}>
          {p.title}
        </Text>
      </View>
      <View style={p.buyable && styles.price}>{p.price !== null && <Price price={p.price} mrp={p.mrp} from={p.from} />}</View>
      {!p.buyable ? (
        <View style={styles.note}>
          <Text variant="smallStrong" color="gold">
            {p.note ?? "Not available"}
          </Text>
        </View>
      ) : p.hasOptions ? (
        <Pressable onPress={() => onOpen(p)} accessibilityLabel={`Choose options for ${p.title}`} style={[styles.options, { borderColor: c.line, backgroundColor: c.surface }]}>
          <Text variant="smallStrong" center>Choose options</Text>
        </Pressable>
      ) : (
        <AddButton full name={p.title} qty={qty} onChange={(n) => onQty(p, n)} />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { flex: 1, gap: space.sm, paddingBottom: space.lg },
  // Product photos are shot on white, so their frame stays light in the dark look too.
  photo: { aspectRatio: 1, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden", backgroundColor: "#F3F4F5" },
  image: { flex: 1 },
  badge: { position: "absolute", left: space.sm, top: space.sm, paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.sm },
  text: { gap: 1 },
  // Room for two lines always, so buttons in a row line up.
  title: { minHeight: 36 },
  price: { minHeight: 22 },
  note: { minHeight: 22, justifyContent: "center" },
  options: { minHeight: TOUCH_MIN, borderRadius: radius.md, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
