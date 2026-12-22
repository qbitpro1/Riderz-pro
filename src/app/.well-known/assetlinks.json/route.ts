export const dynamic = "force-dynamic";

/** Tells Android that riderzpro.com links may open the app. The certificate comes from Play Console. */
export function GET(): Response {
  const prints = (process.env.ANDROID_APP_CERT_SHA256 ?? "").split(",").map((v) => v.trim().toUpperCase()).filter((v) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(v));
  if (!prints.length) return new Response(null, { status: 404 });
  return Response.json([{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "com.riderzpro.app", sha256_cert_fingerprints: prints } }]);
}
