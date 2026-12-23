import type { Vehicle } from "@contract";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useVehicles } from "@/api/queries";
import { Problem } from "@/features/shop/Problem";
import { haptic } from "@/lib/haptics";
import { useShopper } from "@/stores/shopper";
import { radius, space, useBigText, useColors } from "@/theme";
import { Button, Input, Pressable, Skeleton, Text, useToast , IconButton } from "@/ui";
import { ArrowLeft, Check, ChevronRight, X } from "@/ui/icons";

/** "What do you drive?": make, model, year. Typing jumps straight to a model. Closing it changes nothing. */
export default function CarPicker() {
  const c = useColors();
  // Two in a row instead of three, so "Volkswagen" stays one word.
  const tile = [styles.tile, useBigText() && styles.wide];
  const router = useRouter();
  const toast = useToast();
  const { bottom } = useSafeAreaInsets();
  const { data: vehicles, isError, error, refetch } = useVehicles();
  const { car, setCar } = useShopper();
  const [q, setQ] = useState("");
  const [make, setMake] = useState<string | null>(null);
  const [model, setModel] = useState<Vehicle | null>(null);

  const makes = useMemo(() => [...new Map((vehicles ?? []).map((v) => [v.makeSlug, v.make])).entries()], [vehicles]);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const models = (vehicles ?? []).filter((v) => (words.length ? words.every((w) => `${v.make} ${v.name}`.toLowerCase().includes(w)) : v.makeSlug === make));
  const makeName = makes.find(([slug]) => slug === make)?.[1];
  const step = model ? "year" : words.length || make ? "model" : "make";

  const back = () => {
    if (model) setModel(null);
    else {
      setMake(null);
      setQ("");
    }
  };
  const choose = (v: Vehicle, year: number) => {
    haptic.success();
    // The website asks for the variant too. The parts we list go by model, so the app doesn't.
    setCar({ brandSlug: v.makeSlug, modelSlug: v.slug, variant: "Not sure", year, label: `${year} ${v.make} ${v.name}`, model: v.name });
    toast(`Showing what fits your ${v.name} first`);
    router.back();
  };

  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <View style={styles.head}>
        {step === "make" ? <IconButton icon={X} label="Close" onPress={() => router.back()} /> : <IconButton icon={ArrowLeft} label="Back" onPress={back} />}
        <View style={styles.grow}>
          <Text variant="title" accessibilityRole="header">
            {step === "make" ? "What do you drive?" : step === "model" ? (makeName ?? "Pick your model") : `Which year is your ${model!.name}?`}
          </Text>
        </View>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingBottom: bottom + space.xxl }]}>
        {step === "make" && <Text color="muted">We&apos;ll put parts that fit it first, and tell you on every product.</Text>}
        {step !== "year" && <Input label="Search your car" placeholder="Swift, Creta, Thar…" value={q} onChangeText={setQ} autoCorrect={false} returnKeyType="search" />}

        {isError && !vehicles ? (
          <Problem error={error} onRetry={refetch} />
        ) : !vehicles ? (
          <Skeleton height={320} round={16} />
        ) : step === "make" ? (
          <>
            <View style={styles.tiles}>
              {makes.map(([slug, name]) => (
                <View key={slug} style={tile}>
                  <Pressable onPress={() => setMake(slug)} accessibilityLabel={name} accessibilityState={{ selected: car?.brandSlug === slug }} style={[styles.make, { backgroundColor: c.surface, borderColor: car?.brandSlug === slug ? c.good : c.line }]}>
                    <Text variant="smallStrong" center numberOfLines={2}>
                      {name}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
            {car && (
              <Button
                title={`Remove my ${car.model}`}
                kind="outline"
                full
                onPress={() => {
                  setCar(null);
                  router.back();
                }}
              />
            )}
          </>
        ) : step === "model" ? (
          models.length ? (
            models.map((v) => (
              <Pressable key={`${v.makeSlug}/${v.slug}`} onPress={() => setModel(v)} accessibilityLabel={`${v.make} ${v.name}`} accessibilityState={{ selected: car?.modelSlug === v.slug }} style={[styles.model, { borderBottomColor: c.line }]}>
                <Text variant="strong" style={styles.grow}>
                  {words.length ? `${v.make} ${v.name}` : v.name}
                </Text>
                {car?.modelSlug === v.slug ? <Check size={19} color={c.good} /> : <ChevronRight size={18} color={c.dim} />}
              </Pressable>
            ))
          ) : (
            <Text color="muted">We don&apos;t have that one yet. You can still browse everything.</Text>
          )
        ) : (
          <View style={styles.tiles}>
            {model!.years.map((y) => (
              <View key={y} style={tile}>
                <Pressable onPress={() => choose(model!, y)} accessibilityLabel={String(y)} style={[styles.year, { backgroundColor: c.surface, borderColor: c.line }]}>
                  <Text variant="strong">{y}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  head: { flexDirection: "row", alignItems: "center", paddingTop: space.lg, paddingHorizontal: space.sm, gap: space.xs },
  grow: { flex: 1 },
  body: { padding: space.lg, gap: space.lg },
  tiles: { flexDirection: "row", flexWrap: "wrap", margin: -space.xs },
  tile: { width: "33.333%", padding: space.xs },
  wide: { width: "50%" },
  make: { minHeight: 64, paddingVertical: space.xs, borderRadius: radius.md, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: space.xs },
  year: { minHeight: 52, borderRadius: radius.md, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  model: { minHeight: 52, flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: -space.lg },
});
