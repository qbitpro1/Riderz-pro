import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useFrameCallback, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ProductCard as CardProduct } from "@contract";
import { ProductCard } from "@/features/catalog/ProductCard";
import { smoothEnough, summarise, type FrameReport } from "@/lib/frames";
import { sampleProducts } from "@/lib/sample";
import { space, useColors } from "@/theme";
import { Button, Text } from "@/ui";

const PRODUCTS = sampleProducts(500);
const TEST_MS = 10_000;
const PIXELS_PER_SECOND = 1800;

/** What FlashList really returns; its own type is too narrow. */
type Scroller = { scrollTo(to: { y: number; animated: boolean }): void };

const line = (name: string, r: FrameReport) => `${name}: ${r.fps} fps, ${r.slow} slow, worst ${r.worst} ms`;

/**
 * Scrolls 500 products for ten seconds, and times two things: the frames drawn on screen, and the
 * JavaScript side that prepares new cards. Judge a preview build on a real
 * phone: a development build is slower, and a browser may cap its own frame rate.
 */
export default function GridTest() {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const list = useRef<FlashListRef<CardProduct>>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ screen: FrameReport; js: FrameReport } | null>(null);

  const gaps = useSharedValue<number[]>([]);
  const frames = useFrameCallback((f) => {
    const gap = f.timeSincePreviousFrame;
    if (gap) gaps.modify((g) => {
      "worklet";
      g.push(gap);
      return g;
    });
  }, false);

  const onQty = useCallback((p: CardProduct, n: number) => setQty((q) => ({ ...q, [p.slug]: n })), []);
  const onOpen = useCallback(() => {}, []);

  useEffect(() => {
    if (!running) return;
    const js: number[] = [];
    let last = performance.now();
    const start = last;
    gaps.set([]);
    frames.setActive(true);
    let id = requestAnimationFrame(function step() {
      const now = performance.now();
      js.push(now - last);
      last = now;
      const t = now - start;
      if (t >= TEST_MS) {
        frames.setActive(false);
        const screen = summarise(gaps.get());
        const code = summarise(js);
        if (screen && code) setResult({ screen, js: code });
        setRunning(false);
        return;
      }
      // The scroll view directly, as a finger would; FlashList's scrollToOffset does planning of its own.
      (list.current?.getNativeScrollRef() as Scroller | null)?.scrollTo({ y: (t / 1000) * PIXELS_PER_SECOND, animated: false });
      id = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(id);
      frames.setActive(false);
    };
  }, [running, frames, gaps]);

  const good = result && smoothEnough(result.screen) && smoothEnough(result.js);
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <View style={[styles.bar, { borderBottomColor: c.line }]}>
        <View style={styles.words}>
          {result ? (
            <>
              <Text variant="strong" color={good ? "good" : "danger"}>
                {good ? "Smooth" : "Not smooth enough"}
              </Text>
              <Text variant="small" color="muted">
                {line("Screen", result.screen)}
                {"\n"}
                {line("Code", result.js)}
              </Text>
            </>
          ) : (
            <Text variant="small" color="muted">
              {running ? "Scrolling for 10 seconds…" : "Scroll by hand, or measure it."}
            </Text>
          )}
        </View>
        <Button title={result ? "Again" : "Measure"} busy={running} onPress={() => setRunning(true)} />
      </View>
      <FlashList
        ref={list}
        data={PRODUCTS}
        extraData={qty}
        numColumns={2}
        keyExtractor={(p) => p.slug}
        renderItem={({ item }) => (
          <View style={styles.cell}>
            <ProductCard product={item} qty={qty[item.slug] ?? 0} width={180} onOpen={onOpen} onQty={onQty} />
          </View>
        )}
        contentContainerStyle={{ paddingHorizontal: space.lg - space.sm, paddingTop: space.lg, paddingBottom: bottom + space.xl }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
  words: { flex: 1 },
  cell: { flex: 1, paddingHorizontal: space.sm },
});
