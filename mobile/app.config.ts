import type { ExpoConfig } from "expo/config";

/**
 * Three versions of the app can sit side by side on one phone:
 *   development  "Riderzpro Dev"   for building; loads code from the Mac
 *   preview      "Riderzpro Test"  for testers; behaves like the real one
 *   production   "Riderzpro"       the one in the stores
 * eas.json picks one through APP_VARIANT. The production ID can never change after the first release.
 */
type Variant = "development" | "preview" | "production";
const VARIANTS: Record<Variant, { name: string; id: string; scheme: string }> = {
  development: { name: "Riderzpro Dev", id: "com.riderzpro.app.dev", scheme: "riderzpro-dev" },
  preview: { name: "Riderzpro Test", id: "com.riderzpro.app.preview", scheme: "riderzpro-test" },
  production: { name: "Riderzpro", id: "com.riderzpro.app", scheme: "riderzpro" },
};

const asked = process.env.APP_VARIANT ?? "development";
if (!(asked in VARIANTS)) throw new Error(`APP_VARIANT must be one of ${Object.keys(VARIANTS).join(", ")}, not "${asked}"`);
const variant = asked as Variant;
const { name, id, scheme } = VARIANTS[variant];

// The project on expo.dev, for cloud builds and push addresses. An ID, not a secret.
const projectId = "ef1ac5b9-ce7c-4e91-9abd-66fa6ed691a1";

/**
 * Razorpay's payment page calls back into its Android code by name. Shrinking would remove or rename that
 * code, and paying would fail in the store version only.
 */
const RAZORPAY_KEEP = [
  "-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }",
  "-keepattributes JavascriptInterface",
  "-keepattributes *Annotation*",
  "-keep class com.razorpay.** { *; }",
  "-dontwarn com.razorpay.**",
  "-optimizations !method/inlining/",
  "-keepclasseswithmembers class * { public void onPayment*(...); }",
].join("\n");

/** Android's sign-in screen finds Google's part by name; shrinking would drop it, in the store version only. */
const GOOGLE_KEEP = ["-if class androidx.credentials.CredentialManager", "-keep class androidx.credentials.playservices.** { *; }"].join("\n");

const config: ExpoConfig = {
  name,
  slug: "riderzpro",
  version: "1.0.2",
  // Small fixes reach phones without a store release (EAS Update). The fingerprint makes sure an update only
  // goes to apps built with the same native parts.
  runtimeVersion: { policy: "fingerprint" },
  updates: { url: `https://u.expo.dev/${projectId}`, fallbackToCacheTimeout: 0 },
  scheme,
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  backgroundColor: "#050607",
  ios: {
    bundleIdentifier: id,
    supportsTablet: false,
    config: { usesNonExemptEncryption: false },
    ...(variant === "production" ? { associatedDomains: ["applinks:riderzpro.com"] } : {}),
    infoPlist: {
      // Only encrypted connections. A development build still has to reach the Mac.
      ...(variant === "development" ? {} : { NSAppTransportSecurity: { NSAllowsArbitraryLoads: false } }),
      // UPI apps Razorpay may open. iOS hides any app that isn't named here.
      LSApplicationQueriesSchemes: ["tez", "phonepe", "paytmmp", "credpay", "bhim", "amazonpay", "whatsapp"],
    },
  },
  android: {
    package: id,
    // Added by the template, never used. Shoppers see an app's permissions, so ours stay few.
    blockedPermissions: [
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      // The screenshot of a payment is chosen in Android's own photo picker, which needs no permission.
      "android.permission.CAMERA",
      "android.permission.RECORD_AUDIO",
      "android.permission.READ_MEDIA_IMAGES",
      "android.permission.READ_MEDIA_VIDEO",
      // The error overlay of a development build does need this one.
      ...(variant === "development" ? [] : ["android.permission.SYSTEM_ALERT_WINDOW"]),
    ],
    // riderzpro.com product links open the app; a seller's shop page (/sellers/x) has no page here and stays in the browser. Android checks the website's own list (/.well-known/assetlinks.json).
    ...(variant === "production"
      ? { intentFilters: [{ action: "VIEW", autoVerify: true, data: [{ scheme: "https", host: "riderzpro.com", pathPrefix: "/products/" }, { scheme: "https", host: "riderzpro.com", pathPattern: "/sellers/.*/..*" }], category: ["BROWSABLE", "DEFAULT"] }] }
      : {}),
    adaptiveIcon: {
      foregroundImage: "./assets/android-foreground.png",
      monochromeImage: "./assets/android-monochrome.png",
      backgroundColor: "#FFFFFF",
    },
  },
  web: { output: "single", favicon: "./assets/favicon.png" },
  plugins: [
    // The router's own list of every page is for testing too.
    ["expo-router", { sitemap: variant !== "production" }],
    ["expo-dev-client", { addGeneratedScheme: variant === "development" }],
    "expo-font",
    // Leaves out code nobody uses: a smaller download and a faster start.
    ["expo-build-properties", { android: { enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true, extraProguardRules: `${RAZORPAY_KEEP}\n${GOOGLE_KEEP}` } }],
    "expo-image",
    "expo-secure-store",
    ["expo-location", { locationWhenInUsePermission: "Riderzpro uses your location only to fill in your delivery address, when you ask it to." }],
    ["expo-image-picker", { photosPermission: "Riderzpro opens your photos only when you choose a payment screenshot to send.", cameraPermission: false, microphonePermission: false }],
    "expo-status-bar",
    // Android shows only a circle 192 wide in the middle: a wider logo loses its first and last letters.
    ["expo-splash-screen", { image: "./assets/splash-light.png", imageWidth: 160, backgroundColor: "#FFFFFF", dark: { image: "./assets/splash-dark.png", backgroundColor: "#050607" } }],
    ["expo-notifications", { icon: "./assets/notification.png", color: "#F03030", defaultChannel: "orders" }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  extra: { variant, eas: { projectId } },
};

export default config;
