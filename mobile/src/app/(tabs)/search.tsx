import { useIsFocused } from "expo-router/react-navigation";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useConfig } from "@/api/queries";
import { ProductGrid } from "@/features/shop/ProductGrid";
import { ProductRow } from "@/features/shop/ProductRow";
import { count } from "@/lib/report";
import { useShopper } from "@/stores/shopper";
import { font, radius, space, TOUCH, TOUCH_MIN, useColors } from "@/theme";
import { Chip, EmptyState, IconButton, Pressable, Text } from "@/ui";
import { Clock, Search as SearchIcon, X } from "@/ui/icons";

const WAIT_MS = 250;

export default function Search() {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  const { type } = useLocalSearchParams<{ type?: string }>();
  const focused = useIsFocused();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  const { searches, searched, clearSearches, recent } = useShopper();
  const suggestions = useConfig().data?.searchSuggestions ?? [];

  // Coming from the home screen's search box, the keyboard should already be up.
  useEffect(() => {
    if (!type || !focused) return;
    const t = setTimeout(() => input.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [type, focused]);

  // Results follow the typing, a moment after the last letter.
  useEffect(() => {
    const t = setTimeout(() => setAsked(text.trim()), WAIT_MS);
    return () => clearTimeout(t);
  }, [text]);

  const look = (q: string) => {
    setText(q);
    setAsked(q);
    searched(q);
    count("search");
    input.current?.blur();
  };
  const searching = text.trim().length >= 2 && asked.length >= 2;
  const base = useMemo(() => ({ q: asked }), [asked]);

  return (
    <View style={[styles.page, { paddingTop: top + space.sm, backgroundColor: c.bg }]}>
      <View style={[styles.box, { backgroundColor: c.surface, borderColor: c.line }]}>
        <SearchIcon size={19} color={c.muted} />
        <TextInput
          ref={input}
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => look(text.trim())}
          onBlur={() => searching && searched(asked)}
          placeholder="Try “swift car cover”"
          placeholderTextColor={c.dim}
          selectionColor={c.accent}
          returnKeyType="search"
          autoCorrect={false}
          maxLength={80}
          maxFontSizeMultiplier={1.4}
          accessibilityLabel="Search products"
          style={[styles.input, { color: c.text }]}
        />
        {text !== "" && (
          <IconButton
            icon={X}
            label="Clear search"
            onPress={() => {
              setText("");
              setAsked("");
              input.current?.focus();
            }}
          />
        )}
      </View>

      {searching ? (
        <ProductGrid base={base} empty={<NothingFound q={asked} suggestions={suggestions} onPick={look} />} />
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.ideas}>
          {searches.length > 0 && (
            <View style={styles.group}>
              <View style={styles.head}>
                <Text variant="heading" accessibilityRole="header" style={styles.grow}>
                  Your searches
                </Text>
                <Pressable onPress={clearSearches} hitSlop={14} accessibilityLabel="Clear your searches">
                  <Text variant="smallStrong" color="accent">
                    Clear
                  </Text>
                </Pressable>
              </View>
              {searches.map((s) => (
                <Pressable key={s} onPress={() => look(s)} accessibilityLabel={`Search ${s}`} style={styles.past}>
                  <Clock size={17} color={c.dim} />
                  <Text style={styles.grow} numberOfLines={1}>
                    {s}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          {suggestions.length > 0 && (
            <View style={styles.group}>
              <Text variant="heading" accessibilityRole="header">
                People look for
              </Text>
              <Chips list={suggestions} onPick={look} />
            </View>
          )}
          {recent.length > 0 && (
            <View style={styles.wide}>
              <ProductRow title="Seen recently" products={recent} />
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

function Chips({ list, onPick }: { list: string[]; onPick: (q: string) => void }) {
  return (
    <View style={styles.chips}>
      {list.map((s) => (
        <Chip key={s} label={s} onPress={() => onPick(s)} />
      ))}
    </View>
  );
}

function NothingFound({ q, suggestions, onPick }: { q: string; suggestions: string[]; onPick: (q: string) => void }) {
  return (
    <View>
      <EmptyState icon={SearchIcon} title={`Nothing found for “${q}”`} body="Check the spelling, or use fewer words: a part and your car is enough." />
      <View style={styles.instead}>
        <Chips list={suggestions.slice(0, 6)} onPick={onPick} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, gap: space.md },
  box: { minHeight: TOUCH, marginHorizontal: space.lg, borderRadius: radius.lg, borderWidth: 1, paddingLeft: space.lg, flexDirection: "row", alignItems: "center", gap: space.md },
  input: { flex: 1, minHeight: TOUCH, fontFamily: font.body, fontSize: 16, paddingVertical: 0 },
  ideas: { gap: space.xl, paddingBottom: space.xxl, paddingHorizontal: space.lg, paddingTop: space.sm },
  group: { gap: space.md },
  head: { flexDirection: "row", alignItems: "center" },
  grow: { flex: 1 },
  past: { minHeight: TOUCH_MIN, flexDirection: "row", alignItems: "center", gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  wide: { marginHorizontal: -space.lg },
  instead: { paddingHorizontal: space.lg },
});
