import { useState } from "react";
import { haptic } from "@/lib/haptics";
import { isTestKey, payOneRupeeTest, type PaymentOutcome } from "@/lib/razorpay";
import { Button, Card, Input, Screen, Text } from "@/ui";

function says(o: PaymentOutcome): { text: string; good: boolean } {
  switch (o.state) {
    case "paid":
      return { text: `It works. Test payment ${o.paymentId}`, good: true };
    case "cancelled":
      return { text: "You closed the payment screen. That works too; try paying next.", good: true };
    case "unavailable":
      return { text: "The payment screen isn't in this version of the app. Use a development build on a phone.", good: false };
    case "failed":
      return { text: o.message, good: false };
  }
}

/** Proves Razorpay opens and answers inside our own build, on Android and iOS. No real money moves. */
export default function PaymentTest() {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<PaymentOutcome | null>(null);
  const wrong = key.trim() !== "" && !isTestKey(key);
  const result = outcome && says(outcome);

  async function pay() {
    setBusy(true);
    setOutcome(null);
    try {
      const o = await payOneRupeeTest(key, "#F03030");
      setOutcome(o);
      if (o.state === "paid") haptic.success();
      else if (o.state === "failed") haptic.error();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen header>
      <Card>
        <Text color="muted">Paste the test Key ID from the Razorpay dashboard (Settings, API keys, test mode). It isn&apos;t saved. Never paste a key secret.</Text>
        <Input label="Test Key ID" value={key} onChangeText={setKey} placeholder="rzp_test_…" autoCapitalize="none" autoCorrect={false} error={wrong ? "Only test keys, starting with rzp_test_" : null} />
        <Button title="Pay ₹1 in test mode" kind="accent" full busy={busy} disabled={!isTestKey(key)} onPress={() => void pay()} />
      </Card>
      {result && (
        <Card>
          <Text variant="strong" color={result.good ? "good" : "danger"} accessibilityLiveRegion="polite">
            {result.text}
          </Text>
        </Card>
      )}
    </Screen>
  );
}
