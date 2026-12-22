import { useTappedMessage } from "@/platform/tapped";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { create } from "zustand";
import { api } from "@/api/client";
import { orderFromLink } from "@/features/orders/words";
import { askPermission, pushAddress, type Permission } from "@/lib/push";
import { keepSecret, readSecret } from "@/platform/vault";
import { useSession } from "@/stores/session";

const OFF = "updates-off";

type State = { on: boolean; set: (on: boolean) => void };
/** Whether this phone gets order updates. */
export const useUpdates = create<State>()((set) => ({ on: false, set: (on) => set({ on }) }));

async function register(): Promise<boolean> {
  try {
    const token = await pushAddress();
    await api("/me/push-token", { method: "PUT", body: { token, platform: Platform.OS === "ios" ? "ios" : "android" } });
    useUpdates.getState().set(true);
    return true;
  } catch {
    // The push service isn't set up in this build, or there is no connection. Tried again at the next start.
    return false;
  }
}

/** Asks for permission, with the reason already on screen, and switches updates on. */
export async function turnOn(): Promise<Permission | "failed"> {
  const p = await askPermission();
  if (p !== "granted") return p;
  keepSecret(OFF, null);
  return (await register()) ? "granted" : "failed";
}

export async function turnOff(): Promise<void> {
  keepSecret(OFF, "1");
  useUpdates.getState().set(false);
  await api("/me/push-token", { method: "DELETE" }).catch(() => {});
}

/** Keeps the phone's address fresh (it can change), and opens the order when a message is tapped. */
export function useNotifications(): void {
  const router = useRouter();
  const token = useSession((s) => s.session?.token);
  useEffect(() => {
    if (!token) {
      useUpdates.getState().set(false);
      return;
    }
    if (Platform.OS === "web" || readSecret(OFF)) return;
    // Never the question itself here: only when permission was given before.
    import("expo-notifications")
      .then(async (n) => {
        if ((await n.getPermissionsAsync()).granted) await register();
      })
      .catch(() => {});
  }, [token]);

  const tapped = useTappedMessage();
  const number = orderFromLink(tapped?.notification.request.content.data?.url);
  const id = tapped?.notification.request.identifier;
  useEffect(() => {
    if (number) router.push({ pathname: "/orders/[number]", params: { number } });
    // One tap, one page: the id tells two messages about the same order apart.
  }, [number, id, router]);
}
