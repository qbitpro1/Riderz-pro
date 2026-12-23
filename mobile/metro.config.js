const http = require("node:http");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

/** The store version is built without the test pages (src/app/dev), so no link can open one. */
if (process.env.APP_VARIANT === "production") {
  const kept = config.resolver.blockList;
  config.resolver.blockList = [...(Array.isArray(kept) ? kept : kept ? [kept] : []), /[\\/]src[\\/]app[\\/]dev[\\/].*/];
}

/**
 * While developing, the app asks the address it was loaded from for its data, and this passes those calls
 * on to the website running on this Mac (port 3005, or API_PORT). A phone then needs one address, and the
 * browser preview has no cross-site rules to fight. Store versions never go through here.
 */
const PORT = Number(process.env.API_PORT ?? 3005);
const PASSED_ON = /^\/(api|_next\/image|images|brand|uploads)(\/|\?|$)/;

const before = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (metro, server) => {
  const next = before ? before(metro, server) : metro;
  return (req, res, done) => {
    if (!PASSED_ON.test(req.url ?? "")) return next(req, res, done);
    const out = http.request({ host: "127.0.0.1", port: PORT, path: req.url, method: req.method, headers: { ...req.headers, host: `localhost:${PORT}` } }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    });
    out.on("error", () => {
      if (res.headersSent) return res.end();
      res.writeHead(502, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "website_not_running", message: `The website isn't running on this Mac (port ${PORT}).` }));
    });
    req.pipe(out);
  };
};

module.exports = config;
