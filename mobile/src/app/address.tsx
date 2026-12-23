import type { Address } from "@contract";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { refreshAddresses, useAddresses } from "@/api/account";
import { api, ApiFailure } from "@/api/client";
import { useConfig } from "@/api/queries";
import { mobileOf } from "@/features/account/identify";
import { checkAddress, type AddressErrors, type AddressFields } from "@/features/checkout/addressForm";
import { haptic } from "@/lib/haptics";
import { whereAmI } from "@/platform/location";
import { useCheckoutAddress } from "@/stores/checkout";
import { useMe } from "@/stores/session";
import { radius, space, TOUCH, useColors } from "@/theme";
import { Button, Chip, Input, Pressable, Sheet, Skeleton, Text, useAnnounce, useToast, type SheetRef } from "@/ui";
import { Check, ChevronDown, LocateFixed } from "@/ui/icons";

const LABELS = ["Home", "Work", "Other"];

/** Add an address, or change one. */
export default function AddressScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, isPending } = useAddresses();
  const old = id ? data?.find((a) => a.id === id) : undefined;
  if (id && isPending) return <View style={styles.body}><Skeleton height={320} round={radius.lg} /></View>;
  // Keyed: the form starts from the address once, and typing is never overwritten by a refresh.
  return <Form key={old?.id ?? "new"} old={old} first={(data?.length ?? 0) === 0} />;
}

function Form({ old, first }: { old?: Address; first: boolean }) {
  const c = useColors();
  const router = useRouter();
  const toast = useToast();
  const { bottom } = useSafeAreaInsets();
  const me = useMe();
  const states = useConfig().data?.states ?? [];
  const pick = useCheckoutAddress((s) => s.pick);
  const sheet = useRef<SheetRef>(null);
  const [a, setA] = useState<AddressFields>(
    old ?? { label: "Home", name: me?.name ?? "", mobile: me?.mobile ?? "", address: "", city: "", state: "", pincode: "", isDefault: first },
  );
  const [errors, setErrors] = useState<AddressErrors>({});
  const [busy, setBusy] = useState(false);
  const [finding, setFinding] = useState(false);
  useAnnounce(errors.state);
  const set = <K extends keyof AddressFields>(k: K, v: AddressFields[K]) => {
    setA((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const locate = async () => {
    setFinding(true);
    try {
      const here = await whereAmI();
      if (here.state !== "here") {
        toast(
          here.state === "denied" ? "Location is off for Riderzpro. You can allow it in your phone's settings, or type the address."
          : here.state === "unavailable" ? "This version of the app can't find your location yet. Please type the address."
          : "We couldn't find where you are. Please type the address.",
        );
        return;
      }
      const { address: d } = await api<{ address: { line: string; area: string; city: string; state: string; pincode: string } | null }>("/geo/reverse", { method: "POST", body: { lat: here.lat, lng: here.lng } });
      if (!d) return toast("We couldn't read the address there. Please type it.");
      setA((x) => ({ ...x, address: [d.line, d.area].filter(Boolean).join(", ") || x.address, city: d.city || x.city, state: states.includes(d.state) ? d.state : x.state, pincode: d.pincode || x.pincode }));
      setErrors({});
      toast("Filled in from your location. Please add your house or flat number.");
    } catch (err) {
      toast(err instanceof ApiFailure ? err.message : "We couldn't find where you are. Please type the address.");
    } finally {
      setFinding(false);
    }
  };

  const save = async () => {
    const wrong = checkAddress(a);
    if (Object.keys(wrong).length) {
      haptic.error();
      return setErrors(wrong);
    }
    setBusy(true);
    try {
      const { label, name, address, city, state, pincode, isDefault } = a;
      const body = { label: label.trim(), name: name.trim(), mobile: mobileOf(a.mobile), address: address.trim(), city: city.trim(), state, pincode, isDefault };
      const r = await api<{ address: Address }>(old ? `/me/addresses/${old.id}` : "/me/addresses", { method: old ? "PUT" : "POST", body });
      pick(r.address.id);
      await refreshAddresses();
      router.back();
    } catch (err) {
      haptic.error();
      if (err instanceof ApiFailure && Object.keys(err.fields).length) setErrors(err.fields as AddressErrors);
      else toast(err instanceof ApiFailure ? err.message : "Couldn't save the address. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    const go = async () => {
      try {
        await api(`/me/addresses/${old!.id}`, { method: "DELETE" });
        pick(null);
        await refreshAddresses();
        router.back();
      } catch (err) {
        toast(err instanceof ApiFailure ? err.message : "Couldn't delete it. Please try again.");
      }
    };
    if (Platform.OS === "web") void go();
    else Alert.alert("Delete this address?", old!.address, [{ text: "Keep it", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => void go() }]);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90} style={[styles.page, { backgroundColor: c.bg }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, { paddingBottom: bottom + space.xxl }]}>
        <Button title="Use my current location" icon={LocateFixed} kind="outline" full busy={finding} onPress={() => void locate()} />
        <Input label="Name" value={a.name} onChangeText={(v) => set("name", v)} error={errors.name} autoComplete="name" textContentType="name" />
        <Input label="Mobile number" value={a.mobile} onChangeText={(v) => set("mobile", v)} error={errors.mobile} hint="The courier calls this number" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
        <Input label="House, street and area" value={a.address} onChangeText={(v) => set("address", v)} error={errors.address} multiline autoComplete="street-address" textContentType="fullStreetAddress" />
        <View style={styles.pair}>
          <View style={styles.grow}>
            <Input label="Pincode" value={a.pincode} onChangeText={(v) => set("pincode", v.replace(/\D/g, "").slice(0, 6))} error={errors.pincode} keyboardType="number-pad" autoComplete="postal-code" textContentType="postalCode" />
          </View>
          <View style={styles.grow}>
            <Input label="City" value={a.city} onChangeText={(v) => set("city", v)} error={errors.city} textContentType="addressCity" />
          </View>
        </View>
        <View style={styles.group}>
          <Text variant="smallStrong" color="muted">
            State
          </Text>
          <Pressable onPress={() => sheet.current?.present()} accessibilityLabel={`State: ${a.state || "not picked"}`} style={[styles.state, { backgroundColor: c.surface, borderColor: errors.state ? c.danger : c.line }]}>
            <Text color={a.state ? "text" : "dim"} style={styles.grow}>
              {a.state || "Pick the state"}
            </Text>
            <ChevronDown size={18} color={c.dim} />
          </Pressable>
          {errors.state && (
            <Text variant="small" color="danger" accessibilityLiveRegion="polite">
              {errors.state}
            </Text>
          )}
        </View>
        <View style={styles.group}>
          <Text variant="smallStrong" color="muted">
            Save as
          </Text>
          <View style={styles.chips}>
            {LABELS.map((l) => (
              <Chip key={l} label={l} on={a.label === l} onPress={() => set("label", l)} />
            ))}
          </View>
        </View>
        {!first && !old?.isDefault && <Chip label="Use this address by default" on={a.isDefault} onPress={() => set("isDefault", !a.isDefault)} />}
        <Button title="Save address" onPress={() => void save()} busy={busy} full />
        {old && <Button title="Delete this address" kind="ghost" full onPress={remove} />}
      </ScrollView>
      <Sheet ref={sheet} title="State" long>
        <View>
          {states.map((s) => (
            <Pressable
              key={s}
              accessibilityLabel={s}
              accessibilityState={{ selected: s === a.state }}
              onPress={() => {
                set("state", s);
                sheet.current?.dismiss();
              }}
              style={[styles.option, { borderBottomColor: c.line }]}
            >
              <Text style={styles.grow}>{s}</Text>
              {s === a.state && <Check size={18} color={c.good} />}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  body: { padding: space.lg, gap: space.lg },
  pair: { flexDirection: "row", gap: space.md },
  grow: { flex: 1 },
  group: { gap: space.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  state: { minHeight: TOUCH + 2, flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.lg },
  option: { minHeight: 48, flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth },
});
