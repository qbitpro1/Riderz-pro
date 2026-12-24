import type { ProductDetail } from "@contract";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";
import { rupees } from "@/lib/money";
import { radius, space, useColors } from "@/theme";
import { Chip, Pressable, Sheet, Text, type SheetRef } from "@/ui";
import { Car, Check, ChevronDown } from "@/ui/icons";
import { choicesFor, type Variant } from "./choose";

/** Colour, size and car of a listing, and the options that change the price. */
export function Choices({ product: p, choices, onVariant, onOption }: { product: ProductDetail; choices: Record<string, string>; onVariant: (v: Variant) => void; onOption: (option: string, value: string) => void }) {
  const colours = choicesFor(p.variants, "colour");
  const sizes = choicesFor(p.variants, "size");
  const cars = choicesFor(p.variants, "car");
  return (
    <>
      {colours.length > 0 && <Row title="Colour" now={colours.find((x) => x.on)?.label} list={colours} onPick={onVariant} />}
      {sizes.length > 0 && <Row title="Size" now={sizes.find((x) => x.on)?.label} list={sizes} onPick={onVariant} />}
      {cars.length > 0 && <CarChoice cars={cars} what={/\b(bike|scooter|scooty)s?\b/i.test(p.title) ? "bike" : "car"} onPick={onVariant} />}
      {p.options.map((o) => (
        <View key={o.id} style={styles.group}>
          <Text variant="smallStrong" color="muted">
            {o.name}
          </Text>
          <View style={styles.chips}>
            {o.values.map((v) => (
              <Chip
                key={v.id}
                label={`${v.label}${v.priceDelta > 0 ? ` +${rupees(v.priceDelta)}` : ""}${v.available ? "" : " (not available)"}`}
                on={choices[o.id] === v.id}
                onPress={v.available ? () => onOption(o.id, v.id) : undefined}
              />
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

type List = ReturnType<typeof choicesFor>;

function Row({ title, now, list, onPick }: { title: string; now?: string; list: List; onPick: (v: Variant) => void }) {
  return (
    <View style={styles.group}>
      <Text variant="smallStrong" color="muted">
        {title}
        {now ? `: ${now}` : ""}
      </Text>
      <View style={styles.chips}>
        {list.map((x) => (
          <Chip key={x.label} label={x.to.buyable ? x.label : `${x.label} (out)`} on={x.on} onPress={() => !x.on && onPick(x.to)} />
        ))}
      </View>
    </View>
  );
}

/** Dozens of cars don't fit as chips, so they open in a sheet. */
function CarChoice({ cars, what, onPick }: { cars: List; what: "car" | "bike"; onPick: (v: Variant) => void }) {
  const c = useColors();
  const sheet = useRef<SheetRef>(null);
  const now = cars.find((x) => x.on);
  return (
    <View style={styles.group}>
      <Text variant="smallStrong" color="muted">
        Made for
      </Text>
      <Pressable onPress={() => sheet.current?.present()} accessibilityLabel={`Made for ${now?.label ?? `a ${what}`}. Change`} style={[styles.car, { borderColor: c.line, backgroundColor: c.surface }]}>
        <Car size={19} color={c.muted} />
        <Text variant="strong" style={styles.grow}>
          {now?.label ?? `Pick your ${what}`}
        </Text>
        <ChevronDown size={18} color={c.dim} />
      </Pressable>
      <Sheet ref={sheet} title={`Pick your ${what}`} long>
        <View>
          {cars.map((x) => (
            <Pressable
              key={x.label}
              accessibilityLabel={x.label}
              accessibilityState={{ selected: x.on }}
              onPress={() => {
                sheet.current?.dismiss();
                if (!x.on) onPick(x.to);
              }}
              style={[styles.option, { borderBottomColor: c.line }]}
            >
              <Text variant={x.on ? "strong" : "body"} style={styles.grow} color={x.to.buyable ? "text" : "dim"}>
                {x.label}
              </Text>
              {x.on ? <Check size={18} color={c.good} /> : x.to.price !== null && <Text variant="small" color="muted">{rupees(x.to.price)}</Text>}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  car: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.md, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.lg },
  grow: { flex: 1 },
  option: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
