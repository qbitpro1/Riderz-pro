import Constants from "expo-constants";

/** Which of the three app versions this is (app.config.ts). */
export const variant = (Constants.expoConfig?.extra?.variant ?? "production") as "development" | "preview" | "production";

/** Test screens (payment, notifications, long list, design) never open in the store version. */
export const testScreensOn = variant !== "production";
