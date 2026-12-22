export const dynamic = "force-dynamic";

/** Tells iPhones which riderzpro.com links open the app. */
export function GET(): Response {
  const team = (process.env.APPLE_TEAM_ID ?? "").trim();
  if (!/^[A-Z0-9]{10}$/.test(team)) return new Response(null, { status: 404 });
  return Response.json({ applinks: { details: [{ appIDs: [`${team}.com.riderzpro.app`], components: [{ "/": "/products/*" }, { "/": "/sellers/*/*" }] }] } });
}
