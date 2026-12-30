/**
 * Runs once when a server instance starts (Next.js instrumentation). In production it checks the
 * settings: missing essentials stop the start with a clear message instead of failing on the first
 * order; everything that is merely off is listed once in the log.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Node-only work (database), imported inside this check so the Edge build never includes it.
    const { afterStart } = await import("./instrumentation-node");
    await checkSettings();
    afterStart();
  }
}

async function checkSettings() {
  if (process.env.NODE_ENV !== "production") return;
  const { checkConfig } = await import("./lib/server/config-check");
  const { problems, warnings, features } = checkConfig();
  const on = Object.entries(features).filter(([, v]) => v).map(([k]) => k);
  console.info(`[config] features on: ${on.join(", ") || "none"}`);
  for (const w of warnings) console.warn(`[config] ${w}`);
  if (problems.length) {
    for (const p of problems) console.error(`[config] ${p}`);
    throw new Error(`Riderzpro can't start: ${problems.length} required setting(s) missing or invalid (see the log above).`);
  }
}

/** Server errors in one line each, without request bodies or personal data. */
export async function onRequestError(err: unknown, request: { path: string; method: string }, context: { routeType: string }) {
  const e = err as { message?: string; digest?: string };
  const line = `${request.method} ${request.path} (${context.routeType}) ${e?.digest ?? ""} ${e?.message ?? String(err)}`.slice(0, 500);
  console.error(`[error] ${line}`);
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Strip query strings: they can carry codes or tokens.
    const { recordSiteError } = await import("./lib/server/site-visits");
    void recordSiteError(e?.message ?? String(err), `${request.method} ${request.path.split("?")[0]}`);
    const { alertServerError } = await import("./lib/server/error-alerts");
    alertServerError(line.replace(/\?\S*/, ""));
  }
}
