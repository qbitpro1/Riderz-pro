import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

/** Order updates. Android shows this name in the phone's notification settings. */
const CHANNEL = "orders";

// Show an order update even while the app is open.
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Android creates the permission question only once a channel exists, so the channel comes first. */
async function prepareChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: "Order updates", importance: Notifications.AndroidImportance.HIGH });
}

export type Permission = "granted" | "denied" | "blocked" | "unsupported";

/** Asks for permission if it may still be asked. "blocked" can only be changed in the phone's settings. */
export async function askPermission(): Promise<Permission> {
  if (Platform.OS === "web") return "unsupported";
  await prepareChannel();
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return "granted";
  if (!now.canAskAgain) return "blocked";
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted ? "granted" : asked.canAskAgain ? "denied" : "blocked";
}

/** An alert made by the phone itself, two seconds from now. Needs no server. */
export async function sendLocalTest(): Promise<void> {
  await prepareChannel();
  await Notifications.scheduleNotificationAsync({
    content: { title: "Order RZP-TEST23 is on its way", body: "This is a test from the Riderzpro app.", data: { url: "/dev/push" } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, channelId: CHANNEL },
  });
}

/** The address a server sends to. Throws, in plain words, when something still has to be set up. */
export async function pushAddress(): Promise<string> {
  if (!Device.isDevice) throw new Error("Use a real phone for this one.");
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId) throw new Error("The app isn't linked to an Expo account yet (eas init).");
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}
