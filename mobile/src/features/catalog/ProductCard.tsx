import { Image, type ImageSource } from "expo-image";
import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { AddButton, Pressable, Price, Text } from "@/ui";
import { motion, radius, space, useColors } from "@/theme";

export type CardProduct = {
  slug: string;
  title: string;
  brand: string;
  price: number | null;
  mrp: number | null;
  image: ImageSource | number | null;
  /** False for "Coming soon" and "Out of stock": no Add button, and `note` says why. */
  buyable: boolean;
  note: string | null;
  /** Fits the shopper's own car. */
  fits: boolean;
  /** Colour, size or car has to be chosen first, so the button opens the product. */
  hasOptions: boolean;
};

type Props = {
  product: CardProduct;
  qty: number;
  onOpen: (slug: string) => void;
  onQty: (slug: string, qty: number) => void;
};

/**
 * One product in a grid. Everything it needs arrives ready: no maths and no network call here, so a
 * long list keeps scrolling smoothly. `memo` keeps other cards still when one quantity changes.
 */
export const ProductCard = memo(function ProductCard({ product: p, qty, onOpen, onQty }: Props) {
  const c = useColors();
  return (
    <View style={styles.card}>
      <Pressable onPress={() => onOpen(p.slug)} accessibilityLabel={`${p.title}, ${p.brand}`} accessibilityHint="Opens the product">
        <View style={[styles.photo, { borderColor: c.line }]}>
          {p.image !== null && <Image source={p.image} recyclingKey={p.slug} transition={motion.normal} contentFit="contain" cachePolicy="memory-disk" style={styles.image} accessible={false} />}
          {p.fits && (
            <View style={[styles.badge, { backgroundColor: c.goodBg }]}>
              <Text variant="tiny" color="good">
                Fits your car
              </Text>
            </View>
          )}
        </View>
      </Pressable>
      <View style={styles.text}>
        <Text variant="tiny" color="dim" numberOfLines={1}>
          {p.brand}
        </Text>
        <Text variant="smallStrong" numberOfLines={2} style={styles.title}>
          {p.title}
        </Text>
      </View>
      <View style={styles.price}>{p.price !== null && <Price price={p.price} mrp={p.mrp} />}</View>
      {!p.buyable ? (
        <View style={styles.note}>
          <Text variant="smallStrong" color="gold">
            {p.note ?? "Not available"}
          </Text>
        </View>
      ) : p.hasOptions ? (
        <Pressable onPress={() => onOpen(p.slug)} accessibilityLabel={`Choose options for ${p.title}`} style={[styles.options, { borderColor: c.line, backgroundColor: c.surface }]}>
          <Text variant="smallStrong">Choose options</Text>
        </Pressable>
      ) : (
        <AddButton full name={p.title} qty={qty} onChange={(n) => onQty(p.slug, n)} />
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
  note: { height: 40, justifyContent: "center" },
  options: { height: 40, borderRadius: radius.md, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
