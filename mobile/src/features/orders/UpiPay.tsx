import type { UpiPayment } from "@contract";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { api, ApiFailure } from "@/api/client";
import { useConfig } from "@/api/queries";
import { upiSent } from "@/features/checkout/place";
import { haptic } from "@/lib/haptics";
import { rupees } from "@/lib/money";
import { pictureFile } from "@/platform/picture";
import { radius, space, useColors } from "@/theme";
import { Button, Card, Input, Text, useToast } from "@/ui";
import { Copy, Image as Picture, QrCode, Smartphone } from "@/ui/icons";
import { referenceProblem } from "./upi";

/**
 * An order to be paid by UPI: pay in any UPI app, then send the screenshot. The team looks for the money and
 * approves it; until then nothing here says it is paid.
 */
export function UpiPay({ number, upi, onSent }: { number: string; upi: UpiPayment; onSent: () => void }) {
  const phone = useConfig().data?.support.phone;
  const sent = upi.status === "submitted" || upi.status === "approved";
  useEffect(() => {
    if (sent) upiSent(number);
  }, [sent, number]);
  if (upi.status === "approved") return null;
  if (upi.status === "submitted") {
    return (
      <Card>
        <Text variant="heading" accessibilityRole="header">We&apos;re checking your payment</Text>
        <Text color="muted">We have your screenshot for {rupees(upi.amount)}. Your order is confirmed once we see the money in our account. Please don&apos;t pay again.</Text>
        {phone && <Text variant="small" color="dim">Questions? Call {phone} and give your order number, {number}.</Text>}
      </Card>
    );
  }
  if (!upi.canSend) return null;
  return <PayAndSend number={number} upi={upi} phone={phone} onSent={onSent} />;
}

function PayAndSend({ number, upi, phone, onSent }: { number: string; upi: UpiPayment; phone: string | undefined; onSent: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [showCode, setShowCode] = useState(false);
  const [shot, setShot] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [reference, setReference] = useState("");
  const [problem, setProblem] = useState<{ file?: string; reference?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  // Asking Android first whether an app can open it needs a list of every UPI app; trying is enough.
  const openApp = () => Linking.openURL(upi.link!).catch(() => toast("No UPI app opened. Copy the UPI ID and pay to it in your UPI app."));

  const choose = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9, exif: false }).catch(() => null);
    if (!r) return toast("We couldn't open your photos. Please try again.");
    const a = r.canceled ? null : r.assets[0];
    if (!a) return;
    setShot(a);
    setProblem((p) => ({ ...p, file: undefined }));
  };

  const send = async () => {
    const wrong = { ...(shot ? {} : { file: "Choose the screenshot of your payment" }), ...(referenceProblem(reference) ? { reference: referenceProblem(reference)! } : {}) };
    setProblem(wrong);
    if (!shot || wrong.reference || busy) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", pictureFile(shot));
      form.append("reference", reference);
      await api(`/me/orders/${number}/upi`, { method: "POST", form });
      haptic.success();
      onSent();
    } catch (err) {
      haptic.error();
      setBusy(false);
      const f = err instanceof ApiFailure && err.kind === "refused" ? err : null;
      // It arrived the first time, or the order moved on: show where it stands.
      if (f?.status === 409) onSent();
      setProblem(f ? { file: f.fields.file, reference: f.fields.reference, form: f.fields.file || f.fields.reference ? undefined : f.message } : { form: "We couldn't send it just now. Your payment is safe: please press Send again." });
    }
  };

  return (
    <Card style={styles.card}>
      <Text variant="heading" accessibilityRole="header">
        {upi.orderCancelled ? "Already paid for this order?" : `Pay ${rupees(upi.amount)} by UPI`}
      </Text>
      {upi.status === "rejected" && (
        <View style={[styles.warn, { borderColor: c.danger }]} accessibilityRole="alert">
          <Text>We couldn&apos;t accept your last screenshot: {upi.reason}</Text>
          <Text variant="small" color="muted">Already paid? Don&apos;t pay again. Send a clear screenshot{phone ? `, or call ${phone}` : ""}.</Text>
        </View>
      )}
      {upi.orderCancelled ? (
        <Text color="muted">
          This order was cancelled because we didn&apos;t get its payment in time. Please don&apos;t pay for it now. If you had already paid {rupees(upi.amount)}, send the screenshot and we will return your money or help you order again.
        </Text>
      ) : (
        <>
          <Text color="muted">We confirm the order once we have checked your payment.</Text>
          <Text variant="strong">1. Pay in your UPI app</Text>
          {upi.link && Platform.OS !== "web" && <Button title={`Open a UPI app · ${rupees(upi.amount)}`} icon={Smartphone} kind="accent" full onPress={() => void openApp()} />}
          <Text variant="small" color="muted">
            Check that it says <Text variant="smallStrong">{upi.payee}</Text> and exactly <Text variant="smallStrong">{rupees(upi.amount)}</Text>. If your app doesn&apos;t open, pay to this UPI ID:
          </Text>
          <Text variant="strong" selectable>{upi.id}</Text>
          <Button title="Copy the UPI ID" icon={Copy} kind="outline" full onPress={() => void Clipboard.setStringAsync(upi.id).then(() => toast("UPI ID copied"))} />
          {upi.qr && <Button title={showCode ? "Hide the QR code" : "Show a QR code instead"} icon={QrCode} kind="ghost" full onPress={() => setShowCode(!showCode)} />}
          {upi.qr && showCode && <Image source={{ uri: upi.qr }} style={styles.code} contentFit="contain" accessibilityLabel={`QR code to pay ${rupees(upi.amount)} to ${upi.payee}`} />}
          <Text variant="strong">2. Send the payment screenshot</Text>
        </>
      )}
      {shot && <Image source={{ uri: shot.uri }} style={[styles.shot, { backgroundColor: c.raised }]} contentFit="contain" accessibilityLabel="Your payment screenshot" />}
      <Button title={shot ? "Choose another picture" : "Choose the screenshot"} icon={Picture} kind="outline" full disabled={busy} onPress={() => void choose()} />
      {problem.file && <Text variant="small" color="danger">{problem.file}</Text>}
      <Input label="UPI transaction ID (optional)" value={reference} onChangeText={setReference} maxLength={60} placeholder="12 digits, also called UTR" autoCapitalize="characters" autoCorrect={false} error={problem.reference} />
      {problem.form && <Text color="danger" accessibilityLiveRegion="assertive">{problem.form}</Text>}
      <Button title="Send screenshot" full busy={busy} onPress={() => void send()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  warn: { borderWidth: 1, borderRadius: radius.md, padding: space.md, gap: space.xs },
  code: { width: 240, height: 240, alignSelf: "center", backgroundColor: "#FFFFFF", borderRadius: radius.md },
  shot: { height: 260, borderRadius: radius.md },
});
