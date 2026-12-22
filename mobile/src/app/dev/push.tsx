import { useState } from "react";
import { Linking, Share } from "react-native";
import { askPermission, pushAddress, sendLocalTest, type Permission } from "@/lib/push";
import { Button, Card, Screen, Text, useToast } from "@/ui";

const SAYS: Record<Permission, string> = {
  granted: "Allowed on this phone.",
  denied: "Not allowed yet. You can be asked again.",
  blocked: "Blocked. Turn notifications on in the phone's settings.",
  unsupported: "Notifications need a phone; this is the web preview.",
};

export default function PushTest() {
  const toast = useToast();
  const [permission, setPermission] = useState<Permission | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function run(name: string, task: () => Promise<void>) {
    setBusy(name);
    try {
      await task();
    } catch (err) {
      toast(err instanceof Error ? err.message : "That didn't work.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen header>
      <Card>
        <Text variant="heading">1. Permission</Text>
        <Text color="muted">{permission ? SAYS[permission] : "In the real app this is asked after the first order, not on opening."}</Text>
        {permission === "blocked" ? (
          <Button title="Open settings" kind="outline" onPress={() => void Linking.openSettings()} />
        ) : (
          <Button title="Ask permission" busy={busy === "ask"} onPress={() => void run("ask", async () => setPermission(await askPermission()))} />
        )}
      </Card>
      <Card>
        <Text variant="heading">2. Alert from the phone</Text>
        <Text color="muted">Arrives after two seconds. Close the app to see it on the lock screen.</Text>
        <Button title="Send test alert" disabled={permission !== "granted"} busy={busy === "local"} onPress={() => void run("local", sendLocalTest)} />
      </Card>
      <Card>
        <Text variant="heading">3. Alert from a server</Text>
        <Text color="muted" selectable>
          {address ?? "Gets this phone's address. Paste it at expo.dev/notifications to send an alert to it."}
        </Text>
        {address ? (
          <Button title="Share address" kind="outline" onPress={() => void Share.share({ message: address })} />
        ) : (
          <Button title="Get address" kind="outline" disabled={permission !== "granted"} busy={busy === "address"} onPress={() => void run("address", async () => setAddress(await pushAddress()))} />
        )}
      </Card>
    </Screen>
  );
}
